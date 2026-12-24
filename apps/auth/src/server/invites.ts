import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { Database, type DatabaseError } from "./db/database";
import { invite, user } from "./db/schema";

const INVITE_DAYS = 7;

export type Invite = typeof invite.$inferSelect;

export class InviteNotFound extends Schema.TaggedError<InviteNotFound>()(
  "InviteNotFound",
  {},
) {}

export class AlreadyAMember extends Schema.TaggedError<AlreadyAMember>()(
  "AlreadyAMember",
  {},
) {}

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Only the hash is stored, so a leaked database doesn't leak usable invite links. */
const hashToken = (token: string) =>
  Effect.promise(async () =>
    toHex(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
      ),
    ),
  );

export class Invites extends Context.Service<
  Invites,
  {
    /** Creates an invite and returns its secret token. Replaces any open invite for the email. */
    create(
      email: string,
      invitedBy: string,
    ): Effect.Effect<string, DatabaseError | AlreadyAMember>;
    list(): Effect.Effect<Invite[], DatabaseError>;
    revoke(id: string): Effect.Effect<void, DatabaseError>;
    byToken(
      token: string,
    ): Effect.Effect<Invite, DatabaseError | InviteNotFound>;
    byEmail(
      email: string,
    ): Effect.Effect<Invite, DatabaseError | InviteNotFound>;
    accept(email: string): Effect.Effect<void, DatabaseError>;
  }
>()("auth/Invites") {
  static readonly layer = Layer.effect(
    Invites,
    Effect.gen(function* () {
      const database = yield* Database;

      const open = () =>
        and(isNull(invite.acceptedAt), gt(invite.expiresAt, new Date()));

      const firstOrFail = (rows: Invite[]) =>
        rows[0] ? Effect.succeed(rows[0]) : Effect.fail(new InviteNotFound({}));

      return Invites.of({
        create: Effect.fn("Invites.create")(function* (address, invitedBy) {
          const email = normalizeEmail(address);
          const members = yield* database.run((db) =>
            db
              .select({ id: user.id })
              .from(user)
              .where(eq(user.email, email)),
          );
          if (members.length > 0) return yield* new AlreadyAMember({});

          const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
          const values = {
            tokenHash: yield* hashToken(token),
            invitedBy,
            createdAt: new Date(),
            expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
            acceptedAt: null,
          };
          yield* database.run((db) =>
            db
              .insert(invite)
              .values({
                id: crypto.randomUUID(),
                email,
                ...values,
              })
              .onConflictDoUpdate({ target: invite.email, set: values }),
          );
          return token;
        }),
        list: () =>
          database.run((db) =>
            db.select().from(invite).orderBy(desc(invite.createdAt)),
          ),
        revoke: (id) =>
          database
            .run((db) =>
              db
                .delete(invite)
                .where(and(eq(invite.id, id), isNull(invite.acceptedAt))),
            )
            .pipe(Effect.asVoid),
        byToken: Effect.fn("Invites.byToken")(function* (token) {
          const tokenHash = yield* hashToken(token);
          const rows = yield* database.run((db) =>
            db
              .select()
              .from(invite)
              .where(and(eq(invite.tokenHash, tokenHash), open())),
          );
          return yield* firstOrFail(rows);
        }),
        byEmail: Effect.fn("Invites.byEmail")(function* (email) {
          const rows = yield* database.run((db) =>
            db
              .select()
              .from(invite)
              .where(and(eq(invite.email, normalizeEmail(email)), open())),
          );
          return yield* firstOrFail(rows);
        }),
        accept: (email) =>
          database
            .run((db) =>
              db
                .update(invite)
                .set({ acceptedAt: new Date() })
                .where(eq(invite.email, normalizeEmail(email))),
            )
            .pipe(Effect.asVoid),
      });
    }),
  );
}
