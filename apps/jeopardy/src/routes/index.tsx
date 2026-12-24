import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@zeth/ui/components/button";
import { getAccount } from "../functions";

const homeUrl = import.meta.env.DEV
  ? "http://localhost:3000"
  : "https://zeth.lol";

export const Route = createFileRoute("/")({
  loader: () => getAccount(),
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
        The new version is being built. Boards and games will live here.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button
          nativeButton={false}
          render={
            <a href={account.url}>{account.name ? "Your account" : "Sign in"}</a>
          }
        />
        <Button
          variant="outline"
          nativeButton={false}
          render={<a href={homeUrl}>Back to zeth.lol</a>}
        />
      </div>
    </main>
  );
}
