"use client";

import { useState, useTransition } from "react";

import { ProgressBar } from "@/components/mobile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveScheduleContacts, sendScheduleEmails } from "@/app/(app)/people/schedule-emails/actions";
import {
  applyChanges,
  applyNote,
  batchKey,
  buildSchedule,
  chunkMessages,
  lastSentKey,
  messageId,
  parseTestAddresses,
  remainingMessages,
  testMessages,
  type ScheduleContact,
  type ScheduleSendResult,
} from "@/app/(app)/people/schedule-emails/logic";
import { SCHEDULE_CHUNK_SIZE, SCHEDULE_NOTE_MAX } from "@/app/(app)/people/schedule-emails/validation";

/**
 * Paste the week from the schedule board, send a test, then send everyone
 * their schedule. The board carries no addresses (it is shared by link); the
 * saved email list passed in as `contacts` supplies them, matched by name.
 *
 * The once-only guard lives here because sends have no table behind them:
 * every email the server confirms is remembered on this device by messageId
 * (who it went to and what it said), and that exact email is never offered
 * again. Closing the tab mid-send and pasting the schedule again picks up
 * where it stopped. A different phone has no such memory, so the screen says
 * to finish on the device that started.
 *
 * The phone also keeps the text of the last schedule it sent each person
 * (LAST_KEY). When a changed schedule is loaded, that is what lets the email
 * say which days moved. A phone that sent before this existed has ids only, so
 * load() fills the text in for any message whose id it already holds: that id
 * is a hash of this exact text, so it is known to be what went out. Known
 * sent is not the same as newest: a phone that sent two versions before this
 * existed and then loads the older one first will file the older text, and
 * offer that person the newer one once more. Ids are hashes, so there is no
 * telling the two apart; it can only happen on the first load after the update.
 *
 * Storage is only read inside event handlers, never during render, so the
 * first client render always matches the server.
 */

const STORAGE_KEY = "fiq.schedule-emails.sent";
/** Enough for several weeks of a 150-person store; older ids fall off the front. */
const STORAGE_CAP = 2000;
const LAST_KEY = "fiq.schedule-emails.last";
/** A few weeks of a 150-person store, about 400 characters each; oldest fall off. */
const LAST_CAP = 600;
/** How long the confirm button stays disabled after it appears (see armSend). */
const CONFIRM_DELAY_MS = 700;

function readSent(): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((e): e is string => typeof e === "string") : []);
  } catch {
    return new Set();
  }
}

function writeSent(sent: ReadonlySet<string>) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...sent].slice(-STORAGE_CAP)));
  } catch {
    // Private mode or full storage: sending still works, only the memory of
    // who was sent is lost if the tab closes.
  }
}

function readLast(): Map<string, string> {
  try {
    const raw = window.localStorage.getItem(LAST_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return new Map();
    return new Map(
      list.filter(
        (e): e is [string, string] => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string",
      ),
    );
  } catch {
    return new Map();
  }
}

function writeLast(last: ReadonlyMap<string, string>) {
  try {
    window.localStorage.setItem(LAST_KEY, JSON.stringify([...last].slice(-LAST_CAP)));
  } catch {
    // Same as writeSent: without it an update email goes out with no change list.
  }
}

/** Files a body as the newest entry, so the cap drops the stalest people first. */
function remember(last: Map<string, string>, key: string, body: string) {
  last.delete(key);
  last.set(key, body);
}

interface WakeLockLike {
  release: () => Promise<void>;
}

/** Keeps the screen on while sending: a locked phone pauses the page and the send stops part way. */
async function holdScreenAwake(): Promise<WakeLockLike | null> {
  try {
    const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockLike> } })
      .wakeLock;
    return wakeLock ? await wakeLock.request("screen") : null;
  } catch {
    return null;
  }
}

export function ScheduleEmailSender({
  contacts,
  defaultTestEmail,
}: {
  contacts: ScheduleContact[];
  defaultTestEmail: string;
}) {
  const [draft, setDraft] = useState("");
  const [source, setSource] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<Set<string>>(new Set());
  // The text each person was last sent. Decides who is still owed an email
  // (see remainingMessages) and what an update's change list compares against.
  const [last, setLast] = useState<Map<string, string>>(new Map());
  const [problems, setProblems] = useState<ScheduleSendResult[]>([]);
  const [busy, setBusy] = useState<"test" | "send" | null>(null);
  const [armed, setArmed] = useState(false);
  const [confirmReady, setConfirmReady] = useState(false);
  const [done, setDone] = useState(0);
  const [goal, setGoal] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testTo, setTestTo] = useState(defaultTestEmail);
  const [listText, setListText] = useState("");
  const [listMessage, setListMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingList, startSavingList] = useTransition();

  // Derived, not stored: saving a corrected email list re-matches the pasted
  // schedule on the next render with nothing to keep in step.
  const built = source === null ? null : buildSchedule(source, contacts);
  const messages = built?.ok ? built.messages : [];
  const left = remainingMessages(messages, sent, last);
  const outgoing = (message: (typeof messages)[number]) =>
    applyNote(applyChanges(message, last.get(lastSentKey(message))), note);
  const updates = left.filter((m) => applyChanges(m, last.get(lastSentKey(m))) !== m).length;
  // Preview someone still to be sent when there is one, so an update shows its change list.
  const sampleSource = left[0] ?? messages[0];
  const sample = sampleSource ? outgoing(sampleSource) : null;
  const nameByEmail = new Map(messages.map((m) => [m.email, m.name]));

  function load(text: string) {
    setArmed(false);
    setNotice(null);
    setError(null);
    setProblems([]);
    const nowSent = readSent();
    const nowLast = readLast();
    const loaded = buildSchedule(text, contacts);
    if (loaded.ok) {
      let learned = false;
      for (const message of loaded.messages) {
        const key = lastSentKey(message);
        // Only where nothing is on file: a newer send must not be overwritten
        // by an older schedule that happens to be loaded again.
        if (!nowLast.has(key) && nowSent.has(messageId(message))) {
          remember(nowLast, key, message.body);
          learned = true;
        }
      }
      if (learned) writeLast(nowLast);
    }
    setSent(nowSent);
    setLast(nowLast);
    setSource(text);
  }

  function armSend() {
    // The confirm button appears where this one was. Without a pause, a double
    // tap would arm and confirm in one motion.
    setArmed(true);
    setConfirmReady(false);
    window.setTimeout(() => setConfirmReady(true), CONFIRM_DELAY_MS);
  }

  async function sendTest() {
    if (!sample) return;
    const { addresses, error: addressError } = parseTestAddresses(testTo);
    if (addressError) {
      setError(addressError);
      return;
    }
    setBusy("test");
    setError(null);
    setNotice(null);
    try {
      // A fresh key each press so a second test is never swallowed as a repeat.
      const response = await sendScheduleEmails({
        batchKey: `t${Date.now().toString(36)}`,
        messages: testMessages(sample, addresses),
      });
      if (!response.ok) {
        setError(response.error);
        return;
      }
      const failed = response.data.results.filter((r) => r.outcome !== "sent");
      if (failed.length > 0) {
        setError(`Test did not go to: ${failed.map((r) => r.email).join(", ")}. ${failed[0].error ?? "Try again."}`);
      } else {
        setNotice(`Test sent to ${addresses.join(", ")}. Check the inbox before sending to everyone.`);
      }
    } catch {
      setError("Could not reach the server. Check your signal and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function sendAll() {
    if (left.length === 0) return;
    const todo = left;
    // Keyed on the text actually going out, change list and note included. A
    // schedule changed and changed back matches an earlier board exactly, and a
    // key from the plain board would let a mail service that dedupes by key
    // treat this different email as a repeat of that one.
    const key = batchKey(todo.map(outgoing));
    setBusy("send");
    setArmed(false);
    setError(null);
    setNotice(null);
    setProblems([]);
    setDone(0);
    setGoal(todo.length);

    const lock = await holdScreenAwake();
    const nowSent = new Set(sent);
    const nowLast = new Map(last);
    const nowProblems: ScheduleSendResult[] = [];
    let attempted = 0;
    try {
      for (const chunk of chunkMessages(todo, SCHEDULE_CHUNK_SIZE)) {
        let response: Awaited<ReturnType<typeof sendScheduleEmails>>;
        try {
          response = await sendScheduleEmails({
            batchKey: key,
            messages: chunk.map(outgoing),
          });
        } catch {
          // The call itself died (signal dropped, phone locked, session ended).
          // Whether this chunk went is not known, so stop and let the manager decide.
          chunk.forEach((m) => nowProblems.push({ email: m.email, outcome: "unknown" }));
          setProblems([...nowProblems]);
          setError("Lost the connection part way. Check your signal, then send to the people left.");
          break;
        }
        if (!response.ok) {
          setError(response.error);
          break;
        }
        const byEmail = new Map(chunk.map((m) => [m.email, m]));
        for (const result of response.data.results) {
          const message = byEmail.get(result.email);
          if (result.outcome === "sent" && message) {
            nowSent.add(messageId(message));
            remember(nowLast, lastSentKey(message), message.body);
          } else nowProblems.push(result);
        }
        attempted += chunk.length;
        writeSent(nowSent);
        writeLast(nowLast);
        setSent(new Set(nowSent));
        setLast(new Map(nowLast));
        setProblems([...nowProblems]);
        setDone(attempted);
      }
    } finally {
      void lock?.release().catch(() => undefined);
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="text-[15px] font-semibold text-ink">
          {contacts.length === 0
            ? "No email list saved yet"
            : `${contacts.length} ${contacts.length === 1 ? "person" : "people"} on the email list`}
        </p>
        <details open={contacts.length === 0}>
          <summary className="cursor-pointer py-2 text-[13px] font-semibold text-accent">
            Replace the email list
          </summary>
          <form
            className="flex flex-col gap-2 pt-1"
            onSubmit={(e) => {
              e.preventDefault();
              setListMessage(null);
              startSavingList(async () => {
                const response = await saveScheduleContacts({ text: listText });
                if (!response.ok) {
                  setListMessage({ ok: false, text: response.error });
                  return;
                }
                setListText("");
                setListMessage({
                  ok: true,
                  text: `Saved ${response.data.saved}${response.data.removed ? `, removed ${response.data.removed} no longer listed` : ""}.`,
                });
              });
            }}
          >
            <Label htmlFor="schedule-contacts">
              Paste everyone, one per line: name as the scheduling app shows it, then their email.
              This replaces the whole list.
            </Label>
            <Textarea
              id="schedule-contacts"
              value={listText}
              onChange={(e) => setListText(e.target.value)}
              rows={5}
              autoCapitalize="none"
              spellCheck={false}
              className="text-[16px]"
            />
            <div>
              <Button type="submit" variant="outline" className="h-11" disabled={savingList || listText.trim() === ""}>
                {savingList ? "Saving..." : "Save email list"}
              </Button>
            </div>
            {listMessage && (
              <p className={listMessage.ok ? "text-[14px] text-success" : "text-[14px] text-danger"}>
                {listMessage.text}
              </p>
            )}
          </form>
        </details>
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <Label htmlFor="schedule-paste">
          1. On the schedule board tap &quot;Copy per-person emails&quot;, then paste here
        </Label>
        <Textarea
          id="schedule-paste"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={4}
          autoCapitalize="none"
          spellCheck={false}
          className="text-[16px]"
        />
        <div>
          <Button
            type="button"
            className="h-11"
            disabled={busy !== null || draft.trim() === ""}
            onClick={() => load(draft)}
          >
            Load schedule
          </Button>
        </div>
        <details>
          <summary className="cursor-pointer py-2 text-[13px] font-semibold text-accent">
            Or load a schedule file
          </summary>
          <input
            aria-label="Schedule file"
            type="file"
            accept="application/json,.json,text/plain"
            disabled={busy !== null}
            className="pt-1 text-[15px] text-ink file:mr-3 file:h-11 file:rounded-md file:border file:border-line file:bg-card file:px-4 file:text-[15px] file:font-semibold file:text-ink"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) load(await file.text());
            }}
          />
        </details>
        {built && !built.ok && <p className="text-[14px] text-danger">{built.error}</p>}
      </div>

      {built?.ok && sample && (
        <>
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <p className="text-[15px] font-semibold text-ink">
              {messages.length} {messages.length === 1 ? "email" : "emails"} ready
              {left.length < messages.length &&
                `, ${messages.length - left.length} already sent from this phone`}
            </p>
            {updates > 0 && (
              <p className="text-[13px] text-muted-ink">
                {updates} {updates === 1 ? "is an update" : "are updates"} and will list what changed.
              </p>
            )}
            {built.unmatched.length > 0 && (
              <p className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-ink">
                No email on the list for {built.unmatched.length}, so they will get nothing:{" "}
                {built.unmatched.join("; ")}. Add them to the email list above, spelled the same way.
              </p>
            )}
            {built.duplicates.length > 0 && (
              <p className="rounded-xl bg-warning-soft px-3 py-2 text-[13px] text-ink">
                Left out because they share an address with someone above them:{" "}
                {built.duplicates.join(", ")}.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <Label htmlFor="schedule-note">2. Add a note to every email (optional)</Label>
            <Textarea
              id="schedule-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={SCHEDULE_NOTE_MAX}
              disabled={busy !== null}
              placeholder="Example: The scheduling app is down, so this week's schedule is coming by email."
              className="text-[16px]"
            />
            <p className="text-[13px] text-muted-ink">What {sample.name} will get:</p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-canvas px-3 py-2 font-sans text-[13px] text-ink">
              {`${sample.subject}\n\n${sample.body}`}
            </pre>
          </div>

          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <Label htmlFor="schedule-test-to">3. Send a test first (up to 5 addresses)</Label>
            <Input
              id="schedule-test-to"
              type="text"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              className="h-11 text-[16px]"
            />
            <div>
              <Button type="button" variant="outline" className="h-11" disabled={busy !== null} onClick={sendTest}>
                {busy === "test" ? "Sending test..." : "Send test"}
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <p className="text-[14px] font-semibold text-ink">4. Send to everyone</p>
            {left.length === 0 ? (
              <p className="rounded-xl bg-success-soft px-3 py-2 text-[14px] font-semibold text-ink">
                All {messages.length} sent.
              </p>
            ) : armed ? (
              <div className="flex flex-wrap gap-2">
                <Button type="button" className="h-11" disabled={busy !== null || !confirmReady} onClick={sendAll}>
                  Yes, send {left.length} now
                </Button>
                <Button type="button" variant="outline" className="h-11" onClick={() => setArmed(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div>
                <Button type="button" className="h-11" disabled={busy !== null} onClick={armSend}>
                  {busy === "send"
                    ? "Sending..."
                    : `Send to ${left.length} ${left.length === 1 ? "person" : "people"}`}
                </Button>
              </div>
            )}
            {busy === "send" && goal > 0 && (
              <ProgressBar value={(done / goal) * 100} label={`${done} of ${goal}. Keep this screen open.`} />
            )}
            <p className="text-[13px] text-muted-ink">
              Takes a few minutes. Keep this screen open and finish on this phone: it remembers who
              was sent, so loading the same schedule again only offers the people left.
            </p>
          </div>
        </>
      )}

      {notice && <p className="rounded-xl bg-success-soft px-3 py-2 text-[14px] text-ink">{notice}</p>}
      {error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-[14px] text-ink">{error}</p>}

      {problems.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-line pt-3">
          <p className="text-[14px] font-semibold text-ink">Did not confirm ({problems.length})</p>
          <ul className="flex flex-col gap-1">
            {problems.map((p) => (
              <li key={p.email} className="text-[13px] text-ink">
                {nameByEmail.get(p.email) ?? p.email}:{" "}
                {p.outcome === "unknown"
                  ? "no answer from the mail service, so it may or may not have gone"
                  : (p.error ?? "refused")}
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-muted-ink">
            These stay on the list. Sending again tries them once more; someone marked &quot;may or
            may not&quot; could get a second copy.
          </p>
        </div>
      )}
    </div>
  );
}
