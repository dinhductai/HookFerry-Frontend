import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Development servers listen on 127.0.0.1 only; 5173 is the Shell, 5174 Operations.
const server = { host: "127.0.0.1", port: 5173, strictPort: true };

// One copy of each in the page: the Shell provides them, the Mini Apps consume them.
const shared = {
  react: { singleton: true, requiredVersion: "^19.3.1" },
  "react-dom": { singleton: true, requiredVersion: "^19.3.1" },
  "react-router": { singleton: true, requiredVersion: "^8.5.3" },
};

export default defineConfig(({ mode }) => {
  // Integration mode for development, never the production routing (the edge's job, S13). On one origin, as in
  // production: /apps/operations/ comes from Operations' preview server (a production build, so its remoteEntry.js
  // works through this origin; see ADR 0002, L1), and /api/delivery from Delivery, since a federated Mini App's
  // requests go to the Shell page's origin. HOOKFERRY_OPERATIONS_URL and HOOKFERRY_DELIVERY_URL override the targets.
  const env = loadEnv(mode, ".", "HOOKFERRY_");
  const proxy = {
    "/apps/operations": {
      target: env.HOOKFERRY_OPERATIONS_URL ?? "http://127.0.0.1:5174",
      rewrite: (path: string) => path.replace(/^\/apps\/operations/, ""),
    },
    "/api/delivery": { target: env.HOOKFERRY_DELIVERY_URL ?? "http://127.0.0.1:8093" },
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
