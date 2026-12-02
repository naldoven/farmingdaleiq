import { isUuid } from "@/app/(app)/cleaning/items/view";
import { canPlanCleaning, loadItems, loadZones } from "@/app/(app)/cleaning/queries";
import { WalkthroughCamera } from "@/components/cleaning/walkthrough-camera";
import { hasPermission, PermissionError } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * Walkthrough camera (docs/CLEANING-PLAN.md "Phase W"). Leaders walk the
 * building and photograph every cleanable thing; each save lands as a draft
 * on the master list (/cleaning/items) for a planner to approve.
 *
 * Every zone is offered, FOH included: a zone's `active` flag only decides
 * whether it appears on the weekly board, and the walk covers the whole
 * store. BOH zones come first (zone sort order).
 *
 * `?item=<id>` is the "Needs photo" link from the master list: the first shot
 * opens pointed at that item so the photo lands on it. The id is only a
 * preselection; the save route re-checks the item server side.
 */
export default async function CleaningWalkthroughPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawItem = Array.isArray(params.item) ? params.item[0] : params.item;
  const supabase = await createClient();
  const allowed = (await hasPermission("cleaning.complete")) || (await canPlanCleaning(supabase));
  if (!allowed) throw new PermissionError("cleaning.complete");

  const [zones, items, { data: auth }] = await Promise.all([
    loadZones(supabase),
    loadItems(supabase, ["draft", "active"]),
    supabase.auth.getUser(),
  ]);
  if (!auth.user) throw new PermissionError("cleaning.complete");

  // An unknown, malformed or retired id just opens the plain camera.
  const presetItemId = rawItem && isUuid(rawItem) && items.some((i) => i.id === rawItem) ? rawItem : null;

  return (
    <WalkthroughCamera
      presetItemId={presetItemId}
      exitHref="/cleaning/items"
      userId={auth.user.id}
      zones={zones.map((z) => ({ id: z.id, name: z.name, color: z.color, side: z.side }))}
      items={items.map((i) => ({
        id: i.id,
        zone_id: i.zone_id,
        name: i.name,
        kind: i.kind,
        days_of_week: i.days_of_week,
        half: i.half,
        interval_weeks: i.interval_weeks,
      }))}
    />
  );
}
