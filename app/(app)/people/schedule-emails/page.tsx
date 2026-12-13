import Link from "next/link";

import { SectionCard } from "@/components/mobile";
import { ScheduleEmailSender } from "@/components/people/schedule-email-sender";
import { requirePermission } from "@/lib/auth/permissions";
import { readConfig } from "@/lib/guest-recovery/providers";
import { createClient } from "@/lib/supabase/server";

/**
 * /people/schedule-emails: the backup for when the scheduling provider is
 * down. A manager loads the week's file and each person is emailed their own
 * shifts from the store's address. Not in ARCHITECTURE.md's module list: it
 * was added on 2026-12-13 when the provider went down the night before a
 * week started, and it stores nothing (see actions.ts for why that is safe).
 */
export const metadata = { title: "Schedule emails" };

export default async function ScheduleEmailsPage() {
  await requirePermission("people.manage");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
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

      {emailReady ? (
        <SectionCard>
          <ScheduleEmailSender defaultTestEmail={user?.email ?? ""} />
        </SectionCard>
      ) : (
        <p className="rounded-xl bg-warning-soft px-3 py-2 text-[14px] text-ink">
          Email is not set up on this site yet, so nothing can be sent from here.
        </p>
      )}
    </div>
  );
}
