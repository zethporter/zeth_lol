import { beforeEach, describe, expect, test } from "bun:test";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { Effect, Layer } from "effect";
import { type Auth, createAuth, INVITE_HEADER } from "../src/server/auth";
import { Database, type Db } from "../src/server/db/database";
import * as schema from "../src/server/db/schema";
import { Invites } from "../src/server/invites";
import { type Mail, Mailer } from "../src/server/mailer";

const ADMIN = "admin@example.com";
const PASSWORD = "correct horse battery";

let db: Db;
let auth: Auth;
let sent: Mail[];
let run: <A, E>(effect: Effect.Effect<A, E, Invites | Mailer>) => Promise<A>;

beforeEach(async () => {
  db = drizzle(createClient({ url: ":memory:" }), { schema });
  await migrate(db, { migrationsFolder: `${import.meta.dir}/../drizzle` });
  sent = [];
  const mailer = Layer.succeed(
    Mailer,
    Mailer.of({
      send: (mail) => Effect.sync(() => sent.push(mail)).pipe(Effect.as(true)),
    }),
  );
  const services = Layer.merge(
    Invites.layer.pipe(Layer.provide(Database.layer(db))),
    mailer,
  );
  run = (effect) => Effect.runPromise(effect.pipe(Effect.provide(services)));
  auth = await run(
    createAuth(
      {
        baseURL: "http://localhost:3002",
        secret: "a-test-secret-that-is-long-enough-1234",
        cookieDomain: "",
        adminEmail: ADMIN,
        google: { clientId: "id", clientSecret: "secret" },
      },
      db,
    ),
  );
  await db.insert(schema.user).values({
    id: "admin",
    name: "Admin",
    email: ADMIN,
    emailVerified: true,
    updatedAt: new Date(),
  });
});

const post = (path: string, body: object, headers: HeadersInit = {}) =>
  auth.handler(
    new Request(`http://localhost:3002/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3002",
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );

const signUp = (email: string, username: string, token?: string) =>
  post(
    "/sign-up/email",
    { email, username, name: username, password: PASSWORD },
    token ? { [INVITE_HEADER]: token } : {},
  );

const invite = (email: string) =>
  run(
    Effect.gen(function* () {
      return yield* (yield* Invites).create(email, "admin");
    }),
  );

const userByEmail = async (email: string) =>
  (await db.select().from(schema.user).where(eq(schema.user.email, email)))[0];

/** Creates a user the way a Google callback does, without a real provider. */
const googleUser = async (email: string, emailVerified: boolean) =>
  (await auth.$context).internalAdapter.createUser(
    { email, name: "G", emailVerified },
    { method: "oauth" } as never,
  );

describe("password sign-up", () => {
  test("is refused without an invite", async () => {
    const response = await signUp("a@example.com", "alice");
    expect(response.status).toBe(403);
    expect(await userByEmail("a@example.com")).toBeUndefined();
  });

  test("is refused when only the email was invited, without the link", async () => {
    await invite("a@example.com");
    expect((await signUp("a@example.com", "alice")).status).toBe(403);
    expect((await signUp("a@example.com", "alice", "wrong")).status).toBe(403);
  });

  test("is refused for a different email than the invited one", async () => {
    const token = await invite("a@example.com");
    expect((await signUp("b@example.com", "bob", token)).status).toBe(403);
  });

  test("works with the link, verifies the email and uses up the invite", async () => {
    const token = await invite("A@Example.com");
    expect((await signUp("a@example.com", "alice", token)).status).toBe(200);
    expect((await userByEmail("a@example.com"))?.emailVerified).toBe(true);
    const [row] = await db.select().from(schema.invite);
    expect(row?.acceptedAt).toBeInstanceOf(Date);
    expect(row?.tokenHash).not.toBe(token);

    const login = await post("/sign-in/username", {
      username: "Alice",
      password: PASSWORD,
    });
    expect(login.status).toBe(200);
    expect(login.headers.get("set-cookie")).toContain("session_token");
  });

  test("is refused once the invite has expired", async () => {
    const token = await invite("a@example.com");
    await db.update(schema.invite).set({ expiresAt: new Date(0) });
    expect((await signUp("a@example.com", "alice", token)).status).toBe(403);
  });
});

describe("Google sign-up", () => {
  test("needs an invite for that email", async () => {
    await expect(googleUser("a@example.com", true)).rejects.toThrow();
    await invite("a@example.com");
    await googleUser("a@example.com", true);
    expect(await userByEmail("a@example.com")).toBeDefined();
  });

  test("needs Google to have verified the email", async () => {
    await invite("a@example.com");
    await expect(googleUser("a@example.com", false)).rejects.toThrow();
  });

  test("lets the admin in without an invite", async () => {
    await db.delete(schema.user);
    await googleUser(ADMIN, true);
    expect(await userByEmail(ADMIN)).toBeDefined();
  });
});

test("an existing member can't be invited again", async () => {
  await expect(invite(ADMIN)).rejects.toThrow();
});

test("password reset sends mail to the member", async () => {
  const token = await invite("a@example.com");
  await signUp("a@example.com", "alice", token);
  await post("/request-password-reset", {
    email: "a@example.com",
    redirectTo: "/reset-password",
  });
  expect(sent.map((mail) => mail.to)).toEqual(["a@example.com"]);
});

test("the live setup shares the cookie across subdomains and limits tries", async () => {
  const live = await run(
    createAuth(
      {
        baseURL: "https://auth.zeth.lol",
        secret: "a-test-secret-that-is-long-enough-1234",
        cookieDomain: "zeth.lol",
        adminEmail: ADMIN,
        google: { clientId: "id", clientSecret: "secret" },
      },
      db,
    ),
  );
  const token = await invite("a@example.com");
  await signUp("a@example.com", "alice", token);
  const signIn = (password: string) =>
    live.handler(
      new Request("https://auth.zeth.lol/api/auth/sign-in/username", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://jeopardy.zeth.lol",
          "cf-connecting-ip": "203.0.113.7",
        },
        body: JSON.stringify({ username: "alice", password }),
      }),
    );

  const cookie = (await signIn(PASSWORD)).headers.get("set-cookie");
  expect(cookie).toContain("Domain=zeth.lol");
  expect(cookie).toContain("Secure");
  expect(cookie).toContain("HttpOnly");

  const tries = [];
  for (let i = 0; i < 5; i++) tries.push((await signIn("wrong")).status);
  expect(tries).toContain(429);
});
