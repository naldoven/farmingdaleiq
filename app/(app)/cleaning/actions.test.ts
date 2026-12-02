import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Master-list actions (actions.ts): the planner guard runs first, then the
 * side of the item is read from the database and checked, so a coordinator of
 * one side cannot change the other side's items by sending a crafted id.
 */

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const sides = vi.hoisted(() => ({
  planner: true,
  item: "boh" as string | null,
  zone: "boh" as string | null,
  plans: ["boh", "foh"] as string[],
  lookedUp: [] as string[],
}));

vi.mock("@/app/(app)/cleaning/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/(app)/cleaning/queries")>();
  const { PermissionError } = await import("@/lib/auth/permissions");
  const need = (side: string) => {
    if (!sides.plans.includes(side)) throw new PermissionError("cleaning.plan");
  };
  return {
    ...actual,
    requireCleaningPlanner: async () => {
      if (!sides.planner) throw new PermissionError("cleaning.plan");
    },
    loadStoreClock: async () => ({ today: "2026-10-28", timeOfDay: "09:00:00", timeZone: "America/New_York" }),
    requirePlannerForItem: async (_client: unknown, id: string) => {
      sides.lookedUp.push(id);
      if (sides.item === null) return null;
      need(sides.item);
      return sides.item;
    },
    lookupZoneSide: async () => sides.zone,
    requireCleaningPlannerSide: async (_client: unknown, side: string) => need(side),
  };
});

import { revalidatePath } from "next/cache";

import { approveItem, deleteDraftItem, retireItem, updateItem } from "@/app/(app)/cleaning/actions";
import { createClient } from "@/lib/supabase/server";

const ITEM = "11111111-1111-4111-8111-111111111111";
const ZONE = "22222222-2222-4222-8222-222222222222";
const DENIED = { ok: false, error: "You don't have permission to do this." };
const OK = { ok: true, data: undefined };

const DETAILS = {
  zoneId: ZONE,
  name: "Lobby glass",
  kind: "variable" as const,
  intervalWeeks: 2,
  half: "am" as const,
  ifNeeded: false,
  note: "",
};

/** Records every table touched and what was done to it. */
function client() {
  const touched: { table: string; op: string; payload?: unknown }[] = [];
  const from = (table: string) => {
    const entry = { table, op: "select", payload: undefined as unknown };
    touched.push(entry);
    const builder: Record<string, unknown> = {};
    for (const method of ["update", "delete", "insert"]) {
      builder[method] = (payload?: unknown) => {
        entry.op = method;
        entry.payload = payload;
        return builder;
      };
    }
    for (const method of ["eq", "is", "gt", "select"]) builder[method] = () => builder;
    builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(resolve);
    return builder;
  };
  const made = {
    from,
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
  };
  vi.mocked(createClient).mockResolvedValue(made as never);
  return touched;
}

const writes = (touched: ReturnType<typeof client>) => touched.filter((t) => t.op !== "select");

beforeEach(() => {
  vi.clearAllMocks();
  sides.planner = true;
  sides.item = "boh";
  sides.zone = "boh";
  sides.plans = ["boh", "foh"];
  sides.lookedUp = [];
});

describe("master-list planner actions", () => {
  it("refuse a caller who plans no side without reading or writing anything", async () => {
    sides.planner = false;
    const touched = client();
    expect(await updateItem({ id: ITEM, details: DETAILS })).toEqual(DENIED);
    expect(await approveItem({ id: ITEM })).toEqual(DENIED);
    expect(await retireItem({ id: ITEM })).toEqual(DENIED);
    expect(await deleteDraftItem({ id: ITEM })).toEqual(DENIED);
    expect(touched).toEqual([]);
    expect(sides.lookedUp).toEqual([]);
  });

  it("refuse a coordinator of the other side, reading the item's side from the database", async () => {
    sides.plans = ["foh"];
    sides.item = "boh";
    const touched = client();
    expect(await updateItem({ id: ITEM, details: DETAILS })).toEqual(DENIED);
    expect(await approveItem({ id: ITEM })).toEqual(DENIED);
    expect(await retireItem({ id: ITEM })).toEqual(DENIED);
    expect(await deleteDraftItem({ id: ITEM })).toEqual(DENIED);
    expect(writes(touched)).toEqual([]);
    expect(sides.lookedUp).toEqual([ITEM, ITEM, ITEM, ITEM]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("let a coordinator work on her own side", async () => {
    sides.plans = ["foh"];
    sides.item = "foh";
    sides.zone = "foh";
    const touched = client();
    expect(await updateItem({ id: ITEM, details: DETAILS })).toEqual(OK);
    expect(await retireItem({ id: ITEM })).toEqual(OK);
    expect(writes(touched).length).toBeGreaterThan(0);
  });

  it("refuse to hand an item across to a side the caller does not plan", async () => {
    // Her own item (front), but the new area is in the back.
    sides.plans = ["foh"];
    sides.item = "foh";
    sides.zone = "boh";
    const touched = client();
    expect(await updateItem({ id: ITEM, details: DETAILS })).toEqual(DENIED);
    expect(writes(touched)).toEqual([]);
  });

  it("let a planner of both sides move an item between sides", async () => {
    sides.item = "foh";
    sides.zone = "boh";
    const touched = client();
    expect(await updateItem({ id: ITEM, details: DETAILS })).toEqual(OK);
    expect(writes(touched)).toHaveLength(1);
  });

  it("report an item that does not exist, except a delete, where gone is the wanted end state", async () => {
    sides.item = null;
    const touched = client();
    expect((await updateItem({ id: ITEM, details: DETAILS })).ok).toBe(false);
    expect((await approveItem({ id: ITEM })).ok).toBe(false);
    expect((await retireItem({ id: ITEM })).ok).toBe(false);
    expect(await deleteDraftItem({ id: ITEM })).toEqual(OK);
    expect(writes(touched)).toEqual([]);
  });

  it("refresh both sides' master list, board and Today", async () => {
    client();
    await retireItem({ id: ITEM });
    for (const path of ["/cleaning/boh/items", "/cleaning/foh/items", "/cleaning/boh", "/cleaning/foh", "/cleaning/boh/week", "/cleaning/foh/week"]) {
      expect(revalidatePath).toHaveBeenCalledWith(path);
    }
  });
});
