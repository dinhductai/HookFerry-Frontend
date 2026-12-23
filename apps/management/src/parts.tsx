import type { EndpointStatus } from "@hookferry/api-client";
import {
  Alert,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  StatusBadge,
  type IconName,
  type StatusTone,
} from "@hookferry/ui";
import { useId, type ReactNode } from "react";
import type { ErrorView } from "./errors";
import { ProblemAlert } from "./ProblemAlert";
import { isLoopbackDestination } from "./validation";

const STATUS_LOOKS: Record<EndpointStatus, { label: string; tone: StatusTone; icon: IconName }> = {
  ACTIVE: { label: "Active", tone: "success", icon: "check-circle" },
  DISABLED: { label: "Disabled", tone: "neutral", icon: "pause-circle" },
  DELETED: { label: "Deleted", tone: "neutral", icon: "ban" },
};

/** An endpoint's status in words, with a tone and an icon, never by colour alone. */
export function EndpointStatusBadge({ status }: { status: EndpointStatus }) {
  const look = STATUS_LOOKS[status];
  return (
    <StatusBadge tone={look.tone} icon={look.icon}>
      {look.label}
    </StatusBadge>
  );
}

/** A labelled text field with its hint and the reason its value is refused, wired for screen readers. */
export function Field({
  label,
  name,
  defaultValue,
  problem,
  hint,
  type = "text",
  inputMode,
  onChange,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  problem?: string;
  hint?: ReactNode;
  type?: "text" | "url";
  inputMode?: "numeric";
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const problemId = `${id}-problem`;
  const describedBy = [hint ? hintId : undefined, problem ? problemId : undefined]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <Input
        id={id}
        name={name}
        type={type}
        inputMode={inputMode}
        defaultValue={defaultValue}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={problem ? true : undefined}
        aria-describedby={describedBy || undefined}
        onChange={
          onChange
            ? (event) => {
                onChange(event.target.value);
              }
            : undefined
        }
      />
      {hint && (
        <div id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </div>
      )}
      {problem && (
        <p id={problemId} className="text-xs text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}

/**
 * FR-10: Delivery runs in a container, so localhost there is Delivery itself. Shown while the destination typed points
 * at the loopback address.
 */
export function LoopbackHint({ destination }: { destination: string }) {
  if (!isLoopbackDestination(destination)) return null;
  return (
    <Alert
      tone="warning"
      icon="warning"
      title="localhost is Delivery's own container"
      role="status"
    >
      <p>
        HookFerry delivers from inside Docker, where localhost and 127.0.0.1 are the Delivery
        container itself, not your machine. To reach a service running on your machine, use{" "}
        <span className="font-mono">host.docker.internal</span> instead, and make sure that host is
        in <span className="font-mono">HOOKFERRY_DELIVERY_ALLOWED_HOSTS</span>.
      </p>
    </Alert>
  );
}

/** A modal confirmation for a change that cannot be undone, with the failure shown inside it. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  pending: boolean;
  error: ErrorView | undefined;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-col gap-2">{description}</div>
          </DialogDescription>
        </DialogHeader>
        {error && <ProblemAlert view={error} />}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={pending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" variant="destructive" disabled={pending} onClick={onConfirm}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A loading line for a screen's data, announced politely. */
export function Loading({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {children}
    </p>
  );
}
