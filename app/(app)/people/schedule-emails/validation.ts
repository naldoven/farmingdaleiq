import { z } from "zod";

/**
 * Input shapes for Schedule emails (/people/schedule-emails): the backup for
 * when the scheduling provider is down and each person's week has to go out by
 * email. Kept out of actions.ts so it is testable without the server runtime.
 */

/** Emails per server call. Small so one call finishes well inside a serverless time limit. */
export const SCHEDULE_CHUNK_SIZE = 5;
/** A whole week's file. The store has about 150 people; 300 leaves room without allowing a runaway paste. */
export const SCHEDULE_MAX_MESSAGES = 300;
/** Test sends go to a handful of leaders, never a list. */
export const SCHEDULE_MAX_TEST_ADDRESSES = 5;

export const scheduleMessageSchema = z.object({
  name: z.string().trim().min(1, "Every message needs a name.").max(120),
  email: z.string().trim().toLowerCase().email("One of the email addresses is not valid.").max(254),
  // No line breaks: a subject is a mail header, and a line break in one is how
  // extra headers get smuggled in.
  subject: z
    .string()
    .trim()
    .min(1, "Every message needs a subject.")
    .max(150)
    .refine((value) => !/[\r\n]/.test(value), "A subject must be one line."),
  body: z.string().trim().min(1, "Every message needs a body.").max(4000),
});

export type ScheduleMessage = z.infer<typeof scheduleMessageSchema>;

/** The file a manager loads: either `{ messages: [...] }` or the bare list. */
export const scheduleFileSchema = z.union([
  z.object({ messages: z.array(scheduleMessageSchema).min(1).max(SCHEDULE_MAX_MESSAGES) }),
  z.array(scheduleMessageSchema).min(1).max(SCHEDULE_MAX_MESSAGES),
]);

/** One server call's worth. `batchKey` ties the call to the loaded file (see batchKey in logic.ts). */
export const sendScheduleChunkSchema = z.object({
  batchKey: z.string().regex(/^[a-z0-9]{1,40}$/, "Reload the schedule file and try again."),
  messages: z
    .array(scheduleMessageSchema)
    .min(1, "Nothing to send.")
    .max(SCHEDULE_CHUNK_SIZE, `Send ${SCHEDULE_CHUNK_SIZE} or fewer at a time.`),
});

export type SendScheduleChunkInput = z.input<typeof sendScheduleChunkSchema>;
