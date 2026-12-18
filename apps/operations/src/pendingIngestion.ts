/** The banner polls Ingestion's status every 15 seconds (M1-9). */
export const STATUS_POLL_MILLIS = 15_000;

/** Normal traffic is forwarded within a second; a webhook waiting at least this long means RabbitMQ is not taking it. */
export const SHOW_AFTER_MILLIS = 30_000;

/** How long the oldest webhook has waited: 45 s, 3 min, 2 h 5 min. */
export function formatWait(millis: number): string {
  const seconds = Math.max(0, Math.floor(millis / 1000));
  if (seconds < 60) return `${String(seconds)} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${String(minutes)} min`;
  return `${String(Math.floor(minutes / 60))} h ${String(minutes % 60)} min`;
}
