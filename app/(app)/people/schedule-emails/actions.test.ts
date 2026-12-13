import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * sendScheduleEmails mails real people, so the things worth proving are: the
 * permission guard runs before anything is sent, bad input sends nothing, and
 * each address gets exactly one attempt with an honest outcome (a thrown
 * provider error is "unknown", never "sent" and never retried here).
 */

vi.mock("@/lib/auth/permissions", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/permissions")>(
    "@/lib/auth/permissions",
  );
  return { ...actual, requirePermission: vi.fn() };
});

vi.mock("@/lib/guest-recovery/providers", () => ({
  readConfig: vi.fn(),
  sendGuestEmail: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { PermissionError, requirePermission } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { readConfig, sendGuestEmail } from "@/lib/guest-recovery/providers";
import { saveScheduleContacts, sendScheduleEmails } from "./actions";

const mockRequirePermission = vi.mocked(requirePermission);
const mockReadConfig = vi.mocked(readConfig);
const mockSend = vi.mocked(sendGuestEmail);
const mockCreateClient = vi.mocked(createClient);

/** A stand-in for the per-request client: records what was upserted and deleted. */
function makeDb(existing: string[], fail: { upsert?: boolean } = {}) {
  const upsert = vi.fn(async () => ({ error: fail.upsert ? { message: "boom" } : null }));
  const deleteIn = vi.fn(async () => ({ error: null }));
  const select = vi.fn(async () => ({ data: existing.map((name) => ({ name })), error: null }));
  const from = vi.fn(() => ({ select, upsert, delete: () => ({ in: deleteIn }) }));
  mockCreateClient.mockResolvedValue({ from } as unknown as Awaited<ReturnType<typeof createClient>>);
  return { from, upsert, deleteIn };
}

const message = (n: number) => ({
  name: `Person ${n}`,
  email: `person${n}@example.test`,
  subject: "Your schedule",
  body: "Mon: 9:00 AM - 5:00 PM",
});

beforeEach(() => {
  vi.clearAllMocks();
  mockRequirePermission.mockResolvedValue(undefined as never);
  mockReadConfig.mockReturnValue({ emailConfigured: true } as ReturnType<typeof readConfig>);
  mockSend.mockResolvedValue({ ok: true });
});

describe("sendScheduleEmails", () => {
  it("fails closed and sends nothing when permission is missing", async () => {
    mockRequirePermission.mockRejectedValue(new PermissionError("people.manage"));

    const result = await sendScheduleEmails({ batchKey: "b1n1", messages: [message(1)] });

    expect(result).toEqual({ ok: false, error: "You don't have permission to do this." });
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("checks people.manage and sends nothing on bad input", async () => {
    const six = Array.from({ length: 6 }, (_, i) => message(i));
    const tooMany = await sendScheduleEmails({ batchKey: "b1n6", messages: six });
    const badAddress = await sendScheduleEmails({
      batchKey: "b1n1",
      messages: [{ ...message(1), email: "nope" }],
    });

    expect(mockRequirePermission).toHaveBeenCalledWith("people.manage");
    expect(tooMany.ok).toBe(false);
    expect(badAddress.ok).toBe(false);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("sends nothing when email is not set up", async () => {
    mockReadConfig.mockReturnValue({ emailConfigured: false } as ReturnType<typeof readConfig>);

    const result = await sendScheduleEmails({ batchKey: "b1n1", messages: [message(1)] });

    expect(result).toEqual({ ok: false, error: "Email is not set up yet." });
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("makes one attempt per address and reports sent, failed and unknown honestly", async () => {
    mockSend
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, error: "Gmail refused the message (550)." })
      .mockRejectedValueOnce(new Error("socket hang up"));

    const result = await sendScheduleEmails({
      batchKey: "b1n3",
      messages: [message(1), message(2), message(3)],
    });

    expect(mockSend).toHaveBeenCalledTimes(3);
    expect(result).toEqual({
      ok: true,
      data: {
        results: [
          { email: "person1@example.test", outcome: "sent" },
          { email: "person2@example.test", outcome: "failed", error: "Gmail refused the message (550)." },
          { email: "person3@example.test", outcome: "unknown" },
        ],
      },
    });
  });

  it("passes plain text, escaped HTML and a per-person once-only key to the provider", async () => {
    await sendScheduleEmails({
      batchKey: "b1n1",
      messages: [{ ...message(1), email: "Person1@Example.test", body: "<b>Mon</b>" }],
    });

    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "person1@example.test",
        subject: "Your schedule",
        text: "<b>Mon</b>",
        html: expect.stringContaining("&lt;b&gt;Mon&lt;/b&gt;"),
        qrPng: null,
        idempotencyKey: "schedule-b1n1-person1@example.test",
      }),
    );
  });
});

describe("saveScheduleContacts", () => {
  it("fails closed without touching the database when permission is missing", async () => {
    mockRequirePermission.mockRejectedValue(new PermissionError("people.manage"));

    const result = await saveScheduleContacts({ text: "One, Person\tone@example.test" });

    expect(result).toEqual({ ok: false, error: "You don't have permission to do this." });
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it("writes nothing when a line is not a name and an address", async () => {
    const db = makeDb([]);

    const result = await saveScheduleContacts({ text: "One, Person\tone@example.test\nTwo, Person" });

    expect(result).toEqual({ ok: false, error: "Line 2 is not a name followed by an email address." });
    expect(db.upsert).not.toHaveBeenCalled();
  });

  it("saves the pasted list, reuses a saved spelling, and removes people no longer on it", async () => {
    const db = makeDb(["One, Person", "Gone, Person"]);

    const result = await saveScheduleContacts({
      text: "one,  person\tNEW@example.test\nTwo, Person\ttwo@example.test",
    });

    expect(mockRequirePermission).toHaveBeenCalledWith("people.manage");
    expect(db.from).toHaveBeenCalledWith("schedule_contacts");
    expect(db.upsert).toHaveBeenCalledWith(
      [
        expect.objectContaining({ name: "One, Person", email: "new@example.test" }),
        expect.objectContaining({ name: "Two, Person", email: "two@example.test" }),
      ],
      { onConflict: "name" },
    );
    expect(db.deleteIn).toHaveBeenCalledWith("name", ["Gone, Person"]);
    expect(result).toEqual({ ok: true, data: { saved: 2, removed: 1 } });
  });

  it("removes nobody when the save itself fails", async () => {
    const db = makeDb(["Gone, Person"], { upsert: true });

    const result = await saveScheduleContacts({ text: "One, Person\tone@example.test" });

    expect(result.ok).toBe(false);
    expect(db.deleteIn).not.toHaveBeenCalled();
  });
});
