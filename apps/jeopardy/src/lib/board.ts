import { Schema } from "effect";

export const CATEGORIES = 6;
export const CLUES = 5;
export const MAX_NAME = 100;
export const MAX_TEXT = 1000;

const Name = Schema.String.check(Schema.isMaxLength(MAX_NAME));
const Text = Schema.String.check(Schema.isMaxLength(MAX_TEXT));
export const isPoints = (value: number) =>
  Number.isInteger(value) && value >= 0 && value <= 1_000_000;
const Points = Schema.Number.check(Schema.makeFilter(isPoints));

const Clue = Schema.Struct({ question: Text, answer: Text, points: Points });

const Category = Schema.Struct({
  name: Name,
  clues: Schema.Array(Clue).check(Schema.isBetweenLength(CLUES, CLUES)),
});

/** What is stored for a board. Blank text is fine, so half-finished boards can be saved. */
export const BoardContent = Schema.Struct({
  basePoints: Points,
  categories: Schema.Array(Category).check(
    Schema.isBetweenLength(CATEGORIES, CATEGORIES),
  ),
});
export type BoardContent = typeof BoardContent.Type;

export const Board = Schema.Struct({
  title: Name.check(
    Schema.makeFilter((title: string) => title.trim().length > 0),
  ),
  content: BoardContent,
});
export type Board = typeof Board.Type;

const times = <A>(count: number, make: (index: number) => A) =>
  Array.from({ length: count }, (_, index) => make(index));

export const rowPoints = (basePoints: number, row: number) =>
  basePoints * (row + 1);

export function emptyBoard(title = "Untitled board", basePoints = 100): Board {
  return {
    title,
    content: {
      basePoints,
      categories: times(CATEGORIES, () => ({
        name: "",
        clues: times(CLUES, (row) => ({
          question: "",
          answer: "",
          points: rowPoints(basePoints, row),
        })),
      })),
    },
  };
}

type Category = BoardContent["categories"][number];

export const isFinished = (clue: Category["clues"][number]) =>
  clue.question.trim() !== "" && clue.answer.trim() !== "";

export const countFinished = (category: Category) =>
  category.clues.filter(isFinished).length;

export const countClues = (content: BoardContent) =>
  content.categories.reduce(
    (sum, category) => sum + countFinished(category),
    0,
  );

/** The JSON file format of the original zeth.lol Jeopardy game. */
const GameFile = Schema.Struct({
  game: Schema.Struct({
    gameTitle: Schema.String,
    basePoints: Schema.Number,
    topics: Schema.Array(
      Schema.Struct({
        topicLabel: Schema.String,
        questions: Schema.Array(
          Schema.Struct({
            question: Schema.String,
            answer: Schema.String,
            points: Schema.Number,
          }),
        ),
      }),
    ),
  }),
});

/** Reads a downloaded game file. Throws when it isn't one. */
export function importGame(json: string): Board {
  const { game } = Schema.decodeUnknownSync(GameFile)(JSON.parse(json));
  return Schema.decodeUnknownSync(Board)({
    title: game.gameTitle.trim() || "Imported board",
    content: {
      basePoints: game.basePoints,
      categories: game.topics.map((topic) => ({
        name: topic.topicLabel,
        clues: topic.questions,
      })),
    },
  });
}

export function exportGame({ title, content }: Board) {
  const file: typeof GameFile.Type = {
    game: {
      gameTitle: title,
      basePoints: content.basePoints,
      topics: content.categories.map((category) => ({
        topicLabel: category.name,
        questions: category.clues,
      })),
    },
  };
  return JSON.stringify(file, null, 2);
}
