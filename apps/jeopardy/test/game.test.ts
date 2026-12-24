import { beforeEach, describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { type Board, emptyBoard } from "../src/lib/board";
import {
  applyCommand,
  type Command,
  newGame,
  type Play,
  screenView,
} from "../src/lib/game";

/** Every clue is filled in except category 5, row 4. */
const board: Board = {
  title: "Test",
  content: {
    ...emptyBoard().content,
    categories: emptyBoard().content.categories.map((category, c) => ({
      name: `Category ${c}`,
      clues: category.clues.map((clue, r) => ({
        ...clue,
        question: c === 5 && r === 4 ? "" : `question ${c}.${r}`,
        answer: `answer ${c}.${r}`,
      })),
    })),
  },
};

let play: Play;
let one: string;
let two: string;

const run = (command: Command) =>
  Effect.runPromise(applyCommand(board, play, command, () => 0));
const act = async (command: Command) => {
  play = await run(command);
};
const refused = async (command: Command) =>
  expect(run(command)).rejects.toThrow();
const open = (category: number, row: number) =>
  act({ _tag: "OpenClue", cell: { category, row } });
const judge = (teamId: string, right: boolean): Command => ({
  _tag: "Judge",
  teamId,
  right,
});
const scores = () => play.teams.map((team) => team.score);

beforeEach(() => {
  // random() of 0 puts the Daily Double on the first clue.
  play = newGame(board, () => 0);
  one = play.teams[0]!.id;
  two = play.teams[1]!.id;
});

test("a wrong answer costs points and lets another team try", async () => {
  await open(1, 2);
  await act(judge(one, false));
  expect(play.open?.phase).toBe("question");
  await act(judge(two, true));
  expect(scores()).toEqual([-300, 300]);
  expect(play.open?.phase).toBe("answer");
});

test("a team can't be scored twice on one clue", async () => {
  await open(1, 2);
  await act(judge(one, false));
  await refused(judge(one, true));
  await act(judge(two, true));
  await refused(judge(two, true));
});

test("nobody scores after a right answer", async () => {
  await open(1, 2);
  await act(judge(one, true));
  await refused(judge(two, false));
});

test("clues can be played once, one at a time", async () => {
  await open(1, 2);
  await refused({ _tag: "OpenClue", cell: { category: 1, row: 3 } });
  await act({ _tag: "CloseClue" });
  await refused({ _tag: "OpenClue", cell: { category: 1, row: 2 } });
  await refused({ _tag: "OpenClue", cell: { category: 9, row: 9 } });
});

test("unfinished clues can't be opened", async () => {
  await refused({ _tag: "OpenClue", cell: { category: 5, row: 4 } });
});

describe("Daily Double", () => {
  beforeEach(() => open(0, 0));

  test("waits for a bet, then only that team plays for that amount", async () => {
    expect(play.open?.phase).toBe("wager");
    await refused(judge(one, true));
    await refused({ _tag: "ShowAnswer" });
    await act({ _tag: "Wager", teamId: two, amount: 450 });
    await refused(judge(one, true));
    await act(judge(two, false));
    expect(scores()).toEqual([0, -450]);
    expect(play.open?.phase).toBe("answer");
  });

  test("limits the bet to the score or the biggest clue", async () => {
    await refused({ _tag: "Wager", teamId: one, amount: 501 });
    await act({ _tag: "SetScore", teamId: one, score: 2000 });
    await act({ _tag: "Wager", teamId: one, amount: 2000 });
  });

  test("keeps the betting team in the game", async () => {
    await act({ _tag: "Wager", teamId: one, amount: 5 });
    await refused({ _tag: "RemoveTeam", teamId: one });
  });
});

describe("the game screen", () => {
  const seen = () => JSON.stringify(screenView(board, play));

  test("gets no questions, answers or Daily Double before they're shown", async () => {
    expect(seen()).not.toMatch(/question \d|answer \d|dailyDouble/);
    await open(0, 0);
    expect(screenView(board, play).open?.dailyDouble).toBe(true);
    expect(seen()).not.toMatch(/question \d|answer \d/);
    await act({ _tag: "Wager", teamId: one, amount: 5 });
    expect(seen()).toContain("question 0.0");
    expect(seen()).not.toMatch(/answer \d/);
    await act({ _tag: "ShowAnswer" });
    expect(seen()).toContain("answer 0.0");
  });
});

test("restarting keeps the teams, clears scores and brings clues back", async () => {
  await open(1, 2);
  await act(judge(one, true));
  await act({ _tag: "RenameTeam", teamId: one, name: "Winners" });
  await act({ _tag: "Restart" });
  expect(play.teams.map((team) => team.name)).toEqual(["Winners", "Team 2"]);
  expect(scores()).toEqual([0, 0]);
  expect(play.open).toBeNull();
  await open(1, 2);
});
