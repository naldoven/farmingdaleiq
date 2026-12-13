import {
  SCHEDULE_MAX_TEST_ADDRESSES,
  scheduleFileSchema,
  type ScheduleMessage,
} from "@/app/(app)/people/schedule-emails/validation";

/**
 * Pure helpers for Schedule emails. No server or browser APIs, so the screen
 * and the action share one tested version of each rule.
 */

/**
 * What one send attempt came to. "unknown" means the mail service did not
 * answer, so the message may or may not have gone. Lives here, not in
 * actions.ts, because a "use server" file may only export async functions.
 */
export type ScheduleSendOutcome = "sent" | "failed" | "unknown";

export interface ScheduleSendResult {
  email: string;
  outcome: ScheduleSendOutcome;
  error?: string;
}

export type ParsedScheduleFile =
  | { ok: true; messages: ScheduleMessage[]; duplicates: string[] }
  | { ok: false; error: string };

/**
 * Reads the schedule file's text. A repeated address is dropped after its
 * first use and reported, so one person can never be sent two schedules from
 * one file.
 */
export function parseScheduleFile(text: string): ParsedScheduleFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "That is not a schedule file. Load the .json file you were given." };
  }
  const parsed = scheduleFileSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message;
    return { ok: false, error: first || "That schedule file is not in the expected shape." };
  }
  const list = Array.isArray(parsed.data) ? parsed.data : parsed.data.messages;
  const seen = new Set<string>();
  const messages: ScheduleMessage[] = [];
  const duplicates: string[] = [];
  for (const message of list) {
    if (seen.has(message.email)) {
      duplicates.push(message.name);
      continue;
    }
    seen.add(message.email);
    messages.push(message);
  }
  return { ok: true, messages, duplicates };
}

/**
 * A short stable id for a loaded file's contents. The same file always gives
 * the same key, so the phone can remember who was already sent that file, and
 * a different week gives a different key.
 */
export function batchKey(messages: readonly ScheduleMessage[]): string {
  let hash = 5381;
  for (const message of messages) {
    const line = `${message.email}\n${message.subject}\n${message.body}\n`;
    for (let i = 0; i < line.length; i++) {
      hash = ((hash << 5) + hash + line.charCodeAt(i)) | 0;
    }
  }
  return `b${(hash >>> 0).toString(36)}n${messages.length}`;
}

export function chunkMessages<T>(list: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
  return chunks;
}

/** Everyone in the file who is not yet recorded as sent. */
export function remainingMessages(
  messages: readonly ScheduleMessage[],
  sentEmails: ReadonlySet<string>,
): ScheduleMessage[] {
  return messages.filter((message) => !sentEmails.has(message.email));
}

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Splits a typed list of test addresses on commas, spaces and new lines. */
export function parseTestAddresses(text: string): { addresses: string[]; error: string | null } {
  const entries = [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (entries.length === 0) return { addresses: [], error: "Type at least one email address." };
  const bad = entries.find((entry) => !EMAIL_PATTERN.test(entry));
  if (bad) return { addresses: [], error: `"${bad}" is not an email address.` };
  if (entries.length > SCHEDULE_MAX_TEST_ADDRESSES) {
    return { addresses: [], error: `Test with ${SCHEDULE_MAX_TEST_ADDRESSES} addresses or fewer.` };
  }
  return { addresses: entries, error: null };
}

/**
 * The sample a test sends: one real message from the file, readdressed, and
 * marked so nobody mistakes someone else's shifts for their own.
 */
export function testMessages(sample: ScheduleMessage, addresses: readonly string[]): ScheduleMessage[] {
  return addresses.map((email) => ({
    name: "Test",
    email,
    subject: `[TEST] ${sample.subject}`.slice(0, 150),
    body: `TEST ONLY. This is a sample of what the team will get, not your schedule.\n\n${sample.body}`.slice(0, 4000),
  }));
}

/** Plain text to the HTML part of the email: escaped, line breaks kept. */
export function bodyToHtml(body: string): string {
  const escaped = body
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;white-space:pre-wrap">${escaped}</div>`;
}
