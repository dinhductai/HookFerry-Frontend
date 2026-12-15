import type { ApiError, Session } from "@hookferry/api-client";
import { Alert, Button, cn, CopyButton } from "@hookferry/ui";
import { useMemo, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router";
import type { MiniAppProps } from "./federation/contract";
import { MiniAppSlot } from "./federation/MiniAppSlot";
import { SessionProvider } from "./session/SessionProvider";
import { useSession } from "./session/sessionContext";
import { SignInPage } from "./session/SignInPage";

/** The Mini Apps the Shell links to and mounts, in navigation order: manifest name, label and base path. */
const MINI_APPS = [
  { name: "operations", label: "Operations", basePath: "/operations" },
  { name: "management", label: "Management", basePath: "/management" },
] as const;

/** The Shell with its session context: every page but the sign-in page needs a signed-in user (M1-3). */
export function App() {
  return (
    <SessionProvider>
      <ShellLayout />
    </SessionProvider>
  );
}

/**
 * The Shell's page: a skip link, the top bar with the main navigation and the signed-in user, and the only <main>
 * landmark, in which the sign-in page, the start page or a Mini App renders. The content is at most 1440 px wide, for
 * dense tables.
 */
function ShellLayout() {
  const { state } = useSession();
  const signedIn = state.status === "signed-in" ? state.session : undefined;
  const [signOutFailure, setSignOutFailure] = useState<ApiError>();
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
          {signedIn && (
            <nav aria-label="Main" className="flex gap-5">
              {MINI_APPS.map((app) => (
                <NavLink
                  key={app.name}
                  to={app.basePath}
                  className={({ isActive }) =>
                    cn(
                      "-mb-px flex items-center border-b-2 text-sm font-medium transition-colors",
                      isActive
                        ? "border-foreground text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )
                  }
                >
                  {app.label}
                </NavLink>
              ))}
            </nav>
          )}
          {signedIn && (
            <UserMenu
              session={signedIn}
              onSignOutFailed={setSignOutFailure}
              onSignOutStarted={() => {
                setSignOutFailure(undefined);
              }}
            />
          )}
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-[1440px] px-4 py-6 outline-none md:px-6"
      >
        {signOutFailure && (
          <Alert tone="danger" icon="warning" title="Sign-out failed" className="mb-6">
            <p>You are still signed in. Try again.</p>
            <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              Correlation ID <span className="font-mono">{signOutFailure.correlationId}</span>
              <CopyButton value={signOutFailure.correlationId} label="correlation ID" />
            </p>
          </Alert>
        )}
        <Routes>
          <Route path="login" element={<SignInPage />} />
          <Route path="*" element={<SignedInRoutes />} />
        </Routes>
      </main>
    </div>
  );
}

/** The header's user name and Sign out button. After a sign-out, the sign-in page says how it went. */
function UserMenu({
  session,
  onSignOutStarted,
  onSignOutFailed,
}: {
  session: Session;
  onSignOutStarted: () => void;
  onSignOutFailed: (failure: ApiError) => void;
}) {
  const { signOut } = useSession();
  const [signingOut, setSigningOut] = useState(false);
  return (
    <div className="ml-auto flex items-center gap-3">
      <span className="text-sm text-muted-foreground">
        Signed in as <span className="font-medium text-foreground">{session.username}</span>
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={signingOut}
        onClick={() => {
          setSigningOut(true);
          onSignOutStarted();
          void signOut().then((failure) => {
            setSigningOut(false);
            if (failure) {
              onSignOutFailed(failure);
            }
          });
        }}
      >
        Sign out
      </Button>
    </div>
  );
}

/**
 * Every page but `/login`. While the session is checked it shows a status; without a session it goes to the sign-in
 * page, which remembers where the user was; when the BFF cannot answer, it says so with Retry.
 */
function SignedInRoutes() {
  const { state, recheck } = useSession();
  const location = useLocation();
  const session = state.status === "signed-in" ? state.session : undefined;
  // A Mini App's 401: the Shell asks the BFF again, and the sign-in page follows if the session is gone.
  const appProps = useMemo(
    () =>
      session &&
      MINI_APPS.map((app): MiniAppProps => ({
        contractVersion: 1,
        basePath: app.basePath,
        session: { username: session.username, roles: session.roles },
        onUnauthorized: () => {
          void recheck();
        },
        telemetry: {},
      })),
    [session, recheck],
  );

  switch (state.status) {
    case "checking":
      return <p role="status">Checking your session…</p>;
    case "signed-out": {
      if (state.signOut) {
        return <Navigate to={`/login?signedOut=${state.signOut}`} replace />;
      }
      const returnTo = location.pathname + location.search + location.hash;
      return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
    }
    case "unavailable":
      return (
        <Alert
          tone="danger"
          icon="warning"
          title="Couldn't check your session"
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void recheck();
              }}
            >
              Try again
            </Button>
          }
        >
          <p>
            {state.error.kind === "http" && state.error.status === 503
              ? "HookFerry's session store is unavailable. Try again in a moment."
              : "HookFerry didn't answer as expected. Try again in a moment."}
          </p>
          <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            Correlation ID <span className="font-mono">{state.error.correlationId}</span>
            <CopyButton value={state.error.correlationId} label="correlation ID" />
          </p>
        </Alert>
      );
    case "signed-in":
      return (
        <Routes>
          <Route index element={<Home />} />
          {MINI_APPS.map((app, index) => {
            const props = appProps?.[index];
            return (
              <Route
                key={app.name}
                path={`${app.basePath.slice(1)}/*`}
                element={
                  props && <MiniAppSlot name={app.name} label={app.label} appProps={props} />
                }
              />
            );
          })}
          <Route path="*" element={<NotFound />} />
        </Routes>
      );
  }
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
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/operations">Open Operations</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/management">Open Management</Link>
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
