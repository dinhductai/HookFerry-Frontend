import { Button } from "@hookferry/ui";
import { Component, lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { useSession } from "../session/sessionContext";
import type { MiniAppProps } from "./contract";
import { loadMiniApp } from "./loadMiniApp";

type MiniAppSlotProps = {
  /** The Mini App's name in the runtime manifest, for example "operations". */
  name: string;
  /** The name users see, for example "Operations". */
  label: string;
  appProps: MiniAppProps;
};

/**
 * Renders a Mini App loaded at runtime inside its own error boundary. If it cannot be loaded or crashes, a
 * fallback with Retry replaces only this slot; the rest of the Shell keeps working. Retry loads the Mini App
 * again without reloading the page.
 *
 * The Mini App belongs to one session (M1-4): when the session's epoch changes, it is unmounted and mounted afresh,
 * so whatever it held, its QueryClient included, is gone, and its requests still in flight are aborted.
 */
export function MiniAppSlot({ name, label, appProps }: MiniAppSlotProps) {
  const { epoch } = useSession();
  const [attempt, setAttempt] = useState(0);
  const RemoteApp = useMemo(
    () => lazy(async () => ({ default: await loadMiniApp(name, attempt) })),
    [name, attempt],
  );

  return (
    <MiniAppBoundary
      key={`${String(epoch)}:${String(attempt)}`}
      label={label}
      onRetry={() => {
        setAttempt((previous) => previous + 1);
      }}
    >
      <Suspense fallback={<p role="status">Loading {label}…</p>}>
        <RemoteApp {...appProps} />
      </Suspense>
    </MiniAppBoundary>
  );
}

type BoundaryProps = { label: string; onRetry: () => void; children: ReactNode };

class MiniAppBoundary extends Component<BoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) {
      return this.props.children;
    }
    return (
      <section role="alert" className="flex flex-col items-start gap-3">
        <h1 className="text-xl font-semibold">{this.props.label} is unavailable</h1>
        <p className="text-muted-foreground">
          It could not be loaded. The rest of HookFerry still works.
        </p>
        <Button onClick={this.props.onRetry}>Retry</Button>
      </section>
    );
  }
}
