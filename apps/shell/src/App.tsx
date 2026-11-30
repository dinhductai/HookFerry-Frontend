import { Button, cn } from "@hookferry/ui";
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

/**
 * The Shell's page: a skip link, the top bar with the main navigation, and the only <main> landmark, in which the
 * start page or a Mini App renders. The content is at most 1440 px wide, for dense tables.
 */
export function App() {
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to main content
      </a>
      <header className="h-12 border-b bg-card">
        <div className="mx-auto flex h-full max-w-[1440px] items-stretch gap-7 px-4 md:px-6">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span
              aria-hidden="true"
              className="relative size-[18px] rounded-sm bg-foreground after:absolute after:inset-x-1 after:top-2 after:h-0.5 after:rounded-full after:bg-background"
            />
            HookFerry
          </Link>
          <nav aria-label="Main" className="flex gap-5">
            <NavLink
              to="/operations"
              className={({ isActive }) =>
                cn(
                  "-mb-px flex items-center border-b-2 text-sm font-medium transition-colors",
                  isActive
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )
              }
            >
              Operations
            </NavLink>
          </nav>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-[1440px] px-4 py-6 outline-none md:px-6"
      >
        <Routes>
          <Route index element={<Home />} />
          <Route
            path="operations/*"
            element={
              <MiniAppSlot name="operations" label="Operations" appProps={operationsProps} />
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  );
}

function Home() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold tracking-tight">HookFerry</h1>
        <p className="text-muted-foreground">
          Webhook gateway dashboard. Mini Apps are loaded at runtime from the runtime manifest.
        </p>
      </header>
      <div>
        <Button asChild>
          <Link to="/operations">Open Operations</Link>
        </Button>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <p>
      This page does not exist.{" "}
      <Link to="/" className="underline underline-offset-4">
        Back to the start page
      </Link>
    </p>
  );
}
