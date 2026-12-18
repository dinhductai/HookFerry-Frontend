import { integer, nullable, object, timestamp } from "./contract";
import { getJson, type ApiResult } from "./index";

/*
 * Ingestion's pending-ingestion status (M1-9), through the BFF: the webhooks accepted and stored but not yet handed to
 * RabbitMQ, for example while RabbitMQ is down. They are not lost; they are forwarded once RabbitMQ is back.
 */

/** How many webhooks wait, and when the oldest of them was accepted (`null` when none waits). */
export type IngestionStatus = { pendingCount: number; oldestPendingSince: string | null };

export const validateIngestionStatus = object<IngestionStatus>({
  pendingCount: integer(0),
  oldestPendingSince: nullable(timestamp),
});

/** `GET /api/ingestion/status`. */
export function getIngestionStatus(
  options: { signal?: AbortSignal } = {},
): Promise<ApiResult<IngestionStatus>> {
  return getJson("/api/ingestion/status", { ...options, validate: validateIngestionStatus });
}
