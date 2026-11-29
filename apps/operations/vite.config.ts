import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Development servers listen on 127.0.0.1 only; 5173 is the Shell, 5174 Operations.
const server = { host: "127.0.0.1", port: 5174, strictPort: true };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server,
  preview: server,
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
  },
});
