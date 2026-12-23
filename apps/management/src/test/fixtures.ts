import type { Endpoint, Project } from "@hookferry/api-client";

export const PROJECT_ID = "3f0e8a4c-5b6d-4e7f-8a9b-0c1d2e3f4a5b";
export const ENDPOINT_ID = "7d1e5a20-1b2c-4d3e-8f4a-5b6c7d8e9f01";
export const TOKEN = "q8Zx3VbN-mK_7rT2yW9pLcF4hJ6sD1aE0uG5iO3nB2v";
export const NEW_TOKEN = "Zr4mW8pQ-tY_2vB6nL0xC3kH7jF1dS5aG9uE2iO4nM8";

export function project(overrides: Partial<Project> = {}): Project {
  return {
    id: PROJECT_ID,
    name: "Shop",
    version: 2,
    createdAt: "2026-12-15T09:00:00.123456Z",
    ...overrides,
  };
}

export function endpoint(overrides: Partial<Endpoint> = {}): Endpoint {
  return {
    id: ENDPOINT_ID,
    projectId: PROJECT_ID,
    name: "Orders",
    sourceType: "GENERIC",
    status: "ACTIVE",
    ingestToken: TOKEN,
    destinationHost: "echo:8080",
    maxAttempts: 7,
    timeoutSeconds: 10,
    maxConcurrentAttempts: 5,
    destination: "http://echo:8080/…",
    version: 3,
    ...overrides,
  };
}
