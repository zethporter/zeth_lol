import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => {
  const production = mode === "production";
  return {
    worker: {
      name: "zeth-jeopardy",
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint: "@tanstack/react-start/server-entry",
      observability: { enabled: true },
      env: {
        AUTH_URL: bindings.text(
          production ? "https://auth.zeth.lol" : "http://localhost:3002",
        ),
        APP_URL: bindings.text(
          production ? "https://jeopardy.zeth.lol" : "http://localhost:3001",
        ),
        TURSO_DATABASE_URL: bindings.secret(),
        TURSO_AUTH_TOKEN: bindings.secret(),
      },
    },
  };
});
