import Link from "next/link";
import { Printer, Settings } from "lucide-react";

import {
  buildPullItems,
  buildWeekView,
  openingWeekday,
  parseDayParam,
  toBoardAssignments,
  toExistingAssignments,
  trayRows,
  weekRangeLabel,
  weekToggleStarts,
} from "@/app/(app)/cleaning/board-view";
import {
  canPlanCleaning,
  canPlanCleaningSide,
  loadItemImageSources,
  loadItems,
  loadLastDone,
  loadPlannedBefore,
  loadSlotCaps,
  loadStoreClock,
  loadWeek,
  loadWeekAssignments,
  loadZones,
  signPhotoUrls,
} from "@/app/(app)/cleaning/queries";
import { buildItemImages, imagePaths } from "@/app/(app)/cleaning/items/view";
import { resolveSide } from "@/app/(app)/cleaning/side-route";
import { cleaningPath, itemSideIndex, itemsOnSide, rowsForItemSide, zonesOnSide } from "@/app/(app)/cleaning/sides";
import { weekStartSchema } from "@/app/(app)/cleaning/validation";
import { loadPlanItems } from "@/app/(app)/cleaning/week-build";
import { addDays, boardWeekStart, projectLastDone } from "@/app/(app)/cleaning/week-logic";
import { dueNotPlacedForSide } from "@/app/(app)/cleaning/week-sides";
import { SideHeader } from "@/components/cleaning/side-header";
import { WeekBoard } from "@/components/cleaning/week-board";
import { WeekBuildButton } from "@/components/cleaning/week-build-button";
import { WeekNav } from "@/components/cleaning/week-nav";
import { Button } from "@/components/ui/button";
import { PermissionError, hasPermission } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * /cleaning/[side]/week (docs/CLEANING-PLAN.md "Screens" and "How a week
 * runs"): one day at a time, AM and PM sections, constants on top, for one
 * side of the house. Planners of THIS side move, skip, remove and pull items
 * in; leaders read the same board.
 *
 * Readers hold cleaning.complete or plan rights on at least one side (the
 * coordinator tag counts), the same test the other cleaning pages and the
 * table RLS apply.
 */
export const metadata = { title: "Cleaning week" };

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CleaningWeekPage({
  params: routeParams,
  searchParams,
}: {
  params: Promise<{ side: string }>;
  searchParams: Promise<Params>;
}) {
  const side = await resolveSide(routeParams);
  const supabase = await createClient();
  const [canComplete, canPlanAny, canPlan] = await Promise.all([
    hasPermission("cleaning.complete"),
    canPlanCleaning(supabase),
    canPlanCleaningSide(supabase, side),
  ]);
  if (!canComplete && !canPlanAny) throw new PermissionError("cleaning.complete");

  const params = await searchParams;
  const clock = await loadStoreClock(supabase);
  const { thisWeek, nextWeek } = weekToggleStarts(boardWeekStart(clock.today));

  // A bad or missing ?week falls back to this week rather than an error page.
  const parsedWeek = weekStartSchema.safeParse({ weekStart: first(params.week) });
  const weekStart = parsedWeek.success ? parsedWeek.data.weekStart : thisWeek;
  const initialWeekday = openingWeekday(weekStart, clock.today, parseDayParam(first(params.day)));

  const [week, weekRows, allZones, allItems, allCaps, allPlanItems, lastDone, plannedBefore] = await Promise.all([
    loadWeek(supabase, weekStart),
    loadWeekAssignments(supabase, weekStart),
    loadZones(supabase),
    // Every status: a retired item can still sit on a week that was built before it retired.
    loadItems(supabase, ["draft", "active", "retired"]),
    loadSlotCaps(supabase),
    loadPlanItems(supabase),
    loadLastDone(supabase, clock.timeZone),
    loadPlannedBefore(supabase, weekStart),
  ]);

  // Everything below this line is this side only. The week row and its build
  // are shared: one build places both sides.
  const itemSide = itemSideIndex(allItems, allZones);
  const zones = zonesOnSide(allZones, side);
  const items = itemsOnSide(allItems, allZones, side);
  const assignmentRows = rowsForItemSide(weekRows, itemSide, side);
  const planItems = allPlanItems.filter((item) => item.side === side);
  const caps = allCaps[side];

  const built = Boolean(week?.built_at);
  const notBuilt = !built && weekRows.length === 0;
  // Only a planner of THIS side is offered the build, though it places both:
  // the button's server action is open to any planner and builds with the
  // service role (week-actions buildWeekNow). Not past next week: the action
  // refuses anything later, and the Thursday job builds those in time.
  const canBuild =
    canPlan && addDays(weekStart, 5) >= clock.today && weekStart <= addDays(boardWeekStart(clock.today), 7);

  const assignments = toBoardAssignments(assignmentRows);

  // Pictures only for items that are on this week's board, signed in ONE call.
  const boardItemIds = [...new Set(assignments.map((a) => a.item_id))];
  const imageSources = await loadItemImageSources(supabase, boardItemIds);
  const signedUrls = await signPhotoUrls(supabase, imagePaths(imageSources));

  const days = buildWeekView({
    weekStart,
    assignments,
    items,
    zones,
    caps: Object.fromEntries(caps),
    images: buildItemImages(boardItemIds, imageSources, signedUrls),
  });

  // The tray reads "due, not placed" against a finished build. Before it, every
  // due item would show, which says nothing the build is about to fix. Cleans
  // still open earlier in the week count as coming, the same rule the build
  // uses, so next week's tray does not list what this week will still do.
  const trayIds = built
    ? dueNotPlacedForSide(side, {
        weekStart,
        items: allPlanItems,
        itemSide,
        lastDone: projectLastDone(lastDone, plannedBefore),
        existing: toExistingAssignments(assignments, items),
      })
    : [];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <SideHeader side={side} sub="week" />
      <div className="flex flex-col gap-1">
        <h1 className="text-[30px] font-bold leading-tight text-ink">Cleaning week</h1>
        <p className="text-[15px] text-muted-ink">{weekRangeLabel(weekStart)}</p>
      </div>

      <WeekNav thisWeek={thisWeek} nextWeek={nextWeek} current={weekStart} side={side} />

      {canPlan ? (
        <div className="flex gap-2">
          <Button asChild variant="outline" className="h-11 flex-1 rounded-lg text-[15px]">
            <Link href={cleaningPath(side, `week/print?week=${weekStart}`)}>
              <Printer className="size-4" aria-hidden="true" />
              Print
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 flex-1 rounded-lg text-[15px]">
            <Link href={cleaningPath(side, "settings")}>
              <Settings className="size-4" aria-hidden="true" />
              Settings
            </Link>
          </Button>
        </div>
      ) : null}

      {notBuilt ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-5 shadow-card">
          <h2 className="text-[19px] font-semibold text-ink">This week is not built yet</h2>
          <p className="text-[15px] text-muted-ink">
            The app builds next week&apos;s plan on its own from Thursday at 8 pm.
            {canBuild
              ? " Tap Build now to place this week's cleans sooner."
              : canPlan
                ? " This week is over, so there is nothing to build."
                : " A planner can build it sooner."}
          </p>
          {canBuild ? <WeekBuildButton weekStart={weekStart} /> : null}
        </div>
      ) : (
        <>
          {!built ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-line bg-warning-soft p-4">
              <p className="text-[14px] text-ink">
                Only the cleans added by hand are here. The app places the rest when it builds the week, Thursday at 8
                pm for next week.
              </p>
              {canBuild ? <WeekBuildButton weekStart={weekStart} /> : null}
            </div>
          ) : null}
          <WeekBoard
            // A fresh board per week, so the open day never carries over from the other week.
            key={weekStart}
            weekStart={weekStart}
            today={clock.today}
            initialWeekday={initialWeekday}
            canPlan={canPlan}
            days={days}
            tray={trayRows(trayIds, items, zones)}
            pullItems={canPlan ? buildPullItems(planItems, items, zones) : []}
            onBoardItemIds={boardItemIds}
          />
        </>
      )}
    </div>
  );
}
