import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { Context, Effect, Layer, Schema } from "effect";
import type * as schema from "./schema";

export type Db = LibSQLDatabase<typeof schema>;

export class DatabaseError extends Schema.TaggedError<DatabaseError>()(
  "DatabaseError",
  { cause: Schema.Defect() },
) {}

export class Database extends Context.Service<
  Database,
  {
    run<A>(query: (db: Db) => Promise<A>): Effect.Effect<A, DatabaseError>;
  }
>()("auth/Database") {
  static layer(db: Db) {
    return Layer.succeed(
      Database,
      Database.of({
        run: (query) =>
          Effect.tryPromise({
            try: () => query(db),
            catch: (cause) => new DatabaseError({ cause }),
          }),
      }),
    );
  }
}
