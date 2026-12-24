import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => {
  const production = mode === "production";
  return {
    worker: {
      name: "zeth-auth",
      domains: production ? ["auth.zeth.lol"] : [],
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint: "@tanstack/react-start/server-entry",
      observability: { enabled: true },
      env: {
        AUTH_URL: bindings.text(
          production ? "https://auth.zeth.lol" : "http://localhost:3002",
        ),
        // The login cookie is shared with every subdomain. Empty means this host only.
        COOKIE_DOMAIN: bindings.text(production ? "zeth.lol" : ""),
        MAIL_FROM: bindings.text("zeth.lol <hello@zeth.lol>"),
        ADMIN_EMAIL: bindings.secret(),
        BETTER_AUTH_SECRET: bindings.secret(),
        TURSO_DATABASE_URL: bindings.secret(),
        TURSO_AUTH_TOKEN: bindings.secret(),
        GOOGLE_CLIENT_ID: bindings.secret(),
        GOOGLE_CLIENT_SECRET: bindings.secret(),
        RESEND_API_KEY: bindings.secret(),
      },
    },
  };
});
