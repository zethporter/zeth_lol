import { env, exports } from "cloudflare:workers";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { getUser, loginUrl } from "@zeth/auth";
import { Effect, Schema } from "effect";
import { Board, countClues } from "./lib/board";
import { Boards, type SavedBoard } from "./server/boards";
import { Games } from "./server/games";
import { run } from "./server/runtime";

/** Who is signed in, and where to sign in (coming back to `path`) or manage the account. */
export const getAccount = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.String))
  .handler(async ({ data: path }) => {
    const user = await Effect.runPromise(
      getUser(env.AUTH_URL, getRequestHeaders()).pipe(
        // The game should still open if the auth app is down.
        Effect.catchTag("AuthUnavailable", (error) =>
          Effect.logError(error).pipe(Effect.as(null)),
        ),
      ),
    );
    return user
      ? { name: user.name, url: env.AUTH_URL }
      : {
          name: null,
          url: loginUrl(env.AUTH_URL, new URL(path, env.APP_URL).href),
        };
  });

async function requireUser() {
  const user = await Effect.runPromise(
    getUser(env.AUTH_URL, getRequestHeaders()),
  );
  if (!user) throw new Error("You're signed out. Sign in again.");
  return user;
}

/** Runs an effect on the signed-in person's boards. */
async function withBoards<A, E>(
  use: (boards: Boards["Service"], ownerId: string) => Effect.Effect<A, E>,
) {
  const user = await requireUser();
  return run(Boards.use((boards) => use(boards, user.id)));
}

const toBoard = ({ id, title, content }: SavedBoard) => ({
  id,
  title,
  content,
});

const Id = Schema.toStandardSchemaV1(Schema.String);

export const listBoards = createServerFn({ method: "GET" }).handler(
  async () => {
    const boards = await withBoards((boards, owner) => boards.list(owner));
    return boards.map(({ id, title, content, updatedAt }) => ({
      id,
      title,
      updatedAt,
      clues: countClues(content),
    }));
  },
);

export const getBoard = createServerFn({ method: "GET" })
  .validator(Id)
  .handler(({ data: id }) =>
    withBoards((boards, owner) =>
      boards.get(owner, id).pipe(
        Effect.map(toBoard),
        Effect.catchTag("BoardNotFound", () => Effect.succeed(null)),
      ),
    ),
  );

export const createBoard = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Board))
  .handler(({ data }) =>
    withBoards((boards, owner) =>
      boards.create(owner, data).pipe(Effect.map(toBoard)),
    ),
  );

export const updateBoard = createServerFn({ method: "POST" })
  .validator(
    Schema.toStandardSchemaV1(
      Schema.Struct({ id: Schema.String, board: Board }),
    ),
  )
  .handler(({ data }) =>
    withBoards((boards, owner) =>
      boards.update(owner, data.id, data.board).pipe(
        Effect.map(toBoard),
        Effect.catchTag("BoardNotFound", () => Effect.succeed(null)),
      ),
    ),
  );

export const deleteBoard = createServerFn({ method: "POST" })
  .validator(Id)
  .handler(({ data: id }) =>
    withBoards((boards, owner) => boards.remove(owner, id)),
  );

export const listGames = createServerFn({ method: "GET" }).handler(async () => {
  const { id: owner } = await requireUser();
  const games = await run(Games.use((games) => games.list(owner)));
  return games.map(({ id, title, createdAt }) => ({ id, title, createdAt }));
});

/** Starts a game from a copy of the board, so later edits don't change it. */
export const startGame = createServerFn({ method: "POST" })
  .validator(Id)
  .handler(async ({ data: boardId }) => {
    const { id: owner } = await requireUser();
    const board = await run(Boards.use((boards) => boards.get(owner, boardId)));
    if (countClues(board.content) === 0) {
      throw new Error("Finish at least one clue first.");
    }
    const id = crypto.randomUUID();
    const { title, content } = board;
    await exports.Game.getByName(id).create(owner, { title, content });
    await run(Games.use((games) => games.add(owner, id, title)));
    return id;
  });

export const deleteGame = createServerFn({ method: "POST" })
  .validator(Id)
  .handler(async ({ data: id }) => {
    const { id: owner } = await requireUser();
    const removed = await run(Games.use((games) => games.remove(owner, id)));
    if (removed) await exports.Game.getByName(id).destroy();
  });
