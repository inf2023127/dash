import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  server: {
    host: true, // listen on 0.0.0.0 so the sandbox/tunnel preview can reach it
    port: 5173,
    allowedHosts: true, // accept the proxied preview hostname
    watch: {
      /**
       * `npm run dist` writes copies of this whole project into the repo root
       * (download/source/, dist/index.html, Data-Dash.html, dl/). Vite watches its
       * project root, so without these exclusions every pack run looked like a
       * tsconfig edit: it cleared the transform cache and full-reloaded the page
       * someone was playing on. A teacher demoing the game while a build ran would
       * have been thrown back to the title screen mid-maze. The generated trees also
       * carry their own .viteignore, but the exclusion belongs here, where it is
       * exercised by every dev session.
       */
      ignored: [
        '**/download/**',
        '**/dl/**',
        '**/dist/**',
        '**/Data-Dash.html',
        '**/New-DataDash.ps1',
        '**/Data-Dash-*.zip',
      ],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
