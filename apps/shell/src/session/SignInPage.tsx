import { safeReturnTo, signInUrl } from "@hookferry/api-client";
import { Alert, Button } from "@hookferry/ui";
import { Navigate, useSearchParams } from "react-router";
import { useSession } from "./sessionContext";

/**
 * The BFF's fixed sign-in error codes (`/login?error=…`) and what each means for the user. The code is never shown
 * as text: an unknown one gets the general message.
 */
const SIGN_IN_ERRORS: Record<string, { title: string; message: string }> = {
  "provider-unavailable": {
    title: "The sign-in service is unavailable",
    message: "HookFerry couldn't reach Keycloak. Try again in a moment.",
  },
  "session-store-unavailable": {
    title: "HookFerry can't start a session",
    message: "Its session store is unavailable. Try again in a moment.",
  },
  "sign-in-failed": {
    title: "The sign-in didn't complete",
    message: "Try again. If it keeps failing, check HookFerry's BFF logs.",
  },
};

const UNKNOWN_SIGN_IN_ERROR = {
  title: "The sign-in didn't complete",
  message: "Try again.",
};

/**
 * `/login`: one Sign in button, which sends the browser to the BFF's sign-in and, after Keycloak, back to `returnTo`.
 * The page never starts the sign-in by itself, so a failing sign-in cannot loop.
 */
export function SignInPage() {
  const { state } = useSession();
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get("returnTo") ?? "/");

  if (state.status === "signed-in") {
    return <Navigate to={returnTo} replace />;
  }

  const errorCode = params.get("error");
  const error =
    errorCode === null ? undefined : (SIGN_IN_ERRORS[errorCode] ?? UNKNOWN_SIGN_IN_ERROR);
  const signedOut = params.get("signedOut");

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 pt-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold tracking-tight">Sign in to HookFerry</h1>
        <p className="text-muted-foreground">
          You sign in with your HookFerry account on the sign-in service, then come back here.
        </p>
      </header>
      {error && (
        <Alert tone="danger" icon="warning" title={error.title}>
          <p>{error.message}</p>
        </Alert>
      )}
      {signedOut === "complete" && (
        <Alert tone="neutral" icon="check-circle" title="You signed out" role="status" />
      )}
      {signedOut === "partial" && (
        <Alert tone="warning" icon="warning" title="You signed out of HookFerry only" role="status">
          <p>
            The sign-in service couldn't be reached, so your session there may remain: the next
            sign-in may not ask for your password. Close the browser to end it.
          </p>
        </Alert>
      )}
      <div>
        <Button asChild>
          <a href={signInUrl(returnTo)}>Sign in</a>
        </Button>
      </div>
    </div>
  );
}
