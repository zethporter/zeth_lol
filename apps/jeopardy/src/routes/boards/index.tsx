import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ConfirmDialog } from "@zeth/ui/components/alert-dialog";
import { Button } from "@zeth/ui/components/button";
import { FormMessage } from "@zeth/ui/components/form";
import { useRef, useState } from "react";
import {
  createBoard,
  deleteBoard,
  deleteGame,
  startGame,
} from "../../functions";
import { CATEGORIES, CLUES, emptyBoard, importGame } from "../../lib/board";
import { boardQuery, boardsQuery, gamesQuery } from "../../queries";

export const Route = createFileRoute("/boards/")({
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(boardsQuery),
      queryClient.ensureQueryData(gamesQuery),
    ]),
  component: YourBoards,
});

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  // Fixed, so the server and the browser print the same date.
  timeZone: "UTC",
});

function YourBoards() {
  const { data: boards } = useSuspenseQuery(boardsQuery);
  const { data: games } = useSuspenseQuery(gamesQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState("");
  const [deleting, setDeleting] = useState<{ id: string; title: string }>();

  const create = useMutation({
    mutationFn: createBoard,
    onSuccess: async (board) => {
      queryClient.setQueryData(boardQuery(board.id).queryKey, board);
      queryClient.invalidateQueries({ queryKey: boardsQuery.queryKey });
      await navigate({ to: "/boards/$id", params: { id: board.id } });
    },
  });
  const remove = useMutation({
    mutationFn: deleteBoard,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: boardsQuery.queryKey }),
    onSettled: () => setDeleting(undefined),
  });

  const start = useMutation({
    mutationFn: startGame,
    onSuccess: async (id) => {
      queryClient.invalidateQueries({ queryKey: gamesQuery.queryKey });
      await navigate({ to: "/games/$id", params: { id } });
    },
  });
  const removeGame = useMutation({
    mutationFn: deleteGame,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: gamesQuery.queryKey }),
    onSettled: () => setEnding(undefined),
  });
  const [ending, setEnding] = useState<{ id: string; title: string }>();

  const importFile = async (file: File) => {
    setFileError("");
    let board: ReturnType<typeof importGame>;
    try {
      board = importGame(await file.text());
    } catch {
      setFileError(
        `${file.name} isn't a Jeopardy game file with ${CATEGORIES} categories of ${CLUES} clues.`,
      );
      return;
    }
    create.mutate({ data: board });
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 px-6 py-12">
      <header className="flex flex-col gap-4">
        <Link to="/" className="text-sm text-muted-foreground underline">
          Jeopardy
        </Link>
        <h1 className="text-5xl font-extrabold tracking-tight">Your boards</h1>
        <div className="flex flex-wrap gap-3">
          <Button
            disabled={create.isPending}
            onClick={() => create.mutate({ data: emptyBoard() })}
          >
            New board
          </Button>
          <Button
            variant="outline"
            disabled={create.isPending}
            onClick={() => fileInput.current?.click()}
          >
            Import a game file
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            aria-label="Game file"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Cleared so the same file can be picked again after fixing it.
              event.target.value = "";
              if (file) importFile(file);
            }}
          />
        </div>
        {fileError && <FormMessage>{fileError}</FormMessage>}
        {create.isError && (
          <FormMessage>The board wasn't created. Try again.</FormMessage>
        )}
        {remove.isError && (
          <FormMessage>The board wasn't deleted. Try again.</FormMessage>
        )}
        {start.isError && (
          <FormMessage>The game didn't start. Try again.</FormMessage>
        )}
        {removeGame.isError && (
          <FormMessage>The game wasn't deleted. Try again.</FormMessage>
        )}
      </header>

      {boards.length === 0 ? (
        <p className="text-muted-foreground">
          No boards yet. Start a new one, or import a file you downloaded from
          the old game.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {boards.map((board) => (
            <li
              key={board.id}
              className="flex items-center gap-3 rounded-lg border border-border bg-card p-4"
            >
              <Link
                to="/boards/$id"
                params={{ id: board.id }}
                className="min-w-0 flex-1 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
              >
                <span className="block truncate text-xl font-bold">
                  {board.title}
                </span>
                <span className="text-sm text-muted-foreground">
                  {board.clues} of {CATEGORIES * CLUES} clues, saved{" "}
                  {dateFormat.format(board.updatedAt)}
                </span>
              </Link>
              <Button
                size="sm"
                variant="outline"
                aria-label={`Start a game with ${board.title}`}
                disabled={board.clues === 0 || start.isPending}
                onClick={() => start.mutate({ data: board.id })}
              >
                Start game
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Delete ${board.title}`}
                onClick={() => setDeleting(board)}
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}

      {games.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-bold">Your games</h2>
          <ul className="flex flex-col divide-y divide-border">
            {games.map((game) => (
              <li key={game.id} className="flex items-center gap-3 py-3">
                <Link
                  to="/games/$id"
                  params={{ id: game.id }}
                  className="min-w-0 flex-1 truncate font-semibold underline"
                >
                  {game.title}
                </Link>
                <span className="text-sm text-muted-foreground">
                  Started {dateFormat.format(game.createdAt)}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete the game ${game.title}`}
                  onClick={() => setEnding(game)}
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmDialog
        open={!!ending}
        onOpenChange={(open) => !open && setEnding(undefined)}
        title={`Delete the game ${ending?.title}?`}
        description="Its scores will be gone, and any open game screen will stop. The board stays."
        confirmLabel="Delete game"
        onConfirm={() => ending && removeGame.mutate({ data: ending.id })}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(undefined)}
        title={`Delete ${deleting?.title}?`}
        description="The board and its clues will be gone for good."
        confirmLabel="Delete board"
        onConfirm={() => deleting && remove.mutate({ data: deleting.id })}
      />
    </main>
  );
}
