import { beforeEach, describe, expect, it } from "vitest";

import { alertJobName, loadCoordinatorIds, queueDailySummary, queuePlanReminder, queueWeekPublished } from "./alerts";

type Response = { data?: unknown; error?: { message: string } | null; count?: number };
type Call = { table: string; op: string; payload?: unknown; filters: unknown[][] };

let calls: Call[];
let queues: Record<string, Response[]>;

/**
 * Chainable stand-in for the service-role client: every filter returns the
 * builder, and awaiting it (or maybeSingle) yields the next queued response
 * for "table.op". Unqueued reads come back empty.
 */
function makeClient() {
  const from = (table: string) => {
    const call: Call = { table, op: "select", filters: [] };
    calls.push(call);
    const respond = () => {
      const queue = queues[`${table}.${call.op}`];
      const fallback: Response = call.op === "select" ? { data: [], error: null } : { data: null, error: null };
      return Promise.resolve({ data: null, error: null, ...(queue?.shift() ?? fallback) });
    };
    const builder: Record<string, unknown> = {};
    const filter = (name: string) => (...args: unknown[]) => {
      call.filters.push([name, ...args]);
      return builder;
    };
    for (const name of ["eq", "in", "lt", "lte", "gte", "gt", "is", "or", "order", "limit", "neq"]) {
      builder[name] = filter(name);
    }
    builder.select = (...args: unknown[]) => {
      if (call.op === "select") call.filters.push(["select", ...args]);
      return builder;
    };
    for (const op of ["insert", "update", "upsert", "delete"]) {
      builder[op] = (payload?: unknown) => {
        call.op = op;
        call.payload = payload;
        return builder;
      };
    }
    builder.maybeSingle = respond;
    builder.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => respond().then(resolve, reject);
    return builder;
  };
  return { from } as never;
}

const callsOf = (table: string, op: string) => calls.filter((c) => c.table === table && c.op === op);
const TUESDAY_6AM = { side: "boh" as const, today: "2026-10-27", timeOfDay: "06:05:00", now: new Date("2026-10-27T10:05:00Z") };
const ITEM_A = "11111111-1111-4111-8111-111111111111";
const ITEM_B = "22222222-2222-4222-8222-222222222222";
const ITEM_F = "33333333-3333-4333-8333-333333333333";

function claimWins() {
  queues["job_cursors.select"] = [{ data: { last_event_at: null } }];
  queues["job_cursors.update"] = [{ data: [{ job_name: "x" }] }];
}

/** A clean as the nested select returns it: the item, and the area with its side. */
function clean(over: Record<string, unknown> & { side?: string | null; name?: string; zone?: string; kind?: string }) {
  const { side = "boh", name = "Freezer", zone = "Dish to door", kind = "constant", ...rest } = over;
  return {
    id: "a1",
    item_id: ITEM_A,
    status: "done",
    half: "am",
    date: "2026-10-26",
    rejected_at: null,
    owner_user_id: null,
    item: side === null ? null : { name, kind, zone: { name: zone, side } },
    ...rest,
  };
}

/** Monday's cleans: BOH has a done and (optionally) a missed one, FOH has a missed one. */
function mondayRows(opts: { bohMiss: boolean; foh?: boolean }) {
  queues["cleaning_assignments.select"] = [
    {
      data: [
        clean({ id: "a1", item_id: ITEM_A }),
        clean({
          id: "a2",
          item_id: ITEM_B,
          name: "Mop sink",
          status: opts.bohMiss ? "missed" : "done",
          half: "pm",
          owner_user_id: opts.bohMiss ? "closer" : null,
        }),
        ...(opts.foh
          ? [clean({ id: "f1", item_id: ITEM_F, side: "foh", name: "Lobby glass", zone: "Dining room", status: "missed" })]
          : []),
      ],
    },
    { count: 1, data: null },
  ];
}

beforeEach(() => {
  calls = [];
  queues = {};
});

describe("alertJobName", () => {
  it("keeps the pre-split name for back of house so ship day does not double-send, and gives front its own", () => {
    expect(alertJobName("cleaning-daily-summary", "boh")).toBe("cleaning-daily-summary");
    expect(alertJobName("cleaning-daily-summary", "foh")).toBe("cleaning-daily-summary-foh");
  });
});

describe("queueDailySummary", () => {
  it("waits until 6am, after the 3am close, and touches nothing before then", async () => {
    const result = await queueDailySummary(makeClient(), { ...TUESDAY_6AM, timeOfDay: "05:05:00" });
    expect(result.status).toBe("skipped");
    expect(calls).toEqual([]);
  });

  it("has nothing to say on Monday, since Sunday is closed", async () => {
    const result = await queueDailySummary(makeClient(), { ...TUESDAY_6AM, today: "2026-11-02" });
    expect(result.status).toBe("skipped");
    expect(calls).toEqual([]);
  });

  it("goes out once a day: a run that loses the claim queues nothing", async () => {
    queues["job_cursors.update"] = [{ data: [] }];
    const result = await queueDailySummary(makeClient(), TUESDAY_6AM);
    expect(result.status).toBe("already_sent");
    expect(callsOf("app_events", "insert")).toEqual([]);
  });

  it("posts to #cleaning with no person attached and notifies the side's coordinators of the miss", async () => {
    claimWins();
    mondayRows({ bohMiss: true });
    queues["cleaning_coordinators.select"] = [{ data: [{ user_id: "mariana", profile: { active: true } }] }];

    const result = await queueDailySummary(makeClient(), TUESDAY_6AM);

    expect(result.status).toBe("queued");
    const [insert] = callsOf("app_events", "insert");
    const events = insert!.payload as { event_key: string; payload: Record<string, unknown> }[];
    expect(events.map((e) => e.event_key)).toEqual(["cleaning_daily_summary", "cleaning_misses"]);

    const discord = events[0]!.payload;
    expect(discord).not.toHaveProperty("user_id");
    expect(discord).not.toHaveProperty("user_ids");
    expect(discord.title).toBe("Cleaning, Back of house, Mon Oct 26");
    expect(discord.side).toBe("boh");
    expect(discord.message).toBe("1 of 2 done. 1 missed, 1 carried over. Missed: Mop sink (Dish to door, PM).");

    expect(events[1]!.payload).toMatchObject({
      user_ids: ["mariana"],
      side: "boh",
      link: "/cleaning/boh/week?week=2026-10-26",
    });
    // The recipients are looked up for this side only.
    expect(callsOf("cleaning_coordinators", "select")[0]!.filters).toContainEqual(["eq", "side", "boh"]);
  });

  it("reports only its own side: the other side's misses never reach the post or the count", async () => {
    claimWins();
    mondayRows({ bohMiss: false, foh: true });
    queues["cleaning_coordinators.select"] = [{ data: [{ user_id: "front-lead", profile: { active: true } }] }];

    const result = await queueDailySummary(makeClient(), { ...TUESDAY_6AM, side: "foh" });

    expect(result.status).toBe("queued");
    const events = callsOf("app_events", "insert")[0]!.payload as { event_key: string; payload: Record<string, unknown> }[];
    expect(events[0]!.payload).toMatchObject({
      title: "Cleaning, Front of house, Mon Oct 26",
      message: "0 of 1 done. 1 missed, 1 carried over. Missed: Lobby glass (Dining room, AM). 1 of them had no Setup leader posted.",
      side: "foh",
    });
    expect(events[0]!.payload.message).not.toContain("Mop sink");
    expect(events[1]!.payload).toMatchObject({
      user_ids: ["front-lead"],
      link: "/cleaning/foh/week?week=2026-10-26",
    });
    // Only the front clean's id is looked up for carry-overs.
    const carry = callsOf("cleaning_assignments", "select").find((c) => c.filters.some((f) => f[0] === "in"));
    expect(carry!.filters).toContainEqual(["in", "carried_from_id", ["f1"]]);
  });

  it("claims under a separate job per side, so one side never blocks the other", async () => {
    claimWins();
    mondayRows({ bohMiss: false });
    await queueDailySummary(makeClient(), { ...TUESDAY_6AM, side: "foh" });
    const jobs = calls.filter((c) => c.table === "job_cursors").flatMap((c) => c.filters.filter((f) => f[0] === "eq"));
    expect(jobs).toContainEqual(["eq", "job_name", "cleaning-daily-summary-foh"]);
    expect(jobs).not.toContainEqual(["eq", "job_name", "cleaning-daily-summary"]);
  });

  it("posts nothing for a side with no cleans owed that day, and does not touch the other side's claim", async () => {
    claimWins();
    mondayRows({ bohMiss: true });
    const result = await queueDailySummary(makeClient(), { ...TUESDAY_6AM, side: "foh" });
    expect(result.status).toBe("skipped");
    expect(callsOf("app_events", "insert")).toEqual([]);
  });

  it("counts a clean whose item cannot be resolved for back of house, and never for front", async () => {
    claimWins();
    queues["cleaning_assignments.select"] = [{ data: [clean({ id: "orphan", side: null, status: "done" })] }];
    const front = await queueDailySummary(makeClient(), { ...TUESDAY_6AM, side: "foh" });
    expect(front.status).toBe("skipped");

    calls = [];
    claimWins();
    queues["cleaning_assignments.select"] = [{ data: [clean({ id: "orphan", side: null, status: "done" })] }];
    const back = await queueDailySummary(makeClient(), TUESDAY_6AM);
    expect(back.status).toBe("queued");
  });

  it("skips the coordinator notice when nothing was missed", async () => {
    claimWins();
    mondayRows({ bohMiss: false });
    await queueDailySummary(makeClient(), TUESDAY_6AM);
    const events = callsOf("app_events", "insert")[0]!.payload as { event_key: string }[];
    expect(events.map((e) => e.event_key)).toEqual(["cleaning_daily_summary"]);
    expect(callsOf("cleaning_coordinators", "select")).toEqual([]);
  });

  it("releases its claim when the insert fails, so the next hour retries", async () => {
    claimWins();
    mondayRows({ bohMiss: false });
    queues["app_events.insert"] = [{ error: { message: "boom" } }];

    const result = await queueDailySummary(makeClient(), TUESDAY_6AM);

    expect(result).toEqual({ status: "error", error: "boom" });
    const updates = callsOf("job_cursors", "update");
    expect(updates).toHaveLength(2);
    expect(updates[1]!.payload).toMatchObject({ last_event_at: null });
    expect(updates[1]!.filters).toContainEqual(["eq", "last_event_at", TUESDAY_6AM.now.toISOString()]);
  });
});

describe("queueWeekPublished", () => {
  const weekRows = () => {
    queues["cleaning_assignments.select"] = [
      {
        data: [
          clean({ item_id: ITEM_A, date: "2026-11-03", half: "am", status: "planned", name: "Rack 2", zone: "Prep", kind: "variable" }),
          clean({ item_id: ITEM_B, date: "2026-11-02", half: "pm", status: "skipped" }),
          clean({ item_id: ITEM_F, date: "2026-11-04", half: "am", status: "planned", side: "foh", name: "Lobby glass", zone: "Dining room", kind: "variable" }),
        ],
      },
    ];
  };

  it("posts the week with its rotating cleans and no person attached", async () => {
    weekRows();

    const result = await queueWeekPublished(makeClient(), "2026-11-02", "boh");

    expect(result.status).toBe("queued");
    const payload = (callsOf("app_events", "insert")[0]!.payload as { payload: Record<string, unknown> }).payload;
    expect(payload).toMatchObject({
      title: "Cleaning, Back of house, week of Nov 2 is live",
      message: "1 clean planned. Rotating this week: Tue AM Rack 2 (Prep).",
      side: "boh",
    });
    expect(payload).not.toHaveProperty("user_ids");
  });

  it("posts the front's week on its own, without the back's cleans", async () => {
    weekRows();
    await queueWeekPublished(makeClient(), "2026-11-02", "foh");
    const payload = (callsOf("app_events", "insert")[0]!.payload as { payload: Record<string, unknown> }).payload;
    expect(payload).toMatchObject({
      title: "Cleaning, Front of house, week of Nov 2 is live",
      message: "1 clean planned. Rotating this week: Wed AM Lobby glass (Dining room).",
      side: "foh",
    });
  });

  it("posts nothing for a side with no cleans on the week", async () => {
    queues["cleaning_assignments.select"] = [{ data: [clean({ item_id: ITEM_A, status: "planned" })] }];
    const result = await queueWeekPublished(makeClient(), "2026-11-02", "foh");
    expect(result.status).toBe("skipped");
    expect(callsOf("app_events", "insert")).toEqual([]);
  });
});

describe("queuePlanReminder", () => {
  const SATURDAY = {
    today: "2026-10-31",
    timeOfDay: "10:05:00",
    timeZone: "America/New_York",
    now: new Date("2026-10-31T14:05:00Z"),
  };

  it("only runs Saturday from 10am", async () => {
    const friday = await queuePlanReminder(makeClient(), {
      side: "boh",
      today: "2026-10-30",
      timeOfDay: "12:00:00",
      timeZone: "America/New_York",
      now: new Date(),
    });
    expect(friday.status).toBe("skipped");
    expect(calls).toEqual([]);
  });

  it("reminds the side's coordinators about next week, counting only that side's cleans", async () => {
    claimWins();
    queues["cleaning_coordinators.select"] = [{ data: [{ user_id: "mariana", profile: { active: true } }] }];
    queues["cleaning_weeks.select"] = [{ data: { built_at: "2026-10-29T00:05:00Z" } }];
    queues["cleaning_assignments.select"] = [
      {
        data: [
          clean({ item_id: ITEM_A, date: "2026-11-02", status: "planned" }),
          clean({ id: "f1", item_id: ITEM_F, date: "2026-11-02", status: "planned", side: "foh" }),
          clean({ id: "f2", item_id: ITEM_F, date: "2026-11-03", status: "planned", side: "foh" }),
        ],
      },
      { data: [] },
    ];

    const result = await queuePlanReminder(makeClient(), { side: "boh", ...SATURDAY });

    expect(result.status).toBe("queued");
    const event = callsOf("app_events", "insert")[0]!.payload as { event_key: string; payload: Record<string, unknown> };
    expect(event.event_key).toBe("cleaning_plan_reminder");
    expect(event.payload).toMatchObject({
      user_ids: ["mariana"],
      side: "boh",
      title: "Plan next week's cleaning, Back of house",
      body: "Week of Nov 2: 1 clean planned. It goes live Monday.",
      link: "/cleaning/boh/week?week=2026-11-02",
    });
  });

  it("sends the front its own reminder, with the front's link and job", async () => {
    claimWins();
    queues["cleaning_coordinators.select"] = [{ data: [{ user_id: "front-lead", profile: { active: true } }] }];
    queues["cleaning_assignments.select"] = [
      { data: [clean({ id: "f1", item_id: ITEM_F, date: "2026-11-02", status: "planned", side: "foh" })] },
      { data: [] },
    ];
    await queuePlanReminder(makeClient(), { side: "foh", ...SATURDAY });
    const event = callsOf("app_events", "insert")[0]!.payload as { payload: Record<string, unknown> };
    expect(event.payload).toMatchObject({ side: "foh", link: "/cleaning/foh/week?week=2026-11-02" });
    const jobs = calls.filter((c) => c.table === "job_cursors").flatMap((c) => c.filters.filter((f) => f[0] === "eq"));
    expect(jobs).toContainEqual(["eq", "job_name", "cleaning-plan-reminder-foh"]);
  });

  it("goes out once a day per side: a run that loses the claim queues nothing", async () => {
    queues["job_cursors.update"] = [{ data: [] }];
    const result = await queuePlanReminder(makeClient(), { side: "foh", ...SATURDAY });
    expect(result.status).toBe("already_sent");
    expect(callsOf("app_events", "insert")).toEqual([]);
  });

  it("releases its claim when the insert fails, so the next hour retries", async () => {
    claimWins();
    queues["cleaning_coordinators.select"] = [{ data: [{ user_id: "mariana", profile: { active: true } }] }];
    queues["cleaning_assignments.select"] = [{ data: [clean({ item_id: ITEM_A, date: "2026-11-02", status: "planned" })] }, { data: [] }];
    queues["app_events.insert"] = [{ error: { message: "boom" } }];
    const result = await queuePlanReminder(makeClient(), { side: "boh", ...SATURDAY });
    expect(result).toEqual({ status: "error", error: "boom" });
    expect(callsOf("job_cursors", "update")).toHaveLength(2);
  });
});

describe("loadCoordinatorIds", () => {
  it("uses the active coordinators tagged for that side", async () => {
    queues["cleaning_coordinators.select"] = [
      { data: [{ user_id: "mariana", profile: { active: true } }, { user_id: "gone", profile: { active: false } }] },
    ];
    expect(await loadCoordinatorIds(makeClient(), "foh")).toEqual(["mariana"]);
    expect(callsOf("cleaning_coordinators", "select")[0]!.filters).toContainEqual(["eq", "side", "foh"]);
  });

  it("falls back to the role-level planners when nobody is tagged for the side", async () => {
    queues["cleaning_coordinators.select"] = [{ data: [] }];
    queues["role_permissions.select"] = [{ data: [{ role_id: "lm" }] }];
    queues["profiles.select"] = [{ data: [{ id: "naldo" }] }];
    expect(await loadCoordinatorIds(makeClient(), "foh")).toEqual(["naldo"]);
  });
});
