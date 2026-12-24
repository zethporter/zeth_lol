# zeth.lol

A Bun workspaces monorepo for zeth.lol and its apps.

| Path                 | What it is                                       | Address           |
| -------------------- | ------------------------------------------------ | ----------------- |
| `apps/landing`       | Landing page that links to each app              | zeth.lol          |
| `apps/jeopardy`      | The new Jeopardy app                             | jeopardy.zeth.lol |
| `apps/auth`          | Login and invites, shared by every app           | auth.zeth.lol     |
| `packages/auth`      | How an app finds out who is signed in            |                   |
| `packages/local-dev` | Local databases and setup for `bun run dev`      |                   |
| `packages/ui`        | Shared theme and shadcn-style Base UI components |                   |

## Run it on your computer

Needs [Bun](https://bun.sh) and Node 22.12 or newer. No accounts are needed.

```sh
bun install
bun run dev
```

| App          | Address               |
| ------------ | --------------------- |
| Landing page | http://localhost:3000 |
| Jeopardy     | http://localhost:3001 |
| Login        | http://localhost:3002 |

Sign in with username `dev` and password `devpassword`. That account is an admin,
so it can also try out invites. Emails are printed in the terminal instead of sent.

The first run creates two databases in `.local` and each app's settings in
`.dev.vars`. Git ignores both. Delete `.local` to start over with empty databases.

Google login needs a Google OAuth client. To try it locally, put its ID and secret
in `apps/auth/.dev.vars` and restart.

To try a game, start one from a board on your boards page, then open its game
screen in a second window.

To buzz in from real phones on the same Wi-Fi, run `bun run dev --phones` instead,
then scan the join code on the game screen. This opens the Jeopardy app to everyone
on your network while it runs, so use it on a network you trust.

### Other commands

```sh
bun run build
bun run typecheck  # run dev or build once first, to generate the route types
bun run lint
bun run test
```

After changing an app's `src/server/db/schema.ts`, run `bun run db:generate` in
that app and commit the new migration. `bun run dev` applies it to your local database.

## Accounts

Accounts are invite only. The person whose email is `ADMIN_EMAIL` signs in with
Google first, without an invite, then invites others from auth.zeth.lol/invites.
Without a Resend key, the invite page still shows a link to share by hand.

To use the login in another app, see `apps/jeopardy/src/functions.ts`.

## Deploy

Each app is its own Cloudflare Worker, configured in its `cloudflare.config.ts`.
The first deploy attaches its address, so `zeth.lol` must be active on the
Cloudflare account, with no other DNS record for `zeth.lol`, `auth` or `jeopardy`.

Sign in once with `cd apps/landing && bunx cf auth login`.

### First deploy

The landing page needs no settings:

```sh
cd apps/landing
bun run deploy
```

The auth and Jeopardy apps each need their own Turso database. Deploy auth first,
because Jeopardy asks it who is signed in. In `apps/auth`, then in `apps/jeopardy`:

```sh
cp .dev.vars.example .env.production   # then fill it in, keeping every line. Git ignores it.
bun --env-file=.env.production run db:migrate
bun run deploy --secrets-file .env.production
```

### Later deploys

Merging to `main` deploys every app, through `.github/workflows/deploy.yml`. It runs
the checks, then new database migrations, then the deploys. A change to only
Markdown files deploys nothing. To deploy by hand, run the workflow from the
repository's Actions tab.

The old code keeps running for a moment after a migration, so add columns and tables
in one merge and remove what they replace in a later one.

The workflow needs these repository secrets:

| Secret                                                     | What it is                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| `CLOUDFLARE_API_TOKEN`                                     | A Cloudflare token from the Edit Cloudflare Workers template |
| `CLOUDFLARE_ACCOUNT_ID`                                    | The Cloudflare account's ID                                  |
| `AUTH_TURSO_DATABASE_URL`, `AUTH_TURSO_AUTH_TOKEN`         | The auth app's database                                      |
| `JEOPARDY_TURSO_DATABASE_URL`, `JEOPARDY_TURSO_AUTH_TOKEN` | The Jeopardy app's database                                  |

Every other setting lives on the Workers. To add or change one, deploy that app from
your computer with `bun run deploy --secrets-file .env.production`.

Checking a password takes more CPU time than the 10 ms Workers Free allows, so
password logins are likely to fail there. The auth app needs Workers Paid for them,
and one more deploy after upgrading. Google login works on Workers Free.

## How a live game works

Each game runs in its own Durable Object (`apps/jeopardy/src/server/game-object.ts`).
The host's page and every game screen stay connected to it over WebSockets. The
rules are plain functions in `apps/jeopardy/src/lib/game.ts`. Game screens are sent
only what they show, so answers and the Daily Double can't be read from them early.

Phones join at `/games/<id>/play` without an account and get the same view as game
screens. Buzzing is all they can do. On a computer, space and enter buzz too. The
host opens the buzzers after reading a question, and the player who pressed
soonest wins. Each device times its own player from when it showed the open
buzzers, so the game waits 0.3 seconds for slower connections before it picks. A
device can't claim back more delay than that.

## Shared UI

The theme lives in `packages/ui/src/styles.css` and uses shadcn's token names.
Run `bunx shadcn add <component>` from `packages/ui`, then import it as
`@zeth/ui/components/<component>`.
