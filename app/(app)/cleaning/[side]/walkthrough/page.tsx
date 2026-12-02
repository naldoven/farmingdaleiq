import { redirect } from "next/navigation";

import { isUuid } from "@/app/(app)/cleaning/items/view";
import { canPlanCleaning, loadItems, loadZones } from "@/app/(app)/cleaning/queries";
import { resolveSide } from "@/app/(app)/cleaning/side-route";
import { SIDE_LABEL, cleaningPath, itemSideIndex, itemsOnSide, zonesOnSide } from "@/app/(app)/cleaning/sides";
import { WalkthroughCamera } from "@/components/cleaning/walkthrough-camera";
import { hasPermission, PermissionError } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * Walkthrough camera (docs/CLEANING-PLAN.md "Phase W"). Leaders walk the
 * building and photograph every cleanable thing; each save lands as a draft
 * on the master list (/cleaning/[side]/items) for a planner to approve.
 *
 * Only this side's zones are offered, switched off or not: a zone's `active`
 * flag only decides whether it appears on the weekly board, and the walk
 * covers the whole side. Leaving the camera returns to this side's master list.
 *
 * `?item=<id>` is the "Needs photo" link from the master list: the first shot
 * opens pointed at that item so the photo lands on it. The id is only a
 * preselection; the save route re-checks the item server side. A preset item
 * on the other side redirects to that side's walkthrough, so the camera never
 * opens on a side that does not hold the item.
 */
export default async function CleaningWalkthroughPage({
  params: routeParams,
  searchParams,
}: {
  params: Promise<{ side: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const side = await resolveSide(routeParams);
  const params = await searchParams;
  const rawItem = Array.isArray(params.item) ? params.item[0] : params.item;
  const supabase = await createClient();
  const allowed = (await hasPermission("cleaning.complete")) || (await canPlanCleaning(supabase));
  if (!allowed) throw new PermissionError("cleaning.complete");

  const [allZones, allItems, { data: auth }] = await Promise.all([
    loadZones(supabase),
    loadItems(supabase, ["draft", "active"]),
    supabase.auth.getUser(),
  ]);
  if (!auth.user) throw new PermissionError("cleaning.complete");

  // An unknown, malformed or retired id just opens the plain camera.
  const presetItemId = rawItem && isUuid(rawItem) && allItems.some((i) => i.id === rawItem) ? rawItem : null;
  if (presetItemId) {
    const presetSide = itemSideIndex(allItems, allZones).get(presetItemId);
    if (presetSide && presetSide !== side) redirect(cleaningPath(presetSide, `walkthrough?item=${presetItemId}`));
  }
  const zones = zonesOnSide(allZones, side);
  const items = itemsOnSide(allItems, allZones, side);

  return (
    <WalkthroughCamera
      presetItemId={presetItemId}
      exitHref={cleaningPath(side, "items")}
      sideLabel={SIDE_LABEL[side]}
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
