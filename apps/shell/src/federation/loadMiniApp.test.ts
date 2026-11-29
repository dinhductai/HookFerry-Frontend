import { getInstance } from "@module-federation/runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadMiniApp } from "./loadMiniApp";
import { fetchRemoteEntry } from "./manifest";

vi.mock("@module-federation/runtime", () => ({ getInstance: vi.fn() }));
vi.mock("./manifest", () => ({ fetchRemoteEntry: vi.fn() }));

const ENTRY = "http://127.0.0.1:8080/apps/operations/remoteEntry.js";
const CANARY = "http://127.0.0.1:8080/apps/operations/canary/remoteEntry.js";

function OperationsApp() {
  return null;
}

// A stand-in for the instance the Vite plugin creates, with only what loadMiniApp uses.
function fakeFederation(remotes: { name: string; entry: string }[] = []) {
  const federation = {
    options: { remotes },
    registerRemotes: vi.fn(),
    loadRemote: vi.fn(() => Promise.resolve({ default: OperationsApp })),
  };
  vi.mocked(getInstance).mockReturnValue(federation as unknown as ReturnType<typeof getInstance>);
  return federation;
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("loadMiniApp", () => {
  it("registers the remote from the manifest on the plugin's instance and returns its App", async () => {
    vi.mocked(fetchRemoteEntry).mockResolvedValue(ENTRY);
    const federation = fakeFederation();

    await expect(loadMiniApp("operations", 0)).resolves.toBe(OperationsApp);

    expect(federation.registerRemotes).toHaveBeenCalledWith(
      [{ name: "operations", entry: ENTRY, type: "module" }],
      { force: false },
    );
    expect(federation.loadRemote).toHaveBeenCalledWith("operations/App");
  });

  it("does not register an unchanged remote again when the Mini App is opened again", async () => {
    vi.mocked(fetchRemoteEntry).mockResolvedValue(ENTRY);
    const federation = fakeFederation([{ name: "operations", entry: ENTRY }]);

    await loadMiniApp("operations", 0);

    expect(federation.registerRemotes).not.toHaveBeenCalled();
    expect(federation.loadRemote).toHaveBeenCalledOnce();
  });

  it("replaces the registration when the manifest names a new URL", async () => {
    vi.mocked(fetchRemoteEntry).mockResolvedValue(CANARY);
    const federation = fakeFederation([{ name: "operations", entry: ENTRY }]);

    await loadMiniApp("operations", 0);

    expect(federation.registerRemotes).toHaveBeenCalledWith(
      [{ name: "operations", entry: CANARY, type: "module" }],
      { force: true },
    );
  });

  it("registers again with force on a retry", async () => {
    vi.mocked(fetchRemoteEntry).mockResolvedValue(ENTRY);
    const federation = fakeFederation([{ name: "operations", entry: ENTRY }]);

    await loadMiniApp("operations", 1);

    expect(federation.registerRemotes).toHaveBeenCalledWith(
      [{ name: "operations", entry: ENTRY, type: "module" }],
      { force: true },
    );
  });

  it("fails instead of creating a second runtime when the plugin's instance is missing", async () => {
    vi.mocked(fetchRemoteEntry).mockResolvedValue(ENTRY);
    vi.mocked(getInstance).mockReturnValue(null);

    await expect(loadMiniApp("operations", 0)).rejects.toThrow(
      "not initialised by the Vite plugin",
    );
  });

  it("fails when the remote has no default component export", async () => {
    vi.mocked(fetchRemoteEntry).mockResolvedValue(ENTRY);
    const federation = fakeFederation();
    federation.loadRemote.mockResolvedValue({ default: "not a component" } as never);

    await expect(loadMiniApp("operations", 0)).rejects.toThrow(
      "does not export a default component",
    );
  });
});
