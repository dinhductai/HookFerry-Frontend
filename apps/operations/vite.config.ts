import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Development servers listen on 127.0.0.1 only; 5173 is the Shell, 5174 Operations.
const server = { host: "127.0.0.1", port: 5174, strictPort: true };

// One copy of each in the page: the Shell provides them, the Mini Apps consume them.
const shared = {
  react: { singleton: true, requiredVersion: "^19.3.1" },
  "react-dom": { singleton: true, requiredVersion: "^19.3.1" },
  "react-router": { singleton: true, requiredVersion: "^8.5.3" },
};

export default defineConfig(({ mode }) => ({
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
  server,
  preview: server,
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
  },
}));
