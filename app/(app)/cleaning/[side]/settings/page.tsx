import type { SupabaseClient } from "@supabase/supabase-js";

import {
  canPlanCleaningSide,
  loadShiftOwners,
  loadSlotCaps,
  loadZones,
  type ShiftOwners,
} from "@/app/(app)/cleaning/queries";
import { resolveSide } from "@/app/(app)/cleaning/side-route";
import { SIDE_LABEL, zonesOnSide, type Side } from "@/app/(app)/cleaning/sides";
import {
  buildCapsGrid,
  buildOwnerGrid,
  COORDINATOR_MAX_RANK,
  coordinatorOptions,
  coordinatorRows,
  type ProfileLike,
  type RoleLike,
} from "@/app/(app)/cleaning/settings-view";
import { SettingsCapsGrid } from "@/components/cleaning/settings-caps-grid";
import { SideHeader } from "@/components/cleaning/side-header";
import { SettingsCoordinators } from "@/components/cleaning/settings-coordinators";
import { SettingsOwners } from "@/components/cleaning/settings-owners";
import { SettingsZones } from "@/components/cleaning/settings-zones";
import { PermissionError, hasPermission } from "@/lib/auth/permissions";
import type { Database } from "@/lib/db/types";
import { createClient } from "@/lib/supabase/server";

/**
 * /cleaning/[side]/settings (docs/CLEANING-PLAN.md "Screens"): one side's
 * slot-cap grid, zone switches, coordinator tags and the shift-owner grid. Planners of this side
 * only, and the tag counts: a coordinator holds no cleaning.plan key but can
 * plan her side. Adding and removing coordinators needs the key itself, so for
 * a tag-only coordinator that card is read only. The owner grid works the same
 * way: it needs the key itself, because a coordinator is a shift leader whose
 * own misses count.
 *
 * Not in the nav; the week board links here.
 */
export const metadata = { title: "Cleaning settings" };

type Client = SupabaseClient<Database>;

async function loadCoordinatorData(supabase: Client, canManage: boolean, side: Side) {
  const [rolesResult, taggedResult] = await Promise.all([
    supabase.from("roles").select("id, name, rank"),
    supabase.from("cleaning_coordinators").select("user_id").eq("side", side).order("added_at"),
  ]);
  if (rolesResult.error) throw new Error(`Could not load roles: ${rolesResult.error.message}`);
  if (taggedResult.error) throw new Error(`Could not load coordinators: ${taggedResult.error.message}`);

  const roles: RoleLike[] = rolesResult.data ?? [];
  const tagged = taggedResult.data ?? [];
  const taggedIds = tagged.map((row) => row.user_id);

  // Two bounded lookups instead of the whole roster: the people already
  // tagged (any state, so a stale tag can still be removed) and, only for
  // someone who can add, the active leaders and trainers to pick from.
  const leaderRoleIds = roles
    .filter((role) => role.rank !== null && role.rank <= COORDINATOR_MAX_RANK)
    .map((role) => role.id);

  const [taggedProfiles, candidates] = await Promise.all([
    taggedIds.length > 0
      ? supabase.from("profiles").select("id, name, active, role_id").in("id", taggedIds)
      : Promise.resolve({ data: [] as ProfileLike[], error: null }),
    canManage && leaderRoleIds.length > 0
      ? supabase.from("profiles").select("id, name, active, role_id").eq("active", true).in("role_id", leaderRoleIds)
      : Promise.resolve({ data: [] as ProfileLike[], error: null }),
  ]);
  if (taggedProfiles.error) throw new Error(`Could not load coordinators: ${taggedProfiles.error.message}`);
  if (candidates.error) throw new Error(`Could not load leaders: ${candidates.error.message}`);

  return {
    coordinators: coordinatorRows(tagged, taggedProfiles.data ?? [], roles),
    options: coordinatorOptions(candidates.data ?? [], roles, new Set(taggedIds)),
  };
}

/**
 * Names for the owner grid. Saved owners load in any state (a deactivated one
 * must still show, and be clearable); the eligible leaders to pick from load
 * only for someone who can edit.
 */
async function loadOwnerData(supabase: Client, canEdit: boolean, owners: ShiftOwners) {
  const ownerIds = [...new Set(owners.values())];
  const rolesResult = await supabase.from("roles").select("id, name, rank");
  if (rolesResult.error) throw new Error(`Could not load roles: ${rolesResult.error.message}`);
  const roles: RoleLike[] = rolesResult.data ?? [];
  const leaderRoleIds = roles
    .filter((role) => role.rank !== null && role.rank <= COORDINATOR_MAX_RANK)
    .map((role) => role.id);

  const [ownerProfiles, candidates] = await Promise.all([
    ownerIds.length > 0
      ? supabase.from("profiles").select("id, name, active, role_id").in("id", ownerIds)
      : Promise.resolve({ data: [] as ProfileLike[], error: null }),
    canEdit && leaderRoleIds.length > 0
      ? supabase.from("profiles").select("id, name, active, role_id").eq("active", true).in("role_id", leaderRoleIds)
      : Promise.resolve({ data: [] as ProfileLike[], error: null }),
  ]);
  if (ownerProfiles.error) throw new Error(`Could not load shift owners: ${ownerProfiles.error.message}`);
  if (candidates.error) throw new Error(`Could not load leaders: ${candidates.error.message}`);

  return buildOwnerGrid(owners, coordinatorOptions(candidates.data ?? [], roles, new Set()), ownerProfiles.data ?? [], roles);
}

export default async function CleaningSettingsPage({ params }: { params: Promise<{ side: string }> }) {
  const side = await resolveSide(params);
  const supabase = await createClient();
  if (!(await canPlanCleaningSide(supabase, side))) {
    // Same outcome as requirePermission: the (app) error boundary renders the
    // friendly "couldn't open this page" screen.
    throw new PermissionError("cleaning.plan");
  }
  const canManageCoordinators = await hasPermission("cleaning.plan");

  const [allZones, allCaps, allOwners, people] = await Promise.all([
    loadZones(supabase),
    loadSlotCaps(supabase),
    loadShiftOwners(supabase),
    loadCoordinatorData(supabase, canManageCoordinators, side),
  ]);
  const ownerGrid = await loadOwnerData(supabase, canManageCoordinators, allOwners[side]);
  const zones = zonesOnSide(allZones, side);
  const caps = allCaps[side];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <SideHeader side={side} sub="week" />
      <div className="flex flex-col gap-1">
        <h1 className="text-[30px] font-bold leading-tight text-ink">Cleaning settings</h1>
        <p className="text-[15px] text-muted-ink">
          {SIDE_LABEL[side]}: how many cleans the weekly build places, who plans, and who owns each shift.
        </p>
      </div>

      <SettingsCapsGrid initial={buildCapsGrid(caps)} side={side} />
      <SettingsZones zones={zones} />
      <SettingsCoordinators
        coordinators={people.coordinators}
        options={people.options}
        canManage={canManageCoordinators}
        side={side}
      />
      <SettingsOwners rows={ownerGrid} canEdit={canManageCoordinators} side={side} />
    </div>
  );
}
