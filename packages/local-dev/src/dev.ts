/**
 * `bun run dev`: runs every app on this computer, with local databases.
 * It needs no accounts and never touches Turso, Google or Resend.
 * `--phones` also opens Jeopardy to the local network, so phones can join a game.
 */
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { serveDatabase } from "./database-server";
import {
  addDevAccount,
  DEV_ACCOUNT,
  openDatabase,
  writeSettings,
} from "./setup";

const root = join(import.meta.dir, "../../..");
const authApp = join(root, "apps/auth");
const jeopardyApp = join(root, "apps/jeopardy");
const AUTH_DB_PORT = 8082;
const JEOPARDY_DB_PORT = 8083;

await writeSettings(authApp, {
  ADMIN_EMAIL: DEV_ACCOUNT.email,
  BETTER_AUTH_SECRET: Buffer.from(
    crypto.getRandomValues(new Uint8Array(32)),
  ).toString("hex"),
  TURSO_DATABASE_URL: `http://127.0.0.1:${AUTH_DB_PORT}`,
  TURSO_AUTH_TOKEN: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  RESEND_API_KEY: "",
});
await writeSettings(jeopardyApp, {
  TURSO_DATABASE_URL: `http://127.0.0.1:${JEOPARDY_DB_PORT}`,
  TURSO_AUTH_TOKEN: "",
});

const auth = openDatabase(
  join(root, ".local/auth.db"),
  join(authApp, "drizzle"),
);
await addDevAccount(auth);
const jeopardy = openDatabase(
  join(root, ".local/jeopardy.db"),
  join(jeopardyApp, "drizzle"),
);

try {
  serveDatabase(auth, AUTH_DB_PORT);
  serveDatabase(jeopardy, JEOPARDY_DB_PORT);
} catch (error) {
  console.error(
    `Couldn't start the local databases on ports ${AUTH_DB_PORT} and ${JEOPARDY_DB_PORT}. Is \`bun run dev\` already running?`,
  );
  console.error(error);
  process.exit(1);
}

console.log(`
  Landing page  http://localhost:3000
  Jeopardy      http://localhost:3001
  Login         http://localhost:3002

  Sign in with username "${DEV_ACCOUNT.username}" and password "${DEV_ACCOUNT.password}".
  Emails are printed here. The databases are in .local, so delete it to start over.
`);

const env: Record<string, string | undefined> = { ...process.env };
if (process.argv.includes("--phones")) {
  const address = Object.values(networkInterfaces())
    .flat()
    .find((net) => net?.family === "IPv4" && !net.internal)?.address;
  if (!address) {
    console.error("This computer isn't on a network that phones could join.");
    process.exit(1);
  }
  env.JEOPARDY_DEV_HOST = "0.0.0.0";
  env.VITE_PLAYER_ORIGIN = `http://${address}:3001`;
  console.log(`  Phones on your network join games at ${env.VITE_PLAYER_ORIGIN}
  Keep using localhost on this computer.
`);
}

const apps = Bun.spawn(["bun", "run", "--filter", "./apps/*", "dev"], {
  cwd: root,
  env,
  stdio: ["inherit", "inherit", "inherit"],
});
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => apps.kill(signal));
}
process.exit(await apps.exited);
