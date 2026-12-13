"use server";

import { requirePermission } from "@/lib/auth/permissions";
import { toActionError } from "@/lib/errors/action-error";
import { readConfig, sendGuestEmail } from "@/lib/guest-recovery/providers";
import type { ActionResult } from "@/app/(app)/people/action-types";
import { bodyToHtml, type ScheduleSendResult } from "@/app/(app)/people/schedule-emails/logic";
import {
  sendScheduleChunkSchema,
  type SendScheduleChunkInput,
} from "@/app/(app)/people/schedule-emails/validation";

/**
 * Emails a few people their week from the store's own address. The backup for
 * when the scheduling provider is down: a manager loads the week's file on
 * /people/schedule-emails and the screen calls this a chunk at a time.
 *
 * Gated by people.manage, the same key that already covers the roster's
 * private contact details. Nothing is stored: the schedule lives in the
 * provider, and this only carries it to inboxes. It reuses Guest Recovery's
 * email provider (lib/guest-recovery/providers.ts) so there is one mail setup
 * to keep working.
 *
 * Idempotency: there is no table behind this, so there is no claim row. The
 * guard is at the form, which records each sent address on the device and
 * never offers it again for the same file. The cost of the gap is a second
 * copy of the same schedule, which is harmless; a missed schedule is not. So
 * this makes exactly one attempt per address and reports a thrown provider
 * error as "unknown" (it may have gone) for the manager to decide, instead of
 * retrying on its own.
 */
export async function sendScheduleEmails(
  input: SendScheduleChunkInput,
): Promise<ActionResult<{ results: ScheduleSendResult[] }>> {
  try {
    await requirePermission("people.manage");
    const parsed = sendScheduleChunkSchema.parse(input);
    if (!readConfig().emailConfigured) return { ok: false, error: "Email is not set up yet." };

    const results: ScheduleSendResult[] = [];
    // One at a time: the Gmail beta sender opens a connection per message, and
    // a burst of parallel logins is what gets an account throttled.
    for (const message of parsed.messages) {
      try {
        const sent = await sendGuestEmail({
          to: message.email,
          subject: message.subject,
          text: message.body,
          html: bodyToHtml(message.body),
          qrPng: null,
          qrContentId: "",
          // Resend returns its first answer for a repeat of this key, so a
          // repeat of the same file to the same person cannot double-send
          // there. Gmail has no such key; see the note above.
          idempotencyKey: `schedule-${parsed.batchKey}-${message.email}`,
        });
        results.push(
          sent.ok
            ? { email: message.email, outcome: "sent" }
            : { email: message.email, outcome: "failed", error: sent.error },
        );
      } catch {
        results.push({ email: message.email, outcome: "unknown" });
      }
    }
    return { ok: true, data: { results } };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}
