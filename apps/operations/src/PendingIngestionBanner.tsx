import { ApiRequestError, getIngestionStatus, parseInstant } from "@hookferry/api-client";
import { Alert } from "@hookferry/ui";
import { useQuery } from "@tanstack/react-query";
import { formatWait, SHOW_AFTER_MILLIS, STATUS_POLL_MILLIS } from "./pendingIngestion";

/**
 * Warns when accepted webhooks wait in Ingestion's outbox, for example while RabbitMQ is down: how many, and how long
 * the oldest has waited. They are stored and will be forwarded; the banner clears once none waits. It stays hidden
 * while the status cannot be read, so it never gets in the way of the screen below it.
 */
export function PendingIngestionBanner() {
  const status = useQuery({
    queryKey: ["ingestion", "status"],
    queryFn: async ({ signal }) => {
      const result = await getIngestionStatus({ signal });
      if (!result.ok) {
        throw new ApiRequestError(result.error);
      }
      return result.data;
    },
    refetchInterval: STATUS_POLL_MILLIS,
    retry: false,
  });

  const data = status.isError ? undefined : status.data;
  if (data?.oldestPendingSince == null || data.pendingCount === 0) {
    return null;
  }
  const waited = status.dataUpdatedAt - parseInstant(data.oldestPendingSince);
  if (waited < SHOW_AFTER_MILLIS) {
    return null;
  }
  const webhooks =
    data.pendingCount === 1 ? "1 webhook is" : `${String(data.pendingCount)} webhooks are`;
  return (
    <Alert
      tone="warning"
      icon="warning"
      role="status"
      title={`${webhooks} waiting to be forwarded`}
    >
      <p>
        The oldest arrived {formatWait(waited)} ago. They are stored and will be forwarded once
        RabbitMQ is reachable again.
      </p>
    </Alert>
  );
}
