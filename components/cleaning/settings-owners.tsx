"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { SIDE_LABEL, type Side } from "@/app/(app)/cleaning/sides";
import { setShiftOwner } from "@/app/(app)/cleaning/settings-actions";
import { NOBODY_LABEL, type OwnerGridRow, type OwnerSlotView } from "@/app/(app)/cleaning/settings-view";
import { SectionCard, StatusBadge } from "@/components/mobile";

type Half = "am" | "pm";

/**
 * Who owns each shift on ONE side: a missed clean on that weekday and half is
 * counted against this person (docs/CLEANING-PLAN.md "Miss owner"). Everyone
 * who can open settings sees the grid; only a role-level planner gets working
 * pickers, because a coordinator is herself a shift leader whose misses count.
 * The action and RLS enforce the same rule, so the read-only view is only a
 * courtesy.
 *
 * Each pick saves on its own (twelve slots, no Save button to forget). A
 * failed save puts the slot back and says why.
 */
export function SettingsOwners({ rows, canEdit, side }: { rows: OwnerGridRow[]; canEdit: boolean; side: Side }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const row of rows) {
      initial[`${row.weekday}|am`] = row.am.userId ?? "";
      initial[`${row.weekday}|pm`] = row.pm.userId ?? "";
    }
    return initial;
  });
  const [error, setError] = useState<string | null>(null);

  function pick(row: OwnerGridRow, half: Half, next: string) {
    const key = `${row.weekday}|${half}`;
    const previous = values[key] ?? "";
    setError(null);
    setValues((current) => ({ ...current, [key]: next }));
    startTransition(async () => {
      const result = await setShiftOwner({ side, weekday: row.weekday, half, userId: next === "" ? null : next });
      if (!result.ok) {
        setValues((current) => ({ ...current, [key]: previous }));
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function slot(row: OwnerGridRow, half: Half, view: OwnerSlotView) {
    const label = `${half.toUpperCase()} on ${row.name}`;
    const id = `owner-${side}-${row.weekday}-${half}`;
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {canEdit ? (
          <label htmlFor={id} className="text-[13px] font-semibold text-muted-ink">
            {half.toUpperCase()}
          </label>
        ) : (
          <span className="text-[13px] font-semibold text-muted-ink">{half.toUpperCase()}</span>
        )}
        {canEdit ? (
          <select
            id={id}
            aria-label={label}
            value={values[`${row.weekday}|${half}`] ?? ""}
            disabled={pending}
            onChange={(event) => pick(row, half, event.target.value)}
            // 16px so iOS Safari does not zoom the page on focus; h-12 keeps the 44px tap target.
            className="h-12 w-full min-w-0 rounded-lg border border-input bg-card px-2 text-base text-ink disabled:opacity-50"
          >
            {view.choices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex min-h-11 flex-wrap items-center gap-1.5 text-[15px] text-ink">
            <span className={view.name ? "break-words font-medium" : "text-muted-ink"}>{view.name ?? NOBODY_LABEL}</span>
            {view.stale ? <StatusBadge tone="warning">Inactive</StatusBadge> : null}
          </div>
        )}
      </div>
    );
  }

  return (
    <SectionCard title="Who owns each shift">
      <div className="flex flex-col gap-4">
        <p className="text-[14px] text-muted-ink">
          A clean missed on a shift is counted against the person set here for {SIDE_LABEL[side].toLowerCase()}. An
          empty shift records &quot;no owner&quot;. This side only; the other side has its own.
        </p>

        <ul className="divide-y divide-line border-y border-line">
          {rows.map((row) => (
            <li key={row.weekday} className="flex flex-col gap-2 py-3">
              <span className="text-[15px] font-semibold text-ink">{row.name}</span>
              <div className="flex gap-2">
                {slot(row, "am", row.am)}
                {slot(row, "pm", row.pm)}
              </div>
            </li>
          ))}
        </ul>

        {canEdit ? null : (
          <p className="text-[13px] text-muted-ink">Only a Location Manager or Director can change who owns a shift.</p>
        )}
        {error ? (
          <p role="alert" className="text-[14px] font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </SectionCard>
  );
}
