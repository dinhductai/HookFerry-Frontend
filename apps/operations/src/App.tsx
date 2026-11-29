import {
  Button,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hookferry/ui";
import { Link, Route, Routes, useParams } from "react-router";
import type { MiniAppProps } from "./contract";
import "./index.css";

/**
 * The Operations Mini App, exposed to the Shell as `operations/App`.
 *
 * It never creates a router: its routes are relative, so they render inside whichever router mounts the app —
 * the Shell's under /operations/* when federated, or the standalone one in main.tsx.
 */
export default function App({ basePath }: MiniAppProps) {
  return (
    <section data-mini-app="operations" className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
      <Routes>
        <Route index element={<EventsPage />} />
        <Route path="events/:eventId" element={<EventPage />} />
        <Route path="*" element={<NotFound basePath={basePath} />} />
      </Routes>
    </section>
  );
}

const columns = ["Event", "Endpoint", "Received", "Status"] as const;

function EventsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Events</h1>
      <Table>
        <TableCaption>Webhook events received by HookFerry</TableCaption>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column}>{column}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
              No events yet.{" "}
              <Link to="events/123" className="underline underline-offset-4">
                Open a sample event
              </Link>{" "}
              to try nested routes.
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </>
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
