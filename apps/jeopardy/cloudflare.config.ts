import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/worker" with { type: "cf-worker" };

export default defineConfig(({ mode }) => {
  const production = mode === "production";
  return {
    worker: {
      name: "zeth-jeopardy",
      domains: production ? ["jeopardy.zeth.lol"] : [],
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint,
      observability: { enabled: true },
      exports: { Game: exports.durableObject({ storage: "sqlite" }) },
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
