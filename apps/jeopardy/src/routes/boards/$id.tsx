import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { BoardEditor } from "../../components/board-editor";
import { updateBoard } from "../../functions";
import { boardQuery, boardsQuery } from "../../queries";

export const Route = createFileRoute("/boards/$id")({
  loader: async ({ context, params }) => {
    const board = await context.queryClient.ensureQueryData(
      boardQuery(params.id),
    );
    if (!board) throw notFound();
  },
  component: EditBoard,
});

function EditBoard() {
  const { id } = Route.useParams();
  const { data: board } = useSuspenseQuery(boardQuery(id));
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: updateBoard,
    onSuccess: (saved) => {
      queryClient.setQueryData(boardQuery(id).queryKey, saved);
      queryClient.invalidateQueries({ queryKey: boardsQuery.queryKey });
    },
  });
  if (!board) return null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-6 px-6 py-8">
      <Link to="/boards" className="text-sm text-muted-foreground underline">
        Your boards
      </Link>
      <BoardEditor
        key={id}
        board={{ title: board.title, content: board.content }}
        onSave={async (changed) => {
          const saved = await save.mutateAsync({
            data: { id, board: changed },
          });
          if (!saved) throw new Error("This board no longer exists.");
          return { title: saved.title, content: saved.content };
        }}
      />
    </main>
  );
}
