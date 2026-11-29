import { Button } from "@hookferry/ui";
import { Link, NavLink, Route, Routes } from "react-router";
import type { MiniAppProps } from "./federation/contract";
import { MiniAppSlot } from "./federation/MiniAppSlot";

// No login yet (M1-3): a placeholder session view and no-op callbacks fill the contract for the spike.
const operationsProps: MiniAppProps = {
  contractVersion: 1,
  basePath: "/operations",
  session: { username: "spike", roles: [] },
  onUnauthorized: () => undefined,
  telemetry: {},
};

export function App() {
  return (
    <div className="min-h-screen">
      <header className="border-b">
        <nav aria-label="Main" className="mx-auto flex max-w-5xl items-center gap-6 p-4 text-sm">
          <NavLink to="/" end className="font-semibold">
            HookFerry
          </NavLink>
          <NavLink to="/operations">Operations</NavLink>
        </nav>
      </header>
      <Routes>
        <Route index element={<Home />} />
        <Route
          path="operations/*"
          element={<MiniAppSlot name="operations" label="Operations" appProps={operationsProps} />}
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
}

function Home() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">HookFerry</h1>
        <p className="text-muted-foreground">
          Webhook gateway dashboard. Mini Apps are loaded at runtime from the runtime manifest.
        </p>
      </header>
      <div>
        <Button asChild>
          <Link to="/operations">Open Operations</Link>
        </Button>
      </div>
    </main>
  );
}

function NotFound() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <p>
        This page does not exist.{" "}
        <Link to="/" className="underline underline-offset-4">
          Back to the start page
        </Link>
      </p>
    </main>
  );
}
