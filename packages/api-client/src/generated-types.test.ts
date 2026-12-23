import { describe, expectTypeOf, it } from "vitest";
import type { components } from "./generated/delivery";
import type {
  AttemptDetail,
  AttemptOutcome,
  EncodedBytes,
  EventDetail,
  EventList,
  EventSummary,
  LastAttempt,
  LatestRun,
  ProblemDetails,
  RunDetail,
  CancelReason,
  Endpoint,
  EndpointList,
  EndpointStatus,
  Project,
  ProjectList,
  RunStatus,
  RevealedEvent,
  RevealedAttempt,
} from "./index";

// These assertions are checked by the type-checker (pnpm typecheck), not at run time: they fail to compile if the
// generated types stop matching the contract in docs/api/delivery-query-api.md of HookFerry-Backend.
describe("types generated from Delivery's OpenAPI document", () => {
  it("marks required fields as present and nullable ones as null, never as optional", () => {
    expectTypeOf<EventSummary["endpointName"]>().toEqualTypeOf<string | null>();
    expectTypeOf<EventSummary["contentType"]>().toEqualTypeOf<string | null>();
    expectTypeOf<EventSummary["latestRun"]>().toEqualTypeOf<LatestRun | null>();
    expectTypeOf<LatestRun["lastAttempt"]>().toEqualTypeOf<LastAttempt | null>();
    expectTypeOf<EventDetail["queryString"]>().toEqualTypeOf<string | null>();
    expectTypeOf<EventDetail["sourceIp"]>().toEqualTypeOf<string | null>();
    expectTypeOf<AttemptDetail["durationMillis"]>().toEqualTypeOf<number | null>();
    expectTypeOf<AttemptDetail["statusCode"]>().toEqualTypeOf<number | null>();
    expectTypeOf<AttemptDetail["responseExcerpt"]>().toEqualTypeOf<EncodedBytes | null>();
    expectTypeOf<RunDetail["finishedAt"]>().toEqualTypeOf<string | null>();
    expectTypeOf<EventSummary>().toHaveProperty("bodySize").toEqualTypeOf<number>();
    expectTypeOf<EventDetail["bodySha256"]>().toEqualTypeOf<string>();
  });

  it("types the reveal's answer (M1-7) with a nullable query string and non-null header lists", () => {
    expectTypeOf<RevealedEvent["queryString"]>().toEqualTypeOf<string | null>();
    expectTypeOf<RevealedEvent["headers"]>().toEqualTypeOf<components["schemas"]["HeaderLine"][]>();
    expectTypeOf<RevealedEvent["attempts"]>().toEqualTypeOf<RevealedAttempt[]>();
    expectTypeOf<RevealedAttempt["responseHeaders"]>().toEqualTypeOf<
      components["schemas"]["HeaderLine"][]
    >();
  });

  it("types lists as arrays", () => {
    expectTypeOf<EventList["events"]>().toEqualTypeOf<EventSummary[]>();
    expectTypeOf<EventDetail["runs"]>().toEqualTypeOf<RunDetail[]>();
    expectTypeOf<RunDetail["attempts"]>().toEqualTypeOf<AttemptDetail[]>();
    expectTypeOf<AttemptDetail["responseHeaders"]>().toEqualTypeOf<
      components["schemas"]["HeaderLine"][] | null
    >();
  });

  it("lists every run status and attempt outcome", () => {
    expectTypeOf<RunStatus>().toEqualTypeOf<
      "QUEUED" | "IN_PROGRESS" | "SUCCEEDED" | "FAILED" | "EXHAUSTED" | "CANCELLED"
    >();
    expectTypeOf<CancelReason>().toEqualTypeOf<
      "ENDPOINT_DISABLED" | "ENDPOINT_DELETED" | "DESTINATION_CHANGED" | "ENDPOINT_UNKNOWN"
    >();
    expectTypeOf<RunDetail["cancelReason"]>().toEqualTypeOf<CancelReason | null>();
    expectTypeOf<LatestRun["cancelReason"]>().toEqualTypeOf<CancelReason | null>();
    expectTypeOf<AttemptOutcome>().toEqualTypeOf<
      "SUCCEEDED" | "HTTP_ERROR" | "TIMEOUT" | "CONNECTION_ERROR" | "BLOCKED" | "INTERRUPTED"
    >();
    expectTypeOf<AttemptDetail["outcome"]>().toEqualTypeOf<AttemptOutcome | null>();
  });

  it("describes encoded bytes as text or base64 with their size", () => {
    expectTypeOf<EncodedBytes>().toEqualTypeOf<{
      data: string;
      encoding: "utf-8" | "base64";
      size: number;
    }>();
  });

  it("describes Problem Details that fit the client's ProblemDetails", () => {
    type Problem = components["schemas"]["Problem"];
    expectTypeOf<Problem["detail"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<Problem["correlationId"]>().toEqualTypeOf<string>();
    expectTypeOf<Problem>().toExtend<ProblemDetails>();
  });
});

// The same for Management's admin API (M1-5), against docs/api/management-api.md of HookFerry-Backend.
describe("types generated from Management's OpenAPI document", () => {
  it("marks every field of a project and an endpoint as present", () => {
    expectTypeOf<Project>().toEqualTypeOf<{
      createdAt: string;
      id: string;
      name: string;
      version: number;
    }>();
    // The destination is write-only (M1-7): an answer holds its host and a display form, never the URL.
    expectTypeOf<Endpoint>().toEqualTypeOf<{
      destination: string;
      destinationHost: string;
      id: string;
      ingestToken: string;
      maxAttempts: number;
      maxConcurrentAttempts: number;
      name: string;
      projectId: string;
      sourceType: "GENERIC";
      status: EndpointStatus;
      timeoutSeconds: number;
      version: number;
    }>();
    expectTypeOf<EndpointStatus>().toEqualTypeOf<"ACTIVE" | "DISABLED" | "DELETED">();
  });

  it("types lists as arrays", () => {
    expectTypeOf<ProjectList["projects"]>().toEqualTypeOf<Project[]>();
    expectTypeOf<EndpointList["endpoints"]>().toEqualTypeOf<Endpoint[]>();
  });
});
