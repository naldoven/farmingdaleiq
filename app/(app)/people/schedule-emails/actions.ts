"use server";

import { revalidatePath } from "next/cache";

import { requirePermission } from "@/lib/auth/permissions";
import { toActionError } from "@/lib/errors/action-error";
import { readConfig, sendGuestEmail } from "@/lib/guest-recovery/providers";
import type { ActionResult } from "@/app/(app)/people/action-types";
import { createClient } from "@/lib/supabase/server";
import {
  bodyToHtml,
  contactKey,
  parseContactList,
  type ScheduleSendResult,
} from "@/app/(app)/people/schedule-emails/logic";
import {
  saveContactsSchema,
  sendScheduleChunkSchema,
  type SaveContactsInput,
  type SendScheduleChunkInput,
} from "@/app/(app)/people/schedule-emails/validation";

/**
 * Replaces the saved email list with the pasted one: everyone on the paste is
 * saved, and anyone no longer on it is removed, so the list never keeps a
 * person who left. Gated by people.manage, and written through the
 * per-request client so the table's policy re-checks the same key.
 *
 * Safe to run twice: the name is the primary key, so saving the same list
 * again changes nothing. Additions are written before removals, so a failure
 * part way leaves extra people on the list, never a short one.
 */
export async function saveScheduleContacts(
  input: SaveContactsInput,
): Promise<ActionResult<{ saved: number; removed: number }>> {
  try {
    await requirePermission("people.manage");
    const { text } = saveContactsSchema.parse(input);
    const parsed = parseContactList(text);
    if (!parsed.ok) return { ok: false, error: parsed.error };

    const supabase = await createClient();
    const { data: existing, error: readError } = await supabase.from("schedule_contacts").select("name");
    if (readError) return { ok: false, error: "Could not read the saved list. Try again." };

    // Names match on case and spacing only (contactKey), but the primary key is
    // the exact text. Reuse a saved spelling so "smith, pat" updates
    // "Smith, Pat" instead of adding a second row for the same person.
    const savedNameByKey = new Map((existing ?? []).map((row) => [contactKey(row.name), row.name]));
    const now = new Date().toISOString();
    const rows = parsed.contacts.map((contact) => ({
      name: savedNameByKey.get(contactKey(contact.name)) ?? contact.name,
      email: contact.email,
      updated_at: now,
    }));
    const { error: writeError } = await supabase.from("schedule_contacts").upsert(rows, { onConflict: "name" });
    if (writeError) return { ok: false, error: "Could not save the list. Try again." };

    const keep = new Set(rows.map((row) => row.name));
    const gone = (existing ?? []).map((row) => row.name).filter((name) => !keep.has(name));
    if (gone.length > 0) {
      const { error: deleteError } = await supabase.from("schedule_contacts").delete().in("name", gone);
      if (deleteError) {
        return { ok: false, error: "Saved, but could not remove people who are no longer on the list. Save again." };
      }
    }

    revalidatePath("/people/schedule-emails");
    return { ok: true, data: { saved: rows.length, removed: gone.length } };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * Emails a few people their week from the store's own address. The backup for
 * when the scheduling provider is down: a manager pastes the week from the
 * schedule board on /people/schedule-emails and the screen calls this a chunk
 * at a time.
 *
 * Gated by people.manage, the same key that already covers the roster's
 * private contact details. No send is recorded: the schedule lives in the
 * provider, and this only carries it to inboxes. It reuses Guest Recovery's
 * email provider (lib/guest-recovery/providers.ts) so there is one mail setup
 * to keep working.
 *
 * Idempotency: sends have no table behind them, so there is no claim row. The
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
