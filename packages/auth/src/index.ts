import { Effect, Schema } from "effect";

/** What any zeth.lol app knows about the person who is signed in. */
export const User = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  email: Schema.String,
});
export type User = typeof User.Type;

const SessionResponse = Schema.NullOr(Schema.Struct({ user: User }));

export class AuthUnavailable extends Schema.TaggedError<AuthUnavailable>()(
  "AuthUnavailable",
  { cause: Schema.Defect() },
) {}

/** Asks the auth app who the request's login cookie belongs to. */
export const getUser = Effect.fn("auth.getUser")(function* (
  authUrl: string,
  headers: Headers,
) {
  const cookie = headers.get("cookie");
  if (!cookie) return null;
  const body = yield* Effect.tryPromise({
    try: async () => {
      const response = await fetch(new URL("/api/auth/get-session", authUrl), {
        headers: { cookie },
      });
      if (!response.ok) throw new Error(`Auth answered ${response.status}`);
      return (await response.json()) as unknown;
    },
    catch: (cause) => new AuthUnavailable({ cause }),
  });
  const session = yield* Schema.decodeUnknownEffect(SessionResponse)(body).pipe(
    Effect.mapError((cause) => new AuthUnavailable({ cause })),
  );
  return session?.user ?? null;
});

/** The login page, which sends people back to `returnTo` afterwards. */
export function loginUrl(authUrl: string, returnTo: string) {
  const url = new URL("/login", authUrl);
  url.searchParams.set("redirect", returnTo);
  return url.href;
}
