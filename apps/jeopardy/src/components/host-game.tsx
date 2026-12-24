import { Link } from "@tanstack/react-router";
import { ConfirmDialog } from "@zeth/ui/components/alert-dialog";
import { Button, buttonVariants } from "@zeth/ui/components/button";
import { FormMessage, useAppForm } from "@zeth/ui/components/form";
import { cn } from "@zeth/ui/lib/utils";
import { useState } from "react";
import { isPoints } from "../lib/board";
import {
  buzzedTeam,
  buzzersOpenedAt,
  type HostMessage,
  type HostView,
  isDailyDouble,
  MAX_TEAMS,
  maxWager,
  type OpenClue,
} from "../lib/game";
import { playerLink } from "../lib/player-link";
import { BoardGrid } from "./board-grid";
import { Reconnecting } from "./game-status";
import { TeamEditor } from "./team-editor";

export type Send = (message: HostMessage) => void;

export function HostGame({
  id,
  view: { board, play, canUndo },
  refused,
  reconnecting,
  send,
}: {
  id: string;
  view: HostView;
  refused: string | null;
  reconnecting: boolean;
  send: Send;
}) {
  const [restarting, setRestarting] = useState(false);
  const { categories } = board.content;

  return (
    <main className="mx-auto flex min-h-dvh max-w-7xl flex-col gap-6 px-4 py-6">
      {reconnecting && <Reconnecting />}
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <Link
            to="/boards"
            className="text-sm text-muted-foreground underline"
          >
            Your boards
          </Link>
          <h1 className="truncate text-3xl font-extrabold tracking-tight">
            {board.title}
          </h1>
        </div>
        <Link
          to="/games/$id/screen"
          params={{ id }}
          target="_blank"
          className={buttonVariants()}
        >
          Open game screen
        </Link>
        <CopyButton
          label="Copy screen link"
          text={() => new URL(`/games/${id}/screen`, window.location.href).href}
        />
        <CopyButton label="Copy player link" text={() => playerLink(id)} />
        <Button
          variant="outline"
          aria-pressed={play.showJoin}
          disabled={play.open !== null}
          onClick={() => send({ _tag: "ShowJoin", show: !play.showJoin })}
        >
          {play.showJoin ? "Hide join code" : "Show join code"}
        </Button>
        <Button
          variant="outline"
          disabled={!canUndo}
          onClick={() => send({ _tag: "Undo" })}
        >
          Undo
        </Button>
        <Button variant="outline" onClick={() => setRestarting(true)}>
          Restart
        </Button>
      </header>
      {refused && <FormMessage>{refused}</FormMessage>}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        {play.open ? (
          <ClueControls
            key={`${play.open.category}.${play.open.row}`}
            view={{ board, play, canUndo }}
            open={play.open}
            send={send}
          />
        ) : (
          <BoardGrid
            categories={categories}
            className="text-xs sm:text-sm"
            renderClue={(category, row) => {
              const clue = categories[category]?.clues[row];
              const used = play.used[category]?.[row] ?? true;
              const cell = { category, row };
              return (
                <button
                  type="button"
                  disabled={used}
                  aria-label={`${categories[category]?.name || `Category ${category + 1}`} for ${clue?.points}`}
                  title={used ? undefined : clue?.question}
                  onClick={() => send({ _tag: "OpenClue", cell })}
                  className={cn(
                    "min-h-14 rounded-md border border-border bg-card font-bold tabular-nums outline-none hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/60",
                    "disabled:border-transparent disabled:bg-card/40 disabled:text-muted-foreground/40",
                  )}
                >
                  <span className="block text-base sm:text-xl">
                    {clue?.points}
                  </span>
                  {!used && isDailyDouble(play, cell) && (
                    <span className="block text-xs text-primary">
                      Daily Double
                    </span>
                  )}
                </button>
              );
            }}
          />
        )}
        <TeamEditor
          teams={play.teams}
          canAdd={play.teams.length < MAX_TEAMS}
          send={send}
        />
      </div>

      <ConfirmDialog
        open={restarting}
        onOpenChange={setRestarting}
        title="Restart this game?"
        description="Every clue comes back, scores go to 0 and the Daily Double moves. Teams stay."
        confirmLabel="Restart game"
        onConfirm={() => {
          send({ _tag: "Restart" });
          setRestarting(false);
        }}
      />
    </main>
  );
}

function CopyButton({ label, text }: { label: string; text: () => string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(text());
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Copied" : label}
    </Button>
  );
}

function ClueControls({
  view: { board, play },
  open,
  send,
}: {
  view: HostView;
  open: OpenClue;
  send: Send;
}) {
  const category = board.content.categories[open.category];
  const clue = category?.clues[open.row];
  if (!category || !clue) return null;
  const answered = Object.values(open.results).includes("right");
  const buzzed = buzzedTeam(open.buzzers);
  const waiting = buzzersOpenedAt(open.buzzers) !== null;
  const canBuzz =
    open.phase === "question" &&
    !open.wager &&
    play.teams.some((team) => !open.results[team.id]);
  const players = open.wager
    ? play.teams.filter((team) => team.id === open.wager?.teamId)
    : play.teams;

  return (
    <section
      aria-label="Open clue"
      className="flex flex-col gap-6 rounded-lg border border-border bg-card p-6"
    >
      <p className="font-semibold text-muted-foreground">
        {category.name} for {open.wager?.amount ?? clue.points}
        {isDailyDouble(play, open) && ", Daily Double"}
      </p>
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold text-muted-foreground">
          Question
          {open.phase === "wager" && " (hidden until the bet is in)"}
        </h2>
        <p className="text-2xl font-bold whitespace-pre-line wrap-anywhere">
          {clue.question}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold text-muted-foreground">
          Answer
          {open.phase !== "answer" && " (only you can see this)"}
        </h2>
        <p className="text-2xl font-bold whitespace-pre-line text-ring wrap-anywhere">
          {clue.answer}
        </p>
      </div>

      {open.phase === "wager" ? (
        <WagerForm board={board} play={play} send={send} />
      ) : (
        <ul className="flex flex-col divide-y divide-border border-y border-border">
          {players.map((team) => {
            const result = open.results[team.id];
            return (
              <li
                key={team.id}
                className={cn(
                  "flex items-center gap-2 py-3",
                  team.id === buzzed && "-mx-3 rounded-md bg-accent px-3",
                )}
              >
                <span className="min-w-0 flex-1 truncate text-lg font-semibold">
                  {team.name}
                  {team.id === buzzed && (
                    <span className="text-primary"> buzzed in</span>
                  )}
                </span>
                {result ? (
                  <span className="text-muted-foreground">
                    {result === "right" ? "Right" : "Wrong"}
                  </span>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      disabled={answered}
                      aria-label={`${team.name} got it wrong`}
                      onClick={() =>
                        send({ _tag: "Judge", teamId: team.id, right: false })
                      }
                    >
                      Wrong
                    </Button>
                    <Button
                      disabled={answered}
                      aria-label={`${team.name} got it right`}
                      onClick={() =>
                        send({ _tag: "Judge", teamId: team.id, right: true })
                      }
                    >
                      Right
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap gap-3">
        {canBuzz && (
          <Button
            disabled={waiting}
            variant={buzzed ? "outline" : "default"}
            onClick={() => send({ _tag: "OpenBuzzers" })}
          >
            {waiting
              ? "Waiting for a buzz…"
              : buzzed
                ? "Clear the buzz"
                : "Open buzzers"}
          </Button>
        )}
        {open.phase === "question" && (
          <Button
            variant="outline"
            onClick={() => send({ _tag: "ShowAnswer" })}
          >
            Show answer
          </Button>
        )}
        <Button
          variant={open.phase === "answer" ? "default" : "outline"}
          onClick={() => send({ _tag: "CloseClue" })}
        >
          Back to the board
        </Button>
      </div>
    </section>
  );
}

function WagerForm({
  board,
  play,
  send,
}: {
  board: HostView["board"];
  play: HostView["play"];
  send: Send;
}) {
  const [teamId, setTeamId] = useState(play.teams[0]?.id);
  const team = play.teams.find(({ id }) => id === teamId);
  const limit = team ? maxWager(board, team) : 0;
  const form = useAppForm({
    defaultValues: { amount: Number.NaN },
    onSubmit: ({ value }) => {
      if (team) send({ _tag: "Wager", teamId: team.id, amount: value.amount });
    },
  });
  if (play.teams.length === 0) {
    return <FormMessage tone="info">Add a team to take the bet.</FormMessage>;
  }
  return (
    <form
      className="flex flex-col gap-4 border-y border-border py-6"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-semibold">Who found it?</legend>
        {play.teams.map(({ id, name }) => (
          <label
            key={id}
            className="cursor-pointer rounded-md border border-border px-4 py-2 font-semibold has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
          >
            <input
              type="radio"
              name="team"
              className="sr-only"
              checked={id === teamId}
              onChange={() => setTeamId(id)}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <form.AppField
        name="amount"
        validators={{
          onSubmit: ({ value }) =>
            isPoints(value) && value <= limit
              ? undefined
              : `Bet a whole number from 0 to ${limit}.`,
        }}
      >
        {(field) => (
          <field.NumberField label={`Bet, up to ${limit}`} min={0} step={1} />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton>Show the question</form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
