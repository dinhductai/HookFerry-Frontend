import type { Project } from "@hookferry/api-client";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hookferry/ui";
import { useState, type SubmitEvent } from "react";
import { Link } from "react-router";
import { useBasePath } from "../basePath";
import { describeError, isConflict } from "../errors";
import { ConfirmDialog, Field, Loading } from "../parts";
import { ProblemAlert } from "../ProblemAlert";
import {
  managementKeys,
  useCreateProject,
  useDeleteProject,
  useProjects,
  useRenameProject,
} from "../queries";
import { useQueryClient } from "@tanstack/react-query";
import { formText, nameProblem } from "../validation";

/** FR-5: the projects, with create, rename and delete. */
export function ProjectsPage() {
  const projects = useProjects();
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Projects</h1>
        <p className="text-sm text-muted-foreground">
          A project groups endpoints. Each endpoint has its own ingest URL and destination.
        </p>
      </header>
      <CreateProjectForm />
      {projects.isPending ? (
        <Loading>Loading projects…</Loading>
      ) : projects.isError ? (
        <ProblemAlert
          view={describeError(projects.error, "Couldn't load projects")}
          onRetry={() => void projects.refetch()}
        />
      ) : projects.data.projects.length === 0 ? (
        <p className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
          No project yet. Create one to add endpoints.
        </p>
      ) : (
        <ProjectTable projects={projects.data.projects} />
      )}
    </div>
  );
}

function CreateProjectForm() {
  const create = useCreateProject();
  const [problem, setProblem] = useState<string>();
  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = formText(form, "name");
    const refused = nameProblem(name);
    setProblem(refused);
    if (refused) return;
    create.mutate(name.trim(), {
      onSuccess: () => {
        form.reset();
      },
    });
  };
  return (
    <form
      onSubmit={onSubmit}
      aria-label="New project"
      className="flex flex-col gap-3 rounded-lg border bg-card p-4"
      noValidate
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <Field label="New project name" name="name" problem={problem} />
        </div>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Creating…" : "Create project"}
        </Button>
      </div>
      {create.isError && (
        <ProblemAlert view={describeError(create.error, "Couldn't create the project", "change")} />
      )}
    </form>
  );
}

function ProjectTable({ projects }: { projects: readonly Project[] }) {
  const basePath = useBasePath();
  return (
    <Table>
      <TableCaption className="sr-only">Projects, by name</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Created</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {projects.map((project) => (
          <TableRow key={project.id}>
            <TableCell>
              <Link
                to={`${basePath}/projects/${project.id}`}
                className="font-medium underline-offset-4 hover:underline"
              >
                {project.name}
              </Link>
            </TableCell>
            <TableCell>
              <time dateTime={project.createdAt} className="tabular-nums">
                {project.createdAt}
              </time>
            </TableCell>
            <TableCell className="text-right">
              <div className="inline-flex gap-2">
                <RenameProjectDialog project={project} />
                <DeleteProjectDialog project={project} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Renames at the version the list holds; after a 412 the list is read again, so the next try sends the new one. */
export function RenameProjectDialog({ project }: { project: Project }) {
  const rename = useRenameProject();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string>();
  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = formText(event.currentTarget, "name");
    const refused = nameProblem(name);
    setProblem(refused);
    if (refused) return;
    rename.mutate(
      { project, name: name.trim() },
      {
        onSuccess: () => {
          setOpen(false);
        },
        onError: (error) => {
          if (isConflict(error))
            void client.invalidateQueries({ queryKey: managementKeys.projects });
        },
      },
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (rename.isPending) return;
        setOpen(next);
        setProblem(undefined);
        rename.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={`Rename ${project.name}`}>
          Rename
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Rename the project</DialogTitle>
            <DialogDescription>Endpoints and their ingest URLs stay as they are.</DialogDescription>
          </DialogHeader>
          <Field label="Name" name="name" defaultValue={project.name} problem={problem} />
          {rename.isError && (
            <ProblemAlert
              view={describeError(rename.error, "Couldn't rename the project", "change")}
            />
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={rename.isPending}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={rename.isPending}>
              {rename.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** FR-5: deleting a project deletes its endpoints, after this confirmation. */
export function DeleteProjectDialog({
  project,
  onDeleted,
}: {
  project: Project;
  onDeleted?: () => void;
}) {
  const remove = useDeleteProject();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={`Delete ${project.name}`}
        onClick={() => {
          setOpen(true);
        }}
      >
        Delete
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          remove.reset();
        }}
        title={`Delete the project “${project.name}”?`}
        description={
          <>
            <p>
              Every endpoint of the project is deleted with it. Their ingest URLs stop accepting
              webhooks once Ingestion has the change, normally within a second, and queued
              deliveries are cancelled.
            </p>
            <p>Events already received stay visible in Operations. This cannot be undone.</p>
          </>
        }
        confirmLabel="Delete project"
        pendingLabel="Deleting…"
        pending={remove.isPending}
        error={
          remove.isError
            ? describeError(remove.error, "Couldn't delete the project", "change")
            : undefined
        }
        onConfirm={() => {
          remove.mutate(project, {
            onSuccess: () => {
              setOpen(false);
              onDeleted?.();
            },
            onError: (error) => {
              if (isConflict(error))
                void client.invalidateQueries({ queryKey: managementKeys.projects });
            },
          });
        }}
      />
    </>
  );
}
