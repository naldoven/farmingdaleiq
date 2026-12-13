import { describe, expect, it } from "vitest";

import {
  batchKey,
  bodyToHtml,
  chunkMessages,
  parseScheduleFile,
  parseTestAddresses,
  remainingMessages,
  testMessages,
} from "./logic";
import { sendScheduleChunkSchema } from "./validation";

const one = { name: "Person One", email: "one@example.test", subject: "Your schedule", body: "Mon: 9-5" };
const two = { name: "Person Two", email: "two@example.test", subject: "Your schedule", body: "Tue: 9-5" };

describe("parseScheduleFile", () => {
  it("reads both the wrapped and the bare list shape", () => {
    expect(parseScheduleFile(JSON.stringify({ messages: [one, two] }))).toMatchObject({ ok: true, messages: [one, two] });
    expect(parseScheduleFile(JSON.stringify([one]))).toMatchObject({ ok: true, messages: [one] });
  });

  it("lower-cases addresses and drops a repeated address so nobody gets two schedules", () => {
    const result = parseScheduleFile(
      JSON.stringify([one, { ...two, name: "Same Inbox", email: "ONE@example.test" }, two]),
    );
    expect(result).toEqual({ ok: true, messages: [one, two], duplicates: ["Same Inbox"] });
  });

  it("refuses junk, an empty list, and a bad address with a plain message", () => {
    expect(parseScheduleFile("not json")).toMatchObject({ ok: false });
    expect(parseScheduleFile("[]")).toMatchObject({ ok: false });
    expect(parseScheduleFile(JSON.stringify([{ ...one, email: "nope" }]))).toEqual({
      ok: false,
      error: "One of the email addresses is not valid.",
    });
  });
});

describe("batchKey", () => {
  it("is stable for the same file, different for a changed one, and fits the action's schema", () => {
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

  it("leaves out everyone already sent", () => {
    expect(remainingMessages([one, two], new Set([one.email]))).toEqual([two]);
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
  it("caps a call at five messages and refuses a multi-line subject", () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ ...one, email: `p${i}@example.test` }));
    expect(sendScheduleChunkSchema.safeParse({ batchKey: "b1n6", messages: six }).success).toBe(false);
    expect(
      sendScheduleChunkSchema.safeParse({ batchKey: "b1n1", messages: [{ ...one, subject: "Hi\nBcc: x@example.test" }] })
        .success,
    ).toBe(false);
    expect(sendScheduleChunkSchema.safeParse({ batchKey: "../x", messages: [one] }).success).toBe(false);
  });
});
