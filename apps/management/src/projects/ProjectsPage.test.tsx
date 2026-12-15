import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, problem, stubRequests } from "../test/api";
import { PROJECT_ID, project } from "../test/fixtures";
import { renderManagementAt } from "../test/render";

beforeEach(() => {
  vi.stubGlobal("document", Object.assign(document, { cookie: "XSRF-TOKEN=csrf-1" }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});

describe("Projects", () => {
  it("lists the projects by name, each linking to its page", async () => {
    stubRequests(() =>
      json({ projects: [project(), project({ id: crypto.randomUUID(), name: "Blog" })] }),
    );

    renderManagementAt("/management");

    expect(screen.getByRole("heading", { level: 1, name: "Projects" })).toBeInTheDocument();
    const link = await screen.findByRole("link", { name: "Shop" });
    expect(link).toHaveAttribute("href", `/management/projects/${PROJECT_ID}`);
    expect(screen.getByRole("link", { name: "Blog" })).toBeInTheDocument();
  });

  it("says when there is no project yet", async () => {
    stubRequests(() => json({ projects: [] }));

    renderManagementAt("/management");

    expect(
      await screen.findByText("No project yet. Create one to add endpoints."),
    ).toBeInTheDocument();
  });

  it("shows a failure with its correlation ID, and asks the Shell to sign in again after a 401", async () => {
    stubRequests(() => problem(401, "unauthorized", "No session", "corr-401"));

    const { onUnauthorized } = renderManagementAt("/management");

    expect(await screen.findByText("Sign-in required")).toBeInTheDocument();
    expect(screen.getByText("corr-401")).toBeInTheDocument();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("refuses an empty name without asking the API", async () => {
    const { sent } = stubRequests(() => json({ projects: [] }));
    renderManagementAt("/management");
    await screen.findByText(/No project yet/);

    fireEvent.click(screen.getByRole("button", { name: "Create project" }));

    expect(screen.getByRole("textbox", { name: "New project name" })).toBeInvalid();
    expect(screen.getByText("Enter a name.")).toBeInTheDocument();
    expect(sent.filter((request) => request.method === "POST")).toHaveLength(0);
  });

  it("creates a project with the CSRF header, then reads the list again", async () => {
    let created = false;
    const { sent } = stubRequests((request) => {
      if (request.method === "POST") {
        created = true;
        return json(project({ version: 1 }), { status: 201 });
      }
      return json({ projects: created ? [project({ version: 1 })] : [] });
    });
    renderManagementAt("/management");
    await screen.findByText(/No project yet/);

    fireEvent.change(screen.getByRole("textbox", { name: "New project name" }), {
      target: { value: "  Shop  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));

    expect(await screen.findByRole("link", { name: "Shop" })).toBeInTheDocument();
    const post = sent.find((request) => request.method === "POST");
    expect(post).toMatchObject({ path: "/api/management/projects", body: '{"name":"Shop"}' });
    expect(post?.headers["X-XSRF-TOKEN"]).toBe("csrf-1");
    expect(screen.getByRole("textbox", { name: "New project name" })).toHaveValue("");
  });

  it("renames at the version it read; after a 412 it says why and reads the list again", async () => {
    let version = 2;
    const { sent } = stubRequests((request) => {
      if (request.method === "PATCH") {
        return problem(412, "version-mismatch", "Another change came first", "corr-412");
      }
      return json({ projects: [project({ version })] });
    });
    renderManagementAt("/management");
    await screen.findByRole("link", { name: "Shop" });

    version = 5;
    fireEvent.click(screen.getByRole("button", { name: "Rename Shop" }));
    const dialog = screen.getByRole("dialog", { name: "Rename the project" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), {
      target: { value: "Store" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(await within(dialog).findByText(/Someone changed it first/)).toBeInTheDocument();
    const patch = sent.find((request) => request.method === "PATCH");
    expect(patch).toMatchObject({
      path: `/api/management/projects/${PROJECT_ID}`,
      body: '{"name":"Store"}',
    });
    expect(patch?.headers["If-Match"]).toBe('"2"');
    await waitFor(() => {
      expect(sent.filter((request) => request.method === "GET")).toHaveLength(2);
    });
  });

  it("deletes a project only after a confirmation that says its endpoints go with it", async () => {
    let deleted = false;
    const { sent } = stubRequests((request) => {
      if (request.method === "DELETE") {
        deleted = true;
        return new Response(null, { status: 204 });
      }
      return json({ projects: deleted ? [] : [project()] });
    });
    renderManagementAt("/management");
    await screen.findByRole("link", { name: "Shop" });

    fireEvent.click(screen.getByRole("button", { name: "Delete Shop" }));
    const dialog = screen.getByRole("dialog", { name: "Delete the project “Shop”?" });
    expect(dialog).toHaveTextContent("Every endpoint of the project is deleted with it.");
    expect(sent.filter((request) => request.method === "DELETE")).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete project" }));

    expect(await screen.findByText(/No project yet/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sent.find((request) => request.method === "DELETE")?.headers["If-Match"]).toBe('"2"');
  });
});
