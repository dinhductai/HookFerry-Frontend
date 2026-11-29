// Standalone mode only (pnpm --filter @hookferry/operations dev): Operations creates its own router here.
// When federated, the Shell renders App inside the Shell's router, and this file is not loaded.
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

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/operations/*" element={<App {...standaloneProps} />} />
        <Route path="*" element={<Navigate to="/operations" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
