import { describe, expect, it } from "vitest";

import {
  addCleanSchema,
  completeSchema,
  convertFindSchema,
  findSchema,
  itemDetailsSchema,
  markupSchema,
  moveCleanSchema,
  rejectCleanSchema,
  skipCleanSchema,
  coordinatorSchema,
  shiftOwnerSchema,
  sideSchema,
  slotCapsSchema,
  walkthroughSaveSchema,
  weekStartSchema,
} from "@/app/(app)/cleaning/validation";

const ZONE = "11111111-1111-4111-8111-111111111111";
const PHOTO = "22222222-2222-4222-8222-222222222222";

describe("itemDetailsSchema", () => {
  it("accepts a constant and stores only its days, sorted and de-duplicated", () => {
    const row = itemDetailsSchema.parse({
      zoneId: ZONE,
      name: "  Boards deep clean ",
      kind: "constant",
      daysOfWeek: [4, 2, 2],
      half: "pm",
      intervalWeeks: 3,
    });
    expect(row).toEqual({
      zone_id: ZONE,
      name: "Boards deep clean",
      kind: "constant",
      days_of_week: [2, 4],
      interval_weeks: null,
      half: "pm",
      if_needed: false,
      note: null,
    });
  });

  it("accepts a variable and drops stale days from a toggled form", () => {
    const row = itemDetailsSchema.parse({
      zoneId: ZONE,
      name: "Vent above boards",
      kind: "variable",
      daysOfWeek: [1],
      half: "either",
      intervalWeeks: 13,
      ifNeeded: true,
      note: "Use the ladder",
    });
    expect(row.days_of_week).toBeNull();
    expect(row.interval_weeks).toBe(13);
    expect(row.if_needed).toBe(true);
    expect(row.note).toBe("Use the ladder");
  });

  it("requires a day for a constant", () => {
    const result = itemDetailsSchema.safeParse({ zoneId: ZONE, name: "X", kind: "constant", half: "am" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toContain("Pick at least one day");
  });

  it("refuses Sunday, the store is closed", () => {
    const result = itemDetailsSchema.safeParse({
      zoneId: ZONE,
      name: "X",
      kind: "constant",
      daysOfWeek: [0],
      half: "am",
    });
    expect(result.success).toBe(false);
  });

  it("refuses 'either' for a constant", () => {
    const result = itemDetailsSchema.safeParse({
      zoneId: ZONE,
      name: "X",
      kind: "constant",
      daysOfWeek: [1],
      half: "either",
    });
    expect(result.error?.issues.map((i) => i.message)).toContain("A constant is AM or PM");
  });

  it("requires an allowed week count for a variable", () => {
    expect(
      itemDetailsSchema.safeParse({ zoneId: ZONE, name: "X", kind: "variable", half: "pm" }).success,
    ).toBe(false);
    expect(
      itemDetailsSchema.safeParse({ zoneId: ZONE, name: "X", kind: "variable", half: "pm", intervalWeeks: 5 })
        .success,
    ).toBe(false);
  });

  it("requires a name", () => {
    const result = itemDetailsSchema.safeParse({ zoneId: ZONE, name: "   ", kind: "variable", half: "pm", intervalWeeks: 1 });
    expect(result.error?.issues.map((i) => i.message)).toContain("Name the item");
  });
});

describe("markupSchema", () => {
  it("accepts normalized strokes", () => {
    expect(markupSchema.safeParse({ strokes: [{ points: [[0, 0], [0.5, 1]] }] }).success).toBe(true);
  });

  it("refuses points outside 0-1", () => {
    expect(markupSchema.safeParse({ strokes: [{ points: [[1.2, 0]] }] }).success).toBe(false);
  });

  it("refuses an absurd number of strokes", () => {
    const strokes = Array.from({ length: 41 }, () => ({ points: [[0.1, 0.1]] as [number, number][] }));
    expect(markupSchema.safeParse({ strokes }).success).toBe(false);
  });
});

describe("walkthroughSaveSchema", () => {
  it("accepts a new item with details", () => {
    const parsed = walkthroughSaveSchema.parse({
      photoId: PHOTO,
      capturedAt: "2026-10-26T22:15:00.000Z",
      captureSource: "live",
      target: {
        mode: "new",
        details: { zoneId: ZONE, name: "Walk-in rack 1", kind: "variable", half: "either", intervalWeeks: 6 },
      },
    });
    expect(parsed.markup).toBeNull();
    expect(parsed.target.mode).toBe("new");
  });

  it("accepts attaching to an existing item", () => {
    const parsed = walkthroughSaveSchema.parse({
      photoId: PHOTO,
      captureSource: "file",
      markup: { strokes: [] },
      target: { mode: "existing", itemId: ZONE },
    });
    expect(parsed.target).toEqual({ mode: "existing", itemId: ZONE });
  });

  it("refuses a photo id that is not a uuid", () => {
    expect(
      walkthroughSaveSchema.safeParse({
        photoId: "../../etc",
        captureSource: "live",
        target: { mode: "existing", itemId: ZONE },
      }).success,
    ).toBe(false);
  });
});

describe("board schemas", () => {
  const id = "11111111-1111-4111-8111-111111111111";

  it("refuses Sunday moves and adds", () => {
    expect(moveCleanSchema.safeParse({ id, date: "2026-11-01", half: "am" }).success).toBe(false);
    expect(moveCleanSchema.safeParse({ id, date: "2026-10-31", half: "pm" }).success).toBe(true);
    expect(addCleanSchema.safeParse({ itemId: id, date: "2026-11-01", half: "pm" }).success).toBe(false);
  });

  it("refuses 'either' as a slot half", () => {
    expect(moveCleanSchema.safeParse({ id, date: "2026-10-30", half: "either" }).success).toBe(false);
  });

  it("requires a skip reason and a reject note", () => {
    expect(skipCleanSchema.safeParse({ id, reason: "   " }).success).toBe(false);
    expect(skipCleanSchema.safeParse({ id, reason: "Health inspection" }).success).toBe(true);
    expect(rejectCleanSchema.safeParse({ id, note: "" }).success).toBe(false);
  });

  it("defaults notNeeded to false on completion", () => {
    const parsed = completeSchema.parse({ assignmentId: id, photoId: id });
    expect(parsed.notNeeded).toBe(false);
  });

  it("only accepts a Monday week start", () => {
    expect(weekStartSchema.safeParse({ weekStart: "2026-10-26" }).success).toBe(true);
    expect(weekStartSchema.safeParse({ weekStart: "2026-10-27" }).success).toBe(false);
  });

  it("bounds slot caps to 0..20", () => {
    const caps = (c: object) => ({ side: "boh", caps: [c] });
    expect(slotCapsSchema.safeParse(caps({ weekday: 1, half: "am", maxVariables: 0 })).success).toBe(true);
    expect(slotCapsSchema.safeParse(caps({ weekday: 7, half: "am", maxVariables: 2 })).success).toBe(false);
    expect(slotCapsSchema.safeParse(caps({ weekday: 1, half: "pm", maxVariables: 21 })).success).toBe(false);
  });

  it("needs a real side on a cap save and on a coordinator tag", () => {
    const cap = { weekday: 1, half: "am", maxVariables: 2 };
    expect(slotCapsSchema.safeParse({ side: "foh", caps: [cap] }).success).toBe(true);
    expect(slotCapsSchema.safeParse({ caps: [cap] }).success).toBe(false);
    expect(slotCapsSchema.safeParse({ side: "kitchen", caps: [cap] }).success).toBe(false);
    expect(sideSchema.safeParse("boh").success).toBe(true);
    expect(sideSchema.safeParse(null).success).toBe(false);
    const userId = "11111111-1111-4111-8111-111111111111";
    expect(coordinatorSchema.safeParse({ userId, side: "foh" }).success).toBe(true);
    expect(coordinatorSchema.safeParse({ userId }).success).toBe(false);
  });
});

describe("found and fixed schemas", () => {
  const id = "11111111-1111-4111-8111-111111111111";

  it("needs a one-line note of at most 200 characters", () => {
    expect(findSchema.safeParse({ photoId: id, zoneId: id, note: "  " }).success).toBe(false);
    expect(findSchema.safeParse({ photoId: id, zoneId: id, note: "x".repeat(201) }).success).toBe(false);
    expect(findSchema.parse({ photoId: id, zoneId: id, note: "  Grease behind fryer " }).note).toBe("Grease behind fryer");
  });

  it("converts a find with the same item details the walkthrough uses", () => {
    const parsed = convertFindSchema.safeParse({
      findId: id,
      details: { zoneId: id, name: "Behind fryer 2", kind: "variable", intervalWeeks: 4, half: "either", ifNeeded: false },
    });
    expect(parsed.success).toBe(true);
  });
});

describe("shiftOwnerSchema", () => {
  const userId = "11111111-1111-4111-8111-111111111111";

  it("takes a side, Monday to Saturday, AM or PM, and a person or null to clear", () => {
    expect(shiftOwnerSchema.parse({ side: "foh", weekday: 1, half: "am", userId })).toEqual({
      side: "foh",
      weekday: 1,
      half: "am",
      userId,
    });
    expect(shiftOwnerSchema.safeParse({ side: "boh", weekday: 6, half: "pm", userId: null }).success).toBe(true);
  });

  it("refuses Sunday, day 0, a fraction, 'either', a bad side and a malformed id", () => {
    const ok = { side: "boh", weekday: 2, half: "am", userId };
    expect(shiftOwnerSchema.safeParse({ ...ok, weekday: 7 }).success).toBe(false);
    expect(shiftOwnerSchema.safeParse({ ...ok, weekday: 0 }).success).toBe(false);
    expect(shiftOwnerSchema.safeParse({ ...ok, weekday: 1.5 }).success).toBe(false);
    expect(shiftOwnerSchema.safeParse({ ...ok, half: "either" }).success).toBe(false);
    expect(shiftOwnerSchema.safeParse({ ...ok, side: "kitchen" }).success).toBe(false);
    expect(shiftOwnerSchema.safeParse({ ...ok, userId: "nope" }).success).toBe(false);
    expect(shiftOwnerSchema.safeParse({ side: "boh", weekday: 2, half: "am" }).success).toBe(false);
  });

  it("drops a set_by sent by the browser instead of passing it on", () => {
    const parsed = shiftOwnerSchema.parse({ side: "boh", weekday: 2, half: "am", userId, set_by: userId });
    expect(parsed).not.toHaveProperty("set_by");
  });
});
