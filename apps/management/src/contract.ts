/**
 * Version 1 of the contract between the Shell and a Mini App: the only props that cross the boundary.
 *
 * Duplicated in apps/shell/src/federation/contract.ts and apps/operations/src/contract.ts, because apps cannot import each
 * other (ADR 0002). Keep every copy identical.
 */
export type SessionView = {
  username: string;
  roles: readonly string[];
};

/** Browser telemetry arrives in M2; until then the Shell passes an empty, no-op object. */
export type Telemetry = Readonly<Record<string, never>>;

export type MiniAppProps = {
  contractVersion: 1;
  /** Where the Shell mounts the Mini App, for example "/management". */
  basePath: string;
  session: SessionView;
  /** The Shell restarts the login; never handle tokens in a Mini App. */
  onUnauthorized: () => void;
  telemetry: Telemetry;
};
