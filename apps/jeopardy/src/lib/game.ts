import { Effect, Schema } from "effect";
import { type Board, isFinished, isPoints, MAX_NAME } from "./board";

export const MAX_TEAMS = 10;
const MAX_SCORE = 1_000_000_000;

const Cell = Schema.Struct({ category: Schema.Int, row: Schema.Int });
type Cell = typeof Cell.Type;

export interface Team {
  readonly id: string;
  readonly name: string;
  readonly score: number;
}

/**
 * - wager: a Daily Double is open and waits for a team and an amount
 * - question: the question is on the game screen
 * - answer: the answer is on the game screen too
 */
export type Phase = "wager" | "question" | "answer";

export interface OpenClue extends Cell {
  readonly phase: Phase;
  readonly wager: { readonly teamId: string; readonly amount: number } | null;
  readonly results: Readonly<Record<string, "right" | "wrong">>;
}

/** Everything about a game except its board, which never changes while playing. */
export interface Play {
  readonly teams: readonly Team[];
  /** used[category][row] */
  readonly used: readonly (readonly boolean[])[];
  readonly dailyDouble: Cell;
  readonly open: OpenClue | null;
}

const TeamName = Schema.String.check(
  Schema.makeFilter(
    (name: string) => name.trim().length > 0 && name.length <= MAX_NAME,
  ),
);
const Score = Schema.Int.check(
  Schema.makeFilter((score: number) => Math.abs(score) <= MAX_SCORE),
);

/** What the host can do. */
export const Command = Schema.Union([
  Schema.TaggedStruct("OpenClue", { cell: Cell }),
  Schema.TaggedStruct("Wager", {
    teamId: Schema.String,
    amount: Schema.Number.check(Schema.makeFilter(isPoints)),
  }),
  Schema.TaggedStruct("ShowAnswer", {}),
  Schema.TaggedStruct("Judge", {
    teamId: Schema.String,
    right: Schema.Boolean,
  }),
  Schema.TaggedStruct("CloseClue", {}),
  Schema.TaggedStruct("AddTeam", { name: TeamName }),
  Schema.TaggedStruct("RenameTeam", { teamId: Schema.String, name: TeamName }),
  Schema.TaggedStruct("SetScore", { teamId: Schema.String, score: Score }),
  Schema.TaggedStruct("RemoveTeam", { teamId: Schema.String }),
  Schema.TaggedStruct("Restart", {}),
]);
export type Command = typeof Command.Type;

/** A move the rules don't allow. The message is shown to the host. */
export class InvalidMove extends Schema.TaggedError<InvalidMove>()(
  "InvalidMove",
  { message: Schema.String },
) {}

const refuse = (message: string) => Effect.fail(new InvalidMove({ message }));

const clueAt = (board: Board, { category, row }: Cell) =>
  board.content.categories[category]?.clues[row];

/** Unfinished clues start out used, so a board with gaps can still be played. */
function freshBoard(board: Board, random: () => number) {
  const used = board.content.categories.map((category) =>
    category.clues.map((clue) => !isFinished(clue)),
  );
  const playable = used.flatMap((rows, category) =>
    rows.flatMap((isUsed, row) => (isUsed ? [] : [{ category, row }])),
  );
  return {
    used,
    dailyDouble: playable[Math.floor(random() * playable.length)] ?? {
      category: -1,
      row: -1,
    },
    open: null,
  };
}

export function newGame(board: Board, random = Math.random): Play {
  return {
    ...freshBoard(board, random),
    teams: [
      { id: crypto.randomUUID(), name: "Team 1", score: 0 },
      { id: crypto.randomUUID(), name: "Team 2", score: 0 },
    ],
  };
}

/** A team can bet what it has, or the board's biggest clue if that's more. */
export function maxWager(board: Board, team: Team) {
  const points = board.content.categories.flatMap((category) =>
    category.clues.map((clue) => clue.points),
  );
  return Math.max(team.score, ...points);
}

export const isDailyDouble = (play: Play, cell: Cell) =>
  play.dailyDouble.category === cell.category &&
  play.dailyDouble.row === cell.row;

const changeTeam = (
  play: Play,
  teamId: string,
  change: (team: Team) => Team,
) => ({
  ...play,
  teams: play.teams.map((team) => (team.id === teamId ? change(team) : team)),
});

/** The rules: what the game looks like after the host's command. */
export const applyCommand = Effect.fnUntraced(function* (
  board: Board,
  play: Play,
  command: Command,
  random: () => number = Math.random,
): Effect.fn.Return<Play, InvalidMove> {
  const { open } = play;
  const findTeam = (teamId: string) => {
    const team = play.teams.find((team) => team.id === teamId);
    return team
      ? Effect.succeed(team)
      : refuse("That team isn't in the game any more.");
  };

  switch (command._tag) {
    case "OpenClue": {
      const { category, row } = command.cell;
      if (open) return yield* refuse("Close the open clue first.");
      if (play.used[category]?.[row] !== false) {
        return yield* refuse("That clue has been played.");
      }
      return {
        ...play,
        used: play.used.map((rows, c) =>
          rows.map((used, r) => used || (c === category && r === row)),
        ),
        open: {
          category,
          row,
          phase: isDailyDouble(play, command.cell) ? "wager" : "question",
          wager: null,
          results: {},
        },
      };
    }
    case "Wager": {
      if (open?.phase !== "wager") {
        return yield* refuse("There's no Daily Double to bet on.");
      }
      const team = yield* findTeam(command.teamId);
      const limit = maxWager(board, team);
      if (command.amount > limit) {
        return yield* refuse(`${team.name} can bet up to ${limit}.`);
      }
      return {
        ...play,
        open: {
          ...open,
          phase: "question",
          wager: { teamId: team.id, amount: command.amount },
        },
      };
    }
    case "ShowAnswer": {
      if (open?.phase !== "question") {
        return yield* refuse("There's no question on the screen.");
      }
      return { ...play, open: { ...open, phase: "answer" } };
    }
    case "Judge": {
      if (!open || open.phase === "wager") {
        return yield* refuse("There's no question to score.");
      }
      const team = yield* findTeam(command.teamId);
      if (open.wager && open.wager.teamId !== team.id) {
        return yield* refuse("Only the team that bet can answer.");
      }
      if (open.results[team.id]) {
        return yield* refuse(`${team.name} has already answered.`);
      }
      if (Object.values(open.results).includes("right")) {
        return yield* refuse("Another team already got it right.");
      }
      const points = open.wager?.amount ?? clueAt(board, open)?.points ?? 0;
      const over = command.right || open.wager !== null;
      return {
        ...changeTeam(play, team.id, (team) => ({
          ...team,
          score: team.score + (command.right ? points : -points),
        })),
        open: {
          ...open,
          phase: over ? "answer" : open.phase,
          results: {
            ...open.results,
            [team.id]: command.right ? "right" : "wrong",
          },
        },
      };
    }
    case "CloseClue":
      return { ...play, open: null };
    case "AddTeam": {
      if (play.teams.length >= MAX_TEAMS) {
        return yield* refuse(`A game can have up to ${MAX_TEAMS} teams.`);
      }
      const team = {
        id: crypto.randomUUID(),
        name: command.name.trim(),
        score: 0,
      };
      return { ...play, teams: [...play.teams, team] };
    }
    case "RenameTeam": {
      yield* findTeam(command.teamId);
      return changeTeam(play, command.teamId, (team) => ({
        ...team,
        name: command.name.trim(),
      }));
    }
    case "SetScore": {
      yield* findTeam(command.teamId);
      return changeTeam(play, command.teamId, (team) => ({
        ...team,
        score: command.score,
      }));
    }
    case "RemoveTeam": {
      const team = yield* findTeam(command.teamId);
      if (open?.wager?.teamId === team.id) {
        return yield* refuse("That team is playing the Daily Double.");
      }
      return {
        ...play,
        teams: play.teams.filter(({ id }) => id !== team.id),
      };
    }
    case "Restart":
      return {
        ...freshBoard(board, random),
        teams: play.teams.map((team) => ({ ...team, score: 0 })),
      };
  }
});

/** What the host's management screen gets. */
export interface HostView {
  readonly board: Board;
  readonly play: Play;
  readonly canUndo: boolean;
}

/** What the game screen gets. Anyone with the link can read it, so it holds no spoilers. */
export interface ScreenView {
  readonly title: string;
  readonly categories: readonly {
    readonly name: string;
    readonly clues: readonly {
      readonly points: number;
      readonly used: boolean;
    }[];
  }[];
  readonly teams: readonly Team[];
  readonly open: {
    readonly category: string;
    readonly points: number;
    readonly dailyDouble: boolean;
    readonly team: string | null;
    readonly question: string | null;
    readonly answer: string | null;
  } | null;
}

export function screenView(board: Board, play: Play): ScreenView {
  const { open } = play;
  const clue = open ? clueAt(board, open) : undefined;
  return {
    title: board.title,
    categories: board.content.categories.map((category, c) => ({
      name: category.name,
      clues: category.clues.map(({ points }, r) => ({
        points,
        used: play.used[c]?.[r] ?? true,
      })),
    })),
    teams: play.teams,
    open:
      open && clue
        ? {
            category: board.content.categories[open.category]?.name ?? "",
            points: open.wager?.amount ?? clue.points,
            dailyDouble: isDailyDouble(play, open),
            team:
              play.teams.find(({ id }) => id === open.wager?.teamId)?.name ??
              null,
            question: open.phase === "wager" ? null : clue.question,
            answer: open.phase === "answer" ? clue.answer : null,
          }
        : null,
  };
}

export type ServerMessage<View> =
  | { readonly type: "state"; readonly view: View }
  | { readonly type: "refused"; readonly message: string }
  | { readonly type: "deleted" };

export const HostMessage = Schema.Union([
  Command,
  Schema.TaggedStruct("Undo", {}),
]);
export type HostMessage = typeof HostMessage.Type;

/** Why the server closed a connection for good. */
export const CLOSE_NOT_FOUND = 4404;
export const CLOSE_NOT_HOST = 4403;
