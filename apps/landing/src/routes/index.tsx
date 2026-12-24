import { createFileRoute } from "@tanstack/react-router";
import { Card, CardDescription, CardTitle } from "@zeth/ui/components/card";
import { apps } from "../apps";

export const Route = createFileRoute("/")({ component: Landing });

function Landing() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col justify-center gap-12 px-6 py-16">
      <h1 className="text-7xl font-extrabold tracking-tighter sm:text-9xl">
        zeth
        <span className="bg-linear-to-r from-primary to-ring bg-clip-text pr-2 text-transparent">
          .lol
        </span>
      </h1>
      <ul className="grid gap-4 sm:grid-cols-2">
        {apps.map((app) => (
          <li key={app.name}>
            <a
              href={app.url}
              className="block h-full rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
            >
              <Card className="h-full transition-colors hover:border-ring">
                <CardTitle>{app.name}</CardTitle>
                <CardDescription>{app.description}</CardDescription>
              </Card>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
