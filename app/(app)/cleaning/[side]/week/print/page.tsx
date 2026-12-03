import Link from "next/link";

import {
  buildWeekView,
  toBoardAssignments,
  weekRangeLabel,
  type BoardCard,
} from "@/app/(app)/cleaning/board-view";
import {
  canPlanCleaning,
  loadItems,
  loadStoreClock,
  loadWeekAssignments,
  loadZones,
} from "@/app/(app)/cleaning/queries";
import { resolveSide } from "@/app/(app)/cleaning/side-route";
import { SIDE_LABEL, cleaningPath, itemSideIndex } from "@/app/(app)/cleaning/sides";
import { weekStartSchema } from "@/app/(app)/cleaning/validation";
import { boardWeekStart } from "@/app/(app)/cleaning/week-logic";
import { PrintButton } from "@/components/cleaning/print-button";
import { PrintSheet } from "@/components/cleaning/print-sheet";
import { PermissionError, hasPermission } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * /cleaning/[side]/week/print (docs/CLEANING-PLAN.md "Print"): the week in the
 * paper sheet's layout. Back and front of house print separately, by the side
 * in the path. Same readers as the board.
 *
 * The app shell (sidebar, header, tab bar) has no print rules of its own, so
 * this page switches those off while printing with the style block below.
 * They are the shell's aside, header and nav elements; the printed sheet
 * itself uses none of them. A site-wide print rule in the shell would be
 * cleaner, but the shell is shared, so the page carries its own.
 */
export const metadata = { title: "Weekly Cleaning Schedule" };

const PRINT_CSS = `
@page { size: landscape; margin: 0.4in; }
.print-exact { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@media print {
  aside, header, nav { display: none !important; }
  main { padding: 0 !important; }
  .bg-canvas { background: #fff !important; }
}
`;

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CleaningWeekPrintPage({
  params: routeParams,
  searchParams,
}: {
  params: Promise<{ side: string }>;
  searchParams: Promise<Params>;
}) {
  const side = await resolveSide(routeParams);
  const supabase = await createClient();
  const [canComplete, canPlan] = await Promise.all([hasPermission("cleaning.complete"), canPlanCleaning(supabase)]);
  if (!canComplete && !canPlan) throw new PermissionError("cleaning.complete");

  const params = await searchParams;
  const clock = await loadStoreClock(supabase);
  const parsedWeek = weekStartSchema.safeParse({ weekStart: first(params.week) });
  const weekStart = parsedWeek.success ? parsedWeek.data.weekStart : boardWeekStart(clock.today);
  const sideLabel = SIDE_LABEL[side];

  const [assignmentRows, zones, items] = await Promise.all([
    loadWeekAssignments(supabase, weekStart),
    loadZones(supabase),
    loadItems(supabase, ["draft", "active", "retired"]),
  ]);

  // A skipped clean is a deferral, so it stays off the paper sheet. The side
  // comes from the clean's item and that item's area, the same index the
  // other screens use, so a clean whose area cannot be resolved prints on
  // back of house rather than on neither sheet.
  const itemSide = itemSideIndex(items, zones);
  const days = buildWeekView({
    weekStart,
    assignments: toBoardAssignments(assignmentRows),
    items,
    zones,
    caps: {},
    include: (card: BoardCard) => (itemSide.get(card.itemId) ?? "boh") === side && card.status !== "skipped",
  });
  const printed = days.flatMap((d) => [...d.am.cards, ...d.pm.cards]);
  const legendIds = new Set(printed.map((c) => c.zoneId));
  const legend = zones.filter((z) => legendIds.has(z.id)).map((z) => ({ id: z.id, name: z.name, color: z.color }));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 print:max-w-none">
      <style>{PRINT_CSS}</style>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link
          href={cleaningPath(side, `week?week=${weekStart}`)}
          className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-4 text-[14px] font-semibold text-muted-ink hover:bg-secondary"
        >
          Back to the board
        </Link>
        <span className="inline-flex items-center rounded-full bg-secondary px-3 py-1 text-[13px] font-semibold text-ink">
          {sideLabel}
        </span>
        <div className="ml-auto">
          <PrintButton />
        </div>
      </div>

      {printed.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card p-6 text-center text-[15px] text-muted-ink shadow-card">
          Nothing is planned for {sideLabel.toLowerCase()} the week of {weekRangeLabel(weekStart)}. A week that has
          not been built yet prints empty; build it on the board first.
        </p>
      ) : (
        <PrintSheet
          rangeLabel={weekRangeLabel(weekStart, { year: true })}
          sideLabel={sideLabel}
          days={days}
          legend={legend}
        />
      )}
    </div>
  );
}
