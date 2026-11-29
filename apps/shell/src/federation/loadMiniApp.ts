import { getInstance } from "@module-federation/runtime";
import type { ComponentType } from "react";
import type { MiniAppProps } from "./contract";
import { fetchRemoteEntry } from "./manifest";

/**
 * Loads a Mini App's `./App` at runtime, from the URL in the runtime manifest.
 *
 * Uses the Module Federation instance that the Vite plugin initialised at startup (with the Shell's shared
 * React, React DOM and React Router), never a second one. The remote is registered once, again with `force`
 * when the manifest names a new URL, and again on a retry, which drops the runtime's state for that remote.
 */
export async function loadMiniApp(
  name: string,
  attempt: number,
): Promise<ComponentType<MiniAppProps>> {
  const entry = await fetchRemoteEntry(name);
  const federation = getInstance();
  if (!federation) {
    throw new Error("The Module Federation runtime was not initialised by the Vite plugin");
  }
  const registered = federation.options.remotes.find((remote) => remote.name === name);
  const registeredEntry = registered && "entry" in registered ? registered.entry : undefined;
  if (attempt > 0 || registeredEntry !== entry) {
    federation.registerRemotes([{ name, entry, type: "module" }], {
      force: registered !== undefined,
    });
  }
  const module = await federation.loadRemote<{ default?: unknown }>(`${name}/App`);
  if (typeof module?.default !== "function") {
    throw new Error(`${name}/App does not export a default component`);
  }
  return module.default as ComponentType<MiniAppProps>;
}
