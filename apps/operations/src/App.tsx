import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hookferry/ui";

const columns = ["Event", "Endpoint", "Received", "Status"] as const;

export function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 p-8">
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
              No events yet
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </main>
  );
}
