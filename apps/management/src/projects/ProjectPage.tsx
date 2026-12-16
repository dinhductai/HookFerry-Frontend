import { isResourceId, type Endpoint } from "@hookferry/api-client";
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
import { useState, type SubmitEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useBasePath } from "../basePath";
import { describeError } from "../errors";
import { EndpointStatusBadge, Field, Loading, LoopbackHint } from "../parts";
import { ProblemAlert } from "../ProblemAlert";
import { useCreateEndpoint, useEndpoints, useProject } from "../queries";
import { destinationProblem, formText, nameProblem } from "../validation";
import { DeleteProjectDialog, RenameProjectDialog } from "./ProjectsPage";

/** One project: its endpoints, and the form that adds one. */
export function ProjectPage() {
  // The route only matches with the parameter.
  const projectId = useParams().projectId ?? "";
  const basePath = useBasePath();
  const navigate = useNavigate();
  const valid = isResourceId(projectId);
  const project = useProject(projectId, valid);
  const endpoints = useEndpoints(projectId, valid);

  if (!valid) {
    return (
      <ProblemAlert
        view={{
          title: "This isn't a valid project ID",
          message: "Project IDs are UUIDs. Open the project from the list instead.",
          retryable: false,
        }}
        action={<BackToProjects />}
      />
    );
  }
  if (project.isPending) return <Loading>Loading the project…</Loading>;
  if (project.isError) {
    return (
      <ProblemAlert
        view={describeError(project.error, "Couldn't load the project")}
        onRetry={() => void project.refetch()}
        action={<BackToProjects />}
      />
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <BackToProjects />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">
          {project.data.name}
        </h1>
        <div className="flex gap-2">
          <RenameProjectDialog project={project.data} />
          <DeleteProjectDialog
            project={project.data}
            onDeleted={() => void navigate(basePath, { replace: true })}
          />
        </div>
      </header>
      <section aria-labelledby="endpoints-heading" className="flex flex-col gap-3">
        <h2 id="endpoints-heading" className="text-base font-semibold">
          Endpoints
        </h2>
        {endpoints.isPending ? (
          <Loading>Loading endpoints…</Loading>
        ) : endpoints.isError ? (
          <ProblemAlert
            view={describeError(endpoints.error, "Couldn't load the endpoints")}
            onRetry={() => void endpoints.refetch()}
          />
        ) : endpoints.data.endpoints.length === 0 ? (
          <p className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
            No endpoint yet. Add one below to get an ingest URL.
          </p>
        ) : (
          <EndpointTable endpoints={endpoints.data.endpoints} />
        )}
      </section>
      <CreateEndpointForm projectId={projectId} />
    </div>
  );
}

function BackToProjects() {
  const basePath = useBasePath();
  return (
    <Link to={basePath} className="text-sm underline underline-offset-4">
      Back to projects
    </Link>
  );
}

/** Names, statuses and destination hosts: tokens appear on each endpoint's own page, and no path or query anywhere. */
function EndpointTable({ endpoints }: { endpoints: readonly Endpoint[] }) {
  const basePath = useBasePath();
  return (
    <Table>
      <TableCaption className="sr-only">Endpoints of the project, by name</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Source</TableHead>
          <TableHead>Destination host</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {endpoints.map((endpoint) => (
          <TableRow key={endpoint.id}>
            <TableCell>
              <Link
                to={`${basePath}/endpoints/${endpoint.id}`}
                className="font-medium underline-offset-4 hover:underline"
              >
                {endpoint.name}
              </Link>
            </TableCell>
            <TableCell>
              <EndpointStatusBadge status={endpoint.status} />
            </TableCell>
            <TableCell>Generic</TableCell>
            <TableCell className="font-mono text-[13px] [overflow-wrap:anywhere]">
              {endpoint.destinationHost}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

type Problems = { name?: string; destinationUrl?: string };

function CreateEndpointForm({ projectId }: { projectId: string }) {
  const basePath = useBasePath();
  const navigate = useNavigate();
  const create = useCreateEndpoint(projectId);
  const [problems, setProblems] = useState<Problems>({});
  const [destination, setDestination] = useState("");
  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = formText(event.currentTarget, "name");
    const destinationUrl = formText(event.currentTarget, "destinationUrl");
    const refused: Problems = {
      name: nameProblem(name),
      destinationUrl: destinationProblem(destinationUrl),
    };
    setProblems(refused);
    if (refused.name || refused.destinationUrl) return;
    create.mutate(
      { name: name.trim(), destinationUrl: destinationUrl.trim() },
      {
        onSuccess: (endpoint) => {
          void navigate(`${basePath}/endpoints/${endpoint.id}`);
        },
      },
    );
  };
  return (
    <section aria-labelledby="new-endpoint-heading" className="flex flex-col gap-3">
      <h2 id="new-endpoint-heading" className="text-base font-semibold">
        New endpoint
      </h2>
      <form
        onSubmit={onSubmit}
        noValidate
        aria-labelledby="new-endpoint-heading"
        className="flex max-w-2xl flex-col gap-4 rounded-lg border bg-card p-4"
      >
        <Field label="Name" name="name" problem={problems.name} />
        <Field
          label="Destination URL"
          name="destinationUrl"
          type="url"
          problem={problems.destinationUrl}
          hint="Where HookFerry delivers each webhook. Its host must be in HOOKFERRY_DELIVERY_ALLOWED_HOSTS."
          onChange={setDestination}
        />
        <LoopbackHint destination={destination} />
        <p className="text-xs text-muted-foreground">
          Source type: Generic. HookFerry stores and forwards any request; GitHub signatures arrive
          later.
        </p>
        {create.isError && (
          <ProblemAlert
            view={describeError(create.error, "Couldn't create the endpoint", "change")}
          />
        )}
        <div>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create endpoint"}
          </Button>
        </div>
      </form>
    </section>
  );
}
