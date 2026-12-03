import { storeLocalNow } from "@/app/(app)/checklists/logic";
import type { ItemKind } from "@/app/(app)/cleaning/constants";
import { shortDateLabel } from "@/app/(app)/cleaning/today-view";
import { addDays, isoWeekday, nextDueDate, type AssignmentStatus, type SlotHalf } from "@/app/(app)/cleaning/week-logic";

/**
 * Cleaning metrics (docs/CLEANING-PLAN.md "Decisions": Metrics): shift-leader
 * on-time %, misses and carry-overs by month; zone completion % and most
 * overdue items; store weekly trend. Pure, so the stats page only loads rows.
 *
 * Skipped cleans are not owed, and a clean still open on its day is not
 * scored yet. On time means done on or before its day, store-local; a clean
 * finished after midnight but before the 3am close is late. A clean a planner
 * sent back counts as owed and not on time (plan "Checking": "the first
 * completion does not count as on time"); its redo is scored as its own
 * clean on the next shift. The Today screen and the morning summary leave a
 * sent-back clean out instead, because they count work still to do, not
 * how the shift did. cleaning_store_trend applies the same rule as here.
 */

export interface StatRow {
  id: string;
  item_id: string;
  date: string;
  half: SlotHalf;
  status: AssignmentStatus;
  origin: string;
  carried_from_id: string | null;
  owner_user_id: string | null;
  completed_at: string | null;
  rejected_at: string | null;
}

export type Outcome = "on_time" | "late" | "missed" | "sent_back" | "open" | "not_owed";

export function outcome(row: StatRow, timeZone: string): Outcome {
  if (row.status === "skipped") return "not_owed";
  if (row.rejected_at !== null) return "sent_back";
  if (row.status === "missed") return "missed";
  if (row.status === "done" || row.status === "not_needed") {
    if (!row.completed_at) return "late";
    const doneOn = storeLocalNow(new Date(row.completed_at), timeZone).date;
    return doneOn <= row.date ? "on_time" : "late";
  }
  // Planned: still open today or later, or waiting for the 3am close.
  return "open";
}

export interface Tally {
  owed: number;
  onTime: number;
  late: number;
  missed: number;
  /** Done, then rejected by a planner: owed, not on time. */
  sentBack: number;
  /** On time over cleans whose day has closed; null before any has. */
  pct: number | null;
}

export function tally(outcomes: Outcome[]): Tally {
  const owed = outcomes.filter((o) => o !== "not_owed").length;
  const onTime = outcomes.filter((o) => o === "on_time").length;
  const late = outcomes.filter((o) => o === "late").length;
  const missed = outcomes.filter((o) => o === "missed").length;
  const sentBack = outcomes.filter((o) => o === "sent_back").length;
  const closed = onTime + late + missed + sentBack;
  return { owed, onTime, late, missed, sentBack, pct: closed === 0 ? null : Math.round((onTime / closed) * 100) };
}

/** "YYYY-MM" to its first and last day. */
export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y! - 1}-12` : `${y}-${String(m! - 1).padStart(2, "0")}`;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** "October 2026". */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m! - 1]} ${y}`;
}

/**
 * Who led each half-day of one side, from `from` to `to` (store-local dates,
 * inclusive), as the "date|half" map statOwner and leaderStats read.
 *
 * Order: the side's shift-owner grid for that date's weekday and half, else
 * the posted Setup's shift leader, else no entry (no owner). A Setup posted
 * with no leader keeps its null so it reads as "no owner" like before, unless
 * the grid has someone. Sunday never appears: the store is closed and the grid
 * has no Sunday slot. Weekdays come from the date string, never the server
 * clock, so the weekday numbering matches the table (1 = Monday).
 *
 * `grid` is ONE side's map ("weekday|half" to profile id). Passing the other
 * side's grid is the way to credit the wrong person, so callers pick it by
 * side before calling.
 *
 * The grid is today's grid applied to the whole range: changing an owner
 * re-credits earlier done cleans in a month still on screen. Misses are not
 * affected, because they read only the owner the close stamped.
 */
export function mergeShiftOwners(
  from: string,
  to: string,
  grid: ReadonlyMap<string, string>,
  setupOwners: ReadonlyMap<string, string | null>,
): Map<string, string | null> {
  const merged = new Map<string, string | null>();
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const weekday = isoWeekday(date);
    if (weekday === 7) continue;
    for (const half of ["am", "pm"] as const) {
      const key = `${date}|${half}`;
      const owner = grid.get(`${weekday}|${half}`);
      if (owner) merged.set(key, owner);
      else if (setupOwners.has(key)) merged.set(key, setupOwners.get(key) ?? null);
    }
  }
  return merged;
}

/** Who a clean counts against: the stamped owner for a miss, else that half's owner from mergeShiftOwners. */
export function statOwner(row: StatRow, setupOwners: Map<string, string | null>): string | null {
  if (row.status === "missed") return row.owner_user_id;
  return setupOwners.get(`${row.date}|${row.half}`) ?? null;
}

export interface LeaderTally extends Tally {
  userId: string;
  name: string;
  /** Misses this leader owned that carried over to another day. */
  carriedOver: number;
}

/**
 * Credits each clean to whoever owned that side's half-day: the shift-owner
 * grid, else the posted Setup's leader (plan "Miss owner"). A miss is owned
 * only by whoever the day-end close stamped on it, "no owner" included, so a
 * grid change or a late Setup cannot move the blame (PR #95 review). Cleans on
 * a shift with no owner go in their own bucket. Sorted by name, not by score: the
 * plan says no competition in v1.
 *
 * `setupOwners` is the mergeShiftOwners result, keyed "date|half"; a null
 * value is a posted Setup with no leader set and nobody in the grid. `laterCarries` are carry-overs dated
 * after the period: a miss on its last day carries into the next one, and
 * without them that miss would not count as carried over.
 */
export function leaderStats(
  rows: StatRow[],
  setupOwners: Map<string, string | null>,
  names: Map<string, string>,
  timeZone: string,
  laterCarries: { carried_from_id: string | null }[] = [],
): { leaders: LeaderTally[]; unowned: Tally } {
  const byLeader = new Map<string, Outcome[]>();
  const unowned: Outcome[] = [];
  const missedBy = new Map<string, string>();

  for (const row of rows) {
    const owner = statOwner(row, setupOwners);
    const result = outcome(row, timeZone);
    if (owner) {
      byLeader.set(owner, [...(byLeader.get(owner) ?? []), result]);
      if (result === "missed") missedBy.set(row.id, owner);
    } else {
      unowned.push(result);
    }
  }

  // A miss carries over at most once, so a set of the misses that did is
  // the count, wherever the carry landed.
  const carriedFrom = new Set<string>();
  for (const row of rows) {
    if (row.origin === "carry_over" && row.carried_from_id) carriedFrom.add(row.carried_from_id);
  }
  for (const carry of laterCarries) {
    if (carry.carried_from_id) carriedFrom.add(carry.carried_from_id);
  }
  const carried = new Map<string, number>();
  for (const id of carriedFrom) {
    const owner = missedBy.get(id);
    if (owner) carried.set(owner, (carried.get(owner) ?? 0) + 1);
  }

  const leaders = [...byLeader.entries()]
    .map(([userId, outcomes]) => ({
      userId,
      name: names.get(userId) ?? "Former team member",
      carriedOver: carried.get(userId) ?? 0,
      ...tally(outcomes),
    }))
    .filter((l) => l.owed > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  return { leaders, unowned: tally(unowned) };
}

export interface ZoneTally extends Tally {
  zoneId: string;
  name: string;
  color: string;
}

/** Completion by area, in zone order; areas with nothing owed are left out. */
export function zoneStats(
  rows: StatRow[],
  itemZone: Map<string, string>,
  zones: { id: string; name: string; color: string; sort: number }[],
  timeZone: string,
): ZoneTally[] {
  const byZone = new Map<string, Outcome[]>();
  for (const row of rows) {
    const zoneId = itemZone.get(row.item_id);
    if (!zoneId) continue;
    byZone.set(zoneId, [...(byZone.get(zoneId) ?? []), outcome(row, timeZone)]);
  }
  return [...zones]
    .sort((a, b) => a.sort - b.sort)
    .map((z) => ({ zoneId: z.id, name: z.name, color: z.color, ...tally(byZone.get(z.id) ?? []) }))
    .filter((z) => z.owed > 0);
}

export interface TrendPoint {
  weekStart: string;
  /** "Oct 26". */
  label: string;
  owed: number;
  onTime: number;
  missed: number;
  pct: number | null;
}

/**
 * cleaning_store_trend rows to labeled points. The function counts only
 * settled cleans (done, checked not needed, missed) on ended days, so owed is
 * the base, matching tally's closed count.
 */
export function trendPoints(
  rows: { week_start: string; owed: number; on_time: number; missed: number }[],
): TrendPoint[] {
  return rows.map((r) => ({
    weekStart: r.week_start,
    label: shortDateLabel(r.week_start).slice(4),
    owed: r.owed,
    onTime: r.on_time,
    missed: r.missed,
    pct: r.owed === 0 ? null : Math.round((r.on_time / r.owed) * 100),
  }));
}

function daysBetween(from: string, to: string): number {
  const ms = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y!, m! - 1, day!);
  };
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

export interface OverdueItem {
  id: string;
  name: string;
  zoneName: string;
  /** Null when never cleaned and no start date: due since forever. */
  nextDue: string | null;
  daysOverdue: number | null;
  lastDone: string | null;
}

/**
 * The rotating cleans furthest past due, the master list's red dots in
 * order. Constants are left out: they come back every week on their own.
 */
export function mostOverdue(
  items: { id: string; name: string; zoneName: string; kind: ItemKind; interval_weeks: number | null; start_on: string | null }[],
  lastDone: Map<string, string>,
  today: string,
  limit = 10,
): OverdueItem[] {
  const overdue: OverdueItem[] = [];
  for (const item of items) {
    if (item.kind !== "variable" || item.interval_weeks === null) continue;
    const done = lastDone.get(item.id) ?? null;
    const nextDue = nextDueDate(item.interval_weeks, done, item.start_on);
    if (nextDue !== null && nextDue >= today) continue;
    overdue.push({
      id: item.id,
      name: item.name,
      zoneName: item.zoneName,
      nextDue,
      daysOverdue: nextDue === null ? null : daysBetween(nextDue, today),
      lastDone: done,
    });
  }
  return overdue
    .sort((a, b) => {
      if (a.daysOverdue === null) return b.daysOverdue === null ? 0 : -1;
      if (b.daysOverdue === null) return 1;
      return b.daysOverdue - a.daysOverdue;
    })
    .slice(0, limit);
}

/** The first day of the month a store-local date falls in, as "YYYY-MM". */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** The months the stats page offers: this one and the five before it. */
export function recentMonths(today: string, count = 6): string[] {
  const months = [monthOf(today)];
  while (months.length < count) months.push(previousMonth(months[months.length - 1]!));
  return months;
}
