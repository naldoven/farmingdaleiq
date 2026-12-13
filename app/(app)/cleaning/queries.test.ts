import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { AcceptedCleanRow } from "@/app/(app)/cleaning/items/view";
import {
  canPlanCleaningSide,
  groupShiftOwners,
  groupSlotCaps,
  loadItemImageSources,
  loadLatestAcceptedCleanPhotos,
  lookupAssignmentSide,
  lookupFindSide,
  lookupItemSide,
  lookupZoneSide,
  requirePlannerForAssignment,
  requirePlannerForFind,
  requirePlannerForItem,
  requirePlannerForZone,
} from "@/app/(app)/cleaning/queries";
import { PermissionError } from "@/lib/auth/permissions";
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

/**
 * A one-table stand-in for the side lookups: records the select string and
 * the id filter, and answers maybeSingle with `result`.
 */
function lookupClient(result: { data: unknown; error?: { message: string } | null }, rpcAnswer: unknown = true) {
  const seen: { table: string; select: string; id: string | null } = { table: "", select: "", id: null };
  const rpc = vi.fn(async () => ({ data: rpcAnswer, error: null }));
  const client = {
    rpc,
    from(table: string) {
      seen.table = table;
      const builder = {
        select(columns: string) {
          seen.select = columns;
          return builder;
        },
        eq(_column: string, id: string) {
          seen.id = id;
          return builder;
        },
        maybeSingle: async () => ({ error: null, ...result }),
      };
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient<Database>, seen, rpc };
}

describe("side lookups for planner actions", () => {
  it("reads a zone's side from the zone row", async () => {
    const { client, seen } = lookupClient({ data: { side: "foh" } });
    expect(await lookupZoneSide(client, "z1")).toBe("foh");
    expect(seen).toMatchObject({ table: "cleaning_zones", id: "z1" });
  });

  it("reads an item's side through its zone, an assignment's through its item and zone, a find's through its zone", async () => {
    expect(await lookupItemSide(lookupClient({ data: { zone: { side: "foh" } } }).client, "i1")).toBe("foh");
    expect(
      await lookupAssignmentSide(lookupClient({ data: { item: { zone: { side: "foh" } } } }).client, "a1"),
    ).toBe("foh");
    expect(await lookupFindSide(lookupClient({ data: { zone: { side: "boh" } } }).client, "f1")).toBe("boh");
  });

  it("returns null when the row, or the zone behind it, is not there", async () => {
    expect(await lookupItemSide(lookupClient({ data: null }).client, "i1")).toBeNull();
    expect(await lookupItemSide(lookupClient({ data: { zone: null } }).client, "i1")).toBeNull();
    expect(await lookupAssignmentSide(lookupClient({ data: { item: null } }).client, "a1")).toBeNull();
  });

  it("fails closed on a database error instead of guessing a side", async () => {
    const { client } = lookupClient({ data: null, error: { message: "boom" } });
    await expect(lookupItemSide(client, "i1")).rejects.toThrow(/boom/);
  });

  it("requires planning rights for the side it found, and for no other", async () => {
    const { client, rpc } = lookupClient({ data: { item: { zone: { side: "foh" } } } });
    expect(await requirePlannerForAssignment(client, "a1")).toBe("foh");
    expect(rpc).toHaveBeenCalledWith("can_plan_cleaning_side", { p_side: "foh" });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("refuses a planner of the other side", async () => {
    const { client } = lookupClient({ data: { zone: { side: "boh" } } }, false);
    await expect(requirePlannerForItem(client, "i1")).rejects.toBeInstanceOf(PermissionError);
  });

  it("checks nothing for a row that does not exist, and says so with null", async () => {
    const { client, rpc } = lookupClient({ data: null });
    expect(await requirePlannerForFind(client, "f1")).toBeNull();
    expect(await requirePlannerForZone(client, "z1")).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("canPlanCleaningSide fails closed on an error or a throw", async () => {
    const erroring = { rpc: async () => ({ data: true, error: { message: "x" } }) } as unknown as SupabaseClient<Database>;
    const throwing = {
      rpc: async () => {
        throw new Error("network");
      },
    } as unknown as SupabaseClient<Database>;
    expect(await canPlanCleaningSide(erroring, "boh")).toBe(false);
    expect(await canPlanCleaningSide(throwing, "boh")).toBe(false);
  });
});

describe("groupSlotCaps", () => {
  it("keeps each side's grid apart", () => {
    const caps = groupSlotCaps([
      { side: "boh", weekday: 1, half: "am", max_variables: 3 },
      { side: "foh", weekday: 1, half: "am", max_variables: 1 },
      { side: "foh", weekday: 2, half: "pm", max_variables: 2 },
    ]);
    expect(caps.boh.get("1|am")).toBe(3);
    expect(caps.foh.get("1|am")).toBe(1);
    expect(caps.foh.get("2|pm")).toBe(2);
    expect(caps.boh.has("2|pm")).toBe(false);
  });

  it("gives a side with no rows an empty grid rather than the other side's", () => {
    const caps = groupSlotCaps([{ side: "boh", weekday: 1, half: "am", max_variables: 3 }]);
    expect(caps.foh.size).toBe(0);
  });
});

describe("groupShiftOwners", () => {
  it("keeps each side's grid apart, keyed weekday|half", () => {
    const owners = groupShiftOwners([
      { side: "boh", weekday: 1, half: "am", user_id: "ana" },
      { side: "foh", weekday: 1, half: "am", user_id: "ben" },
      { side: "foh", weekday: 6, half: "pm", user_id: "cy" },
    ]);
    expect(owners.boh.get("1|am")).toBe("ana");
    expect(owners.foh.get("1|am")).toBe("ben");
    expect(owners.foh.get("6|pm")).toBe("cy");
    expect(owners.boh.has("6|pm")).toBe(false);
  });

  it("gives an empty grid (nobody set) when there are no rows", () => {
    const owners = groupShiftOwners([]);
    expect(owners.boh.size).toBe(0);
    expect(owners.foh.size).toBe(0);
  });
});
