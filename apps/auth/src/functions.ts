import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { Effect, Schema } from "effect";
import { safeRedirect } from "./lib/redirect";
import { isAdmin } from "./server/auth";
import { Invites } from "./server/invites";
import { Mailer } from "./server/mailer";
import {
  adminEmail,
  baseURL,
  cookieDomain,
  getAuth,
  run,
} from "./server/runtime";

async function currentUser() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: getRequestHeaders() });
  if (!session) return null;
  const { id, name, email, username } = session.user;
  return {
    id,
    name,
    email,
    username: username ?? null,
    admin: isAdmin(session.user, adminEmail),
  };
}

async function requireAdmin() {
  const user = await currentUser();
  if (!user?.admin) throw new Error("Only the admin can manage invites.");
  return user;
}

export const getUser = createServerFn({ method: "GET" }).handler(currentUser);

export const resolveRedirect = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.UndefinedOr(Schema.String)))
  .handler(async ({ data }) => safeRedirect(data, { baseURL, cookieDomain }));

export const getInvite = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(Schema.String))
  .handler(({ data: token }) =>
    run(
      Effect.gen(function* () {
        const invite = yield* (yield* Invites).byToken(token);
        return { email: invite.email };
      }).pipe(Effect.catchTag("InviteNotFound", () => Effect.succeed(null))),
    ),
  );

export const listInvites = createServerFn({ method: "GET" }).handler(
  async () => {
    await requireAdmin();
    const invites = await run(
      Effect.gen(function* () {
        return yield* (yield* Invites).list();
      }),
    );
    return invites.map(({ id, email, expiresAt, acceptedAt }) => ({
      id,
      email,
      status: acceptedAt
        ? ("joined" as const)
        : expiresAt < new Date()
          ? ("expired" as const)
          : ("waiting" as const),
    }));
  },
);

const Email = Schema.String.check(
  Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
);

export const createInvite = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.Struct({ email: Email })))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    return run(
      Effect.gen(function* () {
        const token = yield* (yield* Invites).create(data.email, admin.id);
        const link = new URL(`/invite/${token}`, baseURL).href;
        // The admin can always share the link by hand, so a mail failure isn't fatal.
        const emailed = yield* (yield* Mailer)
          .send({
            to: data.email,
            subject: `${admin.name} invited you to zeth.lol`,
            text: `${admin.name} invited you to create an account on zeth.lol.\n\nAccept here within 7 days:\n${link}`,
          })
          .pipe(
            Effect.catchTag("MailError", (error) =>
              Effect.logError(error).pipe(Effect.as(false)),
            ),
          );
        return { ok: true as const, link, emailed };
      }).pipe(
        Effect.catchTag("AlreadyAMember", () =>
          Effect.succeed({ ok: false as const }),
        ),
      ),
    );
  });

export const revokeInvite = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(Schema.String))
  .handler(async ({ data: id }) => {
    await requireAdmin();
    await run(
      Effect.gen(function* () {
        yield* (yield* Invites).revoke(id);
      }),
    );
  });
