"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/(app)/cleaning/action-types";
import {
  lookupZoneSide,
  loadStoreClock,
  requireCleaningPlanner,
  requireCleaningPlannerSide,
  requirePlannerForItem,
} from "@/app/(app)/cleaning/queries";
import { cleaningPaths } from "@/app/(app)/cleaning/sides";
import { itemIdSchema, updateItemSchema, type ItemDetailsInput } from "@/app/(app)/cleaning/validation";
import { toActionError } from "@/lib/errors/action-error";
import { createClient } from "@/lib/supabase/server";

/**
 * Master-list actions for planners (docs/CLEANING-PLAN.md "Phase W": "Naldo
 * or a planner edits, approves, or deletes"). Walkthrough saves go through
 * app/api/cleaning/walkthrough instead, because they carry a photo.
 *
 * Planning rights are the cleaning.plan key OR a coordinator tag, so the
 * guard is requireCleaningPlanner rather than requirePermission. Each action
 * then reads the side of the item it touches from the database and requires
 * planning rights for THAT side (requirePlannerForItem); a side is never
 * taken from the request. RLS on cleaning_items re-checks the same rule
 * (can_plan_cleaning_side), so this is the friendly error, not the control.
 */

function revalidateCleaning() {
  for (const path of cleaningPaths("items", "walkthrough", "", "week")) revalidatePath(path);
}

const ITEM_GONE = "That item was not found. It may have been deleted.";

export async function updateItem(input: { id: string; details: ItemDetailsInput }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    await requireCleaningPlanner(supabase);
    const parsed = updateItemSchema.parse(input);

    // Both ends of the edit: the side the item is on now, and the side of
    // the area it is being put in. Without the second, a front of house
    // coordinator could hand an item to the back, and RLS would only refuse
    // it with a raw policy error.
    const currentSide = await requirePlannerForItem(supabase, parsed.id);
    if (!currentSide) return { ok: false, error: ITEM_GONE };
    const targetSide = await lookupZoneSide(supabase, parsed.details.zone_id);
    if (!targetSide) return { ok: false, error: "That area was not found." };
    if (targetSide !== currentSide) await requireCleaningPlannerSide(supabase, targetSide);

    const { error } = await supabase.from("cleaning_items").update(parsed.details).eq("id", parsed.id);
    if (error) return { ok: false, error: error.message };

    revalidateCleaning();
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * Draft to active. Filtering on status makes a double tap a no-op.
 *
 * A never-cleaned item is due from its start date, so approval stamps one
 * (today, store-local) when the item has none. Without it every approved
 * walkthrough item would count as due since forever and sort ahead of
 * weekly cleans that are genuinely overdue (PR #89 review).
 */
export async function approveItem(input: { id: string }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    await requireCleaningPlanner(supabase);
    const { id } = itemIdSchema.parse(input);
    if (!(await requirePlannerForItem(supabase, id))) return { ok: false, error: ITEM_GONE };
    const [
      {
        data: { user },
      },
      { today },
    ] = await Promise.all([supabase.auth.getUser(), loadStoreClock(supabase)]);

    const { error } = await supabase
      .from("cleaning_items")
      .update({ status: "active", approved_by: user?.id ?? null, approved_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "draft");
    if (error) return { ok: false, error: error.message };

    // Runs on every tap, not only the one that approved, so a retry after
    // this step failed still sets it. The null filter keeps a planner's own
    // start date.
    const { error: startError } = await supabase
      .from("cleaning_items")
      .update({ start_on: today })
      .eq("id", id)
      .eq("status", "active")
      .is("start_on", null);
    if (startError) return { ok: false, error: startError.message };

    revalidateCleaning();
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * Takes an active item off future weeks but keeps it and its photos as
 * history (plan failure-mode list: "A retired item disappears from future
 * weeks but keeps its history"). Its open cleans from tomorrow on come off
 * the board too; left there they would be closed out as misses against a
 * leader for a clean nobody was meant to do any more (PR #89 review). Today's
 * stays: it was owed when the shift started, and dropping it would let a
 * retire at close hide a miss. The database guard enforces the same line.
 */
export async function retireItem(input: { id: string }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    await requireCleaningPlanner(supabase);
    const { id } = itemIdSchema.parse(input);
    if (!(await requirePlannerForItem(supabase, id))) return { ok: false, error: ITEM_GONE };

    const { error } = await supabase.from("cleaning_items").update({ status: "retired" }).eq("id", id);
    if (error) return { ok: false, error: error.message };

    const { today } = await loadStoreClock(supabase);
    const { error: boardError } = await supabase
      .from("cleaning_assignments")
      .delete()
      .eq("item_id", id)
      .eq("status", "planned")
      .gt("date", today);
    if (boardError) return { ok: false, error: boardError.message };

    revalidateCleaning();
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * Deletes a draft (a duplicate or a bad shot from the walk). Only drafts:
 * an approved item has history and is retired instead. Photo rows cascade;
 * the stored image stays in the bucket, which has no client delete policy
 * by design (objects are immutable from the app).
 */
export async function deleteDraftItem(input: { id: string }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    await requireCleaningPlanner(supabase);
    const { id } = itemIdSchema.parse(input);
    // Already gone is what a double tap wants, so a missing item is a success.
    if (!(await requirePlannerForItem(supabase, id))) return { ok: true, data: undefined };

    const { error } = await supabase.from("cleaning_items").delete().eq("id", id).eq("status", "draft");
    if (error) return { ok: false, error: error.message };

    revalidateCleaning();
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}
