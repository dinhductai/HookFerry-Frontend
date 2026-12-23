import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { json, noContent, problem, stubApi, stubRequests } from "../test/api";
import { ENDPOINT_ID, NEW_TOKEN, PROJECT_ID, TOKEN, endpoint } from "../test/fixtures";
import { renderManagementAt } from "../test/render";

const ENDPOINT_PATH = `/management/endpoints/${ENDPOINT_ID}`;
const API_PATH = `/api/management/endpoints/${ENDPOINT_ID}`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("An endpoint", () => {
  it("shows its ingest URL on the edge's webhook port, with a Copy button", async () => {
    stubApi(() => json(endpoint()));

    renderManagementAt(ENDPOINT_PATH);

    expect(await screen.findByRole("heading", { level: 1, name: "Orders" })).toBeInTheDocument();
    const ingest = screen.getByRole("region", { name: "Ingest URL" });
    expect(within(ingest).getByText(`http://localhost:8081/hooks/${TOKEN}`)).toBeInTheDocument();
    expect(within(ingest).getByRole("button", { name: "Copy ingest URL" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the project" })).toHaveAttribute(
      "href",
      `/management/projects/${PROJECT_ID}`,
    );
  });

  it("refuses an ID that is not a UUID without asking the API", () => {
    const fetchMock = stubApi(() => json(endpoint()));

    renderManagementAt("/management/endpoints/..%2Fprojects");

    expect(screen.getByText("This isn't a valid endpoint ID")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends only the fields that changed, at the version it read", async () => {
    const { sent } = stubRequests(({ method }) =>
      method === "PATCH"
        ? json(
            endpoint({
              destinationHost: "echo:9090",
              destination: "http://echo:9090/…",
              version: 4,
            }),
          )
        : json(endpoint()),
    );
    renderManagementAt(ENDPOINT_PATH);
    const field = await screen.findByRole("textbox", { name: "Change destination" });
    expect(field).toHaveValue("");

    fireEvent.change(field, { target: { value: "http://echo:9090/new?key=test-only" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    // The form remounts at the new version, so the notice is looked up again rather than held.
    await waitFor(() => {
      expect(screen.getByText("Saved.")).toBeInTheDocument();
    });
    const patch = sent.find((request) => request.method === "PATCH");
    expect(patch).toMatchObject({
      path: API_PATH,
      body: '{"destinationUrl":"http://echo:9090/new?key=test-only"}',
    });
    expect(patch?.headers["If-Match"]).toBe('"3"');
    expect(screen.getByText("http://echo:9090/…")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Change destination" })).toHaveValue("");
    expect(document.body).not.toHaveTextContent("test-only");
  });

  it("shows the saved destination only as its host, and sends none when the change field is left empty (M1-7)", async () => {
    const { sent } = stubRequests(({ method }) =>
      method === "PATCH" ? json(endpoint({ name: "Payments", version: 4 })) : json(endpoint()),
    );
    renderManagementAt(ENDPOINT_PATH);

    expect(await screen.findByText("http://echo:8080/…")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("/orders");
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
      target: { value: "Payments" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.getByText("Saved.")).toBeInTheDocument();
    });
    expect(sent.find((request) => request.method === "PATCH")?.body).toBe('{"name":"Payments"}');
  });

  it("shows the delivery settings and sends the one that changed as a number (M2-2)", async () => {
    const { sent } = stubRequests(({ method }) =>
      method === "PATCH" ? json(endpoint({ maxAttempts: 3, version: 4 })) : json(endpoint()),
    );
    renderManagementAt(ENDPOINT_PATH);

    const attempts = await screen.findByRole("textbox", { name: "Attempts" });
    expect(attempts).toHaveValue("7");
    expect(screen.getByRole("textbox", { name: "Timeout in seconds" })).toHaveValue("10");
    expect(screen.getByRole("textbox", { name: "Requests at once" })).toHaveValue("5");
    fireEvent.change(attempts, { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.getByText("Saved.")).toBeInTheDocument();
    });
    expect(sent.find((request) => request.method === "PATCH")?.body).toBe('{"maxAttempts":3}');
    expect(screen.getByRole("textbox", { name: "Attempts" })).toHaveValue("3");
  });

  it("refuses a delivery setting out of range without asking the API", async () => {
    const { sent } = stubRequests(() => json(endpoint()));
    renderManagementAt(ENDPOINT_PATH);
    const atOnce = await screen.findByRole("textbox", { name: "Requests at once" });

    fireEvent.change(atOnce, { target: { value: "17" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Enter a whole number from 1 to 16.")).toBeInTheDocument();
    expect(atOnce).toHaveAttribute("aria-invalid", "true");
    expect(sent.filter((request) => request.method === "PATCH")).toHaveLength(0);
  });

  it("after a 412, says why and shows the version the server has now", async () => {
    let gets = 0;
    stubRequests(({ method }) => {
      if (method === "PATCH") return problem(412, "version-mismatch", "Another change came first");
      gets += 1;
      return json(gets === 1 ? endpoint() : endpoint({ name: "Orders v2", version: 5 }));
    });
    renderManagementAt(ENDPOINT_PATH);
    const name = await screen.findByRole("textbox", { name: "Name" });

    fireEvent.change(name, { target: { value: "Orders (old tab)" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Orders v2" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Orders v2");
  });

  it("disables and enables it without a confirmation", async () => {
    const { sent } = stubRequests(({ method, path }) => {
      if (method === "POST" && path.endsWith("/disable")) {
        return json(endpoint({ status: "DISABLED", version: 4 }));
      }
      return json(endpoint());
    });
    renderManagementAt(ENDPOINT_PATH);

    fireEvent.click(await screen.findByRole("button", { name: "Disable endpoint" }));

    expect(await screen.findByRole("button", { name: "Enable endpoint" })).toBeInTheDocument();
    expect(screen.getByText(/HookFerry refuses its webhooks with 404/)).toBeInTheDocument();
    expect(sent.find((request) => request.method === "POST")?.headers["If-Match"]).toBe('"3"');
  });

  it("rotates the token only after a confirmation that the old URL stops working", async () => {
    const { sent } = stubRequests(({ method }) =>
      method === "POST" ? json(endpoint({ ingestToken: NEW_TOKEN, version: 4 })) : json(endpoint()),
    );
    renderManagementAt(ENDPOINT_PATH);

    fireEvent.click(await screen.findByRole("button", { name: "Rotate token" }));
    const dialog = screen.getByRole("dialog", { name: "Rotate the token?" });
    expect(dialog).toHaveTextContent(
      "The old URL stops working as soon as Ingestion has the change",
    );
    expect(dialog).toHaveTextContent("There is no grace period");
    expect(sent.filter((request) => request.method === "POST")).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Rotate token" }));

    expect(await screen.findByText(`http://localhost:8081/hooks/${NEW_TOKEN}`)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sent.find((request) => request.method === "POST")?.path).toBe(
      `${API_PATH}/rotate-token`,
    );
  });

  it("keeps the confirmation open with the failure when the rotation is refused", async () => {
    stubRequests(({ method }) =>
      method === "POST"
        ? problem(503, "upstream-unavailable", "Try later", "corr-503")
        : json(endpoint()),
    );
    renderManagementAt(ENDPOINT_PATH);

    fireEvent.click(await screen.findByRole("button", { name: "Rotate token" }));
    const dialog = screen.getByRole("dialog", { name: "Rotate the token?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Rotate token" }));

    expect(await within(dialog).findByText("Couldn't rotate the token")).toBeInTheDocument();
    expect(within(dialog).getByText("corr-503")).toBeInTheDocument();
    expect(screen.getByText(`http://localhost:8081/hooks/${TOKEN}`)).toBeInTheDocument();
  });

  it("deletes it after a confirmation and goes back to its project", async () => {
    const { sent } = stubRequests(({ method, path }) => {
      if (method === "DELETE") return noContent();
      if (path.endsWith("/endpoints")) return json({ endpoints: [] });
      if (path.includes("/projects/")) {
        return json({
          id: PROJECT_ID,
          name: "Shop",
          version: 2,
          createdAt: "2026-12-15T09:00:00Z",
        });
      }
      return json(endpoint());
    });
    renderManagementAt(ENDPOINT_PATH);

    fireEvent.click(await screen.findByRole("button", { name: "Delete endpoint" }));
    const dialog = screen.getByRole("dialog", { name: "Delete the endpoint “Orders”?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete endpoint" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Shop" })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/No endpoint yet/)).toBeInTheDocument();
    });
    expect(sent.find((request) => request.method === "DELETE")).toMatchObject({ path: API_PATH });
  });
});
