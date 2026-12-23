import {
  DELIVERY_MAXIMA,
  isResourceId,
  type DeliverySettings,
  type Endpoint,
} from "@hookferry/api-client";
import { Button, CopyButton } from "@hookferry/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type SubmitEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useBasePath } from "../basePath";
import { describeError, isConflict } from "../errors";
import { ConfirmDialog, EndpointStatusBadge, Field, Loading, LoopbackHint } from "../parts";
import { ProblemAlert } from "../ProblemAlert";
import {
  managementKeys,
  useChangeEndpoint,
  useDeleteEndpoint,
  useEditEndpoint,
  useEndpoint,
} from "../queries";
import {
  destinationProblem,
  formText,
  ingestUrl,
  nameProblem,
  wholeNumberProblem,
} from "../validation";

/** One endpoint: its ingest URL, its settings, and the changes it allows. */
export function EndpointPage() {
  // The route only matches with the parameter.
  const endpointId = useParams().endpointId ?? "";
  const valid = isResourceId(endpointId);
  const endpoint = useEndpoint(endpointId, valid);

  if (!valid) {
    return (
      <ProblemAlert
        view={{
          title: "This isn't a valid endpoint ID",
          message: "Endpoint IDs are UUIDs. Open the endpoint from its project instead.",
          retryable: false,
        }}
        action={<BackLink />}
      />
    );
  }
  if (endpoint.isPending) return <Loading>Loading the endpoint…</Loading>;
  if (endpoint.isError) {
    return (
      <ProblemAlert
        view={describeError(endpoint.error, "Couldn't load the endpoint")}
        onRetry={() => void endpoint.refetch()}
        action={<BackLink />}
      />
    );
  }
  return <EndpointView endpoint={endpoint.data} />;
}

function BackLink({ projectId }: { projectId?: string }) {
  const basePath = useBasePath();
  return (
    <Link
      to={projectId ? `${basePath}/projects/${projectId}` : basePath}
      className="text-sm underline underline-offset-4"
    >
      {projectId ? "Back to the project" : "Back to projects"}
    </Link>
  );
}

function EndpointView({ endpoint }: { endpoint: Endpoint }) {
  // Lives here, not in the form: a save remounts the form at the new version, and its outcome must survive that.
  const edit = useEditEndpoint();
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <BackLink projectId={endpoint.projectId} />
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">
          {endpoint.name}
        </h1>
        <EndpointStatusBadge status={endpoint.status} />
      </header>
      <IngestUrl endpoint={endpoint} />
      {/* A new version (after a save, or a reload after a conflict) starts the form from the stored values. */}
      <SettingsForm key={endpoint.version} endpoint={endpoint} edit={edit} />
      <Changes endpoint={endpoint} />
    </div>
  );
}

/** FR-7: the URL to give the provider. Its token is the only credential, so it is shown as a secret. */
function IngestUrl({ endpoint }: { endpoint: Endpoint }) {
  const url = ingestUrl(endpoint.ingestToken);
  return (
    <section
      aria-labelledby="ingest-heading"
      className="flex flex-col gap-2 rounded-lg border bg-card p-4"
    >
      <h2 id="ingest-heading" className="text-base font-semibold">
        Ingest URL
      </h2>
      <p className="flex items-center gap-2">
        <code className="min-w-0 rounded-sm bg-subtle px-2 py-1 font-mono text-sm [overflow-wrap:anywhere]">
          {url}
        </code>
        <CopyButton value={url} label="ingest URL" />
      </p>
      <p className="text-xs text-muted-foreground">
        Send webhooks to it with POST. Anyone who has it can send webhooks to this endpoint: keep it
        secret, and rotate the token if it leaks. The port is the edge&apos;s webhook port, 8081
        unless HOOKFERRY_WEBHOOK_PORT changed it.
      </p>
      {endpoint.status === "DISABLED" && (
        <p className="text-sm">
          This endpoint is disabled: HookFerry refuses its webhooks with 404 until it is enabled.
        </p>
      )}
    </section>
  );
}

type Problems = Partial<Record<"name" | "destinationUrl" | keyof DeliverySettings, string>>;

/** The delivery settings (M2-2), in the order the form shows them. */
const DELIVERY_FIELDS: { name: keyof DeliverySettings; label: string; hint: string }[] = [
  {
    name: "maxAttempts",
    label: "Attempts",
    hint: "How often a webhook is sent at most, the first time included. No attempt starts more than 72 hours after the first. 1 to 20.",
  },
  {
    name: "timeoutSeconds",
    label: "Timeout in seconds",
    hint: "How long one attempt waits for the destination's answer. 1 to 30.",
  },
  {
    name: "maxConcurrentAttempts",
    label: "Requests at once",
    hint: "How many webhooks are sent to the destination at the same moment at most. 1 to 16.",
  },
];

/**
 * Name, destination and delivery settings. Only the fields that changed are sent, at the version this page read. The saved destination is
 * write-only (M1-7): the page shows its display form, `https://host/…`, and a new one replaces it whole.
 */
function SettingsForm({
  endpoint,
  edit,
}: {
  endpoint: Endpoint;
  edit: ReturnType<typeof useEditEndpoint>;
}) {
  const client = useQueryClient();
  const [problems, setProblems] = useState<Problems>({});
  const [destination, setDestination] = useState("");
  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    edit.reset();
    const name = formText(event.currentTarget, "name").trim();
    const destinationUrl = formText(event.currentTarget, "destinationUrl").trim();
    const refused: Problems = {
      name: nameProblem(name),
      destinationUrl: destinationUrl === "" ? undefined : destinationProblem(destinationUrl),
    };
    const delivery: Partial<DeliverySettings> = {};
    for (const { name: setting } of DELIVERY_FIELDS) {
      const text = formText(event.currentTarget, setting);
      refused[setting] = wholeNumberProblem(text, DELIVERY_MAXIMA[setting]);
      if (Number(text) !== endpoint[setting]) delivery[setting] = Number(text);
    }
    setProblems(refused);
    if (Object.values(refused).some(Boolean)) return;
    const fields = {
      ...(name !== endpoint.name ? { name } : {}),
      ...(destinationUrl !== "" ? { destinationUrl } : {}),
      ...delivery,
    };
    if (Object.keys(fields).length === 0) return;
    edit.mutate(
      { endpoint, fields },
      {
        onError: (error) => {
          if (isConflict(error)) {
            void client.invalidateQueries({ queryKey: managementKeys.endpoint(endpoint.id) });
          }
        },
      },
    );
  };
  return (
    <section aria-labelledby="settings-heading" className="flex flex-col gap-3">
      <h2 id="settings-heading" className="text-base font-semibold">
        Settings
      </h2>
      <form
        onSubmit={onSubmit}
        noValidate
        aria-labelledby="settings-heading"
        className="flex flex-col gap-4 rounded-lg border bg-card p-4"
      >
        <Field label="Name" name="name" defaultValue={endpoint.name} problem={problems.name} />
        <dl className="flex flex-col gap-1.5">
          <dt className="text-sm font-medium">Destination</dt>
          <dd className="font-mono text-[13px] [overflow-wrap:anywhere]">{endpoint.destination}</dd>
          <dd className="text-xs text-muted-foreground">
            Its path and query are not shown once saved: they may hold credentials.
          </dd>
        </dl>
        <Field
          label="Change destination"
          name="destinationUrl"
          type="url"
          problem={problems.destinationUrl}
          hint="Leave it empty to keep the destination. A new URL replaces it whole, cancels the deliveries still queued for the old one, and new webhooks go to the new one."
          onChange={setDestination}
        />
        <LoopbackHint destination={destination} />
        {DELIVERY_FIELDS.map(({ name, label, hint }) => (
          <Field
            key={name}
            label={label}
            name={name}
            inputMode="numeric"
            defaultValue={String(endpoint[name])}
            problem={problems[name]}
            hint={hint}
          />
        ))}
        {edit.isError && (
          <ProblemAlert view={describeError(edit.error, "Couldn't save the endpoint", "change")} />
        )}
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={edit.isPending}>
            {edit.isPending ? "Saving…" : "Save"}
          </Button>
          {edit.isSuccess && (
            <p role="status" className="text-sm text-muted-foreground">
              Saved.
            </p>
          )}
        </div>
      </form>
    </section>
  );
}

/** Disable or enable, rotate the token, delete. The irreversible ones ask first. */
function Changes({ endpoint }: { endpoint: Endpoint }) {
  const basePath = useBasePath();
  const navigate = useNavigate();
  const client = useQueryClient();
  const change = useChangeEndpoint();
  const remove = useDeleteEndpoint();
  const [dialog, setDialog] = useState<"rotate" | "delete">();
  const reloadOnConflict = (error: unknown) => {
    if (isConflict(error)) {
      void client.invalidateQueries({ queryKey: managementKeys.endpoint(endpoint.id) });
    }
  };
  const toggle = endpoint.status === "ACTIVE" ? "disable" : "enable";
  return (
    <section aria-labelledby="changes-heading" className="flex flex-col gap-3">
      <h2 id="changes-heading" className="text-base font-semibold">
        Changes
      </h2>
      <div className="flex flex-col gap-4 rounded-lg border bg-card p-4">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={change.isPending}
            onClick={() => {
              change.mutate({ endpoint, action: toggle }, { onError: reloadOnConflict });
            }}
          >
            {toggle === "disable" ? "Disable endpoint" : "Enable endpoint"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              change.reset();
              setDialog("rotate");
            }}
          >
            Rotate token
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              remove.reset();
              setDialog("delete");
            }}
          >
            Delete endpoint
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Disabling refuses new webhooks and cancels the deliveries still queued; a delivery already
          being sent finishes. Ingestion and Delivery apply each change within about a second.
        </p>
        {change.isError && dialog === undefined && (
          <ProblemAlert
            view={describeError(change.error, `Couldn't ${toggle} the endpoint`, "change")}
          />
        )}
      </div>
      <ConfirmDialog
        open={dialog === "rotate"}
        onOpenChange={(open) => {
          setDialog(open ? "rotate" : undefined);
        }}
        title="Rotate the token?"
        description={
          <>
            <p>The endpoint gets a new ingest URL. Update the provider to send to it.</p>
            <p>
              The old URL stops working as soon as Ingestion has the change, normally within a
              second. There is no grace period: webhooks sent to the old URL after that are refused.
            </p>
          </>
        }
        confirmLabel="Rotate token"
        pendingLabel="Rotating…"
        pending={change.isPending}
        error={
          change.isError
            ? describeError(change.error, "Couldn't rotate the token", "change")
            : undefined
        }
        onConfirm={() => {
          change.mutate(
            { endpoint, action: "rotate-token" },
            {
              onSuccess: () => {
                setDialog(undefined);
              },
              onError: reloadOnConflict,
            },
          );
        }}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => {
          setDialog(open ? "delete" : undefined);
        }}
        title={`Delete the endpoint “${endpoint.name}”?`}
        description={
          <>
            <p>
              Its ingest URL stops working as soon as Ingestion has the change, normally within a
              second, and its queued deliveries are cancelled.
            </p>
            <p>Events already received stay visible in Operations. This cannot be undone.</p>
          </>
        }
        confirmLabel="Delete endpoint"
        pendingLabel="Deleting…"
        pending={remove.isPending}
        error={
          remove.isError
            ? describeError(remove.error, "Couldn't delete the endpoint", "change")
            : undefined
        }
        onConfirm={() => {
          remove.mutate(endpoint, {
            onSuccess: () => {
              setDialog(undefined);
              void navigate(`${basePath}/projects/${endpoint.projectId}`, { replace: true });
            },
            onError: reloadOnConflict,
          });
        }}
      />
    </section>
  );
}
