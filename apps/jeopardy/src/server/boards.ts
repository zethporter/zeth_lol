import { and, desc, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import type { Board } from "../lib/board";
import { type DatabaseError, type Db, runQuery } from "./db/database";
import { board } from "./db/schema";

export type SavedBoard = typeof board.$inferSelect;

/** Also used for someone else's board, so its existence isn't given away. */
export class BoardNotFound extends Schema.TaggedError<BoardNotFound>()(
  "BoardNotFound",
  {},
) {}

export class Boards extends Context.Service<
  Boards,
  {
    list(ownerId: string): Effect.Effect<SavedBoard[], DatabaseError>;
    get(
      ownerId: string,
      id: string,
    ): Effect.Effect<SavedBoard, DatabaseError | BoardNotFound>;
    create(
      ownerId: string,
      input: Board,
    ): Effect.Effect<SavedBoard, DatabaseError>;
    update(
      ownerId: string,
      id: string,
      input: Board,
    ): Effect.Effect<SavedBoard, DatabaseError | BoardNotFound>;
    remove(ownerId: string, id: string): Effect.Effect<void, DatabaseError>;
  }
>()("jeopardy/Boards") {
  static layer(db: Db) {
    const owned = (ownerId: string, id: string) =>
      and(eq(board.id, id), eq(board.ownerId, ownerId));
    const firstOrFail = (rows: SavedBoard[]) =>
      rows[0] ? Effect.succeed(rows[0]) : Effect.fail(new BoardNotFound({}));

    return Layer.succeed(
      Boards,
      Boards.of({
        list: (ownerId) =>
          runQuery(() =>
            db
              .select()
              .from(board)
              .where(eq(board.ownerId, ownerId))
              .orderBy(desc(board.updatedAt)),
          ),
        get: (ownerId, id) =>
          runQuery(() =>
            db.select().from(board).where(owned(ownerId, id)),
          ).pipe(Effect.flatMap(firstOrFail)),
        create: Effect.fn("Boards.create")(function* (ownerId, input) {
          const now = new Date();
          const row = {
            id: crypto.randomUUID(),
            ownerId,
            title: input.title.trim(),
            content: input.content,
            createdAt: now,
            updatedAt: now,
          };
          yield* runQuery(() => db.insert(board).values(row));
          return row;
        }),
        update: (ownerId, id, input) =>
          runQuery(() =>
            db
              .update(board)
              .set({
                title: input.title.trim(),
                content: input.content,
                updatedAt: new Date(),
              })
              .where(owned(ownerId, id))
              .returning(),
          ).pipe(Effect.flatMap(firstOrFail)),
        remove: (ownerId, id) =>
          runQuery(() => db.delete(board).where(owned(ownerId, id))).pipe(
            Effect.asVoid,
          ),
      }),
    );
  }
}
