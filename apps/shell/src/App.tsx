import { Button } from "@hookferry/ui";

export function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 p-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">HookFerry</h1>
        <p className="text-muted-foreground">
          Webhook gateway dashboard. The Mini Apps load here once Module Federation is in place.
        </p>
      </header>
      <div>
        <Button asChild>
          <a href="/operations">Open Operations</a>
        </Button>
      </div>
    </main>
  );
}
