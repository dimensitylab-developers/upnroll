import "server-only";
import { getEmailAdapter } from "./console";
import { enqueueOutboxJob } from "@/server/services/outboxService";
import { logger } from "@/server/observability/logger";

export type SafeEmailPayload = {
  to: string;
  subject: string;
  body: string;
  html?: string;
};

export type SafeEmailResult = {
  delivered: boolean;
  queued: boolean;
};

/**
 * Best-effort email delivery for fight-day and operational mutations.
 * Never throws when SMTP is down or misconfigured — logs a warning and queues
 * a durable EMAIL_DISPATCH outbox retry so user/admin actions still succeed.
 */
export async function sendEmailBestEffort(
  payload: SafeEmailPayload,
  context: { kind: string; referenceId: string }
): Promise<SafeEmailResult> {
  try {
    await getEmailAdapter().send(payload);
    return { delivered: true, queued: false };
  } catch (err) {
    const reason = err instanceof Error ? err.message.slice(0, 200) : "mail_send_failed";
    logger.warn("email_delivery_failed_queued_retry", {
      kind: context.kind,
      referenceId: context.referenceId,
      reason,
    });
    try {
      await enqueueOutboxJob({
        type: "EMAIL_DISPATCH",
        idempotencyKey: `email:${context.kind}:${context.referenceId}:${Date.now()}`,
        runAt: new Date(Date.now() + 30_000),
        payload,
      });
      return { delivered: false, queued: true };
    } catch (queueErr) {
      logger.error("email_outbox_enqueue_failed", {
        kind: context.kind,
        referenceId: context.referenceId,
        reason: queueErr instanceof Error ? queueErr.message.slice(0, 200) : "enqueue_failed",
      });
      return { delivered: false, queued: false };
    }
  }
}
