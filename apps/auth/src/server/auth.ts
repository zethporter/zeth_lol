import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { username } from "better-auth/plugins/username";
import { Effect } from "effect";
import type { Db } from "./db/database";
import * as schema from "./db/schema";
import { Invites } from "./invites";
import { Mailer } from "./mailer";

export const INVITE_HEADER = "x-invite-token";

export interface AuthConfig {
  baseURL: string;
  secret: string;
  cookieDomain: string;
  adminEmail: string;
  google: { clientId: string; clientSecret: string };
}

export function isAdmin(
  user: { email: string; emailVerified: boolean },
  adminEmail: string,
) {
  return (
    adminEmail !== "" &&
    user.emailVerified &&
    user.email.toLowerCase() === adminEmail.toLowerCase()
  );
}

export const createAuth = Effect.fnUntraced(function* (
  config: AuthConfig,
  db: Db,
) {
  const invites = yield* Invites;
  const mailer = yield* Mailer;
  // Better Auth calls back into promises, so effects are run at that boundary.
  const run = Effect.runPromise;
  const production = config.cookieDomain !== "";

  return betterAuth({
    appName: "zeth.lol",
    baseURL: config.baseURL,
    secret: config.secret,
    database: drizzleAdapter(db, { provider: "sqlite", schema }),
    trustedOrigins: production
      ? [`https://${config.cookieDomain}`, `https://*.${config.cookieDomain}`]
      : ["http://localhost:*"],
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      crossSubDomainCookies: {
        enabled: production,
        domain: config.cookieDomain,
      },
    },
    rateLimit: { enabled: production, storage: "database" },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await run(
          mailer.send({
            to: user.email,
            subject: "Reset your zeth.lol password",
            text: `Choose a new password here:\n${url}\n\nIf you didn't ask for this, you can ignore this email.`,
          }),
        );
      },
    },
    socialProviders: { google: config.google },
    plugins: [username()],
    databaseHooks: {
      user: {
        create: {
          /** Accounts are invite only. Every way of creating a user passes through here. */
          before: async (user, ctx) => {
            const refuse = () =>
              new APIError("FORBIDDEN", {
                code: "INVITE_REQUIRED",
                message: "You need an invite to create an account.",
              });
            const find = (lookup: ReturnType<typeof invites.byEmail>) =>
              run(
                lookup.pipe(
                  Effect.catchTag("InviteNotFound", () => Effect.succeed(null)),
                ),
              );

            // The secret link was sent to this address, so holding it proves the email.
            const token = ctx?.headers?.get(INVITE_HEADER);
            if (ctx?.path === "/sign-up/email") {
              const invite = token
                ? await find(invites.byToken(token))
                : null;
              if (invite?.email !== user.email.toLowerCase()) throw refuse();
              return { data: { ...user, emailVerified: true } };
            }

            // Otherwise the provider, such as Google, must vouch for the email.
            if (!user.emailVerified) throw refuse();
            if (isAdmin(user, config.adminEmail)) return;
            if (!(await find(invites.byEmail(user.email)))) throw refuse();
          },
          after: async (user) => {
            await run(invites.accept(user.email));
          },
        },
      },
    },
  });
});

export type Auth = Effect.Success<ReturnType<typeof createAuth>>;
