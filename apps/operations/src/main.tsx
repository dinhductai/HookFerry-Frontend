// Standalone mode only (pnpm --filter @hookferry/operations dev): Operations creates its own router here.
// When federated, the Shell renders App inside the Shell's router, and this file is not loaded.
import { followSystemColorScheme } from "@hookferry/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import App from "./App";
import type { MiniAppProps } from "./contract";

const standaloneProps: MiniAppProps = {
  contractVersion: 1,
  basePath: "/operations",
  session: { username: "standalone", roles: [] },
  onUnauthorized: () => undefined,
  telemetry: {},
};

const root = document.getElementById("root");
if (!root) {
  throw new Error("index.html has no #root element");
}

// What the Shell does when it hosts Operations, so the app looks the same here: the theme follows the system, and the
// app renders inside one <main>. When federated, the Shell owns both.
followSystemColorScheme();

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <main id="main" className="mx-auto max-w-[1440px] px-4 py-6 md:px-6">
        <Routes>
          <Route path="/operations/*" element={<App {...standaloneProps} />} />
          <Route path="*" element={<Navigate to="/operations" replace />} />
        </Routes>
      </main>
    </BrowserRouter>
  </StrictMode>,
);
