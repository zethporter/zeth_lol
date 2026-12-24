import { createFileRoute } from "@tanstack/react-router";
import { BoardGrid } from "../../../components/board-grid";
import { GameStatus, Reconnecting } from "../../../components/game-status";
import type { ScreenView } from "../../../lib/game";
import { useGame } from "../../../lib/game-connection";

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
        <OpenClue open={view.open} />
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
      <Scores teams={view.teams} />
    </main>
  );
}

function textSize(text: string) {
  if (text.length > 400) return "text-[clamp(1rem,2vw,2.5rem)]";
  if (text.length > 150) return "text-[clamp(1.1rem,3vw,3.75rem)]";
  return "text-[clamp(1.5rem,4.5vw,6rem)]";
}

function OpenClue({ open }: { open: NonNullable<ScreenView["open"]> }) {
  const waiting = open.question === null;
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
    </section>
  );
}

function Scores({ teams }: { teams: ScreenView["teams"] }) {
  return (
    <ul
      aria-label="Scores"
      className="flex flex-wrap justify-center gap-2 sm:gap-3"
    >
      {teams.map((team) => (
        <li
          key={team.id}
          className="min-w-0 flex-1 basis-24 rounded-md bg-secondary px-3 py-2 text-center"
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
