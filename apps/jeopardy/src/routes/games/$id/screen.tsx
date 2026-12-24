import { createFileRoute } from "@tanstack/react-router";
import { cn } from "@zeth/ui/lib/utils";
import { QRCodeSVG } from "qrcode.react";
import { BoardGrid } from "../../../components/board-grid";
import { GameStatus, Reconnecting } from "../../../components/game-status";
import {
  type Buzzers,
  buzzedTeam,
  buzzersOpenedAt,
  type ScreenView,
} from "../../../lib/game";
import { useGame } from "../../../lib/game-connection";
import { playerLink } from "../../../lib/player-link";

/** For the TV or projector. It needs no login and has nothing to click. */
export const Route = createFileRoute("/games/$id/screen")({
  component: GameScreen,
});

function GameScreen() {
  const { id } = Route.useParams();
  const { status, view } = useGame(id, "screen");
  if (!view || status === "not-found") return <GameStatus status={status} />;
  return (
    <main className="flex h-dvh flex-col gap-3 p-3 sm:gap-4 sm:p-4">
      <h1 className="sr-only">{view.title}</h1>
      {status === "reconnecting" && <Reconnecting />}
      {view.open ? (
        <OpenClue open={view.open} teams={view.teams} />
      ) : view.showJoin ? (
        <JoinCode url={playerLink(id)} />
      ) : (
        <BoardGrid
          categories={view.categories}
          className="min-h-0 flex-1 text-[clamp(0.55rem,1.5vw,2rem)]"
          renderClue={(c, r) => {
            const clue = view.categories[c]?.clues[r];
            return (
              <span className="grid place-items-center rounded-md bg-card text-[clamp(0.9rem,3.5vw,4.5rem)] font-extrabold text-primary tabular-nums">
                {clue && !clue.used && clue.points}
              </span>
            );
          }}
        />
      )}
      <Scores teams={view.teams} buzzers={view.open?.buzzers} />
    </main>
  );
}

function textSize(text: string) {
  if (text.length > 400) return "text-[clamp(1rem,2vw,2.5rem)]";
  if (text.length > 150) return "text-[clamp(1.1rem,3vw,3.75rem)]";
  return "text-[clamp(1.5rem,4.5vw,6rem)]";
}

function JoinCode({ url }: { url: string }) {
  return (
    <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[4vh] rounded-xl border border-border bg-card p-[3vw] text-center">
      <h2 className="text-[clamp(1.5rem,4.5vw,6rem)] leading-tight font-extrabold tracking-tight">
        Scan to join a team
      </h2>
      <QRCodeSVG
        value={url}
        title="Code to join this game"
        marginSize={4}
        className="h-[50vh] w-auto max-w-full rounded-lg"
      />
    </section>
  );
}

function OpenClue({
  open,
  teams,
}: {
  open: NonNullable<ScreenView["open"]>;
  teams: ScreenView["teams"];
}) {
  const waiting = open.question === null;
  const { buzzers } = open;
  const buzzed = teams.find(({ id }) => id === buzzedTeam(buzzers));
  return (
    <section
      aria-live="polite"
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[4vh] overflow-hidden rounded-xl border border-border bg-card p-[4vw] text-center"
    >
      <p className="text-[clamp(0.9rem,2vw,2.25rem)] font-semibold text-muted-foreground">
        {waiting ? open.category : `${open.category} for ${open.points}`}
        {open.team && `, ${open.team}`}
      </p>
      {waiting ? (
        <p className="bg-linear-to-r from-primary to-ring bg-clip-text pb-2 text-[clamp(2.5rem,10vw,12rem)] leading-none font-extrabold tracking-tight text-transparent">
          Daily Double!
        </p>
      ) : (
        <p
          className={`leading-tight font-bold whitespace-pre-line wrap-anywhere ${textSize(open.question ?? "")}`}
        >
          {open.question}
        </p>
      )}
      {open.answer !== null && (
        <p
          className={`leading-tight font-bold whitespace-pre-line text-ring wrap-anywhere ${textSize(open.answer)}`}
        >
          {open.answer}
        </p>
      )}
      {(buzzed || buzzersOpenedAt(buzzers) !== null) && (
        <p
          className={cn(
            "max-w-full truncate rounded-lg px-[2vw] py-[1vh] text-[clamp(1.1rem,3vw,4rem)] font-extrabold",
            buzzed
              ? "bg-primary text-primary-foreground"
              : "border border-ring text-ring",
          )}
        >
          {buzzed ? buzzed.name : "Buzz in!"}
        </p>
      )}
    </section>
  );
}

function Scores({
  teams,
  buzzers,
}: {
  teams: ScreenView["teams"];
  buzzers: Buzzers | undefined;
}) {
  const buzzed = buzzers ? buzzedTeam(buzzers) : null;
  return (
    <ul
      aria-label="Scores"
      className="flex flex-wrap justify-center gap-2 sm:gap-3"
    >
      {teams.map((team) => (
        <li
          key={team.id}
          className={cn(
            "min-w-0 flex-1 basis-24 rounded-md bg-secondary px-3 py-2 text-center",
            team.id === buzzed && "ring-4 ring-primary",
          )}
        >
          <span className="block truncate text-[clamp(0.8rem,1.4vw,1.75rem)] font-semibold">
            {team.name}
          </span>
          <span
            className={`block text-[clamp(1.2rem,2.6vw,3.25rem)] leading-none font-extrabold tabular-nums ${team.score < 0 ? "text-destructive" : ""}`}
          >
            {team.score}
          </span>
        </li>
      ))}
    </ul>
  );
}
