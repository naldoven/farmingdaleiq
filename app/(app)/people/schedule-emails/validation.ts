import { z } from "zod";

/**
 * Input shapes for Schedule emails (/people/schedule-emails): the backup for
 * when the scheduling provider is down and each person's week has to go out by
 * email. Kept out of actions.ts so it is testable without the server runtime.
 */

/** Emails per server call. Small so one call finishes well inside a serverless time limit. */
export const SCHEDULE_CHUNK_SIZE = 5;
/** A whole week. The store has about 150 people; 300 leaves room without allowing a runaway paste. */
export const SCHEDULE_MAX_MESSAGES = 300;
/** Test sends go to a handful of leaders, never a list. */
export const SCHEDULE_MAX_TEST_ADDRESSES = 5;
/** The saved email list. Roomier than a week because it holds people who are off, too. */
export const SCHEDULE_MAX_CONTACTS = 500;
/** The optional note added to every email. */
export const SCHEDULE_NOTE_MAX = 600;
/** A body's cap is the note's cap plus room for the schedule itself. */
export const BODY_MAX = 4000;

/**
 * The one definition of a sendable address. Saving the email list, matching a
 * schedule and sending all use it, so an address that saves can always send.
 * (They once differed, and a single trailing dot on the list would have stopped
 * a whole send at that person's chunk.)
 */
export const emailField = z.string().trim().toLowerCase().email("One of the email addresses is not valid.").max(254);

export const scheduleMessageSchema = z.object({
  name: z.string().trim().min(1, "Every message needs a name.").max(120),
  email: emailField,
  // No line breaks: a subject is a mail header, and a line break in one is how
  // extra headers get smuggled in.
  subject: z
    .string()
    .trim()
    .min(1, "Every message needs a subject.")
    .max(150)
    .refine((value) => !/[\r\n]/.test(value), "A subject must be one line."),
  body: z.string().trim().min(1, "Every message needs a body.").max(BODY_MAX),
});

export type ScheduleMessage = z.infer<typeof scheduleMessageSchema>;

/**
 * One person as the schedule board copies them out ("Copy per-person emails").
 * The board is shared by link, so it carries no addresses: `key` is the name
 * the saved email list is matched on. `email` is allowed for a hand-built
 * list that already has addresses. Anything else the board adds (hours,
 * shifts, group) is ignored.
 */
export const boardEntrySchema = z.object({
  key: z.string().trim().max(120).optional(),
  name: z.string().trim().min(1, "Every person needs a name.").max(120),
  email: emailField.optional(),
  subject: scheduleMessageSchema.shape.subject,
  // Leaves room for the note, so a full note can never push a body past the cap.
  body: z.string().trim().min(1, "Every person needs a schedule.").max(BODY_MAX - SCHEDULE_NOTE_MAX - 4),
});

/** What gets pasted or loaded: the bare list, or `{ messages: [...] }`. */
export const boardExportSchema = z.union([
  z.array(boardEntrySchema).min(1, "That list is empty.").max(SCHEDULE_MAX_MESSAGES),
  z.object({ messages: z.array(boardEntrySchema).min(1, "That list is empty.").max(SCHEDULE_MAX_MESSAGES) }),
]);

/** One server call's worth. `batchKey` ties the call to the loaded schedule (see batchKey in logic.ts). */
export const sendScheduleChunkSchema = z.object({
  batchKey: z.string().regex(/^[a-z0-9]{1,40}$/, "Load the schedule again and retry."),
  messages: z
    .array(scheduleMessageSchema)
    .min(1, "Nothing to send.")
    .max(SCHEDULE_CHUNK_SIZE, `Send ${SCHEDULE_CHUNK_SIZE} or fewer at a time.`),
});

export type SendScheduleChunkInput = z.input<typeof sendScheduleChunkSchema>;

/** The email list as pasted: one person per line, name then address. Parsed by parseContactList. */
export const saveContactsSchema = z.object({
  text: z.string().max(40_000, "That list is too long."),
});

export type SaveContactsInput = z.infer<typeof saveContactsSchema>;
