import { DEFAULT_SIDE, SIDES, type Side } from "@/app/(app)/cleaning/sides";
import {
  dueNotPlaced,
  planWeek,
  type PlanInput,
  type PlannedInsert,
} from "@/app/(app)/cleaning/week-logic";

/**
 * Pure side handling for the week build and the board's tray
 * (docs/CLEANING-PLAN.md "Front and back of house"). planWeek itself knows
 * nothing about sides; it is run once per side over only that side's items,
 * that side's caps and that side's existing cleans, so a front of house
 * rotating clean can never take a back of house slot's cap, and the reverse.
 *
 * `itemSide` must cover every item the week mentions, retired ones included:
 * an existing clean whose item has since been retired still counts against
 * its own side's cap. An id missing from it counts as back of house, the
 * module's default, so a row is never planned on neither side.
 */

export interface SidedPlanInput extends Omit<PlanInput, "caps"> {
  /** One cap grid per side, each keyed "weekday|half". */
  caps: Record<Side, Map<string, number>>;
  /** Item id to its side, through its zone. */
  itemSide: ReadonlyMap<string, Side>;
}

export interface SidedPlan {
  /** Every side's inserts together; this is what the build writes. */
  inserts: PlannedInsert[];
  /** Every side's tray together. */
  tray: string[];
  bySide: Record<Side, { inserts: PlannedInsert[]; tray: string[] }>;
}

function sideFor(itemSide: ReadonlyMap<string, Side>, itemId: string): Side {
  return itemSide.get(itemId) ?? DEFAULT_SIDE;
}

export function planWeekBySide(input: SidedPlanInput): SidedPlan {
  const bySide = {} as SidedPlan["bySide"];
  for (const side of SIDES) {
    bySide[side] = planWeek({
      weekStart: input.weekStart,
      fromDate: input.fromDate,
      fromHalf: input.fromHalf,
      items: input.items.filter((item) => sideFor(input.itemSide, item.id) === side),
      caps: input.caps[side],
      lastDone: input.lastDone,
      existing: input.existing.filter((e) => sideFor(input.itemSide, e.item_id) === side),
    });
  }
  return {
    inserts: SIDES.flatMap((side) => bySide[side].inserts),
    tray: SIDES.flatMap((side) => bySide[side].tray),
    bySide,
  };
}

/**
 * The "due, not placed" ids for ONE side: that side's items against that
 * side's cleans already on the board. Same rule as the build, read live.
 */
export function dueNotPlacedForSide(
  side: Side,
  input: Omit<PlanInput, "caps" | "fromDate" | "fromHalf"> & { itemSide: ReadonlyMap<string, Side> },
): string[] {
  return dueNotPlaced({
    weekStart: input.weekStart,
    lastDone: input.lastDone,
    items: input.items.filter((item) => sideFor(input.itemSide, item.id) === side),
    existing: input.existing.filter((e) => sideFor(input.itemSide, e.item_id) === side),
  });
}
