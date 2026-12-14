import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  applyChanges,
  applyNote,
  batchKey,
  bodyToHtml,
  buildSchedule,
  chunkMessages,
  contactKey,
  lastSentKey,
  messageId,
  parseContactList,
  parseTestAddresses,
  remainingMessages,
  scheduleChanges,
  testMessages,
} from "./logic";
import { SCHEDULE_NOTE_MAX, scheduleMessageSchema, sendScheduleChunkSchema } from "./validation";

const one = { name: "Person One", email: "one@example.test", subject: "Your schedule", body: "Hi One,\n\nMon: 9-5" };
const two = { name: "Person Two", email: "two@example.test", subject: "Your schedule", body: "Hi Two,\n\nTue: 9-5" };

const contacts = [
  { name: "One, Person A", email: "one@example.test" },
  { name: "Two, Person (Deuce)", email: "Two@Example.test" },
];
const boardOne = { key: "One, Person A", name: "Person One", subject: one.subject, body: one.body, hours: 8, group: ["front"] };
const boardTwo = { key: "two,  person (deuce)", name: "Person Two", subject: two.subject, body: two.body };

describe("parseContactList", () => {
  it("reads name then address per line, tab or spaces, and lower-cases the address", () => {
    expect(parseContactList("One, Person A\tONE@example.test\t\n\nTwo, Person (Deuce)   two@example.test\n")).toEqual({
      ok: true,
      contacts: [
        { name: "One, Person A", email: "one@example.test" },
        { name: "Two, Person (Deuce)", email: "two@example.test" },
      ],
    });
  });

  it("keeps the last address when a name is listed twice", () => {
    const result = parseContactList("One, Person A\told@example.test\none, person a\tnew@example.test");
    expect(result).toMatchObject({ ok: true, contacts: [{ email: "new@example.test" }] });
  });

  it("names the line that is wrong, and refuses an empty paste", () => {
    expect(parseContactList("One, Person A\tone@example.test\nTwo, Person")).toEqual({
      ok: false,
      error: "Line 2 is not a name followed by an email address.",
    });
    expect(parseContactList("  \n ")).toMatchObject({ ok: false });
  });
});

describe("one definition of a sendable address", () => {
  // Each of these passed a looser check the list once used, and each is
  // refused by the send action. Saving must refuse them too, by line.
  const refusedBySend = ["pat@gmail.com.", "pat.@gmail.com", "pat..x@gmail.com", "pat@gmail.c", "pat@gmail_com.com"];

  it("refuses at save time anything the send action would refuse", () => {
    for (const email of refusedBySend) {
      expect(scheduleMessageSchema.safeParse({ ...one, email }).success, email).toBe(false);
      expect(parseContactList(`One, Person A\tone@example.test\nTwo, Person\t${email}`), email).toEqual({
        ok: false,
        error: "Line 2 is not a name followed by an email address.",
      });
    }
  });

  it("names a person whose saved address is bad instead of letting it stop the send", () => {
    const result = buildSchedule(JSON.stringify([boardOne, boardTwo]), [
      contacts[0],
      { name: "Two, Person (Deuce)", email: "two@example.test." },
    ]);
    expect(result).toMatchObject({
      ok: true,
      messages: [one],
      unmatched: ["two,  person (deuce) (address on file is not valid)"],
    });
  });

  it("every message buildSchedule returns is one the send action accepts", () => {
    const result = buildSchedule(JSON.stringify([boardOne, boardTwo]), contacts);
    if (!result.ok) throw new Error(result.error);
    expect(sendScheduleChunkSchema.safeParse({ batchKey: "b1n2", messages: result.messages }).success).toBe(true);
  });
});

describe("buildSchedule", () => {
  it("matches the board's people to saved addresses by name, ignoring case, spacing and extra fields", () => {
    expect(buildSchedule(JSON.stringify([boardOne, boardTwo]), contacts)).toEqual({
      ok: true,
      messages: [one, two],
      unmatched: [],
      duplicates: [],
    });
  });

  it("reports people with no address instead of dropping them silently", () => {
    const result = buildSchedule(JSON.stringify([boardOne, { ...boardTwo, key: "Three, Person" }]), contacts);
    expect(result).toMatchObject({ ok: true, messages: [one], unmatched: ["Three, Person"] });
  });

  it("drops a second person on the same address so one inbox never gets two schedules", () => {
    const shared = [...contacts, { name: "Sibling, Person", email: "ONE@example.test" }];
    const result = buildSchedule(
      JSON.stringify([boardOne, { ...boardTwo, key: "Sibling, Person", name: "Person Sibling" }]),
      shared,
    );
    expect(result).toMatchObject({ ok: true, messages: [one], duplicates: ["Person Sibling"] });
  });

  it("also takes a list that already carries addresses, wrapped or bare", () => {
    expect(buildSchedule(JSON.stringify({ messages: [one, two] }), [])).toMatchObject({ ok: true, messages: [one, two] });
  });

  it("refuses junk, an empty list, and a schedule nobody matches, and says which person is malformed", () => {
    expect(buildSchedule("not json", contacts)).toMatchObject({ ok: false });
    expect(buildSchedule("[]", contacts)).toEqual({ ok: false, error: "That list is empty." });
    expect(buildSchedule(JSON.stringify([boardOne]), [])).toMatchObject({ ok: false });
    expect(buildSchedule(JSON.stringify([one, { ...two, email: "nope" }]), [])).toEqual({
      ok: false,
      error: "One of the email addresses is not valid. (person 2)",
    });
  });
});

describe("applyNote", () => {
  it("puts the note in its own paragraph right after the greeting", () => {
    expect(applyNote(one, "  Closed Friday.  ").body).toBe("Hi One,\n\nClosed Friday.\n\nMon: 9-5");
  });

  it("leaves the message alone with no note, and leads with the note when there is no greeting paragraph", () => {
    expect(applyNote(one, "   ")).toBe(one);
    expect(applyNote({ ...one, body: "Mon: 9-5" }, "Note").body).toBe("Note\n\nMon: 9-5");
  });

  it("can never push a board-sized body past what the send action accepts", () => {
    const longest = { ...one, body: `Hi One,\n\n${"x".repeat(4000 - SCHEDULE_NOTE_MAX - 4 - 9)}` };
    const withNote = applyNote(longest, "n".repeat(SCHEDULE_NOTE_MAX + 50));
    expect(scheduleMessageSchema.safeParse(withNote).success).toBe(true);
  });
});

describe("batchKey", () => {
  it("is stable for the same schedule, different for a changed one, and fits the action's schema", () => {
    const key = batchKey([one, two]);
    expect(batchKey([one, two])).toBe(key);
    expect(batchKey([one, { ...two, body: "Tue: Off" }])).not.toBe(key);
    expect(sendScheduleChunkSchema.safeParse({ batchKey: key, messages: [one] }).success).toBe(true);
  });
});

describe("chunkMessages and remainingMessages", () => {
  it("splits in order with a short last chunk", () => {
    expect(chunkMessages([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkMessages([], 5)).toEqual([]);
  });

  it("leaves out everyone already sent that exact schedule", () => {
    expect(remainingMessages([one, two], new Set([messageId(one)]))).toEqual([two]);
  });

  it("offers a person again when their schedule changed, and never confuses two people", () => {
    const changed = { ...one, body: "Hi One,\n\nMon: Off" };
    expect(remainingMessages([changed], new Set([messageId(one)]))).toEqual([changed]);
    expect(messageId(one)).not.toBe(messageId(two));
    expect(messageId(one)).toBe(messageId({ ...one }));
  });
});

describe("parseTestAddresses", () => {
  it("splits on commas, spaces and new lines, and de-duplicates", () => {
    expect(parseTestAddresses("A@example.test, b@example.test\na@example.test")).toEqual({
      addresses: ["a@example.test", "b@example.test"],
      error: null,
    });
  });

  it("refuses an empty list, a bad entry, and more than five", () => {
    expect(parseTestAddresses("  ").error).toBeTruthy();
    expect(parseTestAddresses("a@example.test, nope").error).toContain("nope");
    const six = Array.from({ length: 6 }, (_, i) => `p${i}@example.test`).join(",");
    expect(parseTestAddresses(six).error).toBeTruthy();
  });
});

describe("testMessages", () => {
  it("readdresses the sample and marks it as a test", () => {
    const [message] = testMessages(one, ["lead@example.test"]);
    expect(message.email).toBe("lead@example.test");
    expect(message.subject).toBe("[TEST] Your schedule");
    expect(message.body.startsWith("TEST ONLY.")).toBe(true);
    expect(message.body).toContain(one.body);
  });
});

describe("bodyToHtml", () => {
  it("escapes markup so a body can never inject HTML", () => {
    expect(bodyToHtml(`<b>"Tom & Jerry"</b>`)).toContain("&lt;b&gt;&quot;Tom &amp; Jerry&quot;&lt;/b&gt;");
  });
});

describe("sendScheduleChunkSchema", () => {
  it("caps a call at five messages and refuses a multi-line subject or an odd key", () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ ...one, email: `p${i}@example.test` }));
    expect(sendScheduleChunkSchema.safeParse({ batchKey: "b1n6", messages: six }).success).toBe(false);
    expect(
      sendScheduleChunkSchema.safeParse({ batchKey: "b1n1", messages: [{ ...one, subject: "Hi\nBcc: x@example.test" }] })
        .success,
    ).toBe(false);
    expect(sendScheduleChunkSchema.safeParse({ batchKey: "../x", messages: [one] }).success).toBe(false);
  });
});

describe("schedule_contacts migration", () => {
  // The table holds every team member's address, so the one thing that must
  // never drift is that it is locked to people.manage for reads and writes.
  const sql = readFileSync(
    path.resolve(__dirname, "..", "..", "..", "..", "supabase", "migrations", "20261213000000_schedule_contacts.sql"),
    "utf8",
  ).replace(/--.*$/gm, "");

  it("turns on row level security and gates every operation on people.manage", () => {
    expect(sql).toMatch(/alter table public\.schedule_contacts enable row level security/);
    const policies = sql.match(/create policy[\s\S]*?;/g) ?? [];
    expect(policies).toHaveLength(1);
    expect(policies[0]).toMatch(/for all to authenticated/);
    expect(policies[0]).toMatch(/using \(public\.has_permission\('people\.manage'\)\)/);
    expect(policies[0]).toMatch(/with check \(public\.has_permission\('people\.manage'\)\)/);
  });

  it("matches names the same way the screen does (contactKey is only case and spacing)", () => {
    expect(contactKey("  Two,   Person (Deuce) ")).toBe("two, person (deuce)");
  });
});

describe("scheduleChanges", () => {
  const before = "Hi One,\n\nHere is your schedule for the week:\n\nMon 12/14: 8:00 AM - 3:00 PM\nTue 12/15: Off\nSat 12/19: 11:00 AM - 4:00 PM\n\nTotal: 12 hours.\n\nSee you there!";

  it("lists only the days that differ, old time then new time", () => {
    const after = before
      .replace("Mon 12/14: 8:00 AM - 3:00 PM", "Mon 12/14: Off")
      .replace("Sat 12/19: 11:00 AM - 4:00 PM", "Sat 12/19: 12:00 PM - 4:00 PM")
      .replace("Total: 12 hours.", "Total: 4 hours.");
    expect(scheduleChanges(before, after)).toEqual([
      "Mon 12/14: was 8:00 AM - 3:00 PM, now Off",
      "Sat 12/19: was 11:00 AM - 4:00 PM, now 12:00 PM - 4:00 PM",
    ]);
  });

  it("is empty when the days match, whatever else in the text moved", () => {
    expect(scheduleChanges(before, before.replace("See you there!", "Thanks!"))).toEqual([]);
  });

  it("reads a split shift printed on two lines as one day", () => {
    expect(scheduleChanges("Hi,\n\nMon: 7-11\nMon: 4-8", "Hi,\n\nMon: 7-11\nMon: 5-8")).toEqual([
      "Mon: was 7-11, 4-8, now 7-11, 5-8",
    ]);
  });

  it("does not take a total or a sign-off for a day", () => {
    expect(scheduleChanges("Hi,\n\nMon: 9-5\n\nTotal: 8 hours.", "Hi,\n\nMon: 9-5\n\nTotal: 9 hours.")).toEqual([]);
  });

  it("ignores a day that only one of the two emails has", () => {
    expect(scheduleChanges("Hi,\n\nMon: 9-5", "Hi,\n\nMon: 9-5\nTue: 9-5")).toEqual([]);
  });
});

describe("applyChanges", () => {
  it("puts the list in its own paragraph after the greeting, and the note still goes above it", () => {
    const changed = { ...one, body: "Hi One,\n\nMon: 10-5" };
    const withChanges = applyChanges(changed, one.body);
    expect(withChanges.body).toBe("Hi One,\n\nWhat changed:\nMon: was 9-5, now 10-5\n\nMon: 10-5");
    expect(applyNote(withChanges, "Updated.").body).toBe(
      "Hi One,\n\nUpdated.\n\nWhat changed:\nMon: was 9-5, now 10-5\n\nMon: 10-5",
    );
  });

  it("skips the list when it would push the email past what the send action accepts with a full note", () => {
    const filler = "x".repeat(3350);
    const long = { ...one, body: `Hi One,\n\nMon: 10-5\n\n${filler}` };
    const result = applyChanges(long, `Hi One,\n\nMon: 9-5\n\n${filler}`);
    expect(result).toBe(long);
    expect(scheduleMessageSchema.safeParse(applyNote(result, "n".repeat(SCHEDULE_NOTE_MAX))).success).toBe(true);
  });

  it("leaves a first-time email, and one with no day changed, exactly as it was", () => {
    expect(applyChanges(one, undefined)).toBe(one);
    expect(applyChanges(one, one.body)).toBe(one);
  });
});

describe("lastSentKey", () => {
  it("is per person and per week (the subject carries the week)", () => {
    expect(lastSentKey(one)).toBe(lastSentKey({ ...one, body: "different" }));
    expect(lastSentKey(one)).not.toBe(lastSentKey({ ...one, subject: "Your schedule for next week" }));
    expect(lastSentKey(one)).not.toBe(lastSentKey(two));
  });
});

describe("remainingMessages with the last sent text on file", () => {
  it("re-offers a schedule that was changed and then changed back", () => {
    const changed = { ...one, body: "Hi One,\n\nMon: 10-5" };
    // Both versions went out at some point; the newest one in the inbox is `changed`.
    const sentIds = new Set([messageId(one), messageId(changed)]);
    expect(remainingMessages([one], sentIds)).toEqual([]);
    expect(remainingMessages([one], sentIds, new Map([[lastSentKey(one), changed.body]]))).toEqual([one]);
  });

  it("skips a person whose last sent text is this text, and falls back to ids for anyone with no text", () => {
    const last = new Map([[lastSentKey(one), one.body]]);
    expect(remainingMessages([one, two], new Set(), last)).toEqual([two]);
    expect(remainingMessages([one, two], new Set([messageId(two)]), last)).toEqual([]);
  });
});
