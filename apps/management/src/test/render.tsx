import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { vi } from "vitest";
import App from "../App";
import type { MiniAppProps } from "../contract";

/** Mounts Management the way the Shell does: inside the host's router, under /management/*, with the contract props. */
export function renderManagementAt(path: string, onUnauthorized = vi.fn()) {
  const props: MiniAppProps = {
    contractVersion: 1,
    basePath: "/management",
    session: { username: "test", roles: ["hookferry-admin"] },
    onUnauthorized,
    telemetry: {},
  };
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/management/*" element={<App {...props} />} />
      </Routes>
    </MemoryRouter>,
  );
  return { ...view, onUnauthorized };
}
