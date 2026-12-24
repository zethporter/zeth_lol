import { queryOptions } from "@tanstack/react-query";
import { getBoard, listBoards, listGames } from "./functions";

export const boardsQuery = queryOptions({
  queryKey: ["boards"],
  queryFn: () => listBoards(),
});

export const boardQuery = (id: string) =>
  queryOptions({
    queryKey: ["board", id],
    queryFn: () => getBoard({ data: id }),
    // The editor holds unsaved changes, so don't swap the board underneath it.
    staleTime: Number.POSITIVE_INFINITY,
  });

export const gamesQuery = queryOptions({
  queryKey: ["games"],
  queryFn: () => listGames(),
});
