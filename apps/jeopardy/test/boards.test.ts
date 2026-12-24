import { beforeEach, describe, expect, test } from "bun:test";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { Effect } from "effect";
import { emptyBoard } from "../src/lib/board";
import { Boards } from "../src/server/boards";
import * as schema from "../src/server/db/schema";

let use: <A, E>(
  effect: (boards: Boards["Service"]) => Effect.Effect<A, E>,
) => Promise<A>;

beforeEach(async () => {
  const db = drizzle(createClient({ url: ":memory:" }), { schema });
  await migrate(db, { migrationsFolder: `${import.meta.dir}/../drizzle` });
  use = (effect) =>
    Effect.runPromise(
      Effect.gen(function* () {
        return yield* effect(yield* Boards);
      }).pipe(Effect.provide(Boards.layer(db))),
    );
});

test("saves, changes and lists a board", async () => {
  const { id } = await use((b) => b.create("zeth", emptyBoard("First")));
  await use((b) => b.update("zeth", id, emptyBoard("Renamed", 200)));
  const saved = await use((b) => b.get("zeth", id));
  expect(saved.title).toBe("Renamed");
  expect(saved.content).toEqual(emptyBoard("", 200).content);
  expect(await use((b) => b.list("zeth"))).toHaveLength(1);
});

describe("someone else's board", () => {
  let id: string;
  beforeEach(async () => {
    ({ id } = await use((b) => b.create("zeth", emptyBoard("Private"))));
  });

  test("can't be read or listed", async () => {
    await expect(use((b) => b.get("bob", id))).rejects.toThrow();
    expect(await use((b) => b.list("bob"))).toEqual([]);
  });

  test("can't be changed", async () => {
    await expect(
      use((b) => b.update("bob", id, emptyBoard("Mine now"))),
    ).rejects.toThrow();
    expect((await use((b) => b.get("zeth", id))).title).toBe("Private");
  });

  test("can't be deleted", async () => {
    await use((b) => b.remove("bob", id));
    expect(await use((b) => b.list("zeth"))).toHaveLength(1);
  });
});
