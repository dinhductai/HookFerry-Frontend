import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { vi } from "vitest";
import App from "../App";
import type { MiniAppProps } from "../contract";

/** Mounts Operations the way the Shell does: inside the host's router, under /operations/*, with the contract props. */
export function renderOperationsAt(path: string, onUnauthorized = vi.fn()) {
  const props: MiniAppProps = {
    contractVersion: 1,
    basePath: "/operations",
    session: { username: "test", roles: [] },
    onUnauthorized,
    telemetry: {},
  };
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/operations/*" element={<App {...props} />} />
      </Routes>
    </MemoryRouter>,
  );
  return { ...view, onUnauthorized };
}
