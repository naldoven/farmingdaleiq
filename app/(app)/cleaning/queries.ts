import type { SupabaseClient } from "@supabase/supabase-js";

import { PermissionError } from "@/lib/auth/permissions";
import type { Database } from "@/lib/db/types";
import { storeLocalNow } from "@/app/(app)/checklists/logic";
import { PHOTO_BUCKET } from "@/app/(app)/cleaning/constants";
import { chunk, latestAcceptedPhotos, type AcceptedCleanRow } from "@/app/(app)/cleaning/items/view";
import { sideOf, type Side } from "@/app/(app)/cleaning/sides";
import { addDays, lastDoneDates } from "@/app/(app)/cleaning/week-logic";

type Client = SupabaseClient<Database>;

export type ZoneRow = Database["public"]["Tables"]["cleaning_zones"]["Row"];
export type ItemRow = Database["public"]["Tables"]["cleaning_items"]["Row"];
export type PhotoRow = Database["public"]["Tables"]["cleaning_item_photos"]["Row"];

/**
 * Planning rights come from the cleaning.plan key OR the coordinator tag
 * (supabase/migrations/20261026000000_cleaning_walkthrough.sql
 * can_plan_cleaning), so the plain hasPermission() check is not enough here.
 * Fails closed on any error, like hasPermission.
 */
export async function canPlanCleaning(supabase: Client): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("can_plan_cleaning");
    return !error && Boolean(data);
  } catch {
    return false;
  }
}

export async function requireCleaningPlanner(supabase: Client): Promise<void> {
  if (!(await canPlanCleaning(supabase))) {
    throw new PermissionError("cleaning.plan");
  }
}

/**
 * Planning rights for ONE side: the cleaning.plan key (Location Manager,
 * Director) or a coordinator tag for that side
 * (supabase/migrations/20261202000000_cleaning_sides.sql
 * can_plan_cleaning_side). canPlanCleaning above still means "plans at least
 * one side", which is what opens the module. Fails closed on any error.
 */
export async function canPlanCleaningSide(supabase: Client, side: Side): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("can_plan_cleaning_side", { p_side: side });
    return !error && Boolean(data);
  } catch {
    return false;
  }
}

export async function requireCleaningPlannerSide(supabase: Client, side: Side): Promise<void> {
  if (!(await canPlanCleaningSide(supabase, side))) {
    throw new PermissionError("cleaning.plan");
  }
}

/**
 * The side of the row an action is about, read from the database. A side sent
 * by the browser is never used for a write: with a crafted id a front of
 * house coordinator could otherwise name her own side and touch the back.
 * Null means the row was not found (or is not readable), and the caller
 * decides what that means for its action. A database error throws, so the
 * action fails closed.
 */
export async function lookupZoneSide(supabase: Client, zoneId: string): Promise<Side | null> {
  const { data, error } = await supabase.from("cleaning_zones").select("side").eq("id", zoneId).maybeSingle();
  if (error) throw new Error(`Could not look up the area: ${error.message}`);
  return data ? sideOf(data.side) : null;
}

/** Item, through its zone. */
export async function lookupItemSide(supabase: Client, itemId: string): Promise<Side | null> {
  const { data, error } = await supabase
    .from("cleaning_items")
    .select("zone:cleaning_zones(side)")
    .eq("id", itemId)
    .maybeSingle();
  if (error) throw new Error(`Could not look up the item: ${error.message}`);
  return data?.zone ? sideOf(data.zone.side) : null;
}

/** Clean, through its item and that item's zone. */
export async function lookupAssignmentSide(supabase: Client, assignmentId: string): Promise<Side | null> {
  const { data, error } = await supabase
    .from("cleaning_assignments")
    .select("item:cleaning_items(zone:cleaning_zones(side))")
    .eq("id", assignmentId)
    .maybeSingle();
  if (error) throw new Error(`Could not look up the clean: ${error.message}`);
  return data?.item?.zone ? sideOf(data.item.zone.side) : null;
}

/** Find, through its zone. */
export async function lookupFindSide(supabase: Client, findId: string): Promise<Side | null> {
  const { data, error } = await supabase
    .from("cleaning_atd_finds")
    .select("zone:cleaning_zones(side)")
    .eq("id", findId)
    .maybeSingle();
  if (error) throw new Error(`Could not look up the find: ${error.message}`);
  return data?.zone ? sideOf(data.zone.side) : null;
}

/**
 * Look the row's side up, then require planning rights for it. Returns the
 * side, or null when the row is not found (nothing was checked, so the caller
 * must not write on a null unless the write is a harmless no-op). RLS applies
 * the same rule at the database; this exists so the planner sees a clear
 * message instead of a policy error.
 */
export async function requirePlannerForZone(supabase: Client, zoneId: string): Promise<Side | null> {
  const side = await lookupZoneSide(supabase, zoneId);
  if (side) await requireCleaningPlannerSide(supabase, side);
  return side;
}

export async function requirePlannerForItem(supabase: Client, itemId: string): Promise<Side | null> {
  const side = await lookupItemSide(supabase, itemId);
  if (side) await requireCleaningPlannerSide(supabase, side);
  return side;
}

export async function requirePlannerForAssignment(supabase: Client, assignmentId: string): Promise<Side | null> {
  const side = await lookupAssignmentSide(supabase, assignmentId);
  if (side) await requireCleaningPlannerSide(supabase, side);
  return side;
}

export async function requirePlannerForFind(supabase: Client, findId: string): Promise<Side | null> {
  const side = await lookupFindSide(supabase, findId);
  if (side) await requireCleaningPlannerSide(supabase, side);
  return side;
}

export async function loadZones(supabase: Client): Promise<ZoneRow[]> {
  const { data, error } = await supabase.from("cleaning_zones").select("*").order("sort");
  if (error) throw new Error(`Could not load zones: ${error.message}`);
  return data ?? [];
}

export async function loadItems(supabase: Client, statuses: ItemRow["status"][]): Promise<ItemRow[]> {
  const { data, error } = await supabase
    .from("cleaning_items")
    .select("*")
    .in("status", statuses)
    .order("sort")
    .order("created_at");
  if (error) throw new Error(`Could not load the master list: ${error.message}`);
  return data ?? [];
}

/** Newest photo per item. One query, not one per item. */
export async function loadLatestPhotos(supabase: Client, itemIds: string[]): Promise<Map<string, PhotoRow>> {
  const latest = new Map<string, PhotoRow>();
  if (itemIds.length === 0) return latest;
  const { data, error } = await supabase
    .from("cleaning_item_photos")
    .select("*")
    .in("item_id", itemIds)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load photos: ${error.message}`);
  for (const photo of data ?? []) {
    if (!latest.has(photo.item_id)) latest.set(photo.item_id, photo);
  }
  return latest;
}

/** Items per `.in()` call, so a few hundred uuids never pass the gateway's URL limit. */
const ID_BATCH = 100;

/** Same shape as one page of Supabase rows; a full page may have been cut off. */
const ACCEPTED_PAGE = 1000;

const ACCEPTED_COLUMNS = "item_id, photo_path, completed_at, status, rejected_at";

async function selectAccepted(supabase: Client, itemIds: string[], limit: number): Promise<AcceptedCleanRow[]> {
  // completed_at must be non-null here: Postgres sorts nulls FIRST on a
  // descending order, which would put a null ahead of every real clean.
  const { data, error } = await supabase
    .from("cleaning_assignments")
    .select(ACCEPTED_COLUMNS)
    .in("item_id", itemIds)
    .eq("status", "done")
    .is("rejected_at", null)
    .not("photo_path", "is", null)
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load earlier clean photos: ${error.message}`);
  return data ?? [];
}

/**
 * Newest accepted after-photo per item (status done, not rejected, has a
 * photo; a "checked, not needed" shot is never used because it shows a spot
 * that needed nothing). Meant for the few items that have no reference photo:
 * the caller passes only those ids.
 *
 * Bounded on purpose. A daily constant piles up a row a day, so asking for
 * every clean of 35 items could pass Supabase's silent 1000-row cap. Each
 * batch asks newest first and, when the page comes back full (so older rows
 * may be hidden), looks up the still-unresolved items one at a time with
 * limit 1. Rows returned per call never exceed 1000.
 */
export async function loadLatestAcceptedCleanPhotos(
  supabase: Client,
  itemIds: string[],
): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (const ids of chunk(itemIds, ID_BATCH)) {
    const rows = await selectAccepted(supabase, ids, ACCEPTED_PAGE);
    for (const [itemId, path] of latestAcceptedPhotos(rows)) found.set(itemId, path);
    if (rows.length < ACCEPTED_PAGE) continue;
    const unresolved = ids.filter((id) => !found.has(id));
    const singles = await Promise.all(unresolved.map((id) => selectAccepted(supabase, [id], 1)));
    for (const [itemId, path] of latestAcceptedPhotos(singles.flat())) found.set(itemId, path);
  }
  return found;
}

/** Where each item's picture comes from, before signing. */
export interface ItemImageSources {
  reference: Map<string, PhotoRow>;
  /** Item id to the storage path of its latest accepted after-photo. Only items with no reference. */
  fallback: Map<string, string>;
}

/**
 * Reference photo per item, then the last-clean fallback for the items that
 * have none. The caller signs `imagePaths(...)` together with the rest of the
 * page's photos in one signPhotoUrls call.
 */
export async function loadItemImageSources(supabase: Client, itemIds: string[]): Promise<ItemImageSources> {
  const ids = [...new Set(itemIds)];
  const reference = new Map<string, PhotoRow>();
  const batches = await Promise.all(chunk(ids, ID_BATCH).map((batch) => loadLatestPhotos(supabase, batch)));
  for (const batch of batches) for (const [itemId, photo] of batch) reference.set(itemId, photo);
  const fallback = await loadLatestAcceptedCleanPhotos(
    supabase,
    ids.filter((id) => !reference.has(id)),
  );
  return { reference, fallback };
}

/**
 * Signed URLs for many photos in ONE call. The Quote Tool signed photos one
 * at a time and got null back for 22 to 76 of 361 under load (journal
 * 2026-10-09, #2168); the batched call does not have that failure. A missing
 * entry renders as "photo unavailable", never as a crash.
 */
export async function signPhotoUrls(supabase: Client, paths: string[], ttlSeconds = 3600): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  if (paths.length === 0) return urls;
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, ttlSeconds);
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
  }
  return urls;
}

export type AssignmentRow = Database["public"]["Tables"]["cleaning_assignments"]["Row"];
export type WeekRow = Database["public"]["Tables"]["cleaning_weeks"]["Row"];

export interface StoreClock {
  /** Store-local "YYYY-MM-DD". */
  today: string;
  /** Store-local "HH:MM:SS". */
  timeOfDay: string;
  timeZone: string;
}

/**
 * Store-local today, never the server clock (FIQ-12): Vercel runs in UTC, and
 * from 8pm Eastern the UTC date is already tomorrow.
 */
export async function loadStoreClock(supabase: Client, now = new Date()): Promise<StoreClock> {
  const { data: store } = await supabase.from("stores").select("timezone").limit(1).maybeSingle();
  const timeZone = store?.timezone || "America/New_York";
  const { date, timeOfDay } = storeLocalNow(now, timeZone);
  return { today: date, timeOfDay, timeZone };
}

/** One side's caps, keyed "weekday|half", the shape planWeek reads. */
export type SlotCaps = Map<string, number>;

/**
 * Splits cap rows into one grid per side. A side with no rows gets an empty
 * grid, which planWeek reads as cap 0 (nothing placed) rather than borrowing
 * the other side's numbers.
 */
export function groupSlotCaps(
  rows: { side: string; weekday: number; half: string; max_variables: number }[],
): Record<Side, SlotCaps> {
  const caps: Record<Side, SlotCaps> = { boh: new Map(), foh: new Map() };
  for (const row of rows) caps[sideOf(row.side)].set(`${row.weekday}|${row.half}`, row.max_variables);
  return caps;
}

/** Caps for both sides: 6 days x 2 halves x 2 sides, far under the 1000-row cap. */
export async function loadSlotCaps(supabase: Client): Promise<Record<Side, SlotCaps>> {
  const { data, error } = await supabase.from("cleaning_slot_caps").select("*");
  if (error) throw new Error(`Could not load slot caps: ${error.message}`);
  return groupSlotCaps(data ?? []);
}

/** One side's shift owners, keyed "weekday|half" to the owner's profile id. A missing key means nobody set. */
export type ShiftOwners = Map<string, string>;

/** Splits grid rows into one map per side; a side with no rows gets an empty map. */
export function groupShiftOwners(
  rows: { side: string; weekday: number; half: string; user_id: string }[],
): Record<Side, ShiftOwners> {
  const owners: Record<Side, ShiftOwners> = { boh: new Map(), foh: new Map() };
  for (const row of rows) owners[sideOf(row.side)].set(`${row.weekday}|${row.half}`, row.user_id);
  return owners;
}

/** The owner grid for both sides: at most 6 days x 2 halves x 2 sides = 24 rows. */
export async function loadShiftOwners(supabase: Client): Promise<Record<Side, ShiftOwners>> {
  const { data, error } = await supabase.from("cleaning_shift_owners").select("side, weekday, half, user_id");
  if (error) throw new Error(`Could not load shift owners: ${error.message}`);
  return groupShiftOwners(data ?? []);
}

/** Store-local date of each item's last counted clean. */
export async function loadLastDone(supabase: Client, timeZone: string): Promise<Map<string, string>> {
  const { data, error } = await supabase.from("cleaning_item_last_done").select("*");
  if (error) throw new Error(`Could not load last-cleaned dates: ${error.message}`);
  return lastDoneDates(data ?? [], timeZone);
}

export async function loadWeek(supabase: Client, weekStart: string): Promise<WeekRow | null> {
  const { data, error } = await supabase.from("cleaning_weeks").select("*").eq("week_start", weekStart).maybeSingle();
  if (error) throw new Error(`Could not load the week: ${error.message}`);
  return data;
}

export async function loadWeekAssignments(supabase: Client, weekStart: string): Promise<AssignmentRow[]> {
  const { data, error } = await supabase
    .from("cleaning_assignments")
    .select("*")
    .eq("week_start", weekStart)
    .order("date")
    .order("half")
    .order("created_at");
  if (error) throw new Error(`Could not load the week's cleans: ${error.message}`);
  return data ?? [];
}

/**
 * Cleans still open in weeks before `weekStart`, for projectLastDone: next
 * week's build and tray must count them as coming. No date filter: one left
 * open on an ended day is either finished before the 3am close or carried
 * over by it, so it is coming either way.
 */
export async function loadPlannedBefore(
  supabase: Client,
  weekStart: string,
): Promise<{ item_id: string; date: string }[]> {
  const { data, error } = await supabase
    .from("cleaning_assignments")
    .select("item_id, date")
    .eq("status", "planned")
    .lt("week_start", weekStart);
  if (error) throw new Error(`Could not load open cleans: ${error.message}`);
  return data ?? [];
}

const PAGE = 1000;

/**
 * Every clean dated between `from` and `to`, inclusive. Paged: Supabase
 * silently stops at 1000 rows, and a month of BOH plus FOH cleans can pass
 * that.
 */
export async function loadAssignmentsBetween(supabase: Client, from: string, to: string): Promise<AssignmentRow[]> {
  const rows: AssignmentRow[] = [];
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await supabase
      .from("cleaning_assignments")
      .select("*")
      .gte("date", from)
      .lte("date", to)
      .order("date")
      .order("id")
      .range(start, start + PAGE - 1);
    if (error) throw new Error(`Could not load cleans: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/**
 * The posted Setup's shift leader per half-day: the fallback behind the shift-owner
 * grid (mergeShiftOwners in stats.ts), and what close_cleaning_days uses when a
 * grid slot is empty. Keyed "date|half". When a day part was posted twice, the latest post wins,
 * even when it has no leader set (null), again like the close.
 */
export async function loadSetupOwners(
  supabase: Client,
  from: string,
  to: string,
): Promise<Map<string, string | null>> {
  const [{ data: parts, error: partError }, { data: setups, error: setupError }] = await Promise.all([
    supabase.from("day_parts").select("id, name").in("name", ["Morning", "Closing"]),
    supabase
      .from("setups")
      .select("date, day_part_id, shift_leader_id, posted_at")
      .gte("date", from)
      .lte("date", to)
      .not("posted_at", "is", null)
      .order("posted_at"),
  ]);
  if (partError) throw new Error(`Could not load day parts: ${partError.message}`);
  if (setupError) throw new Error(`Could not load Setups: ${setupError.message}`);
  const halfByPart = new Map((parts ?? []).map((p) => [p.id, p.name === "Morning" ? "am" : "pm"]));
  const owners = new Map<string, string | null>();
  for (const setup of setups ?? []) {
    const half = setup.day_part_id ? halfByPart.get(setup.day_part_id) : undefined;
    if (half) owners.set(`${setup.date}|${half}`, setup.shift_leader_id);
  }
  return owners;
}

/**
 * Carry-overs dated in a window after a period, for leaderStats: a miss on
 * the period's last day carries into the next one. A week covers a late
 * close and a weekend.
 */
export async function loadCarriesAfter(
  supabase: Client,
  periodEnd: string,
): Promise<{ carried_from_id: string | null }[]> {
  const { data, error } = await supabase
    .from("cleaning_assignments")
    .select("carried_from_id")
    .eq("origin", "carry_over")
    .gt("date", periodEnd)
    .lte("date", addDays(periodEnd, 7));
  if (error) throw new Error(`Could not load carry-overs: ${error.message}`);
  return data ?? [];
}
