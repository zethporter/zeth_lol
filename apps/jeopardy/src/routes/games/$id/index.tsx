import { createFileRoute, redirect } from "@tanstack/react-router";
import { GameStatus } from "../../../components/game-status";
import { HostGame } from "../../../components/host-game";
import { getAccount } from "../../../functions";
import { useGame } from "../../../lib/game-connection";

/** The host's management screen. */
export const Route = createFileRoute("/games/$id/")({
  beforeLoad: async ({ location }) => {
    const account = await getAccount({ data: location.pathname });
    if (!account.name) throw redirect({ href: account.url });
  },
  component: ManageGame,
});

function ManageGame() {
  const { id } = Route.useParams();
  const { status, view, refused, send } = useGame(id, "host");
  if (!view || status === "not-found") return <GameStatus status={status} />;
  return (
    <HostGame
      id={id}
      view={view}
      refused={refused}
      reconnecting={status === "reconnecting"}
      send={send}
    />
  );
}
