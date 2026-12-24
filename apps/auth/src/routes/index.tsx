import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { Button, buttonVariants } from "@zeth/ui/components/button";
import { Page } from "../components/page";
import { getUser } from "../functions";
import { authClient } from "../lib/auth-client";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const user = await getUser();
    if (!user) throw redirect({ to: "/login" });
    return { user };
  },
  component: Account,
});

function Account() {
  const { user } = Route.useRouteContext();
  return (
    <Page title={`Hi, ${user.name}`}>
      <p className="text-muted-foreground">
        You're signed in as {user.username ?? user.email}. This account works on
        every zeth.lol app.
      </p>
      <div className="flex gap-3">
        {user.admin && (
          <Link to="/invites" className={buttonVariants()}>
            Manage invites
          </Link>
        )}
        <Button
          variant="outline"
          onClick={async () => {
            await authClient.signOut();
            window.location.assign("/login");
          }}
        >
          Sign out
        </Button>
      </div>
    </Page>
  );
}
