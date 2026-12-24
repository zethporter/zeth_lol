import { Database } from "bun:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { hashPassword } from "better-auth/crypto";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";

export const DEV_ACCOUNT = {
  username: "dev",
  password: "devpassword",
  email: "dev@example.com",
};

/** Writes an app's local settings, unless it already has some. */
export async function writeSettings(
  appDir: string,
  settings: Record<string, string>,
) {
  const file = join(appDir, ".dev.vars");
  if (existsSync(file)) return false;
  const lines = Object.entries(settings).map(
    ([key, value]) => `${key}=${value}`,
  );
  await Bun.write(
    file,
    `# Made by \`bun run dev\`. Change anything you like, but don't commit it.\n${lines.join("\n")}\n`,
  );
  return true;
}

/** Opens a local database file and brings its tables up to date. */
export function openDatabase(file: string, migrationsFolder: string) {
  mkdirSync(dirname(file), { recursive: true });
  const db = new Database(file, { create: true });
  db.run("pragma journal_mode = wal");
  migrate(drizzle(db), { migrationsFolder });
  db.run("pragma foreign_keys = on");
  return db;
}

/** Adds an admin with a known password, so logging in works without Google or an invite. */
export async function addDevAccount(auth: Database) {
  const existing = auth
    .query("select 1 from user where username = ? or email = ?")
    .get(DEV_ACCOUNT.username, DEV_ACCOUNT.email);
  if (existing) return;
  const now = Date.now();
  const password = await hashPassword(DEV_ACCOUNT.password);
  auth.transaction(() => {
    auth
      .query(
        `insert into user (id, name, email, email_verified, username, display_username, created_at, updated_at)
         values ('dev', 'Dev', ?, 1, ?, ?, ?, ?)`,
      )
      .run(
        DEV_ACCOUNT.email,
        DEV_ACCOUNT.username,
        DEV_ACCOUNT.username,
        now,
        now,
      );
    auth
      .query(
        `insert into account (id, account_id, provider_id, user_id, password, created_at, updated_at)
         values ('dev', 'dev', 'credential', 'dev', ?, ?, ?)`,
      )
      .run(password, now, now);
  })();
}
