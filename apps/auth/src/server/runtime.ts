import { env } from "cloudflare:workers";
import { createClient } from "@libsql/client/web";
import { drizzle } from "drizzle-orm/libsql/web";
import { Effect, Layer } from "effect";
import { createAuth } from "./auth";
import { Database } from "./db/database";
import * as schema from "./db/schema";
import { Invites } from "./invites";
import { Mailer } from "./mailer";

// Turso is reached over HTTP, so there is no connection to share or close.
const db = drizzle(
  createClient({
    url: env.TURSO_DATABASE_URL,
    authToken: env.TURSO_AUTH_TOKEN || undefined,
  }),
  { schema },
);

const mailer = env.RESEND_API_KEY
  ? Mailer.resend({ apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM })
  : env.COOKIE_DOMAIN
    ? Mailer.disabled
    : Mailer.console;

const services = Layer.merge(
  Invites.layer.pipe(Layer.provide(Database.layer(db))),
  mailer,
);

export const adminEmail = env.ADMIN_EMAIL;
export const baseURL = env.AUTH_URL;
export const cookieDomain = env.COOKIE_DOMAIN;

/** Runs a backend effect with the app's services. */
export const run = <A, E>(effect: Effect.Effect<A, E, Invites | Mailer>) =>
  Effect.runPromise(effect.pipe(Effect.provide(services)));

let auth: ReturnType<typeof makeAuth> | undefined;

const makeAuth = () =>
  run(
    createAuth(
      {
        baseURL,
        secret: env.BETTER_AUTH_SECRET,
        cookieDomain,
        adminEmail,
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        },
      },
      db,
    ),
  );

export const getAuth = () => (auth ??= makeAuth());
