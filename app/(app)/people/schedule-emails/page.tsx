import Link from "next/link";

import { SectionCard } from "@/components/mobile";
import { ScheduleEmailSender } from "@/components/people/schedule-email-sender";
import { requirePermission } from "@/lib/auth/permissions";
import { readConfig } from "@/lib/guest-recovery/providers";
import { createClient } from "@/lib/supabase/server";

/**
 * /people/schedule-emails: the backup for when the scheduling provider is
 * down. A manager pastes the week from the schedule board and each person is
 * emailed their own shifts from the store's address. Not in ARCHITECTURE.md's
 * module list: it was added on 2026-12-13 when the provider went down the
 * night before a week started. The only thing it stores is the email list
 * (schedule_contacts); see actions.ts for why sends are not recorded.
 */
export const metadata = { title: "Schedule emails" };

// Server actions called from this page inherit this limit. One call sends up
// to five emails, each a fresh login to the mail service, so the platform's
// shortest default (10 seconds on some plans) could cut a call off part way.
export const maxDuration = 60;

export default async function ScheduleEmailsPage() {
  await requirePermission("people.manage");

  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: contacts, error: contactsError },
  ] = await Promise.all([
    supabase.auth.getUser(),
    // RLS allows this only with people.manage, the same key checked above.
    // The whole list goes to the browser on purpose: it is the manager's own
    // contact list, and the screen matches the pasted schedule against it.
    supabase.from("schedule_contacts").select("name, email").order("name").limit(1000),
  ]);
  const emailReady = readConfig().emailConfigured;

  return (
    <div className="mx-auto flex max-w-[480px] flex-col gap-4">
      <Link href="/people" className="text-[13px] font-semibold text-accent">
        &larr; Roster
      </Link>

      <p className="px-1 text-[14px] text-muted-ink">
        For when the scheduling app is down. Each person gets one email with only their own shifts,
        from the store&apos;s address. Replies come back to the store inbox.
      </p>

      {!emailReady ? (
        <p className="rounded-xl bg-warning-soft px-3 py-2 text-[14px] text-ink">
          Email is not set up on this site yet, so nothing can be sent from here.
        </p>
      ) : contactsError ? (
        <p className="rounded-xl bg-warning-soft px-3 py-2 text-[14px] text-ink">
          Could not load the email list. Refresh the page; if it keeps happening, the database
          update for this screen has not been applied yet.
        </p>
      ) : (
        <SectionCard>
          <ScheduleEmailSender contacts={contacts ?? []} defaultTestEmail={user?.email ?? ""} />
        </SectionCard>
      )}
    </div>
  );
}
