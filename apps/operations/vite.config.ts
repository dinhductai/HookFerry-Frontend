import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Development servers listen on 127.0.0.1 only; 5173 is the Shell, 5174 Operations.
const server = { host: "127.0.0.1", port: 5174, strictPort: true };

// One copy of each in the page: the Shell provides them, the Mini Apps consume them.
const shared = {
  react: { singleton: true, requiredVersion: "^19.3.1" },
  "react-dom": { singleton: true, requiredVersion: "^19.3.1" },
  "react-router": { singleton: true, requiredVersion: "^8.5.3" },
};

export default defineConfig(({ mode }) => {
  // Development only, never the production routing (the edge's job, S13): the browser calls /api/delivery on the
  // page's own origin, and Vite forwards it to Delivery on this machine. HOOKFERRY_DELIVERY_URL (from the environment
  // or a git-ignored .env file) overrides the address; it stays in this config and never reaches the browser's code.
  const env = loadEnv(mode, ".", "HOOKFERRY_");
  const proxy = {
    "/api/delivery": { target: env.HOOKFERRY_DELIVERY_URL ?? "http://127.0.0.1:8093" },
  };
  return {
    // Relative URLs, so the remote's chunks and CSS resolve under whatever prefix serves it (/apps/operations/).
    base: "./",
    plugins: [
      react(),
      tailwindcss(),
      // Tests render App directly, without federation.
      mode !== "test" &&
        federation({
          name: "operations",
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
