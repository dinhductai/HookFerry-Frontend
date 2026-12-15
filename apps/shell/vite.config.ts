import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Development servers listen on 127.0.0.1 only; 5173 is the Shell, 5174 Operations, 5175 Management.
const server = { host: "127.0.0.1", port: 5173, strictPort: true };

// One copy of each in the page: the Shell provides them, the Mini Apps consume them.
const shared = {
  react: { singleton: true, requiredVersion: "^19.3.1" },
  "react-dom": { singleton: true, requiredVersion: "^19.3.1" },
  "react-router": { singleton: true, requiredVersion: "^8.5.3" },
};

export default defineConfig(({ mode }) => {
  // Integration mode for development, never the production routing (the edge's job, S13). On one origin, as in
  // production: /apps/operations/ and /apps/management/ come from the Mini Apps' preview servers (a production build, so its remoteEntry.js
  // works through this origin; see ADR 0002, L1), and /api and /auth from the container stack's edge (M1-3), so the
  // dashboard API goes through the BFF with its sign-in, session and CSRF check, as in production. A federated Mini
  // App's requests go to the Shell page's origin. Open the Shell as http://hookferry.localhost:5173: the session cookie
  // belongs to the host hookferry.localhost, whatever the port. HOOKFERRY_OPERATIONS_URL,
  // HOOKFERRY_MANAGEMENT_APP_URL and HOOKFERRY_DASHBOARD_URL override the targets. (HOOKFERRY_MANAGEMENT_URL is
  // taken: the api-client's OpenAPI scripts use it for the Management service itself.)
  const env = loadEnv(mode, ".", "HOOKFERRY_");
  const dashboard = env.HOOKFERRY_DASHBOARD_URL ?? "http://hookferry.localhost:8080";
  const proxy = {
    "/apps/operations": {
      target: env.HOOKFERRY_OPERATIONS_URL ?? "http://127.0.0.1:5174",
      rewrite: (path: string) => path.replace(/^\/apps\/operations/, ""),
    },
    "/apps/management": {
      target: env.HOOKFERRY_MANAGEMENT_APP_URL ?? "http://127.0.0.1:5175",
      rewrite: (path: string) => path.replace(/^\/apps\/management/, ""),
    },
    // changeOrigin: the edge answers only its own host names.
    "/api": { target: dashboard, changeOrigin: true },
    "/auth": { target: dashboard, changeOrigin: true },
  };
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Remotes are not configured here: the Shell registers them at runtime from /config/remotes.json.
      // Tests render the Shell without federation.
      mode !== "test" && federation({ name: "shell", remotes: {}, shared, dts: false }),
    ],
    server: { ...server, proxy },
    preview: { ...server, proxy },
    test: {
      environment: "jsdom",
      setupFiles: ["./vitest.setup.ts"],
    },
  };
});
