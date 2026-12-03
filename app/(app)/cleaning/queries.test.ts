import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { AcceptedCleanRow } from "@/app/(app)/cleaning/items/view";
import { loadItemImageSources, loadLatestAcceptedCleanPhotos } from "@/app/(app)/cleaning/queries";
import type { Database } from "@/lib/db/types";

interface Call {
  table: string;
  ids: string[];
  limit: number | null;
  filters: string[];
}

/**
 * A stand-in for the two reads these helpers make. `assignments` answers the
 * fallback query newest first and honours .limit(), like Postgres would, so
 * the truncation path is exercised for real.
 */
function fake(opts: { photos?: { item_id: string; storage_path: string }[]; assignments?: AcceptedCleanRow[] }) {
  const calls: Call[] = [];
  const client = {
    from(table: string) {
      const call: Call = { table, ids: [], limit: null, filters: [] };
      calls.push(call);
      const builder = {
        select: () => builder,
        in: (_col: string, ids: string[]) => {
          call.ids = ids;
          return builder;
        },
        eq: (col: string, value: string) => {
          call.filters.push(`${col}=${value}`);
          return builder;
        },
        is: (col: string) => {
          call.filters.push(`${col} is null`);
          return builder;
        },
        not: (col: string) => {
          call.filters.push(`${col} not null`);
          return builder;
        },
        order: () => builder,
        limit: (n: number) => {
          call.limit = n;
          return builder;
        },
        then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
          let data: unknown[];
          if (table === "cleaning_item_photos") {
            data = (opts.photos ?? []).filter((p) => call.ids.includes(p.item_id));
          } else {
            const rows = (opts.assignments ?? [])
              .filter((r) => call.ids.includes(r.item_id))
              .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
            data = call.limit === null ? rows : rows.slice(0, call.limit);
          }
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient<Database>, calls };
}

function clean(itemId: string, day: number, over: Partial<AcceptedCleanRow> = {}): AcceptedCleanRow {
  const stamp = `2026-10-${String(day).padStart(2, "0")}T15:00:00Z`;
  return { item_id: itemId, photo_path: `done/${itemId}-${day}.jpg`, completed_at: stamp, status: "done", rejected_at: null, ...over };
}

describe("loadLatestAcceptedCleanPhotos", () => {
  it("asks only for accepted cleans, newest first, with a row limit", async () => {
    const { client, calls } = fake({ assignments: [clean("a", 3), clean("a", 9)] });
    const found = await loadLatestAcceptedCleanPhotos(client, ["a"]);
    expect(found.get("a")).toBe("done/a-9.jpg");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.filters).toEqual([
      "status=done",
      "rejected_at is null",
      "photo_path not null",
      "completed_at not null",
    ]);
    expect(calls[0]!.limit).toBe(1000);
  });

  it("makes no query at all when no item needs a fallback", async () => {
    const { client, calls } = fake({});
    expect((await loadLatestAcceptedCleanPhotos(client, [])).size).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("batches ids 100 per call", async () => {
    const ids = Array.from({ length: 250 }, (_, i) => `item-${i}`);
    const { client, calls } = fake({});
    await loadLatestAcceptedCleanPhotos(client, ids);
    expect(calls.map((c) => c.ids.length)).toEqual([100, 100, 50]);
  });

  it("still finds an item whose clean was pushed past a full page by a busy item", async () => {
    // "busy" has 1000 newer cleans, so the page fills and "quiet" is cut off.
    const busy = Array.from({ length: 1000 }, (_, i) => clean("busy", 20, { completed_at: `2026-10-20T${String(i).padStart(2, "0")}:00:00Z`, photo_path: `done/busy-${i}.jpg` }));
    const { client, calls } = fake({ assignments: [...busy, clean("quiet", 2)] });
    const found = await loadLatestAcceptedCleanPhotos(client, ["busy", "quiet"]);
    expect(found.get("quiet")).toBe("done/quiet-2.jpg");
    const singles = calls.filter((c) => c.limit === 1);
    expect(singles.map((c) => c.ids)).toEqual([["quiet"]]);
  });
});

describe("loadItemImageSources", () => {
  it("looks for a last-clean fallback only for items with no reference photo", async () => {
    const { client, calls } = fake({
      photos: [{ item_id: "has-ref", storage_path: "items/p.jpg" }],
      assignments: [clean("has-ref", 5), clean("no-ref", 5)],
    });
    const sources = await loadItemImageSources(client, ["has-ref", "no-ref", "has-ref"]);
    expect([...sources.reference.keys()]).toEqual(["has-ref"]);
    expect([...sources.fallback.entries()]).toEqual([["no-ref", "done/no-ref-5.jpg"]]);
    const assignmentCall = calls.find((c) => c.table === "cleaning_assignments")!;
    expect(assignmentCall.ids).toEqual(["no-ref"]);
  });
});
