import {
  arrayOf,
  ContractViolation,
  integer,
  matching,
  object,
  oneOf,
  string,
  uuid,
  UUID_PATTERN,
  type Validator,
} from "./contract";
import type { components } from "./generated/management";
import {
  deleteResource,
  getJson,
  patchJson,
  postJson,
  type ApiError,
  type ApiResult,
} from "./index";

/*
 * Management's admin API (M1-5): projects and their endpoints, through the BFF's /api/management routes. The types
 * come from the generated OpenAPI types; the validators check each response against them at runtime, and every
 * validator map names every field of its type.
 *
 * Every change sends the version the caller read in If-Match. A 412 `version-mismatch` means another change came
 * first: read the resource again before trying again.
 */

type Schemas = components["schemas"];
export type Project = Schemas["Project"];
export type ProjectList = Schemas["ProjectList"];
export type Endpoint = Schemas["EndpointView"];
export type EndpointList = Schemas["EndpointList"];
export type EndpointStatus = Endpoint["status"];
export type SourceType = Endpoint["sourceType"];

/** Every endpoint status. The API never lists a DELETED endpoint, but the contract allows the value. */
export const ENDPOINT_STATUSES: Record<EndpointStatus, true> = {
  ACTIVE: true,
  DISABLED: true,
  DELETED: true,
};

const SOURCE_TYPES: Record<SourceType, true> = { GENERIC: true };

/** A name's bounds, as Management checks them after trimming. */
export const NAME_MAX_LENGTH = 100;
/** A destination URL's longest length. */
export const DESTINATION_MAX_LENGTH = 2048;

/** An endpoint's delivery settings (M2-2). */
export type DeliverySettings = Pick<
  Endpoint,
  "maxAttempts" | "timeoutSeconds" | "maxConcurrentAttempts"
>;
/** The largest value of each delivery setting, as Management checks them. The smallest is 1. */
export const DELIVERY_MAXIMA: Record<keyof DeliverySettings, number> = {
  maxAttempts: 20,
  timeoutSeconds: 30,
  maxConcurrentAttempts: 16,
};

const version = integer(1);

/**
 * An ISO-8601 date and time with its offset, such as 2026-12-15T09:00:00.123456Z or …+07:00. Management writes a
 * project's creation time as an offset date-time, not only in UTC.
 */
const offsetTimestamp: Validator<string> = (value, path) => {
  const text = matching(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/,
    "an ISO-8601 date-time with an offset",
  )(value, path);
  if (Number.isNaN(Date.parse(text.replace(/(\.\d{3})\d+/, "$1")))) {
    throw new ContractViolation(path, "a valid date-time");
  }
  return text;
};

const project: Validator<Project> = object<Project>({
  id: uuid,
  name: string,
  version,
  createdAt: offsetTimestamp,
});

export const projectList: Validator<ProjectList> = object<ProjectList>({
  projects: arrayOf(project),
});

/** An ingest token: 32 random bytes in URL-safe Base64 without padding, 43 characters. */
const ingestToken = matching(/^[A-Za-z0-9_-]{43}$/, "a 43-character URL-safe Base64 token");

const endpoint: Validator<Endpoint> = object<Endpoint>({
  id: uuid,
  projectId: uuid,
  name: string,
  sourceType: oneOf(SOURCE_TYPES),
  status: oneOf(ENDPOINT_STATUSES),
  ingestToken,
  destinationHost: string,
  destination: string,
  maxAttempts: integer(1),
  timeoutSeconds: integer(1),
  maxConcurrentAttempts: integer(1),
  version,
});

export const endpointList: Validator<EndpointList> = object<EndpointList>({
  endpoints: arrayOf(endpoint),
});

const PROJECTS = "/api/management/projects";
const ENDPOINTS = "/api/management/endpoints";

/** Whether `value` is an ID Management accepts: a UUID in its 8-4-4-4-12 form, in either case. */
export function isResourceId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function checkedId(value: string, what: string): string {
  if (!isResourceId(value)) {
    throw new RangeError(`${what} must be a UUID`);
  }
  return value;
}

type Signal = { signal?: AbortSignal };
const withSignal = (options: Signal) => (options.signal ? { signal: options.signal } : {});

/** The `type` of a Problem Details answer, after `urn:hookferry:problem:`, or undefined. */
export function problemType(error: ApiError): string | undefined {
  const type = error.kind === "http" ? error.problem?.type : undefined;
  const prefix = "urn:hookferry:problem:";
  return type?.startsWith(prefix) ? type.slice(prefix.length) : undefined;
}

/** Whether a change was refused because another change came first (412 `version-mismatch`). */
export function isVersionMismatch(error: ApiError): boolean {
  return error.kind === "http" && error.status === 412;
}

// Projects

/** `GET /api/management/projects`: every project, by name. */
export function listProjects(options: Signal = {}): Promise<ApiResult<ProjectList>> {
  return getJson(PROJECTS, { validate: projectList, ...withSignal(options) });
}

/** `GET /api/management/projects/{projectId}`. */
export function getProject(projectId: string, options: Signal = {}): Promise<ApiResult<Project>> {
  return getJson(`${PROJECTS}/${checkedId(projectId, "projectId")}`, {
    validate: project,
    ...withSignal(options),
  });
}

/** `POST /api/management/projects`: a new project at version 1. */
export function createProject(name: string): Promise<ApiResult<Project>> {
  return postJson(PROJECTS, { body: { name }, validate: project });
}

/** `PATCH /api/management/projects/{projectId}` at the version the caller read. */
export function renameProject(read: Project, name: string): Promise<ApiResult<Project>> {
  return patchJson(`${PROJECTS}/${checkedId(read.id, "projectId")}`, {
    body: { name },
    ifMatch: read.version,
    validate: project,
  });
}

/** `DELETE /api/management/projects/{projectId}`: the project and every endpoint of it. */
export function deleteProject(read: Project): Promise<ApiResult<undefined>> {
  return deleteResource(`${PROJECTS}/${checkedId(read.id, "projectId")}`, {
    ifMatch: read.version,
  });
}

// Endpoints

/** `GET /api/management/projects/{projectId}/endpoints`: the project's endpoints, by name, without deleted ones. */
export function listEndpoints(
  projectId: string,
  options: Signal = {},
): Promise<ApiResult<EndpointList>> {
  return getJson(`${PROJECTS}/${checkedId(projectId, "projectId")}/endpoints`, {
    validate: endpointList,
    ...withSignal(options),
  });
}

/** `GET /api/management/endpoints/{endpointId}`: the endpoint with its ingest token. */
export function getEndpoint(
  endpointId: string,
  options: Signal = {},
): Promise<ApiResult<Endpoint>> {
  return getJson(`${ENDPOINTS}/${checkedId(endpointId, "endpointId")}`, {
    validate: endpoint,
    ...withSignal(options),
  });
}

/** `POST /api/management/projects/{projectId}/endpoints`: a new ACTIVE GENERIC endpoint with a new token. */
export function createEndpoint(
  projectId: string,
  fields: { name: string; destinationUrl: string },
): Promise<ApiResult<Endpoint>> {
  return postJson(`${PROJECTS}/${checkedId(projectId, "projectId")}/endpoints`, {
    body: { name: fields.name, destinationUrl: fields.destinationUrl },
    validate: endpoint,
  });
}

/** `PATCH /api/management/endpoints/{endpointId}`: a field left out is kept. */
export function editEndpoint(
  read: Endpoint,
  fields: { name?: string; destinationUrl?: string } & Partial<DeliverySettings>,
): Promise<ApiResult<Endpoint>> {
  return patchJson(`${ENDPOINTS}/${checkedId(read.id, "endpointId")}`, {
    body: fields,
    ifMatch: read.version,
    validate: endpoint,
  });
}

/** The endpoint changes that take no body: `POST /api/management/endpoints/{endpointId}/<action>`. */
export type EndpointAction = "disable" | "enable" | "rotate-token";

/**
 * `disable` makes Ingestion refuse the endpoint's webhooks and Delivery cancel its queued runs; `enable` undoes it;
 * `rotate-token` gives it a new token, and the old one stops working once the replicas have the change.
 */
export function changeEndpoint(
  read: Endpoint,
  action: EndpointAction,
): Promise<ApiResult<Endpoint>> {
  return postJson(`${ENDPOINTS}/${checkedId(read.id, "endpointId")}/${action}`, {
    ifMatch: read.version,
    validate: endpoint,
  });
}

/** `DELETE /api/management/endpoints/{endpointId}`. Its stored events are kept. */
export function deleteEndpoint(read: Endpoint): Promise<ApiResult<undefined>> {
  return deleteResource(`${ENDPOINTS}/${checkedId(read.id, "endpointId")}`, {
    ifMatch: read.version,
  });
}
