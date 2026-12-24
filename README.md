# zeth.lol

A Bun workspaces monorepo for zeth.lol and its apps.

| Path            | What it is                                      | Address                       |
| --------------- | ----------------------------------------------- | ----------------------------- |
| `apps/landing`  | Landing page that links to each app             | zeth.lol                      |
| `apps/jeopardy` | The new Jeopardy app                            | jeopardy.zeth.lol             |
| `packages/ui`   | Shared theme and shadcn-style Base UI components |                               |
| `legacy`        | The original Next.js app, kept until the rewrite replaces it | zeth.lol (Vercel) |

## Develop

Needs Bun and Node 22.12 or newer.

```sh
bun install
bun run dev        # landing on :3000, jeopardy on :3001
bun run build
bun run typecheck  # run dev or build once first, to generate the route types
bun run lint
```

`legacy` is not a workspace. It keeps its own lockfile, so run its commands from inside that folder.

## Deploy

Each app is its own Cloudflare Worker, configured in its `cloudflare.config.ts`.

```sh
cd apps/landing    # or apps/jeopardy
bunx cf auth login
bun run deploy
```

The Workers have no custom domain yet, so deploying doesn't touch the live site.
To attach one, add `domains: ["zeth.lol"]` (or `jeopardy.zeth.lol`) to `worker` in
that app's config once the domain is on Cloudflare.

## Shared UI

The theme lives in `packages/ui/src/styles.css` and uses shadcn's token names.
Run `bunx shadcn add <component>` from `packages/ui`, then import it as
`@zeth/ui/components/<component>`.
