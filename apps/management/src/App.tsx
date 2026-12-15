import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, Route, Routes } from "react-router";
import { BasePathContext } from "./basePath";
import type { MiniAppProps } from "./contract";
import { EndpointPage } from "./endpoints/EndpointPage";
import { ProjectPage } from "./projects/ProjectPage";
import { ProjectsPage } from "./projects/ProjectsPage";
import { createManagementQueryClient } from "./queryClient";
import "./index.css";

/**
 * The Management Mini App, exposed to the Shell as `management/App` (M1-5): projects and their endpoints.
 *
 * Like Operations, it never creates a router (its routes are relative, under the Shell's /management/*), and it owns
 * its server state: one QueryClient per mounted app, shared with nobody.
 */
export default function App({ basePath, onUnauthorized }: MiniAppProps) {
  // The QueryClient is created once; it reaches the latest callback the Shell passed through this ref.
  const latestOnUnauthorized = useRef(onUnauthorized);
  useEffect(() => {
    latestOnUnauthorized.current = onUnauthorized;
  }, [onUnauthorized]);
  const [queryClient] = useState(() =>
    createManagementQueryClient(() => {
      latestOnUnauthorized.current();
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <BasePathContext value={basePath}>
        <div data-mini-app="management" className="flex flex-col gap-6">
          <Routes>
            <Route index element={<ProjectsPage />} />
            <Route path="projects/:projectId" element={<ProjectPage />} />
            <Route path="endpoints/:endpointId" element={<EndpointPage />} />
            <Route path="*" element={<NotFound basePath={basePath} />} />
          </Routes>
        </div>
      </BasePathContext>
    </QueryClientProvider>
  );
}

function NotFound({ basePath }: { basePath: string }) {
  return (
    <p>
      This page does not exist in Management.{" "}
      <Link to={basePath} className="underline underline-offset-4">
        Back to projects
      </Link>
    </p>
  );
}
