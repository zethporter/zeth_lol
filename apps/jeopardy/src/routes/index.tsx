import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@zeth/ui/components/button";
import { getAccount } from "../functions";

const homeUrl = import.meta.env.DEV
  ? "http://localhost:3000"
  : "https://zeth.lol";

export const Route = createFileRoute("/")({
  loader: () => getAccount({ data: "/" }),
  component: Home,
});

function Home() {
  const account = Route.useLoaderData();
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col items-start justify-center gap-6 px-6 py-16">
      <h1 className="text-6xl font-extrabold tracking-tighter sm:text-8xl">
        Jeopardy
      </h1>
      <p className="max-w-prose text-lg text-muted-foreground">
        {account.name && `Hi, ${account.name}. `}
        Build a board, then host the game from one screen and show it on
        another.
      </p>
      <div className="flex flex-wrap gap-3">
        {account.name ? (
          <>
            <Link to="/boards" className={buttonVariants()}>
              Your boards
            </Link>
            <a
              href={account.url}
              className={buttonVariants({ variant: "outline" })}
            >
              Your account
            </a>
          </>
        ) : (
          <a href={account.url} className={buttonVariants()}>
            Sign in
          </a>
        )}
        <Button
          variant="outline"
          nativeButton={false}
          render={<a href={homeUrl}>Back to zeth.lol</a>}
        />
      </div>
    </main>
  );
}
