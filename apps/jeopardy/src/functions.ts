import { env } from "cloudflare:workers";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { getUser, loginUrl } from "@zeth/auth";
import { Effect } from "effect";

/** Who is signed in, and where to go to sign in or manage the account. */
export const getAccount = createServerFn({ method: "GET" }).handler(
  async () => {
    const user = await Effect.runPromise(
      getUser(env.AUTH_URL, getRequestHeaders()).pipe(
        // The game should still open if the auth app is down.
        Effect.catchTag("AuthUnavailable", (error) =>
          Effect.logError(error).pipe(Effect.as(null)),
        ),
      ),
    );
    return user
      ? { name: user.name, url: env.AUTH_URL }
      : { name: null, url: loginUrl(env.AUTH_URL, env.APP_URL) };
  },
);
