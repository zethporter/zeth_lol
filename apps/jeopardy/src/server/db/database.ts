import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { Effect, Schema } from "effect";
import type * as schema from "./schema";

export type Db = LibSQLDatabase<typeof schema>;

export class DatabaseError extends Schema.TaggedError<DatabaseError>()(
  "DatabaseError",
  { cause: Schema.Defect() },
) {}

export const runQuery = <A>(query: () => Promise<A>) =>
  Effect.tryPromise({
    try: query,
    catch: (cause) => new DatabaseError({ cause }),
  });
