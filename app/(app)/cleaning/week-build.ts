import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/db/types";
import type { ItemKind } from "@/app/(app)/cleaning/constants";
import { chunk } from "@/app/(app)/cleaning/items/view";
import { loadLastDone, loadPlannedBefore, loadSlotCaps, loadWeekAssignments } from "@/app/(app)/cleaning/queries";
import { DEFAULT_SIDE, sideOf, type Side } from "@/app/(app)/cleaning/sides";
import {
  addDays,
  currentHalf,
  projectLastDone,
  type AssignmentStatus,
  type PlanItem,
  type SlotHalf,
} from "@/app/(app)/cleaning/week-logic";
import { planWeekBySide } from "@/app/(app)/cleaning/week-sides";

type Client = SupabaseClient<Database>;

/** A claim older than this is a crashed build, and the next caller may retake it. */
const STALE_CLAIM_MS = 10 * 60 * 1000;

export type BuildResult =
  | { status: "built"; placed: number; tray: number }
  | { status: "already_built" }
  | { status: "busy" }
  | { status: "past" };

/** A plan item plus the side of its zone, so callers can split the list without a second lookup. */
export type SidedPlanItem = PlanItem & { side: Side };

/**
 * Loads the active master list (active zones only, so a switched-off zone
 * never reaches a week) in the shape planWeek reads, with each item's side.
 */
export async function loadPlanItems(supabase: Client): Promise<SidedPlanItem[]> {
  const [{ data: zones, error: zonesError }, { data: items, error: itemsError }] = await Promise.all([
    supabase.from("cleaning_zones").select("id, side").eq("active", true),
    supabase.from("cleaning_items").select("*").eq("status", "active"),
  ]);
  if (zonesError) throw new Error(`Could not load zones: ${zonesError.message}`);
  if (itemsError) throw new Error(`Could not load the master list: ${itemsError.message}`);
  const activeZones = new Map((zones ?? []).map((z) => [z.id, sideOf(z.side)]));
  return (items ?? [])
    .filter((i) => activeZones.has(i.zone_id))
    .map((i) => ({
      id: i.id,
      name: i.name,
      kind: i.kind as ItemKind,
      days_of_week: i.days_of_week,
      half: i.half as PlanItem["half"],
      interval_weeks: i.interval_weeks,
      start_on: i.start_on,
      sort: i.sort,
      side: activeZones.get(i.zone_id)!,
    }));
}

/**
 * Kind and side for items already on the board but not in the active list
 * (retired, or in a switched-off zone), so their cleans still count against
 * the right side's cap. Batched: a week with both sides can hold enough ids
 * to make a single `in` filter's URL too long.
 */
async function loadBoardItemInfo(
  supabase: Client,
  ids: string[],
): Promise<Map<string, { kind: ItemKind; side: Side }>> {
  const info = new Map<string, { kind: ItemKind; side: Side }>();
  if (ids.length === 0) return info;
  const { data: zones, error: zonesError } = await supabase.from("cleaning_zones").select("id, side");
  if (zonesError) throw new Error(`Could not load zones: ${zonesError.message}`);
  const zoneSide = new Map((zones ?? []).map((z) => [z.id, sideOf(z.side)]));
  for (const batch of chunk(ids, 100)) {
    const { data, error } = await supabase.from("cleaning_items").select("id, kind, zone_id").in("id", batch);
    if (error) throw new Error(`Could not load the week's items: ${error.message}`);
    for (const row of data ?? []) {
      info.set(row.id, { kind: row.kind as ItemKind, side: zoneSide.get(row.zone_id) ?? DEFAULT_SIDE });
    }
  }
  return info;
}

/**
 * Builds one week's board (plan "How a week runs" step 1). Called by the
 * hourly cleaning job (Thursday night for next week, and for the current week
 * if it was never built) and by a planner's "Build now" button.
 *
 * Runs at most once per week: the caller first claims the week row
 * (build_started_at), so the job and a planner tapping at the same moment
 * cannot both place variables, and built_at closes it for good. If a build
 * dies midway the claim goes stale and a retry finishes it; planWeek skips
 * anything already on the board, so the retry adds only what is missing.
 * Nothing is placed before `today` (or in today's AM once it is afternoon),
 * so a mid-week build never creates cleans that would instantly count as
 * missed. Variables still open earlier in the week count as coming, so the
 * Thursday build of next week does not place them a second time.
 */
export async function buildCleaningWeek(
  supabase: Client,
  {
    weekStart,
    today,
    timeOfDay,
    timeZone,
  }: { weekStart: string; today: string; timeOfDay: string; timeZone: string },
): Promise<BuildResult> {
  if (addDays(weekStart, 5) < today) return { status: "past" };

  const { error: weekError } = await supabase
    .from("cleaning_weeks")
    .upsert({ week_start: weekStart }, { onConflict: "week_start", ignoreDuplicates: true });
  if (weekError) throw new Error(`Could not open the week: ${weekError.message}`);

  const staleBefore = new Date(Date.now() - STALE_CLAIM_MS).toISOString();
  const { data: claimed, error: claimError } = await supabase
    .from("cleaning_weeks")
    .update({ build_started_at: new Date().toISOString() })
    .eq("week_start", weekStart)
    .is("built_at", null)
    // Quoted so PostgREST reads the timestamp's dots and colons as one value.
    .or(`build_started_at.is.null,build_started_at.lt."${staleBefore}"`)
    .select("id");
  if (claimError) throw new Error(`Could not claim the week: ${claimError.message}`);
  if (!claimed || claimed.length === 0) {
    const { data: week } = await supabase.from("cleaning_weeks").select("built_at").eq("week_start", weekStart).maybeSingle();
    return week?.built_at ? { status: "already_built" } : { status: "busy" };
  }

  const [items, caps, lastDone, existing, plannedBefore] = await Promise.all([
    loadPlanItems(supabase),
    loadSlotCaps(supabase),
    loadLastDone(supabase, timeZone),
    loadWeekAssignments(supabase, weekStart),
    loadPlannedBefore(supabase, weekStart),
  ]);

  // Kind and side come from the item, including retired ones still on the
  // board, so the cap count matches what the store will actually see that
  // day and lands on the side that owns the slot.
  const kindById = new Map(items.map((i) => [i.id, i.kind]));
  const itemSide = new Map<string, Side>(items.map((i) => [i.id, i.side]));
  const missing = [...new Set(existing.map((e) => e.item_id).filter((id) => !kindById.has(id)))];
  for (const [id, row] of await loadBoardItemInfo(supabase, missing)) {
    kindById.set(id, row.kind);
    itemSide.set(id, row.side);
  }

  // One build for the store, planned once per side: each side fills its own
  // caps from its own items. The union is written in one statement below.
  const { inserts, tray } = planWeekBySide({
    weekStart,
    fromDate: today > weekStart ? today : weekStart,
    fromHalf: today >= weekStart ? currentHalf(timeOfDay) : "am",
    items,
    itemSide,
    caps,
    lastDone: projectLastDone(lastDone, plannedBefore),
    existing: existing.map((e) => ({
      item_id: e.item_id,
      date: e.date,
      half: e.half as SlotHalf,
      status: e.status as AssignmentStatus,
      itemKind: kindById.get(e.item_id) ?? "constant",
    })),
  });

  if (inserts.length > 0) {
    const { error: insertError } = await supabase.from("cleaning_assignments").upsert(
      inserts.map((i) => ({ ...i, week_start: weekStart })),
      { onConflict: "item_id,date,half", ignoreDuplicates: true },
    );
    if (insertError) throw new Error(`Could not place the week's cleans: ${insertError.message}`);
  }

  const { error: doneError } = await supabase
    .from("cleaning_weeks")
    .update({ built_at: new Date().toISOString() })
    .eq("week_start", weekStart);
  if (doneError) throw new Error(`Could not finish the week: ${doneError.message}`);

  return { status: "built", placed: inserts.length, tray: tray.length };
}
