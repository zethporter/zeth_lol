import { DurableObject } from "cloudflare:workers";
import { Effect, Option, Schema } from "effect";
import type { Board } from "../lib/board";
import {
  applyBuzz,
  applyCommand,
  Buzz,
  CLOSE_NOT_FOUND,
  CLOSE_NOT_HOST,
  HostMessage,
  type HostView,
  InvalidMove,
  newGame,
  type Play,
  type ScreenView,
  type ServerMessage,
  screenView,
} from "../lib/game";

const HISTORY = 50;

type Role = "host" | "screen" | "player";

const decodeMessage = Schema.decodeUnknownEffect(
  Schema.fromJsonString(HostMessage),
);

const decodeBuzz = Schema.decodeUnknownOption(Schema.fromJsonString(Buzz));

/**
 * One running game. Every host, game screen and phone connects here, so they all see
 * the same state. Sockets hibernate, so a game waiting for a move costs nothing.
 */
export class Game extends DurableObject {
  #kv = this.ctx.storage.kv;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    // Answers keep-alive messages without waking the game.
    ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
  }

  create(ownerId: string, board: Board) {
    this.#kv.put("owner", ownerId);
    this.#kv.put("board", board);
    this.#kv.put("play", newGame(board));
    this.#kv.put("history", []);
  }

  async destroy() {
    for (const socket of this.ctx.getWebSockets()) {
      // Said out loud too, because a proxy in between can swallow the close.
      this.#send(socket, { type: "deleted" });
      socket.close(CLOSE_NOT_FOUND);
    }
    await this.ctx.storage.deleteAll();
  }

  /** Opens a socket. The Worker sets `user` only for hosts, after checking their login. */
  override async fetch(request: Request) {
    const params = new URL(request.url).searchParams;
    const user = params.get("user");
    const role = params.get("role") as Role;
    const { 0: client, 1: server } = new WebSocketPair();
    const response = new Response(null, { status: 101, webSocket: client });

    const owner = this.#kv.get<string>("owner");
    if (owner === undefined || (role === "host" && user !== owner)) {
      server.accept();
      server.close(owner === undefined ? CLOSE_NOT_FOUND : CLOSE_NOT_HOST);
      return response;
    }
    this.ctx.acceptWebSocket(server, [role]);
    this.#sendState([server], role);
    return response;
  }

  override async webSocketMessage(socket: WebSocket, data: string) {
    const tags = this.ctx.getTags(socket);
    if (tags.includes("player")) return this.#buzz(data);
    // Game screens only watch.
    if (!tags.includes("host")) return;
    await Effect.runPromise(
      this.#handle(data).pipe(
        Effect.catch((error) =>
          Effect.sync(() =>
            this.#send(socket, {
              type: "refused",
              message:
                error instanceof InvalidMove
                  ? error.message
                  : "That didn't work. Reload the page and try again.",
            }),
          ),
        ),
      ),
    );
  }

  /** Messages are handled one at a time, so the first buzz to arrive wins. */
  #buzz(data: string) {
    const play = this.#kv.get<Play>("play");
    const buzz = decodeBuzz(data);
    if (!play || Option.isNone(buzz)) return;
    const next = applyBuzz(play, buzz.value.teamId);
    if (!next) return;
    // Not in the history, so undo takes back the host's last move and not a buzz.
    this.#kv.put("play", next);
    this.#sendToAll();
  }

  #handle = Effect.fnUntraced(
    { self: this },
    function* (this: Game, data: string) {
      const message = yield* decodeMessage(data);
      const board = this.#kv.get<Board>("board");
      const play = this.#kv.get<Play>("play");
      if (!board || !play) return;
      const history = this.#kv.get<Play[]>("history") ?? [];

      if (message._tag === "Undo") {
        const previous = history.pop();
        if (!previous) return;
        this.#kv.put("play", { ...previous, showJoin: play.showJoin });
        this.#kv.put("history", history);
      } else {
        const next = yield* applyCommand(board, play, message);
        this.#kv.put("play", next);
        if (message._tag !== "ShowJoin") {
          this.#kv.put("history", [...history, play].slice(-HISTORY));
        }
      }
      this.#sendToAll();
    },
  );

  #sendToAll() {
    for (const role of ["host", "screen", "player"] as const) {
      this.#sendState(this.ctx.getWebSockets(role), role);
    }
  }

  #sendState(sockets: WebSocket[], role: Role) {
    const board = this.#kv.get<Board>("board");
    const play = this.#kv.get<Play>("play");
    if (!board || !play) return;
    const canUndo = (this.#kv.get<Play[]>("history") ?? []).length > 0;
    const view =
      role === "host" ? { board, play, canUndo } : screenView(board, play);
    for (const socket of sockets) this.#send(socket, { type: "state", view });
  }

  #send(socket: WebSocket, message: ServerMessage<HostView | ScreenView>) {
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // The socket is closing. Its page reconnects and gets the state again.
    }
  }
}
