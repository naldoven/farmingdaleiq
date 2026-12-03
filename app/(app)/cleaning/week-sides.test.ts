import { describe, expect, it } from "vitest";

import type { Side } from "@/app/(app)/cleaning/sides";
import { dueNotPlacedForSide, planWeekBySide, type SidedPlanInput } from "@/app/(app)/cleaning/week-sides";
import type { ExistingAssignment, PlanItem } from "@/app/(app)/cleaning/week-logic";

const MON = "2026-10-26";

function variable(id: string, interval = 1, half: "am" | "pm" | "either" = "am", sort = 0): PlanItem {
  return { id, name: id, kind: "variable", days_of_week: null, half, interval_weeks: interval, start_on: null, sort };
}

function constant(id: string, days: number[], half: "am" | "pm"): PlanItem {
  return { id, name: id, kind: "constant", days_of_week: days, half, interval_weeks: null, start_on: null, sort: 0 };
}

function caps(value: number): Map<string, number> {
  const map = new Map<string, number>();
  for (let d = 1; d <= 6; d += 1) {
    map.set(`${d}|am`, value);
    map.set(`${d}|pm`, value);
  }
  return map;
}

function run(over: Partial<SidedPlanInput>) {
  return planWeekBySide({
    weekStart: MON,
    fromDate: MON,
    items: [],
    caps: { boh: caps(1), foh: caps(1) },
    lastDone: new Map(),
    existing: [],
    itemSide: new Map(),
    ...over,
  });
}

const sides = (entries: [string, Side][]) => new Map(entries);

describe("planWeekBySide", () => {
  it("never lets a front of house variable take a back of house slot's cap", () => {
    // One slot a day per side holds one variable. Two BOH and two FOH items
    // due the same day must each fill their own side's Monday AM, not
    // compete for one.
    const plan = run({
      items: [variable("b1", 1, "am", 1), variable("b2", 1, "am", 2), variable("f1", 1, "am", 1), variable("f2", 1, "am", 2)],
      itemSide: sides([["b1", "boh"], ["b2", "boh"], ["f1", "foh"], ["f2", "foh"]]),
      caps: { boh: caps(1), foh: caps(1) },
    });
    const monAm = (ids: string[]) => plan.inserts.filter((i) => ids.includes(i.item_id) && i.date === MON && i.half === "am");
    expect(monAm(["b1", "b2"])).toHaveLength(1);
    expect(monAm(["f1", "f2"])).toHaveLength(1);
    expect(plan.inserts).toHaveLength(4);
  });

  it("uses each side's own caps: a side with cap 0 places nothing while the other still does", () => {
    const plan = run({
      items: [variable("b1"), variable("f1")],
      itemSide: sides([["b1", "boh"], ["f1", "foh"]]),
      caps: { boh: caps(0), foh: caps(2) },
    });
    expect(plan.bySide.boh.inserts).toEqual([]);
    expect(plan.bySide.boh.tray).toEqual(["b1"]);
    expect(plan.bySide.foh.inserts.map((i) => i.item_id)).toEqual(["f1"]);
    expect(plan.tray).toEqual(["b1"]);
  });

  it("does not borrow the other side's caps when its own grid is empty", () => {
    const plan = run({
      items: [variable("f1")],
      itemSide: sides([["f1", "foh"]]),
      caps: { boh: caps(5), foh: new Map() },
    });
    expect(plan.inserts).toEqual([]);
    expect(plan.tray).toEqual(["f1"]);
  });

  it("counts an existing clean of a retired item against its own side's cap", () => {
    // "old" is retired (not in items) but still on the board as a variable
    // in FOH's Monday AM. FOH's cap of 1 is already used; BOH's is untouched.
    const existing: ExistingAssignment[] = [
      { item_id: "old", date: MON, half: "am", status: "planned", itemKind: "variable" },
    ];
    const plan = run({
      items: [variable("f1", 1, "am"), variable("b1", 1, "am")],
      itemSide: sides([["old", "foh"], ["f1", "foh"], ["b1", "boh"]]),
      existing,
    });
    const f1 = plan.inserts.find((i) => i.item_id === "f1")!;
    const b1 = plan.inserts.find((i) => i.item_id === "b1")!;
    expect(f1.date === MON && f1.half === "am").toBe(false);
    expect(b1).toMatchObject({ date: MON, half: "am" });
  });

  it("plans nothing on a rerun over its own output, on either side", () => {
    const base = {
      items: [variable("b1"), variable("f1"), constant("bc", [1, 3], "pm"), constant("fc", [2], "am")],
      itemSide: sides([["b1", "boh"], ["f1", "foh"], ["bc", "boh"], ["fc", "foh"]]),
    };
    const first = run(base);
    expect(first.inserts.length).toBeGreaterThan(0);
    const existing: ExistingAssignment[] = first.inserts.map((i) => ({
      ...i,
      status: "planned",
      itemKind: base.items.find((item) => item.id === i.item_id)!.kind,
    }));
    const second = run({ ...base, existing });
    expect(second.inserts).toEqual([]);
    expect(second.tray).toEqual([]);
  });

  it("puts an item with no known side on the back of house, so it is planned exactly once", () => {
    const plan = run({ items: [variable("mystery")], itemSide: new Map() });
    expect(plan.bySide.boh.inserts.map((i) => i.item_id)).toEqual(["mystery"]);
    expect(plan.bySide.foh.inserts).toEqual([]);
  });

  it("returns the union of both sides' inserts", () => {
    const plan = run({
      items: [constant("bc", [1], "am"), constant("fc", [1], "am")],
      itemSide: sides([["bc", "boh"], ["fc", "foh"]]),
    });
    expect(plan.inserts.map((i) => i.item_id).sort()).toEqual(["bc", "fc"]);
  });
});

describe("dueNotPlacedForSide", () => {
  const items = [variable("b1"), variable("f1")];
  const itemSide = sides([["b1", "boh"], ["f1", "foh"]]);

  it("lists only that side's due items", () => {
    const common = { weekStart: MON, items, lastDone: new Map<string, string>(), existing: [], itemSide };
    expect(dueNotPlacedForSide("foh", common)).toEqual(["f1"]);
    expect(dueNotPlacedForSide("boh", common)).toEqual(["b1"]);
  });

  it("ignores the other side's cleans on the board", () => {
    const existing: ExistingAssignment[] = [
      { item_id: "b1", date: MON, half: "am", status: "planned", itemKind: "variable" },
    ];
    const common = { weekStart: MON, items, lastDone: new Map<string, string>(), existing, itemSide };
    expect(dueNotPlacedForSide("boh", common)).toEqual([]);
    expect(dueNotPlacedForSide("foh", common)).toEqual(["f1"]);
  });
});
