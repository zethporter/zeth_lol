import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { BoardContent } from "../../lib/board";

export const board = sqliteTable(
  "board",
  {
    id: text("id").primaryKey(),
    /** The auth app's user id. Accounts live in another database, so this isn't a foreign key. */
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    content: text("content", { mode: "json" }).$type<BoardContent>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("board_owner_idx").on(table.ownerId, table.updatedAt)],
);

/** A started game, so its host can find it again. The game itself lives in its Durable Object. */
export const game = sqliteTable(
  "game",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("game_owner_idx").on(table.ownerId, table.createdAt)],
);
