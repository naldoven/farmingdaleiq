import {
  BODY_MAX,
  SCHEDULE_MAX_CONTACTS,
  SCHEDULE_MAX_TEST_ADDRESSES,
  SCHEDULE_NOTE_MAX,
  boardExportSchema,
  emailField,
  type ScheduleMessage,
} from "@/app/(app)/people/schedule-emails/validation";

/**
 * Pure helpers for Schedule emails. No server or browser APIs, so the screen
 * and the actions share one tested version of each rule.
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

export interface ScheduleContact {
  name: string;
  email: string;
}

/** Whether an address is one the send action will accept (see emailField). */
function isSendable(email: string): boolean {
  return emailField.safeParse(email).success;
}

/** How names are compared: case and spacing never decide a match. */
export function contactKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export type ParsedContactList =
  | { ok: true; contacts: ScheduleContact[] }
  | { ok: false; error: string };

/**
 * Reads a pasted email list: one person per line, the name first and the
 * address last, with a tab, comma-free gap or spaces between ("Last, First M
 * <tab> address", which is how the scheduling provider exports it). A name
 * listed twice keeps its last address, so pasting a corrected line under the
 * old one fixes it.
 */
export function parseContactList(text: string): ParsedContactList {
  const byKey = new Map<string, ScheduleContact>();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const match = /^(.*\S)\s+(\S+)$/.exec(line);
    const email = match?.[2].toLowerCase() ?? "";
    const name = match?.[1].trim() ?? "";
    if (!match || !isSendable(email) || name.length > 120) {
      return { ok: false, error: `Line ${i + 1} is not a name followed by an email address.` };
    }
    byKey.set(contactKey(name), { name, email });
  }
  if (byKey.size === 0) return { ok: false, error: "Paste the list first: one person per line, name then email." };
  if (byKey.size > SCHEDULE_MAX_CONTACTS) {
    return { ok: false, error: `That is more than ${SCHEDULE_MAX_CONTACTS} people.` };
  }
  return { ok: true, contacts: [...byKey.values()] };
}

export type BuiltSchedule =
  | {
      ok: true;
      messages: ScheduleMessage[];
      /** On the schedule but with no address on file. They get nothing until the list is fixed. */
      unmatched: string[];
      /** Dropped because they share an address with someone earlier in the list. */
      duplicates: string[];
    }
  | { ok: false; error: string };

/**
 * Turns what the schedule board copied out into ready-to-send messages by
 * looking each person up in the saved email list. A repeated address is
 * dropped after its first use and reported, so one inbox can never get two
 * schedules from one load.
 */
export function buildSchedule(text: string, contacts: readonly ScheduleContact[]): BuiltSchedule {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: "That is not a schedule. On the schedule board tap \"Copy per-person emails\", then paste here.",
    };
  }
  const parsed = boardExportSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const row = issue?.path.find((part): part is number => typeof part === "number");
    const where = row === undefined ? "" : ` (person ${row + 1})`;
    return { ok: false, error: `${issue?.message || "That schedule is not in the expected shape."}${where}` };
  }
  const entries = Array.isArray(parsed.data) ? parsed.data : parsed.data.messages;
  const emailByKey = new Map(contacts.map((c) => [contactKey(c.name), c.email.trim().toLowerCase()]));

  const seen = new Set<string>();
  const messages: ScheduleMessage[] = [];
  const unmatched: string[] = [];
  const duplicates: string[] = [];
  for (const entry of entries) {
    const email = entry.email ?? emailByKey.get(contactKey(entry.key || entry.name));
    // A saved address is checked again here, not trusted: one the send action
    // would refuse must be called out by name now, because the action rejects
    // a whole chunk for one bad address and the send would stop there.
    if (!email || !isSendable(email)) {
      unmatched.push(email ? `${entry.key || entry.name} (address on file is not valid)` : entry.key || entry.name);
      continue;
    }
    if (seen.has(email)) {
      duplicates.push(entry.name);
      continue;
    }
    seen.add(email);
    messages.push({ name: entry.name, email, subject: entry.subject, body: entry.body });
  }
  if (messages.length === 0) {
    return { ok: false, error: "Nobody on that schedule has an email address on file. Save the email list first." };
  }
  return { ok: true, messages, unmatched, duplicates };
}

/**
 * Adds the manager's note to one message, as its own paragraph right after the
 * greeting (the first paragraph), where it gets read. A body with no paragraph
 * break gets the note on top.
 */
export function applyNote(message: ScheduleMessage, note: string): ScheduleMessage {
  const clean = note.trim().slice(0, SCHEDULE_NOTE_MAX);
  if (!clean) return message;
  const split = message.body.indexOf("\n\n");
  const body =
    split === -1
      ? `${clean}\n\n${message.body}`
      : `${message.body.slice(0, split)}\n\n${clean}${message.body.slice(split)}`;
  return { ...message, body };
}

/** A day line in a schedule email: "Mon 12/14: 9:00 AM - 5:00 PM" (the date is optional). */
const DAY_LINE = /^([A-Z][a-z]{2}(?: \d{1,2}\/\d{1,2})?): (.+)$/;

function dayLines(body: string): Map<string, string> {
  const days = new Map<string, string>();
  for (const line of body.split(/\r?\n/)) {
    const match = DAY_LINE.exec(line.trim());
    if (!match) continue;
    // A split shift printed as two lines for one day reads as one value.
    const earlier = days.get(match[1]);
    days.set(match[1], earlier === undefined ? match[2].trim() : `${earlier}, ${match[2].trim()}`);
  }
  return days;
}

/**
 * The days that differ between the email a person already got and the one
 * about to go, as "Mon 12/14: was X, now Y". Only days both emails list are
 * compared, so a different week or a reworded email never reads as a change.
 * The board prints every day of the week, "Off" included, so a shift added or
 * removed still shows as a changed day.
 */
export function scheduleChanges(previousBody: string, body: string): string[] {
  const before = dayLines(previousBody);
  const changes: string[] = [];
  for (const [day, now] of dayLines(body)) {
    const was = before.get(day);
    if (was !== undefined && was !== now) changes.push(`${day}: was ${was}, now ${now}`);
  }
  return changes;
}

/**
 * For someone being sent their week a second time: adds a "What changed" list
 * right after the greeting, so they do not have to compare two emails. Run
 * this before applyNote (the note then lands above the list) and after
 * messageId, which must stay the id of the plain schedule. Returns the same
 * message when there is nothing to list, or when the list would not fit: the
 * send action refuses a whole chunk for one body over BODY_MAX, so a long
 * email goes without its list sooner than stop the send. Room for a full note
 * is kept back, as the board's own body limit does.
 */
export function applyChanges(message: ScheduleMessage, previousBody: string | undefined): ScheduleMessage {
  if (previousBody === undefined) return message;
  const changes = scheduleChanges(previousBody, message.body);
  if (changes.length === 0) return message;
  const block = `What changed:\n${changes.join("\n")}`;
  const split = message.body.indexOf("\n\n");
  if (message.body.length + block.length + 2 > BODY_MAX - SCHEDULE_NOTE_MAX - 4) return message;
  const body =
    split === -1 ? `${block}\n\n${message.body}` : `${message.body.slice(0, split)}\n\n${block}${message.body.slice(split)}`;
  return { ...message, body };
}

/**
 * Where the phone files the last schedule it sent a person: one slot per
 * address per subject. The subject carries the week, so next week starts clean.
 */
export function lastSentKey(message: ScheduleMessage): string {
  return `${message.email}\n${message.subject}`;
}

function hashText(text: string, seed = 5381): number {
  let hash = seed;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return hash;
}

/**
 * A stable id for one person's email: who it goes to and what it says, before
 * any note is added. The phone remembers these for what it has sent, so the
 * same schedule is never offered to the same person twice, while a changed
 * schedule (or a new week) is a new id and goes out. Per message, not per
 * load, so fixing the email list part way through does not forget who was
 * already sent.
 */
export function messageId(message: ScheduleMessage): string {
  const text = `${message.email}\n${message.subject}\n${message.body}`;
  return `m${(hashText(text) >>> 0).toString(36)}${(hashText(text, 52711) >>> 0).toString(36)}`;
}

/** A short id for a whole loaded schedule, sent with each call so a mail service that supports it can refuse repeats. */
export function batchKey(messages: readonly ScheduleMessage[]): string {
  let hash = 5381;
  for (const message of messages) hash = hashText(`${message.email}\n${message.subject}\n${message.body}\n`, hash);
  return `b${(hash >>> 0).toString(36)}n${messages.length}`;
}

export function chunkMessages<T>(list: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
  return chunks;
}

/**
 * Everyone in the schedule who still needs this email. Where the phone holds
 * the text it last sent a person (lastBodies, by lastSentKey), that decides:
 * they are owed an email exactly when the text differs. This is what catches a
 * shift changed and then changed back, whose id is in sentIds from the first
 * send even though the person's newest email says otherwise. With no text on
 * file the id set decides, as it did before the text was kept.
 */
export function remainingMessages(
  messages: readonly ScheduleMessage[],
  sentIds: ReadonlySet<string>,
  lastBodies: ReadonlyMap<string, string> = new Map(),
): ScheduleMessage[] {
  return messages.filter((message) => {
    const lastBody = lastBodies.get(lastSentKey(message));
    return lastBody === undefined ? !sentIds.has(messageId(message)) : lastBody !== message.body;
  });
}

/** Splits a typed list of test addresses on commas, spaces and new lines. */
export function parseTestAddresses(text: string): { addresses: string[]; error: string | null } {
  const entries = [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (entries.length === 0) return { addresses: [], error: "Type at least one email address." };
  const bad = entries.find((entry) => !isSendable(entry));
  if (bad) return { addresses: [], error: `"${bad}" is not an email address.` };
  if (entries.length > SCHEDULE_MAX_TEST_ADDRESSES) {
    return { addresses: [], error: `Test with ${SCHEDULE_MAX_TEST_ADDRESSES} addresses or fewer.` };
  }
  return { addresses: entries, error: null };
}

/**
 * The sample a test sends: one real message from the schedule, readdressed,
 * and marked so nobody mistakes someone else's shifts for their own.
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
