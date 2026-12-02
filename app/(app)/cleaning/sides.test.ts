import { describe, expect, it } from "vitest";

import {
  cleaningPath,
  cleaningPaths,
  itemSideIndex,
  itemsOnSide,
  otherSide,
  parseSide,
  partitionByItemSide,
  rowsForItemSide,
  rowsForZoneSide,
  sideOf,
  zoneSideIndex,
  zonesOnSide,
} from "@/app/(app)/cleaning/sides";

const zones = [
  { id: "z-boh", side: "boh" },
  { id: "z-foh", side: "foh" },
];
const items = [
  { id: "i-boh", zone_id: "z-boh" },
  { id: "i-foh", zone_id: "z-foh" },
  { id: "i-orphan", zone_id: "z-gone" },
];

describe("parseSide", () => {
  it("accepts only the two sides", () => {
    expect(parseSide("boh")).toBe("boh");
    expect(parseSide("foh")).toBe("foh");
  });

  it("returns null for anything else, so a bad URL 404s instead of defaulting", () => {
    for (const bad of ["BOH", "week", "", " boh", undefined, null, 1, ["boh"]]) {
      expect(parseSide(bad)).toBeNull();
    }
  });
});

describe("sideOf", () => {
  it("falls back to BOH for an unknown column value", () => {
    expect(sideOf("foh")).toBe("foh");
    expect(sideOf("weird")).toBe("boh");
    expect(sideOf(null)).toBe("boh");
    expect(sideOf(undefined)).toBe("boh");
  });
});

describe("cleaningPath", () => {
  it("builds the side's landing page and sub-pages", () => {
    expect(cleaningPath("boh")).toBe("/cleaning/boh");
    expect(cleaningPath("foh", "week")).toBe("/cleaning/foh/week");
    expect(cleaningPath("foh", "week/print")).toBe("/cleaning/foh/week/print");
  });

  it("carries a query string and ignores a leading slash", () => {
    expect(cleaningPath("boh", "week?week=2026-10-26")).toBe("/cleaning/boh/week?week=2026-10-26");
    expect(cleaningPath("boh", "/items/abc")).toBe("/cleaning/boh/items/abc");
  });

  it("lists both sides for a revalidate", () => {
    expect(cleaningPaths("week")).toEqual(["/cleaning/boh/week", "/cleaning/foh/week"]);
    expect(cleaningPaths("", "items")).toEqual([
      "/cleaning/boh",
      "/cleaning/foh",
      "/cleaning/boh/items",
      "/cleaning/foh/items",
    ]);
  });
});

describe("otherSide", () => {
  it("flips", () => {
    expect(otherSide("boh")).toBe("foh");
    expect(otherSide("foh")).toBe("boh");
  });
});

describe("filtering by side", () => {
  it("keeps only that side's zones and items", () => {
    expect(zonesOnSide(zones, "foh").map((z) => z.id)).toEqual(["z-foh"]);
    expect(itemsOnSide(items, zones, "foh").map((i) => i.id)).toEqual(["i-foh"]);
  });

  it("treats an item whose zone cannot be resolved as BOH, so it shows on exactly one side", () => {
    expect(itemsOnSide(items, zones, "boh").map((i) => i.id)).toEqual(["i-boh", "i-orphan"]);
    expect(itemsOnSide(items, zones, "foh").map((i) => i.id)).not.toContain("i-orphan");
  });

  it("indexes zones and items", () => {
    expect(zoneSideIndex(zones).get("z-foh")).toBe("foh");
    const index = itemSideIndex(items, zones);
    expect(index.get("i-foh")).toBe("foh");
    expect(index.get("i-orphan")).toBe("boh");
  });

  it("splits assignments by their item's side and never loses a row", () => {
    const index = itemSideIndex(items, zones);
    const rows = [
      { id: "a1", item_id: "i-boh" },
      { id: "a2", item_id: "i-foh" },
      { id: "a3", item_id: "i-orphan" },
      { id: "a4", item_id: "not-loaded" },
    ];
    const split = partitionByItemSide(rows, index);
    expect(split.boh.map((r) => r.id)).toEqual(["a1", "a3", "a4"]);
    expect(split.foh.map((r) => r.id)).toEqual(["a2"]);
    expect(split.boh.length + split.foh.length).toBe(rows.length);
    expect(rowsForItemSide(rows, index, "foh")).toHaveLength(1);
  });

  it("splits finds by their zone, an unknown zone counting as BOH", () => {
    const finds = [
      { id: "f1", zone_id: "z-foh" },
      { id: "f2", zone_id: "z-boh" },
      { id: "f3", zone_id: "z-gone" },
    ];
    const index = zoneSideIndex(zones);
    expect(rowsForZoneSide(finds, index, "foh").map((f) => f.id)).toEqual(["f1"]);
    expect(rowsForZoneSide(finds, index, "boh").map((f) => f.id)).toEqual(["f2", "f3"]);
  });
});
