import { DurableObject } from "cloudflare:workers";
import { Effect, Schema } from "effect";
import type { Board } from "../lib/board";
import {
  applyCommand,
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

type Role = "host" | "screen";

const decodeMessage = Schema.decodeUnknownEffect(
  Schema.fromJsonString(HostMessage),
);

/**
 * One running game. Every host and game screen connects here, so they all see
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
    console.log(
      "DESTROY",
      this.ctx.getWebSockets().length,
      this.ctx.getWebSockets().map((s) => s.readyState),
    );
    for (const socket of this.ctx.getWebSockets()) {
      // Said out loud too, because a proxy in between can swallow the close.
      this.#send(socket, { type: "deleted" });
      socket.close(CLOSE_NOT_FOUND);
    }
    await this.ctx.storage.deleteAll();
  }

  /** Opens a socket. The Worker sets `user` only for hosts, after checking their login. */
  override async fetch(request: Request) {
    const user = new URL(request.url).searchParams.get("user");
    const role: Role = user === null ? "screen" : "host";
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
    // Game screens only watch.
    if (!this.ctx.getTags(socket).includes("host")) return;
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
        this.#kv.put("play", previous);
        this.#kv.put("history", history);
      } else {
        const next = yield* applyCommand(board, play, message);
        this.#kv.put("play", next);
        this.#kv.put("history", [...history, play].slice(-HISTORY));
      }
      this.#sendState(this.ctx.getWebSockets("host"), "host");
      this.#sendState(this.ctx.getWebSockets("screen"), "screen");
    },
  );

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
