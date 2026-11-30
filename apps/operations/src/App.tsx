import { Button } from "@hookferry/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, Route, Routes, useParams } from "react-router";
import type { MiniAppProps } from "./contract";
import { EventListPage } from "./events/EventListPage";
import { createOperationsQueryClient } from "./queryClient";
import "./index.css";

/**
 * The Operations Mini App, exposed to the Shell as `operations/App`.
 *
 * It never creates a router: its routes are relative, so they render inside whichever router mounts the app —
 * the Shell's under /operations/* when federated, or the standalone one in main.tsx.
 *
 * It owns its server state: one QueryClient per mounted app, kept for the app's lifetime and shared with nobody.
 */
export default function App({ basePath, onUnauthorized }: MiniAppProps) {
  // The QueryClient is created once; it reaches the latest callback the Shell passed through this ref.
  const latestOnUnauthorized = useRef(onUnauthorized);
  useEffect(() => {
    latestOnUnauthorized.current = onUnauthorized;
  }, [onUnauthorized]);
  const [queryClient] = useState(() =>
    createOperationsQueryClient(() => {
      latestOnUnauthorized.current();
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <div data-mini-app="operations" className="flex flex-col gap-6">
        <Routes>
          <Route index element={<EventListPage />} />
          <Route path="events/:eventId" element={<EventPage />} />
          <Route path="*" element={<NotFound basePath={basePath} />} />
        </Routes>
      </div>
    </QueryClientProvider>
  );
}

function EventPage() {
  const { eventId } = useParams();
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Event {eventId}</h1>
      <div>
        <Button asChild variant="outline">
          <Link to="..">Back to events</Link>
        </Button>
      </div>
    </>
  );
}

function NotFound({ basePath }: { basePath: string }) {
  return (
    <p>
      This page does not exist in Operations.{" "}
      <Link to={basePath} className="underline underline-offset-4">
        Back to events
      </Link>
    </p>
  );
}
