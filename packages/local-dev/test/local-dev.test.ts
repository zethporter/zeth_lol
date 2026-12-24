import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Client, createClient } from "@libsql/client/web";
import { serveDatabase } from "../src/database-server";
import { addDevAccount, openDatabase, writeSettings } from "../src/setup";

const dir = mkdtempSync(join(tmpdir(), "local-dev-"));
const migrations = join(import.meta.dir, "../../../apps/auth/drizzle");
let db: Database;
let server: ReturnType<typeof serveDatabase>;
let client: Client;

beforeAll(() => {
  db = openDatabase(join(dir, "auth.db"), migrations);
  server = serveDatabase(db, 0);
  client = createClient({ url: `http://127.0.0.1:${server.port}` });
});
afterAll(() => {
  server.stop(true);
  db.close();
  rmSync(dir, { recursive: true });
});

test("the Turso client can write and read every kind of value", async () => {
  await client.execute("create table t (a, b, c, d, e)");
  const written = await client.execute({
    sql: "insert into t values (?, ?, ?, ?, ?)",
    args: ["text", 42, 1.5, null, new Uint8Array([1, 2])],
  });
  expect(written.rowsAffected).toBe(1);
  const { rows } = await client.execute("select * from t");
  expect(rows[0]?.a).toBe("text");
  expect(rows[0]?.b).toBe(42);
  expect(rows[0]?.c).toBe(1.5);
  expect(rows[0]?.d).toBeNull();
  expect(new Uint8Array(rows[0]?.e as ArrayBuffer)).toEqual(
    new Uint8Array([1, 2]),
  );
});

test("a failed batch changes nothing", async () => {
  await client.execute("create table u (id integer primary key)");
  await expect(
    client.batch(["insert into u values (1)", "insert into u values (1)"]),
  ).rejects.toThrow();
  expect((await client.execute("select * from u")).rows).toHaveLength(0);
  await client.batch(["insert into u values (1)", "insert into u values (2)"]);
  expect((await client.execute("select * from u")).rows).toHaveLength(2);
});

test("web pages can't reach the database", async () => {
  const response = await fetch(`http://127.0.0.1:${server.port}/v2/pipeline`, {
    method: "POST",
    headers: { origin: "https://example.com" },
    body: "{}",
  });
  expect(response.status).toBe(403);
});

test("setting up twice keeps one dev account and existing settings", async () => {
  await addDevAccount(db);
  await addDevAccount(db);
  expect(db.query("select * from user").all()).toHaveLength(1);
  expect(await writeSettings(dir, { A: "1" })).toBe(true);
  expect(await writeSettings(dir, { A: "2" })).toBe(false);
  expect(await Bun.file(join(dir, ".dev.vars")).text()).toContain("A=1");
});
