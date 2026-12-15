import {
  ApiRequestError,
  changeEndpoint,
  createEndpoint,
  createProject,
  deleteEndpoint,
  deleteProject,
  editEndpoint,
  getEndpoint,
  getProject,
  listEndpoints,
  listProjects,
  renameProject,
  type ApiResult,
  type Endpoint,
  type EndpointAction,
  type Project,
} from "@hookferry/api-client";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { refusalCheck } from "./queryClient";

/*
 * Server state for Management's screens. Reads go through TanStack Query; every change is a mutation that puts the
 * answer it got into the cache and invalidates the lists it affects, so no screen shows a version older than the one
 * it just wrote. Nothing refreshes by itself: configuration changes only when someone changes it.
 */

/**
 * Endpoints hold their ingest tokens, in a project's list as in an endpoint's detail (the list shows none of them):
 * both leave the in-memory cache 30 s after their screen is closed.
 */
const ENDPOINT_CACHE_MILLIS = 30_000;

export const managementKeys = {
  all: ["management"] as const,
  projects: ["management", "projects"] as const,
  project: (projectId: string) => ["management", "projects", projectId.toLowerCase()] as const,
  endpoints: (projectId: string) =>
    ["management", "projects", projectId.toLowerCase(), "endpoints"] as const,
  endpoint: (endpointId: string) => ["management", "endpoints", endpointId.toLowerCase()] as const,
};

function unwrap<T>(result: ApiResult<T>): T {
  if (!result.ok) {
    throw new ApiRequestError(result.error);
  }
  return result.data;
}

/** Runs a read, keeping its answer only if no 401 or 403 arrived while it was in flight. */
async function read<T>(client: QueryClient, call: () => Promise<ApiResult<T>>): Promise<T> {
  const check = refusalCheck(client);
  return check(unwrap(await call()));
}

export function useProjects() {
  const client = useQueryClient();
  return useQuery({
    queryKey: managementKeys.projects,
    queryFn: ({ signal }) => read(client, () => listProjects({ signal })),
  });
}

/** `enabled` is false for an ID that is not a UUID: the screen says so without asking the API. */
export function useProject(projectId: string, enabled = true) {
  const client = useQueryClient();
  return useQuery({
    queryKey: managementKeys.project(projectId),
    enabled,
    queryFn: ({ signal }) => read(client, () => getProject(projectId, { signal })),
  });
}

/** `enabled` is false for an ID that is not a UUID: the screen says so without asking the API. */
export function useEndpoints(projectId: string, enabled = true) {
  const client = useQueryClient();
  return useQuery({
    queryKey: managementKeys.endpoints(projectId),
    enabled,
    queryFn: ({ signal }) => read(client, () => listEndpoints(projectId, { signal })),
    gcTime: ENDPOINT_CACHE_MILLIS,
  });
}

/** `enabled` is false for an ID that is not a UUID: the screen says so without asking the API. */
export function useEndpoint(endpointId: string, enabled = true) {
  const client = useQueryClient();
  return useQuery({
    queryKey: managementKeys.endpoint(endpointId),
    enabled,
    queryFn: ({ signal }) => read(client, () => getEndpoint(endpointId, { signal })),
    gcTime: ENDPOINT_CACHE_MILLIS,
  });
}

// Changes

function rememberProject(client: QueryClient, project: Project) {
  client.setQueryData(managementKeys.project(project.id), project);
  void client.invalidateQueries({ queryKey: managementKeys.projects, exact: true });
}

function rememberEndpoint(client: QueryClient, endpoint: Endpoint) {
  client.setQueryData(managementKeys.endpoint(endpoint.id), endpoint);
  void client.invalidateQueries({ queryKey: managementKeys.endpoints(endpoint.projectId) });
}

export function useCreateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => unwrap(await createProject(name)),
    onSuccess: (project) => {
      rememberProject(client, project);
    },
  });
}

export function useRenameProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ project, name }: { project: Project; name: string }) =>
      unwrap(await renameProject(project, name)),
    onSuccess: (project) => {
      rememberProject(client, project);
    },
  });
}

export function useDeleteProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (project: Project) => {
      unwrap(await deleteProject(project));
    },
    onSuccess: (_, project) => {
      client.removeQueries({ queryKey: managementKeys.project(project.id) });
      // Every endpoint of the project is deleted with it.
      client.removeQueries({ queryKey: ["management", "endpoints"] });
      void client.invalidateQueries({ queryKey: managementKeys.projects, exact: true });
    },
  });
}

export function useCreateEndpoint(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (fields: { name: string; destinationUrl: string }) =>
      unwrap(await createEndpoint(projectId, fields)),
    onSuccess: (endpoint) => {
      rememberEndpoint(client, endpoint);
    },
  });
}

export function useEditEndpoint() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      endpoint,
      fields,
    }: {
      endpoint: Endpoint;
      fields: { name?: string; destinationUrl?: string };
    }) => unwrap(await editEndpoint(endpoint, fields)),
    onSuccess: (endpoint) => {
      rememberEndpoint(client, endpoint);
    },
  });
}

export function useChangeEndpoint() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ endpoint, action }: { endpoint: Endpoint; action: EndpointAction }) =>
      unwrap(await changeEndpoint(endpoint, action)),
    onSuccess: (endpoint) => {
      rememberEndpoint(client, endpoint);
    },
  });
}

export function useDeleteEndpoint() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (endpoint: Endpoint) => {
      unwrap(await deleteEndpoint(endpoint));
    },
    onSuccess: (_, endpoint) => {
      client.removeQueries({ queryKey: managementKeys.endpoint(endpoint.id) });
      void client.invalidateQueries({ queryKey: managementKeys.endpoints(endpoint.projectId) });
    },
  });
}

/** After a 412, the screen reads the resource again, so the next try sends the version the server has now. */
export function useRefreshAfterConflict() {
  const client = useQueryClient();
  return (queryKey: readonly unknown[]) => client.invalidateQueries({ queryKey });
}
