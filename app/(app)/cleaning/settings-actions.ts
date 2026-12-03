"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/(app)/cleaning/action-types";
import { isUniqueViolation } from "@/app/(app)/cleaning/logic";
import {
  loadStoreClock,
  requireCleaningPlanner,
  requireCleaningPlannerSide,
  requirePlannerForZone,
} from "@/app/(app)/cleaning/queries";
import { cleaningPaths, type Side } from "@/app/(app)/cleaning/sides";
import { isCoordinatorEligible } from "@/app/(app)/cleaning/settings-view";
import {
  coordinatorSchema,
  shiftOwnerSchema,
  slotCapsSchema,
  zoneActiveSchema,
} from "@/app/(app)/cleaning/validation";
import { requirePermission } from "@/lib/auth/permissions";
import { toActionError } from "@/lib/errors/action-error";
import { createClient } from "@/lib/supabase/server";

/**
 * Cleaning settings actions (docs/CLEANING-PLAN.md "Screens": /cleaning/settings).
 *
 * Caps and zone switches are planner work, so they use requireCleaningPlanner
 * (the cleaning.plan key OR a coordinator tag) and then the side check. A cap
 * save names its side (validated by zod, and RLS on cleaning_slot_caps checks
 * the row's own side); a zone switch reads the zone's side from the database.
 * The tag itself is different: only the role-level cleaning.plan key may hand
 * it out, so a coordinator cannot mint more coordinators. RLS on
 * cleaning_coordinators enforces the same split independently
 * (cleaning_coordinators_write).
 */

function revalidateSettings() {
  // The board reads the caps and the active zones when it builds a week.
  for (const path of cleaningPaths("settings", "week", "")) revalidatePath(path);
}

export async function saveSlotCaps(input: {
  side: Side;
  caps: { weekday: number; half: "am" | "pm"; maxVariables: number }[];
}): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    await requireCleaningPlanner(supabase);
    const parsed = slotCapsSchema.parse(input);
    await requireCleaningPlannerSide(supabase, parsed.side);

    // One row per slot, last one wins: a repeated slot in a single upsert
    // makes Postgres refuse the whole statement.
    const bySlot = new Map(
      parsed.caps.map((cap) => [
        `${cap.weekday}|${cap.half}`,
        { side: parsed.side, weekday: cap.weekday, half: cap.half, max_variables: cap.maxVariables },
      ]),
    );

    const { error } = await supabase
      .from("cleaning_slot_caps")
      .upsert([...bySlot.values()], { onConflict: "side,weekday,half" });
    if (error) return { ok: false, error: error.message };

    revalidateSettings();
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * Puts a zone on or off the weekly board. Turning one on only affects the
 * next build: its items join then, and nothing already planned moves.
 */
export async function setZoneActive(input: { id: string; active: boolean }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    await requireCleaningPlanner(supabase);
    const { id, active } = zoneActiveSchema.parse(input);
    if (!(await requirePlannerForZone(supabase, id))) return { ok: false, error: "That zone was not found." };

    // select() so a zone id that matches nothing is an error, not a silent
    // "saved" (an update that matches no rows is not a database error).
    const { data, error } = await supabase.from("cleaning_zones").update({ active }).eq("id", id).select("id");
    if (error) return { ok: false, error: error.message };
    if (!data || data.length === 0) return { ok: false, error: "That zone was not found." };

    // A zone taken off the board takes its open cleans from tomorrow on with
    // it; left there they would be closed out as misses for work nobody was
    // meant to do (PR #89 review). Today's stay, as with a retired item, so
    // hiding a zone at close cannot hide a miss. Turning it back on brings
    // items back at the next build, or a planner pulls them in.
    if (!active) {
      const { data: items, error: itemsError } = await supabase.from("cleaning_items").select("id").eq("zone_id", id);
      if (itemsError) return { ok: false, error: itemsError.message };
      const itemIds = (items ?? []).map((i) => i.id);
      if (itemIds.length > 0) {
        const { today } = await loadStoreClock(supabase);
        const { error: boardError } = await supabase
          .from("cleaning_assignments")
          .delete()
          .in("item_id", itemIds)
          .eq("status", "planned")
          .gt("date", today);
        if (boardError) return { ok: false, error: boardError.message };
      }
    }

    revalidateSettings();
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * The tag grants planning rights, so it goes only to an active leader or
 * trainer. The picker already filters this way; repeating the rule here keeps
 * a hand-built request from tagging a team member. The shift-owner grid uses
 * the same rule, since the owner takes the blame for a missed clean.
 */
async function assertEligible(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  what = "cleaning coordinators",
): Promise<string | null> {
  const { data: person, error } = await supabase
    .from("profiles")
    .select("active, role_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) return error.message;
  if (!person) return "That person was not found.";

  let rank: number | null = null;
  if (person.role_id) {
    const { data: role, error: roleError } = await supabase
      .from("roles")
      .select("rank")
      .eq("id", person.role_id)
      .maybeSingle();
    if (roleError) return roleError.message;
    rank = role?.rank ?? null;
  }

  return isCoordinatorEligible(person.active, rank)
    ? null
    : `Only active leaders and trainers can be ${what}.`;
}

/**
 * Tags a person for ONE side: one (user, side) row, so tagging the front
 * never touches the back. Already tagged for that side counts as success, so
 * a double tap or a stale list is harmless.
 */
export async function addCoordinator(input: { userId: string; side: Side }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    await requirePermission("cleaning.plan");
    const { userId, side } = coordinatorSchema.parse(input);

    const problem = await assertEligible(supabase, userId);
    if (problem) return { ok: false, error: problem };

    // added_by fills from auth.uid() in the database, so the audit trail is
    // never taken from the request.
    const { error } = await supabase.from("cleaning_coordinators").insert({ user_id: userId, side });
    if (error && !isUniqueViolation(error)) return { ok: false, error: error.message };

    revalidateSettings();
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/** Removes the (user, side) tag only. Removing someone who is not tagged is already the wanted end state. */
export async function removeCoordinator(input: { userId: string; side: Side }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    await requirePermission("cleaning.plan");
    const { userId, side } = coordinatorSchema.parse(input);

    const { error } = await supabase.from("cleaning_coordinators").delete().eq("user_id", userId).eq("side", side);
    if (error) return { ok: false, error: error.message };

    revalidateSettings();
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * Sets, changes or clears one slot of a side's shift-owner grid (docs/CLEANING-PLAN.md
 * "Miss owner"). The nightly close stamps a missed clean on this person.
 *
 * Needs the role-level cleaning.plan key, NOT the coordinator-aware planner
 * check: a coordinator is a shift leader whose own misses count, so she must
 * not be able to move her slot to someone else before the close. RLS on
 * cleaning_shift_owners enforces the same rule independently.
 *
 * Idempotent: setting the same person again is an upsert, and clearing a slot
 * that is already empty deletes nothing and still succeeds. `set_by` is never
 * sent; the database fills it from the session.
 */
export async function setShiftOwner(input: {
  side: Side;
  weekday: number;
  half: "am" | "pm";
  userId: string | null;
}): Promise<ActionResult> {
  try {
    await requirePermission("cleaning.plan");
    const { side, weekday, half, userId } = shiftOwnerSchema.parse(input);
    const supabase = await createClient();

    if (userId === null) {
      const { error } = await supabase
        .from("cleaning_shift_owners")
        .delete()
        .eq("side", side)
        .eq("weekday", weekday)
        .eq("half", half);
      if (error) return { ok: false, error: error.message };
    } else {
      const problem = await assertEligible(supabase, userId, "shift owners");
      if (problem) return { ok: false, error: problem };

      const { error } = await supabase
        .from("cleaning_shift_owners")
        .upsert({ side, weekday, half, user_id: userId }, { onConflict: "side,weekday,half" });
      if (error) return { ok: false, error: error.message };
    }

    // Today shows the owner's name and Stats credits by it, so both refresh.
    for (const path of cleaningPaths("settings", "stats", "")) revalidatePath(path);
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}
