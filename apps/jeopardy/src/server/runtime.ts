import { env } from "cloudflare:workers";
import { createClient } from "@libsql/client/web";
import { drizzle } from "drizzle-orm/libsql/web";
import { Effect, Layer } from "effect";
import { Boards } from "./boards";
import * as schema from "./db/schema";
import { Games } from "./games";

// Turso is reached over HTTP, so there is no connection to share or close.
const db = drizzle(
  createClient({
    url: env.TURSO_DATABASE_URL,
    authToken: env.TURSO_AUTH_TOKEN || undefined,
  }),
  { schema },
);

const services = Layer.merge(Boards.layer(db), Games.layer(db));

/** Runs a backend effect with the app's services. */
export const run = <A, E>(effect: Effect.Effect<A, E, Boards | Games>) =>
  Effect.runPromise(effect.pipe(Effect.provide(services)));
