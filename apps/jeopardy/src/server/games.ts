import { and, desc, eq } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { type DatabaseError, type Db, runQuery } from "./db/database";
import { game } from "./db/schema";

export type SavedGame = typeof game.$inferSelect;

/** Each host's list of games. Playing happens in the Game Durable Object. */
export class Games extends Context.Service<
  Games,
  {
    list(ownerId: string): Effect.Effect<SavedGame[], DatabaseError>;
    add(
      ownerId: string,
      id: string,
      title: string,
    ): Effect.Effect<void, DatabaseError>;
    /** Resolves to false when it isn't this owner's game. */
    remove(ownerId: string, id: string): Effect.Effect<boolean, DatabaseError>;
  }
>()("jeopardy/Games") {
  static layer(db: Db) {
    return Layer.succeed(
      Games,
      Games.of({
        list: (ownerId) =>
          runQuery(() =>
            db
              .select()
              .from(game)
              .where(eq(game.ownerId, ownerId))
              .orderBy(desc(game.createdAt)),
          ),
        add: (ownerId, id, title) =>
          runQuery(() =>
            db
              .insert(game)
              .values({ id, ownerId, title, createdAt: new Date() }),
          ).pipe(Effect.asVoid),
        remove: (ownerId, id) =>
          runQuery(() =>
            db
              .delete(game)
              .where(and(eq(game.id, id), eq(game.ownerId, ownerId)))
              .returning({ id: game.id }),
          ).pipe(Effect.map((rows) => rows.length > 0)),
      }),
    );
  }
}
