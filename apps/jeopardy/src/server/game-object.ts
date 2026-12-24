import { DurableObject } from "cloudflare:workers";
import { Effect, Option, Schema } from "effect";
import type { Board } from "../lib/board";
import {
  applyBuzz,
  applyCommand,
  Buzz,
  buzzersOpenedAt,
  buzzTime,
  CLOSE_NOT_FOUND,
  CLOSE_NOT_HOST,
  HostMessage,
  type HostView,
  InvalidMove,
  MAX_DELAY,
  newGame,
  type Play,
  restartBuzzers,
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
  /** Each team's best time while waiting for slower connections. The timer keeps the game awake. */
  #buzzes: { openedAt: number; times: Map<string, number> } | null = null;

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

  /** The first buzz to arrive waits a moment, in case someone pressed sooner on a slower connection. */
  #buzz(data: string) {
    const play = this.#kv.get<Play>("play");
    const buzz = decodeBuzz(data);
    if (!play || Option.isNone(buzz)) return;
    const { teamId, openedAt, reaction } = buzz.value;
    // Too late, or meant for an earlier opening.
    if (!play.open || buzzersOpenedAt(play.open.buzzers) !== openedAt) return;
    if (!applyBuzz(play, teamId)) return;

    if (this.#buzzes?.openedAt !== openedAt) {
      this.#buzzes = { openedAt, times: new Map() };
      setTimeout(() => this.#pickBuzz(openedAt), MAX_DELAY);
    }
    const { times } = this.#buzzes;
    const time = buzzTime(reaction, Date.now() - openedAt);
    times.set(teamId, Math.min(time, times.get(teamId) ?? Infinity));
  }

  #pickBuzz(openedAt: number) {
    const play = this.#kv.get<Play>("play");
    const buzzes = this.#buzzes;
    if (buzzes?.openedAt !== openedAt) return;
    this.#buzzes = null;
    // The host may have moved on while this waited.
    if (!play?.open || buzzersOpenedAt(play.open.buzzers) !== openedAt) return;
    const next = [...buzzes.times]
      .sort(([, a], [, b]) => a - b)
      .map(([teamId]) => applyBuzz(play, teamId))
      .find((play) => play !== null);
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
        this.#kv.put("play", {
          ...restartBuzzers(previous, Date.now()),
          showJoin: play.showJoin,
        });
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
