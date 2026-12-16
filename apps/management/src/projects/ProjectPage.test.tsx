import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { json, problem, requestedPaths, stubApi, stubRequests } from "../test/api";
import { ENDPOINT_ID, PROJECT_ID, endpoint, project } from "../test/fixtures";
import { renderManagementAt } from "../test/render";

const PROJECT_PATH = `/management/projects/${PROJECT_ID}`;

afterEach(() => {
  vi.unstubAllGlobals();
});

function answers(path: string) {
  if (path.endsWith("/endpoints")) {
    return json({
      endpoints: [
        endpoint(),
        endpoint({ id: crypto.randomUUID(), name: "Refunds", status: "DISABLED" }),
      ],
    });
  }
  if (path.includes("/endpoints/")) return json(endpoint({ version: 1 }));
  return json(project());
}

describe("A project", () => {
  it("shows its name and its endpoints with their statuses and destination hosts, never a destination or a token", async () => {
    const fetchMock = stubApi(answers);

    renderManagementAt(PROJECT_PATH);

    expect(await screen.findByRole("heading", { level: 1, name: "Shop" })).toBeInTheDocument();
    const table = await screen.findByRole("table", { name: "Endpoints of the project, by name" });
    expect(within(table).getByRole("link", { name: "Orders" })).toHaveAttribute(
      "href",
      `/management/endpoints/${ENDPOINT_ID}`,
    );
    expect(within(table).getByText("Active")).toBeInTheDocument();
    expect(within(table).getByText("Disabled")).toBeInTheDocument();
    expect(within(table).getAllByText("echo:8080")).not.toHaveLength(0);
    expect(document.body).not.toHaveTextContent("http://echo:8080");
    expect(document.body).not.toHaveTextContent(endpoint().ingestToken);
    expect(requestedPaths(fetchMock).sort()).toEqual([
      `/api/management/projects/${PROJECT_ID}`,
      `/api/management/projects/${PROJECT_ID}/endpoints`,
    ]);
  });

  it("refuses an ID that is not a UUID without asking the API", () => {
    const fetchMock = stubApi(answers);

    renderManagementAt("/management/projects/not-a-uuid");

    expect(screen.getByText("This isn't a valid project ID")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says when the project no longer exists", async () => {
    stubApi(() => problem(404, "project-not-found", "No such project"));

    renderManagementAt(PROJECT_PATH);

    expect(await screen.findByText(/It no longer exists/)).toBeInTheDocument();
  });

  it("warns while the destination typed is localhost (FR-10)", async () => {
    stubApi(answers);
    renderManagementAt(PROJECT_PATH);
    const field = await screen.findByRole("textbox", { name: "Destination URL" });

    fireEvent.change(field, { target: { value: "http://localhost:3000/hooks" } });
    expect(screen.getByText("localhost is Delivery's own container")).toBeInTheDocument();

    fireEvent.change(field, { target: { value: "http://host.docker.internal:3000/hooks" } });
    expect(screen.queryByText("localhost is Delivery's own container")).not.toBeInTheDocument();
  });

  it("checks the new endpoint's fields before sending it", async () => {
    const { sent } = stubRequests(({ path }) => answers(path));
    renderManagementAt(PROJECT_PATH);
    await screen.findByRole("table");

    fireEvent.change(screen.getByRole("textbox", { name: "Destination URL" }), {
      target: { value: "http://user:pw@echo/x" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create endpoint" }));

    expect(screen.getByText("Enter a name.")).toBeInTheDocument();
    expect(screen.getByText("Remove the user name and password from the URL.")).toBeInTheDocument();
    expect(sent.filter((request) => request.method === "POST")).toHaveLength(0);
  });

  it("creates an endpoint and opens it, showing its ingest URL", async () => {
    const { sent } = stubRequests(({ method, path }) =>
      method === "POST" ? json(endpoint({ version: 1 }), { status: 201 }) : answers(path),
    );
    renderManagementAt(PROJECT_PATH);
    await screen.findByRole("table");

    const form = screen.getByRole("form", { name: "New endpoint" });
    fireEvent.change(within(form).getByRole("textbox", { name: "Name" }), {
      target: { value: "Orders" },
    });
    fireEvent.change(within(form).getByRole("textbox", { name: "Destination URL" }), {
      target: { value: " http://echo:8080/orders " },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Create endpoint" }));

    expect(
      await screen.findByRole("heading", { level: 2, name: "Ingest URL" }),
    ).toBeInTheDocument();
    expect(sent.find((request) => request.method === "POST")).toMatchObject({
      path: `/api/management/projects/${PROJECT_ID}/endpoints`,
      body: '{"name":"Orders","destinationUrl":"http://echo:8080/orders"}',
    });
  });
});
