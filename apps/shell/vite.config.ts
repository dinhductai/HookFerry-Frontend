import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Development servers listen on 127.0.0.1 only; 5173 is the Shell, 5174 Operations.
const server = { host: "127.0.0.1", port: 5173, strictPort: true };

// One copy of each in the page: the Shell provides them, the Mini Apps consume them.
const shared = {
  react: { singleton: true, requiredVersion: "^19.3.1" },
  "react-dom": { singleton: true, requiredVersion: "^19.3.1" },
  "react-router": { singleton: true, requiredVersion: "^8.5.3" },
};

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    // Remotes are not configured here: the Shell registers them at runtime from /config/remotes.json.
    // Tests render the Shell without federation.
    mode !== "test" && federation({ name: "shell", remotes: {}, shared, dts: false }),
  ],
  // In development the Shell loads Operations only when a build is served at /apps/operations/ (spike/compose.yml);
  // develop Operations standalone. See docs/adr/0002-module-federation-spike.md, limitation L1.
  server,
  preview: server,
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
  },
}));
