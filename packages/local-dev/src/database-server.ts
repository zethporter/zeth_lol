import { Database, type SQLQueryBindings } from "bun:sqlite";

/**
 * A small stand-in for Turso, for local development only. The apps talk to it
 * with the same client they use for Turso, so nobody needs an account or the
 * Turso CLI to run them.
 *
 * It speaks the JSON form of Turso's HTTP protocol (Hrana 2): single queries
 * and `db.batch`. Interactive transactions (`db.transaction`) aren't supported.
 */

type Value =
  | { type: "null" }
  | { type: "integer"; value: string }
  | { type: "float"; value: number }
  | { type: "text"; value: string }
  | { type: "blob"; base64: string };

interface Statement {
  sql?: string;
  /** Refers to an earlier store_sql request, which the client uses for repeated SQL. */
  sql_id?: number;
  args?: Value[];
  named_args?: { name: string; value: Value }[];
}

type Condition =
  | { type: "ok" | "error"; step: number }
  | { type: "not"; cond: Condition }
  | { type: "and" | "or"; conds: Condition[] }
  | { type: "is_autocommit" };

type Request =
  | { type: "execute"; stmt: Statement }
  | {
      type: "batch";
      batch: { steps: { condition?: Condition | null; stmt: Statement }[] };
    }
  | { type: "sequence"; sql?: string; sql_id?: number }
  | { type: "store_sql"; sql_id: number; sql: string }
  | { type: "close_sql"; sql_id: number }
  | { type: "close" };

function decode(value: Value): SQLQueryBindings {
  switch (value.type) {
    case "null":
      return null;
    case "integer": {
      const integer = BigInt(value.value);
      const number = Number(integer);
      return Number.isSafeInteger(number) ? number : integer;
    }
    case "blob":
      return Buffer.from(value.base64, "base64");
    default:
      return value.value;
  }
}

function encode(value: unknown): Value {
  if (value === null || value === undefined) return { type: "null" };
  if (typeof value === "number" && !Number.isInteger(value)) {
    return { type: "float", value };
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return { type: "integer", value: String(value) };
  }
  if (typeof value === "string") return { type: "text", value };
  return {
    type: "blob",
    base64: Buffer.from(value as Uint8Array).toString("base64"),
  };
}

/** A database plus the SQL stored so far by one group of requests. */
interface Session {
  db: Database;
  stored: Map<number, string>;
}

function findSql({ stored }: Session, from: { sql?: string; sql_id?: number }) {
  const sql = from.sql ?? stored.get(from.sql_id ?? -1);
  if (sql === undefined) throw new Error("The request has no SQL.");
  return sql;
}

function execute(session: Session, stmt: Statement) {
  const { db } = session;
  const { args = [], named_args = [] } = stmt;
  if (named_args.length > 0) {
    throw new Error("The local database doesn't support named arguments.");
  }
  using query = db.prepare(findSql(session, stmt));
  const rows = query.values(...args.map(decode));
  const changes = db
    .query<{ changes: number; id: number }, []>(
      "select changes() as changes, last_insert_rowid() as id",
    )
    .get();
  return {
    cols: query.columnNames.map((name) => ({ name })),
    rows: rows.map((row) => row.map(encode)),
    affected_row_count: changes?.changes ?? 0,
    last_insert_rowid: String(changes?.id ?? 0),
  };
}

const describeError = (error: unknown) => ({
  message: error instanceof Error ? error.message : String(error),
  code:
    error instanceof Error && "code" in error
      ? String(error.code)
      : "SQLITE_ERROR",
});

function batch(
  session: Session,
  steps: (Request & { type: "batch" })["batch"]["steps"],
) {
  const results: (ReturnType<typeof execute> | null)[] = [];
  const errors: (ReturnType<typeof describeError> | null)[] = [];
  const holds = (condition: Condition): boolean => {
    switch (condition.type) {
      case "ok":
        return !!results[condition.step];
      case "error":
        return !!errors[condition.step];
      case "not":
        return !holds(condition.cond);
      case "and":
        return condition.conds.every(holds);
      case "or":
        return condition.conds.some(holds);
      case "is_autocommit":
        return !session.db.inTransaction;
    }
  };
  for (const { condition, stmt } of steps) {
    let result: (typeof results)[number] = null;
    let error: (typeof errors)[number] = null;
    if (!condition || holds(condition)) {
      try {
        result = execute(session, stmt);
      } catch (cause) {
        error = describeError(cause);
      }
    }
    results.push(result);
    errors.push(error);
  }
  return { step_results: results, step_errors: errors };
}

function answer(session: Session, request: Request) {
  switch (request.type) {
    case "execute":
      return { type: "execute", result: execute(session, request.stmt) };
    case "batch":
      return { type: "batch", result: batch(session, request.batch.steps) };
    case "sequence":
      session.db.run(findSql(session, request));
      return { type: "sequence" };
    case "store_sql":
      session.stored.set(request.sql_id, request.sql);
      return { type: "store_sql" };
    case "close_sql":
      session.stored.delete(request.sql_id);
      return { type: "close_sql" };
    case "close":
      return { type: "close" };
    default:
      throw new Error(
        `The local database doesn't support "${(request as { type: string }).type}".`,
      );
  }
}

export function serveDatabase(db: Database, port: number) {
  return Bun.serve({
    // Only this computer can connect.
    hostname: "127.0.0.1",
    port,
    async fetch(request) {
      // The apps' servers never send Origin. A web page would, and has no business here.
      if (request.headers.has("origin")) {
        return new Response(null, { status: 403 });
      }
      const { pathname } = new URL(request.url);
      if (pathname === "/v2") return new Response();
      // Answering 404 to /v3 makes the client fall back to version 2.
      if (pathname !== "/v2/pipeline")
        return new Response(null, { status: 404 });

      const { requests } = (await request.json()) as { requests: Request[] };
      const session: Session = { db, stored: new Map() };
      const results = requests.map((item) => {
        try {
          return { type: "ok", response: answer(session, item) };
        } catch (error) {
          return { type: "error", error: describeError(error) };
        }
      });
      // Requests share one connection, so never leave a transaction open.
      if (db.inTransaction) db.run("rollback");
      return Response.json({ baton: null, base_url: null, results });
    },
  });
}
