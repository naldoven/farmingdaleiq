/**
 * Front and back of house (docs/CLEANING-PLAN.md "Front and back of house").
 * Pure, with no React and no zod, so pages, client components, actions and
 * the cron job all share one definition.
 *
 * A clean's side is its area's side (`cleaning_zones.side`): an item belongs
 * to a zone and an assignment to an item. The side in the URL is only a view
 * filter. Nothing here is ever a trusted input for a write; actions look the
 * side up from the database row they touch.
 */

export const SIDES = ["boh", "foh"] as const;
export type Side = (typeof SIDES)[number];

/** Where an old URL, a notice with no side, and any row that cannot be placed all land. */
export const DEFAULT_SIDE: Side = "boh";

export const SIDE_LABEL = {
  boh: "Back of house",
  foh: "Front of house",
} as const satisfies Record<Side, string>;

/** For tight spots only (a chip, a column); headings spell the side out. */
export const SIDE_SHORT: Record<Side, string> = {
  boh: "BOH",
  foh: "FOH",
};

/** An unknown or missing value is null, never a default: a bad URL must 404. */
export function parseSide(value: unknown): Side | null {
  return value === "boh" || value === "foh" ? value : null;
}

export function otherSide(side: Side): Side {
  return side === "boh" ? "foh" : "boh";
}

/**
 * Every cleaning link, redirect and revalidatePath goes through here.
 * cleaningPath("foh") is "/cleaning/foh", cleaningPath("foh", "week") is
 * "/cleaning/foh/week", and a query string rides along in `sub`
 * ("week?week=2026-10-26").
 */
export function cleaningPath(side: Side, sub?: string): string {
  const base = `/cleaning/${side}`;
  if (!sub) return base;
  return `${base}/${sub.replace(/^\/+/, "")}`;
}

/**
 * Each sub-page on both sides, for revalidating after a change that can touch
 * either. "" is the side's Today screen. Every action revalidates both sides
 * because one planner change (an item moved between areas, a Build now) can
 * show on both, and a stale board for a few minutes is not worth the
 * reasoning it would take to prove otherwise.
 */
export function cleaningPaths(...subs: string[]): string[] {
  return subs.flatMap((sub) => SIDES.map((side) => cleaningPath(side, sub)));
}

/**
 * A row's side from the raw column value. Anything unrecognized is BOH, the
 * module's old default (board-view UNKNOWN_ZONE), so a row whose zone cannot
 * be resolved shows on one side rather than vanishing from both.
 */
export function sideOf(raw: string | null | undefined): Side {
  return parseSide(raw) ?? DEFAULT_SIDE;
}

// Resolving a row's side ----------------------------------------------------------

interface ZoneWithSide {
  id: string;
  side: string;
}

interface ItemWithZone {
  id: string;
  zone_id: string;
}

/** Zone id to side. */
export function zoneSideIndex(zones: readonly ZoneWithSide[]): Map<string, Side> {
  return new Map(zones.map((zone) => [zone.id, sideOf(zone.side)]));
}

/** Item id to side, through the item's zone. An item whose zone is unknown is BOH. */
export function itemSideIndex(items: readonly ItemWithZone[], zones: readonly ZoneWithSide[]): Map<string, Side> {
  const zoneSide = zoneSideIndex(zones);
  return new Map(items.map((item) => [item.id, zoneSide.get(item.zone_id) ?? DEFAULT_SIDE]));
}

export function zonesOnSide<Z extends ZoneWithSide>(zones: readonly Z[], side: Side): Z[] {
  return zones.filter((zone) => sideOf(zone.side) === side);
}

export function itemsOnSide<I extends ItemWithZone>(
  items: readonly I[],
  zones: readonly ZoneWithSide[],
  side: Side,
): I[] {
  const zoneSide = zoneSideIndex(zones);
  return items.filter((item) => (zoneSide.get(item.zone_id) ?? DEFAULT_SIDE) === side);
}

/**
 * Rows that point at an item (assignments), kept when their item is on
 * `side`. An item id that is not in `itemSide` (retired and not loaded, or
 * deleted) counts as BOH.
 */
export function rowsForItemSide<R extends { item_id: string }>(
  rows: readonly R[],
  itemSide: ReadonlyMap<string, Side>,
  side: Side,
): R[] {
  return rows.filter((row) => (itemSide.get(row.item_id) ?? DEFAULT_SIDE) === side);
}

/** Rows that point at a zone (finds), kept when their zone is on `side`. */
export function rowsForZoneSide<R extends { zone_id: string }>(
  rows: readonly R[],
  zoneSide: ReadonlyMap<string, Side>,
  side: Side,
): R[] {
  return rows.filter((row) => (zoneSide.get(row.zone_id) ?? DEFAULT_SIDE) === side);
}

/** Splits rows that point at an item into one list per side, nothing dropped. */
export function partitionByItemSide<R extends { item_id: string }>(
  rows: readonly R[],
  itemSide: ReadonlyMap<string, Side>,
): Record<Side, R[]> {
  return { boh: rowsForItemSide(rows, itemSide, "boh"), foh: rowsForItemSide(rows, itemSide, "foh") };
}
