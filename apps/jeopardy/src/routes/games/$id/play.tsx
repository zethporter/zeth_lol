import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@zeth/ui/components/button";
import { cn } from "@zeth/ui/lib/utils";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { GameStatus, Reconnecting } from "../../../components/game-status";
import {
  buzzedTeam,
  buzzersOpenedAt,
  type ScreenView,
  type Team,
} from "../../../lib/game";
import { useGame } from "../../../lib/game-connection";

/** For players' phones. Anyone with the link can pick a team and buzz in. */
export const Route = createFileRoute("/games/$id/play")({
  component: Play,
});

/** Remembers the team on this phone, so a reload doesn't ask again. */
function useMyTeam(gameId: string) {
  const key = `team:${gameId}`;
  const [teamId, setTeamId] = useState<string | null>(null);
  useEffect(() => setTeamId(localStorage.getItem(key)), [key]);
  return [
    teamId,
    (next: string | null) => {
      setTeamId(next);
      if (next) localStorage.setItem(key, next);
      else localStorage.removeItem(key);
    },
  ] as const;
}

/** Keeps the phone from locking between clues, where the browser allows it. */
function useScreenAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let left = false;
    const keepAwake = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock?.request("screen");
        if (left) lock?.release();
      } catch {
        // Refused, such as in low power mode. The game works without it.
      }
    };
    keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      left = true;
      document.removeEventListener("visibilitychange", keepAwake);
      lock?.release();
    };
  }, []);
}

function Play() {
  const { id } = Route.useParams();
  const { status, view, send } = useGame(id, "player");
  const [teamId, setTeamId] = useMyTeam(id);
  useScreenAwake();
  if (!view || status === "not-found") return <GameStatus status={status} />;
  const team = view.teams.find((team) => team.id === teamId);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-6 p-4">
      {status === "reconnecting" && <Reconnecting />}
      {team ? (
        <>
          <header className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl font-extrabold">{team.name}</h1>
              <p className="text-muted-foreground tabular-nums">
                {team.score} points
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setTeamId(null)}>
              Change team
            </Button>
          </header>
          <Buzzer
            view={view}
            team={team}
            live={status === "live"}
            onBuzz={(openedAt, reaction) =>
              send({ _tag: "Buzz", teamId: team.id, openedAt, reaction })
            }
          />
        </>
      ) : (
        <>
          <h1 className="pt-6 text-3xl font-extrabold tracking-tight text-balance">
            Pick your team for {view.title}
          </h1>
          {view.teams.length === 0 && (
            <p className="text-muted-foreground">
              There are no teams yet. They show up here when the host adds them.
            </p>
          )}
          <ul className="flex flex-col gap-3">
            {view.teams.map(({ id, name }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setTeamId(id)}
                  className="w-full truncate rounded-lg border border-border bg-card px-5 py-4 text-left text-xl font-bold outline-none hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

function buzzerState({ open, teams }: ScreenView, team: Team) {
  if (!open) return { label: "Waiting for a clue" };
  const result = open.results[team.id];
  if (result === "right") return { label: "You got it!" };
  if (result === "wrong") return { label: "Not this time" };
  if (buzzersOpenedAt(open.buzzers) !== null) {
    return { label: "Buzz!", ready: true };
  }
  const teamId = buzzedTeam(open.buzzers);
  if (teamId !== null) {
    if (teamId === team.id) return { label: "You're first!", mine: true };
    const other = teams.find(({ id }) => id === teamId);
    return { label: `${other?.name ?? "Another team"} buzzed first` };
  }
  if (open.dailyDouble) return { label: "Daily Double" };
  if (open.answer !== null) return { label: "Too late" };
  return { label: "Get ready" };
}

/** Space and enter buzz from anywhere on the page, unless another control has the focus. */
function useBuzzKeys(onBuzz: () => void) {
  const buzzer = useRef<HTMLButtonElement>(null);
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== " " && event.key !== "Enter") return;
    const control =
      event.target instanceof Element && event.target.closest("button, a");
    if (control && control !== buzzer.current) return;
    // Stops space from scrolling, and the key from clicking the buzzer as well.
    event.preventDefault();
    // Holding the key down doesn't count, so nobody can buzz before they're allowed to.
    if (!event.repeat) onBuzz();
  });
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  return buzzer;
}

function Buzzer({
  view,
  team,
  live,
  onBuzz,
}: {
  view: ScreenView;
  team: Team;
  live: boolean;
  onBuzz: (openedAt: number, reaction: number) => void;
}) {
  const { label, ready = false, mine = false } = buzzerState(view, team);
  const { open } = view;
  const openedAt = open ? buzzersOpenedAt(open.buzzers) : null;
  // The time on this device's own clock when it showed the open buzzers.
  const shownAt = useRef(0);
  useEffect(() => {
    if (openedAt !== null) shownAt.current = performance.now();
  }, [openedAt]);
  // The opening this device has buzzed for, while the game works out who was first.
  const [sentFor, setSentFor] = useState<number | null>(null);
  useEffect(() => {
    // A buzz can get lost with the connection, so allow another one.
    if (!live) setSentFor(null);
  }, [live]);
  const sent = ready && sentFor === openedAt;
  const canBuzz = ready && live && !sent;
  const buzz = () => {
    if (!canBuzz || openedAt === null) return;
    onBuzz(openedAt, performance.now() - shownAt.current);
    setSentFor(openedAt);
  };
  const buzzer = useBuzzKeys(buzz);
  return (
    <>
      <button
        ref={buzzer}
        type="button"
        // Not `disabled`, which can swallow the keys while the button has the focus.
        aria-disabled={!canBuzz}
        // Pressing is quicker than a full tap. A click still covers screen readers.
        onPointerDown={buzz}
        onClick={buzz}
        className={cn(
          "grid min-h-72 flex-1 touch-manipulation place-items-center rounded-xl border-4 p-6 text-center text-4xl font-extrabold wrap-anywhere outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/60",
          canBuzz
            ? "border-primary bg-primary text-6xl text-primary-foreground active:scale-98"
            : mine
              ? "border-ring bg-ring text-background"
              : "border-border bg-card text-muted-foreground",
        )}
      >
        <span aria-live="polite">{sent ? "Buzzed!" : label}</span>
      </button>
      <p className="hidden text-center text-sm text-muted-foreground pointer-fine:block">
        Press space or enter to buzz
      </p>
      <div className="min-h-24 pb-4 text-center">
        {open && (
          <>
            <p className="text-sm font-semibold text-muted-foreground">
              {open.category}
              {open.question !== null && ` for ${open.points}`}
            </p>
            <p className="font-semibold whitespace-pre-line wrap-anywhere">
              {open.question}
            </p>
            {open.answer !== null && (
              <p className="font-semibold whitespace-pre-line text-ring wrap-anywhere">
                {open.answer}
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
