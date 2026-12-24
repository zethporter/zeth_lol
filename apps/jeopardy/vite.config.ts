import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 3001, strictPort: true, host: process.env.JEOPARDY_DEV_HOST },
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" }, inspectorPort: 9230 }),
    tailwindcss(),
    tanstackStart(),
    react(),
  ],
});
