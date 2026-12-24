import { expect, test } from "bun:test";
import {
  countClues,
  emptyBoard,
  exportGame,
  importGame,
} from "../src/lib/board";

/** Same shape as a file downloaded from the original game. */
const oldFile = (questions = 5, topics = 6) => ({
  game: {
    gameTitle: "Trivia night",
    basePoints: 100,
    topics: Array.from({ length: topics }, (_, t) => ({
      topicLabel: `Topic ${t}`,
      questions: Array.from({ length: questions }, (_, q) => ({
        question: `Question ${t}.${q}`,
        answer: `What is ${q}`,
        points: (q + 1) * 100,
      })),
    })),
  },
});

test("reads a file from the original game", () => {
  const board = importGame(JSON.stringify(oldFile()));
  expect(board.title).toBe("Trivia night");
  expect(board.content.categories[2]?.name).toBe("Topic 2");
  expect(board.content.categories[2]?.clues[4]).toEqual({
    question: "Question 2.4",
    answer: "What is 4",
    points: 500,
  });
  expect(countClues(board.content)).toBe(30);
});

test("writes files in the original format", () => {
  const file = exportGame(importGame(JSON.stringify(oldFile())));
  expect(JSON.parse(file)).toEqual(oldFile());
});

test("refuses files that aren't a full board", () => {
  expect(() => importGame("not json")).toThrow();
  expect(() => importGame("{}")).toThrow();
  expect(() => importGame(JSON.stringify(oldFile(4)))).toThrow();
  expect(() => importGame(JSON.stringify(oldFile(5, 5)))).toThrow();
});

test("a new board has points but no finished clues", () => {
  const { content } = emptyBoard("New", 200);
  expect(content.categories[0]?.clues.map((clue) => clue.points)).toEqual([
    200, 400, 600, 800, 1000,
  ]);
  expect(countClues(content)).toBe(0);
});
