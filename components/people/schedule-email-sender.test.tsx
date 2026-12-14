import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The send loop is the once-only guard for this feature (see the component's
 * header), so it gets a real interaction test: paste, confirm, send, and prove
 * that a second load of the same schedule offers nobody a second copy.
 */

vi.mock("@/app/(app)/people/schedule-emails/actions", () => ({
  sendScheduleEmails: vi.fn(),
  saveScheduleContacts: vi.fn(),
}));

import { sendScheduleEmails } from "@/app/(app)/people/schedule-emails/actions";
import { ScheduleEmailSender } from "./schedule-email-sender";

const mockSend = vi.mocked(sendScheduleEmails);

const contacts = [
  { name: "One, Person", email: "one@example.test" },
  { name: "Two, Person", email: "two@example.test" },
];
const board = JSON.stringify([
  { key: "One, Person", name: "Person One", subject: "Your schedule", body: "Hi Person,\n\nMon: 9-5" },
  { key: "Two, Person", name: "Person Two", subject: "Your schedule", body: "Hi Person,\n\nTue: 9-5" },
  { key: "Three, Person", name: "Person Three", subject: "Your schedule", body: "Hi Person,\n\nWed: 9-5" },
]);

function loadBoard() {
  fireEvent.change(screen.getByLabelText(/paste here/i), { target: { value: board } });
  fireEvent.click(screen.getByRole("button", { name: "Load schedule" }));
}

async function confirmSend(count: number) {
  fireEvent.click(screen.getByRole("button", { name: `Send to ${count} people` }));
  const yes = screen.getByRole("button", { name: `Yes, send ${count} now` });
  // Disabled at first so a double tap cannot arm and confirm in one motion.
  expect(yes).toBeDisabled();
  await waitFor(() => expect(yes).toBeEnabled(), { timeout: 2000 });
  fireEvent.click(yes);
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  mockSend.mockImplementation(async (input) => ({
    ok: true,
    data: { results: input.messages.map((m) => ({ email: m.email, outcome: "sent" as const })) },
  }));
});

afterEach(() => cleanup());

describe("ScheduleEmailSender", () => {
  it("matches the pasted schedule to the email list and calls out who has no address", () => {
    render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();

    expect(screen.getByText("2 emails ready")).toBeInTheDocument();
    expect(screen.getByText(/No email on the list for 1/)).toHaveTextContent("Three, Person");
  });

  it("adds the note to what is sent, and never offers the same schedule to the same person twice", async () => {
    const { unmount } = render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    fireEvent.change(screen.getByLabelText(/add a note/i), { target: { value: "Closed Friday." } });
    await confirmSend(2);

    await screen.findByText("All 2 sent.");
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockSend.mock.calls[0][0].messages.map((m) => m.body)).toEqual([
      "Hi Person,\n\nClosed Friday.\n\nMon: 9-5",
      "Hi Person,\n\nClosed Friday.\n\nTue: 9-5",
    ]);

    // A fresh visit (tab closed and reopened) with the same schedule.
    unmount();
    render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    expect(screen.getByText("All 2 sent.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Send to/ })).not.toBeInTheDocument();
  });

  it("keeps a person on the list when their send did not confirm", async () => {
    mockSend.mockResolvedValueOnce({
      ok: true,
      data: {
        results: [
          { email: "one@example.test", outcome: "sent" },
          { email: "two@example.test", outcome: "unknown" },
        ],
      },
    });
    render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    await confirmSend(2);

    await screen.findByText("Did not confirm (1)");
    expect(screen.getByRole("button", { name: "Send to 1 person" })).toBeInTheDocument();
  });

  it("stops and marks the chunk unknown when the call itself dies", async () => {
    mockSend.mockRejectedValueOnce(new Error("network"));
    render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    await confirmSend(2);

    await screen.findByText(/Lost the connection part way/);
    expect(screen.getByText("Did not confirm (2)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send to 2 people" })).toBeInTheDocument();
  });

  it("tells a person what changed when their schedule is sent a second time", async () => {
    const { unmount } = render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    await confirmSend(2);
    await screen.findByText("All 2 sent.");
    unmount();

    // The board is edited: Person One moves to 10-5, Person Two is untouched.
    render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    fireEvent.change(screen.getByLabelText(/paste here/i), { target: { value: board.replace("Mon: 9-5", "Mon: 10-5") } });
    fireEvent.click(screen.getByRole("button", { name: "Load schedule" }));
    expect(screen.getByText(/1 is an update and will list what changed/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send to 1 person" }));
    const yes = screen.getByRole("button", { name: "Yes, send 1 now" });
    await waitFor(() => expect(yes).toBeEnabled(), { timeout: 2000 });
    fireEvent.click(yes);
    await screen.findByText("All 2 sent.");

    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(mockSend.mock.calls[1][0].messages).toEqual([
      expect.objectContaining({
        email: "one@example.test",
        body: "Hi Person,\n\nWhat changed:\nMon: was 9-5, now 10-5\n\nMon: 10-5",
      }),
    ]);
  });

  it("learns what was sent before this version from a schedule it already knows went out", async () => {
    // A phone that sent under the old version remembers ids only, no text.
    const { unmount } = render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    await confirmSend(2);
    await screen.findByText("All 2 sent.");
    unmount();
    window.localStorage.removeItem("fiq.schedule-emails.last");

    // Loading the schedule that went out is enough to record its text.
    const again = render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    again.unmount();

    render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    fireEvent.change(screen.getByLabelText(/paste here/i), { target: { value: board.replace("Tue: 9-5", "Tue: Off") } });
    fireEvent.click(screen.getByRole("button", { name: "Load schedule" }));
    expect(screen.getByText(/1 is an update and will list what changed/)).toBeInTheDocument();
    // Person One was learned and is unchanged, so only Person Two is offered.
    expect(screen.getByRole("button", { name: "Send to 1 person" })).toBeInTheDocument();
  });

  it("does not record a schedule as sent when the send did not confirm", async () => {
    mockSend.mockResolvedValueOnce({
      ok: true,
      data: {
        results: [
          { email: "one@example.test", outcome: "sent" },
          { email: "two@example.test", outcome: "failed", error: "refused" },
        ],
      },
    });
    render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    await confirmSend(2);
    await screen.findByText("Did not confirm (1)");

    const stored = new Map<string, string>(JSON.parse(window.localStorage.getItem("fiq.schedule-emails.last") ?? "[]"));
    expect([...stored.keys()]).toEqual(["one@example.test\nYour schedule"]);
  });

  it("keys each send on the text going out, so a changed-back schedule is not mistaken for the first send", async () => {
    const { unmount } = render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    await confirmSend(2);
    await screen.findByText("All 2 sent.");
    unmount();

    const edited = render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    fireEvent.change(screen.getByLabelText(/paste here/i), { target: { value: board.replace("Mon: 9-5", "Mon: 10-5") } });
    fireEvent.click(screen.getByRole("button", { name: "Load schedule" }));
    fireEvent.click(screen.getByRole("button", { name: "Send to 1 person" }));
    const yes = screen.getByRole("button", { name: "Yes, send 1 now" });
    await waitFor(() => expect(yes).toBeEnabled(), { timeout: 2000 });
    fireEvent.click(yes);
    await screen.findByText("All 2 sent.");
    edited.unmount();

    // Back to the original board: Person One is owed the original again.
    render(<ScheduleEmailSender contacts={contacts} defaultTestEmail="lead@example.test" />);
    loadBoard();
    fireEvent.click(screen.getByRole("button", { name: "Send to 1 person" }));
    const again = screen.getByRole("button", { name: "Yes, send 1 now" });
    await waitFor(() => expect(again).toBeEnabled(), { timeout: 2000 });
    fireEvent.click(again);
    await screen.findByText("All 2 sent.");

    expect(mockSend).toHaveBeenCalledTimes(3);
    expect(mockSend.mock.calls[2][0].messages[0].body).toBe(
      "Hi Person,\n\nWhat changed:\nMon: was 10-5, now 9-5\n\nMon: 9-5",
    );
    expect(mockSend.mock.calls[2][0].batchKey).not.toBe(mockSend.mock.calls[0][0].batchKey);
  });
});
