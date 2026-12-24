import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getAccount } from "../../functions";

/** Everything under /boards needs a login. */
export const Route = createFileRoute("/boards")({
  beforeLoad: async ({ location }) => {
    const account = await getAccount({ data: location.pathname });
    if (!account.name) throw redirect({ href: account.url });
  },
  component: Outlet,
});
