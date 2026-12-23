import { describe, expect, it } from "vitest";
import {
  destinationProblem,
  ingestUrl,
  isLoopbackDestination,
  nameProblem,
  wholeNumberProblem,
} from "./validation";

describe("names", () => {
  it.each([
    ["Orders", undefined],
    ["  Orders  ", undefined],
    ["x".repeat(100), undefined],
    ["", "Enter a name."],
    ["   ", "Enter a name."],
    ["x".repeat(101), "Use at most 100 characters."],
    ["Or\u0007ders", "Remove the control characters."],
  ])("%j: %s", (name, problem) => {
    expect(nameProblem(name)).toBe(problem);
  });
});

describe("destinations", () => {
  it.each([
    ["http://echo:8080/orders", undefined],
    ["https://example.com/hook?key=1", undefined],
    ["", "Enter the URL to deliver webhooks to."],
    ["echo:8080", "Use an http or https URL."],
    ["/orders", "Enter an absolute URL, such as http://host.docker.internal:3000/webhooks."],
    ["ftp://example.com/x", "Use an http or https URL."],
    ["http://user:secret@example.com/", "Remove the user name and password from the URL."],
    [`http://example.com/${"x".repeat(2048)}`, "Use at most 2048 characters."],
  ])("%j: %s", (destination, problem) => {
    expect(destinationProblem(destination)).toBe(problem);
  });

  it.each([
    ["http://localhost:3000/x", true],
    ["http://LOCALHOST/x", true],
    ["http://127.0.0.1:3000/x", true],
    ["http://127.1.2.3/x", true],
    ["http://[::1]:3000/x", true],
    ["http://app.localhost/x", true],
    ["http://host.docker.internal:3000/x", false],
    ["http://localhost.example.com/x", false],
    ["not a url", false],
  ])("%s is loopback: %s", (destination, loopback) => {
    expect(isLoopbackDestination(destination)).toBe(loopback);
  });
});

describe("the ingest URL", () => {
  it("uses the page's host on the default webhook port", () => {
    const page = new URL("http://hookferry.localhost:8080/management") as unknown as Location;

    expect(ingestUrl("q8Zx3VbN-mK_7rT2yW9pLcF4hJ6sD1aE0uG5iO3nB2v", page)).toBe(
      "http://hookferry.localhost:8081/hooks/q8Zx3VbN-mK_7rT2yW9pLcF4hJ6sD1aE0uG5iO3nB2v",
    );
  });
});

describe("A delivery setting (M2-2)", () => {
  it("is a whole number from 1 to its maximum", () => {
    for (const text of ["1", "20", " 7 "]) expect(wholeNumberProblem(text, 20)).toBeUndefined();
    for (const text of ["", "0", "21", "-1", "1.5", "1e1", "ten"]) {
      expect(wholeNumberProblem(text, 20)).toBe("Enter a whole number from 1 to 20.");
    }
  });
});
