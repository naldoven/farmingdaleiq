"use client";

import { useState } from "react";

import { ProgressBar } from "@/components/mobile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendScheduleEmails } from "@/app/(app)/people/schedule-emails/actions";
import {
  batchKey,
  chunkMessages,
  parseScheduleFile,
  parseTestAddresses,
  remainingMessages,
  testMessages,
  type ScheduleSendResult,
} from "@/app/(app)/people/schedule-emails/logic";
import {
  SCHEDULE_CHUNK_SIZE,
  type ScheduleMessage,
} from "@/app/(app)/people/schedule-emails/validation";

/**
 * Load the week's file, send a test, then send everyone their schedule.
 *
 * The once-only guard lives here because there is no table behind this
 * feature: every address the server confirms as sent is written to this
 * device's storage under the file's key, and is never offered again for the
 * same file. Closing the tab mid-send and loading the file again picks up
 * where it stopped. A different phone has no such memory, so the screen says
 * to finish on the device that started.
 *
 * Storage is only read inside event handlers (loading a file), never during
 * render, so the first client render always matches the server.
 */

const STORAGE_PREFIX = "fiq.schedule-emails.";

function readSent(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((e): e is string => typeof e === "string") : []);
  } catch {
    return new Set();
  }
}

function writeSent(key: string, sent: ReadonlySet<string>) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify([...sent]));
  } catch {
    // Private mode or full storage: sending still works, only the memory of
    // who was sent is lost if the tab closes.
  }
}

interface Loaded {
  key: string;
  messages: ScheduleMessage[];
  duplicates: string[];
}

export function ScheduleEmailSender({ defaultTestEmail }: { defaultTestEmail: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [problems, setProblems] = useState<ScheduleSendResult[]>([]);
  const [busy, setBusy] = useState<"test" | "send" | null>(null);
  const [armed, setArmed] = useState(false);
  const [done, setDone] = useState(0);
  const [goal, setGoal] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testTo, setTestTo] = useState(defaultTestEmail);

  function load(text: string) {
    setArmed(false);
    setNotice(null);
    setError(null);
    setProblems([]);
    const parsed = parseScheduleFile(text);
    if (!parsed.ok) {
      setLoaded(null);
      setLoadError(parsed.error);
      return;
    }
    const key = batchKey(parsed.messages);
    setLoadError(null);
    setLoaded({ key, messages: parsed.messages, duplicates: parsed.duplicates });
    setSent(readSent(key));
  }

  async function sendTest() {
    if (!loaded) return;
    const { addresses, error: addressError } = parseTestAddresses(testTo);
    if (addressError) {
      setError(addressError);
      return;
    }
    setBusy("test");
    setError(null);
    setNotice(null);
    // A fresh key each press so a second test is never swallowed as a repeat.
    const response = await sendScheduleEmails({
      batchKey: `t${Date.now().toString(36)}`,
      messages: testMessages(loaded.messages[0], addresses),
    });
    setBusy(null);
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
  }

  async function sendAll() {
    if (!loaded) return;
    const todo = remainingMessages(loaded.messages, sent);
    if (todo.length === 0) return;
    setBusy("send");
    setArmed(false);
    setError(null);
    setNotice(null);
    setProblems([]);
    setDone(0);
    setGoal(todo.length);

    const nowSent = new Set(sent);
    const nowProblems: ScheduleSendResult[] = [];
    let attempted = 0;
    for (const chunk of chunkMessages(todo, SCHEDULE_CHUNK_SIZE)) {
      let response: Awaited<ReturnType<typeof sendScheduleEmails>>;
      try {
        response = await sendScheduleEmails({ batchKey: loaded.key, messages: chunk });
      } catch {
        // The call itself died (signal dropped, session ended). Whether this
        // chunk went is not known, so stop and let the manager decide.
        chunk.forEach((m) => nowProblems.push({ email: m.email, outcome: "unknown" }));
        setError("Lost the connection part way. Check your signal, then send to the people left.");
        break;
      }
      if (!response.ok) {
        setError(response.error);
        break;
      }
      for (const result of response.data.results) {
        if (result.outcome === "sent") nowSent.add(result.email);
        else nowProblems.push(result);
      }
      attempted += chunk.length;
      writeSent(loaded.key, nowSent);
      setSent(new Set(nowSent));
      setProblems([...nowProblems]);
      setDone(attempted);
    }
    setBusy(null);
  }

  const total = loaded?.messages.length ?? 0;
  const left = loaded ? remainingMessages(loaded.messages, sent).length : 0;
  const nameByEmail = new Map(loaded?.messages.map((m) => [m.email, m.name]) ?? []);
  const sample = loaded?.messages[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="schedule-file">1. Load this week&apos;s schedule file</Label>
        <input
          id="schedule-file"
          type="file"
          accept="application/json,.json,text/plain"
          disabled={busy !== null}
          className="text-[15px] text-ink file:mr-3 file:h-11 file:rounded-md file:border file:border-line file:bg-card file:px-4 file:text-[15px] file:font-semibold file:text-ink"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) load(await file.text());
          }}
        />
        <details>
          <summary className="cursor-pointer py-2 text-[13px] font-semibold text-accent">
            Or paste the file&apos;s text
          </summary>
          <div className="flex flex-col gap-2 pt-1">
            <Textarea
              aria-label="Schedule file text"
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              rows={4}
              autoCapitalize="none"
              spellCheck={false}
            />
            <div>
              <Button
                type="button"
                variant="outline"
                disabled={busy !== null || pasted.trim() === ""}
                onClick={() => load(pasted)}
              >
                Use this text
              </Button>
            </div>
          </div>
        </details>
        {loadError && <p className="text-[14px] text-danger">{loadError}</p>}
      </div>

      {loaded && sample && (
        <>
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <p className="text-[15px] font-semibold text-ink">
              {total} {total === 1 ? "email" : "emails"} in this file
              {sent.size > 0 && `, ${total - left} already sent from this phone`}
            </p>
            {loaded.duplicates.length > 0 && (
              <p className="rounded-xl bg-warning-soft px-3 py-2 text-[13px] text-ink">
                Left out because they share an address with someone above them:{" "}
                {loaded.duplicates.join(", ")}.
              </p>
            )}
            <p className="text-[13px] text-muted-ink">First one, to {sample.name}:</p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-canvas px-3 py-2 font-sans text-[13px] text-ink">
              {`${sample.subject}\n\n${sample.body}`}
            </pre>
          </div>

          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <Label htmlFor="schedule-test-to">2. Send a test first (up to 5 addresses)</Label>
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
            <p className="text-[14px] font-semibold text-ink">3. Send to everyone</p>
            {left === 0 ? (
              <p className="rounded-xl bg-success-soft px-3 py-2 text-[14px] font-semibold text-ink">
                All {total} sent.
              </p>
            ) : armed ? (
              <div className="flex flex-wrap gap-2">
                <Button type="button" className="h-11" disabled={busy !== null} onClick={sendAll}>
                  Yes, send {left} now
                </Button>
                <Button type="button" variant="outline" className="h-11" onClick={() => setArmed(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div>
                <Button type="button" className="h-11" disabled={busy !== null} onClick={() => setArmed(true)}>
                  {busy === "send" ? "Sending..." : `Send to ${left} ${left === 1 ? "person" : "people"}`}
                </Button>
              </div>
            )}
            {busy === "send" && goal > 0 && (
              <ProgressBar value={(done / goal) * 100} label={`${done} of ${goal}. Keep this screen open.`} />
            )}
            <p className="text-[13px] text-muted-ink">
              Finish on this phone. It remembers who was sent, so loading the same file again only
              offers the people left.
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
