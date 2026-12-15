import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Development servers listen on 127.0.0.1 only; 5173 is the Shell, 5174 Operations, 5175 Management.
const server = { host: "127.0.0.1", port: 5175, strictPort: true };

// One copy of each in the page: the Shell provides them, the Mini Apps consume them.
const shared = {
  react: { singleton: true, requiredVersion: "^19.3.1" },
  "react-dom": { singleton: true, requiredVersion: "^19.3.1" },
  "react-router": { singleton: true, requiredVersion: "^8.5.3" },
};

export default defineConfig(({ mode }) => {
  // Development only, never the production routing (the edge's job, S13): the browser calls /api on the page's own
  // origin, and Vite forwards it to the container stack's edge, so it goes through the BFF and needs a session (M1-3).
  // Sign in through the Shell or the edge first, and open this server as http://hookferry.localhost:5175, so the
  // browser sends the session cookie. HOOKFERRY_DASHBOARD_URL (from the environment or a git-ignored .env file)
  // overrides the address; it stays in this config and never reaches the browser's code.
  const env = loadEnv(mode, ".", "HOOKFERRY_");
  const proxy = {
    // changeOrigin: the edge answers only its own host names.
    "/api": {
      target: env.HOOKFERRY_DASHBOARD_URL ?? "http://hookferry.localhost:8080",
      changeOrigin: true,
    },
  };
  return {
    // Relative URLs, so the remote's chunks and CSS resolve under whatever prefix serves it (/apps/management/).
    base: "./",
    plugins: [
      react(),
      tailwindcss(),
      // Tests render App directly, without federation.
      mode !== "test" &&
        federation({
          name: "management",
          filename: "remoteEntry.js",
          exposes: { "./App": "./src/App.tsx" },
          shared,
          dts: false,
        }),
    ],
    server: { ...server, proxy },
    preview: { ...server, proxy },
    test: {
      environment: "jsdom",
      setupFiles: ["./vitest.setup.ts"],
    },
  };
});
