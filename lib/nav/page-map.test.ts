import { describe, expect, it } from "vitest";

import {
  NAV_GROUPS,
  PRIMARY_TABS,
  activeNavGroupLabel,
  activeNavHref,
  avatarColor,
  findNavItem,
  initialsFromName,
  isNavItemActive,
  navPermissionKeys,
  resolveHeader,
  visibleNavGroups,
} from "./page-map";

function allItems(groups: ReturnType<typeof visibleNavGroups>) {
  return groups.flatMap((g) => g.items.map((i) => i.href));
}

describe("resolveHeader", () => {
  it("uses the home variant only for the root route", () => {
    expect(resolveHeader("/")).toMatchObject({
      variant: "home",
      title: "Home",
      showBack: false,
    });
  });

  it("gives the other primary tabs a title header with no back chevron", () => {
    expect(resolveHeader("/team")).toMatchObject({
      variant: "subpage",
      title: "Team",
      showBack: false,
    });
    expect(resolveHeader("/tasks")).toMatchObject({
      variant: "subpage",
      title: "Tasks",
      showBack: false,
    });
    expect(resolveHeader("/menu")).toMatchObject({
      variant: "subpage",
      title: "Menu",
      showBack: false,
    });
  });

  it("titles a top-level sub-page from the page map", () => {
    expect(resolveHeader("/checklists")).toMatchObject({
      variant: "subpage",
      title: "Checklists",
    });
  });

  it("titles an exact nested page and points back at its parent", () => {
    const resolved = resolveHeader("/checklists/templates");
    expect(resolved.variant).toBe("subpage");
    expect(resolved.title).toBe("Templates");
    expect(resolved.backHref).toBe("/checklists");
  });

  it("inherits the section label for an unmapped nested route via longest prefix", () => {
    const resolved = resolveHeader("/training/grid/extra");
    expect(resolved.title).toBe("Station Grid");
    expect(resolved.backHref).toBe("/training/grid");
  });

  it("falls back to the section for an unmapped detail route", () => {
    const resolved = resolveHeader("/maintenance/abc-123");
    expect(resolved.title).toBe("Maintenance");
    expect(resolved.backHref).toBe("/maintenance");
  });

  it("uses the nearest nav destination as the fallback for detail routes without an index parent", () => {
    const resolved = resolveHeader("/catering/orders/order-123");
    expect(resolved.title).toBe("Pipeline");
    expect(resolved.backHref).toBe("/catering");
  });

  it("does not treat the home route as a prefix of every page", () => {
    expect(resolveHeader("/vendors").title).toBe("Vendors");
  });

  it("titles the Menu hub as a sub-page (not the home header variant)", () => {
    expect(resolveHeader("/menu")).toMatchObject({
      variant: "subpage",
      title: "Menu",
      backHref: "/",
    });
  });

  it("marks every non-primary nav destination as backable", () => {
    const primaryHrefs = new Set(PRIMARY_TABS.map((tab) => tab.href));
    for (const item of NAV_GROUPS.flatMap((group) => group.items)) {
      expect(resolveHeader(item.href).showBack, `${item.href} backability`).toBe(
        !primaryHrefs.has(item.href),
      );
    }
  });

  it("titles the first-shift guide as a sub-page that backs out to Home", () => {
    expect(resolveHeader("/guide")).toMatchObject({
      variant: "subpage",
      title: "First-shift guide",
      backHref: "/",
      showBack: true,
    });
  });

  it("keeps the guide in the page map but out of the sidebar rows", () => {
    expect(findNavItem("/guide")).toMatchObject({ label: "First-shift guide", hidden: true });
    expect(allItems(visibleNavGroups(null))).not.toContain("/guide");
    expect(allItems(visibleNavGroups(new Set<string>()))).not.toContain("/guide");
    expect(allItems(visibleNavGroups(new Set(navPermissionKeys())))).not.toContain("/guide");
  });

  it("leaves Home a single-destination group so its rail icon still navigates", () => {
    for (const allowed of [null, new Set<string>(), new Set(navPermissionKeys())]) {
      const home = visibleNavGroups(allowed).find((g) => g.label === "Home");
      expect(home?.items.map((i) => i.href)).toEqual(["/"]);
    }
  });

  it("never lets the sidebar treat a hidden route as the current item", () => {
    expect(activeNavHref("/guide")).toBeNull();
    expect(activeNavHref("/guide", visibleNavGroups(null))).toBeNull();
    expect(activeNavGroupLabel("/guide")).toBeNull();
  });

  it("resolves the live Setups and Breaks routes", () => {
    expect(resolveHeader("/setups").title).toBe("Setup board");
    expect(resolveHeader("/setups/templates").title).toBe("Setup templates");
    expect(resolveHeader("/breaks").title).toBe("Breaks");
  });
});

describe("catering cancelled list", () => {
  it("is in the Catering group behind the same view key as its siblings", () => {
    const group = NAV_GROUPS.find((g) => g.label === "Catering");
    const item = group?.items.find((i) => i.href === "/catering/cancelled");
    expect(item).toBeDefined();
    expect(item?.permission).toBe("catering.view");
    expect(item?.permission).toBe(group?.items.find((i) => i.href === "/catering/history")?.permission);
  });

  it("resolves a titled, backable header", () => {
    expect(resolveHeader("/catering/cancelled")).toMatchObject({
      variant: "subpage",
      title: "Cancelled",
      showBack: true,
    });
  });

  it("is the one current item on its own page, not the Pipeline landing page", () => {
    expect(activeNavHref("/catering/cancelled")).toBe("/catering/cancelled");
    expect(activeNavGroupLabel("/catering/cancelled")).toBe("Catering");
  });

  it("shows to a viewer with catering.view and hides without it", () => {
    expect(allItems(visibleNavGroups(new Set(["catering.view"])))).toContain("/catering/cancelled");
    expect(allItems(visibleNavGroups(new Set<string>()))).not.toContain("/catering/cancelled");
  });
});

describe("catering drivers page", () => {
  it("sits right after Dispatch in the Catering group behind catering.view", () => {
    const hrefs = NAV_GROUPS.find((g) => g.label === "Catering")?.items.map((i) => i.href) ?? [];
    expect(hrefs.indexOf("/catering/drivers")).toBe(hrefs.indexOf("/catering/dispatch") + 1);
    expect(findNavItem("/catering/drivers")?.permission).toBe("catering.view");
  });

  it("resolves a titled header that backs out to the Catering pipeline", () => {
    expect(resolveHeader("/catering/drivers")).toMatchObject({
      variant: "subpage",
      title: "Drivers",
      backHref: "/catering",
      showBack: true,
    });
  });

  it("is the one current item on its own page, not the Pipeline landing page", () => {
    expect(activeNavHref("/catering/drivers")).toBe("/catering/drivers");
    expect(activeNavGroupLabel("/catering/drivers")).toBe("Catering");
  });
});

describe("cleaning groups, one per side", () => {
  const SIDES = [
    ["boh", "Cleaning: Back of house"],
    ["foh", "Cleaning: Front of house"],
  ] as const;
  const group = (label: string) => NAV_GROUPS.find((g) => g.label === label);

  it("has no single Cleaning group any more, only the two sides", () => {
    expect(NAV_GROUPS.some((g) => g.label === "Cleaning")).toBe(false);
    expect(NAV_GROUPS.filter((g) => g.label.startsWith("Cleaning")).map((g) => g.label)).toEqual(
      SIDES.map(([, label]) => label),
    );
  });

  describe.each(SIDES)("%s", (side, label) => {
    const base = `/cleaning/${side}`;

    it("lists Today, Week board, Found and fixed, Master list, Walkthrough, Stats in that order", () => {
      const rows = group(label)?.items.filter((i) => !i.hidden);
      expect(rows?.map((i) => [i.label, i.href])).toEqual([
        ["Today", base],
        ["Week board", `${base}/week`],
        ["Found and fixed", `${base}/finds`],
        ["Master list", `${base}/items`],
        ["Walkthrough", `${base}/walkthrough`],
        ["Stats", `${base}/stats`],
      ]);
    });

    it("gates every row on cleaning.complete except Stats, which needs cleaning.view_reports", () => {
      const rows = group(label)?.items.filter((i) => !i.hidden) ?? [];
      for (const row of rows) {
        expect(row.permission, row.href).toBe(row.href === `${base}/stats` ? "cleaning.view_reports" : "cleaning.complete");
      }
    });

    it("gives Today and Week board their own header titles", () => {
      // Today's parent path (/cleaning) only redirects back here, so its chevron goes Home.
      expect(resolveHeader(base)).toMatchObject({ variant: "subpage", title: "Today", backHref: "/", showBack: true });
      expect(resolveHeader(`${base}/week`)).toMatchObject({
        variant: "subpage",
        title: "Week board",
        backHref: base,
        showBack: true,
      });
    });

    it("gives Found and fixed and Stats their own header titles, not Today", () => {
      expect(resolveHeader(`${base}/finds`)).toMatchObject({ title: "Found and fixed", backHref: base, showBack: true });
      expect(resolveHeader(`${base}/stats`)).toMatchObject({ title: "Stats", backHref: base, showBack: true });
    });

    it("titles the print view as part of the week board and backs out to it", () => {
      expect(resolveHeader(`${base}/week/print`)).toMatchObject({ title: "Week board", backHref: `${base}/week` });
      expect(activeNavHref(`${base}/week/print`)).toBe(`${base}/week`);
    });

    it("titles settings as Cleaning settings, not Today, though it has no sidebar row", () => {
      // Without its own entry the side's prefix would title the page "Today".
      expect(resolveHeader(`${base}/settings`)).toMatchObject({
        variant: "subpage",
        title: "Cleaning settings",
        backHref: base,
        showBack: true,
      });
      expect(findNavItem(`${base}/settings`)).toMatchObject({ hidden: true });
      expect(allItems(visibleNavGroups(null))).not.toContain(`${base}/settings`);
      expect(allItems(visibleNavGroups(new Set(navPermissionKeys())))).not.toContain(`${base}/settings`);
      expect(activeNavGroupLabel(`${base}/settings`)).toBe(label);
    });

    it("highlights Today only on the side's landing page, never alongside a deeper page", () => {
      // /cleaning/<side>/week matches "/cleaning/<side>" by prefix too; only
      // the deeper page may be current, or Today and Week board both read as selected.
      expect(activeNavHref(base)).toBe(base);
      expect(activeNavHref(`${base}/week`)).toBe(`${base}/week`);
      expect(activeNavHref(`${base}/items`)).toBe(`${base}/items`);
      expect(activeNavHref(`${base}/items/abc-123`)).toBe(`${base}/items`);
      expect(activeNavHref(`${base}/walkthrough`)).toBe(`${base}/walkthrough`);
      expect(activeNavHref(`${base}/finds`)).toBe(`${base}/finds`);
      expect(activeNavHref(`${base}/stats`)).toBe(`${base}/stats`);
      expect(activeNavGroupLabel(`${base}/week`)).toBe(label);
      expect(activeNavGroupLabel(`${base}/stats`)).toBe(label);
    });
  });

  it("never lights up the other side's rows or group", () => {
    expect(activeNavHref("/cleaning/foh/week")).toBe("/cleaning/foh/week");
    expect(activeNavGroupLabel("/cleaning/foh/week")).toBe("Cleaning: Front of house");
    expect(activeNavGroupLabel("/cleaning/boh/week")).toBe("Cleaning: Back of house");
  });

  it("shows both sections to a viewer with cleaning.complete and hides them without it", () => {
    const visible = allItems(visibleNavGroups(new Set(["cleaning.complete"])));
    for (const [side] of SIDES) {
      for (const sub of ["", "/week", "/finds", "/items", "/walkthrough"]) {
        expect(visible).toContain(`/cleaning/${side}${sub}`);
      }
    }
    expect(visibleNavGroups(new Set<string>()).some((g) => g.label.startsWith("Cleaning"))).toBe(false);
  });

  it("shows Stats only to a viewer with cleaning.view_reports", () => {
    expect(allItems(visibleNavGroups(new Set(["cleaning.complete"])))).not.toContain("/cleaning/boh/stats");
    const reports = allItems(visibleNavGroups(new Set(["cleaning.view_reports"])));
    expect(reports).toContain("/cleaning/boh/stats");
    expect(reports).toContain("/cleaning/foh/stats");
    expect(reports).not.toContain("/cleaning/boh/finds");
    // The layout fans hasPermission out over these keys, so the new key must be in the set.
    expect(navPermissionKeys()).toContain("cleaning.view_reports");
  });
});

describe("initialsFromName", () => {
  it("takes up to two initials, uppercased", () => {
    expect(initialsFromName("dana cruz reyes")).toBe("DC");
    expect(initialsFromName("madonna")).toBe("M");
    expect(initialsFromName("  ")).toBe("");
  });
});

describe("avatarColor", () => {
  it("returns a palette entry and is stable per name", () => {
    const a = avatarColor("Jamie");
    const b = avatarColor("Jamie");
    expect(a).toEqual(b);
    expect(a).toHaveProperty("bg");
    expect(a).toHaveProperty("fg");
  });
});

describe("navPermissionKeys", () => {
  it("returns the distinct set of permission keys used to gate nav items", () => {
    const keys = navPermissionKeys();
    expect(new Set(keys).size).toBe(keys.length); // no duplicates
    // A sampling of gates that mirror the destination pages' requirePermission.
    expect(keys).toContain("reports.view");
    expect(keys).toContain("settings.manage");
    expect(keys).toContain("checklists.manage_templates");
    expect(keys).toContain("catering.view");
    expect(keys).toContain("setups.view");
    expect(keys).toContain("breaks.view");
    // Ungated items contribute no key.
    expect(keys).not.toContain("");
  });
});

describe("visibleNavGroups (S4 nav gating)", () => {
  it("shows every item when no permission set is provided (err toward showing)", () => {
    const hrefs = allItems(visibleNavGroups(null));
    const total = NAV_GROUPS.flatMap((g) => g.items).filter((i) => !i.hidden).length;
    expect(hrefs).toHaveLength(total);
    expect(hrefs).toContain("/reports");
    expect(hrefs).toContain("/settings");
    expect(hrefs).toContain("/setups");
    expect(hrefs).toContain("/setups/templates");
    expect(hrefs).toContain("/breaks");
    expect(NAV_GROUPS.map((group) => group.label)).toContain("Setups & Shifts");
  });

  it("keeps ungated items and drops gated items the user lacks", () => {
    // A base "Team Member": has the view/complete keys, lacks admin keys.
    const base = new Set([
      "people.view",
      "checklists.complete",
      "tasks.complete",
      "setups.view",
      "breaks.view",
      "ratings.view",
      "training.view",
      "waste.log",
      "vendors.view",
      "maintenance.request",
      "catering.view",
      "notifications.view",
    ]);
    const hrefs = allItems(visibleNavGroups(base));

    // Ungated items always show.
    expect(hrefs).toContain("/"); // Home
    expect(hrefs).toContain("/menu");
    expect(hrefs).toContain("/team");
    expect(hrefs).toContain("/tokens");
    expect(hrefs).toContain("/accountability");

    // Gated items the user CAN reach show.
    expect(hrefs).toContain("/checklists");
    expect(hrefs).toContain("/vendors-settings");
    expect(hrefs).toContain("/catering");
    expect(hrefs).toContain("/training/grid");

    // Dead-end admin items the user CANNOT reach are hidden.
    expect(hrefs).not.toContain("/reports");
    expect(hrefs).not.toContain("/settings");
    expect(hrefs).not.toContain("/settings/discord");
    expect(hrefs).not.toContain("/checklists/templates");
    expect(hrefs).not.toContain("/setups/templates");
  });

  it("drops a group entirely when all its items are gated away", () => {
    // No keys at all: the Reports group (single gated item) disappears.
    const groups = visibleNavGroups(new Set<string>());
    expect(groups.some((g) => g.label === "Reports")).toBe(false);
    // Home (ungated) survives.
    expect(groups.some((g) => g.label === "Home")).toBe(true);
  });

  it("shows an admin every gated item when they hold every key", () => {
    const all = new Set(navPermissionKeys());
    const hrefs = allItems(visibleNavGroups(all));
    const total = NAV_GROUPS.flatMap((g) => g.items).filter((i) => !i.hidden).length;
    expect(hrefs).toHaveLength(total);
  });
});

describe("isNavItemActive", () => {
  it("matches the exact route", () => {
    expect(isNavItemActive("/training", "/training")).toBe(true);
  });

  it("matches a route nested under the item", () => {
    expect(isNavItemActive("/training", "/training/grid")).toBe(true);
    expect(isNavItemActive("/maintenance", "/maintenance/abc-123")).toBe(true);
  });

  it("does not match a sibling route that merely shares a prefix string", () => {
    expect(isNavItemActive("/team", "/teams")).toBe(false);
    expect(isNavItemActive("/setups", "/setups-archive")).toBe(false);
  });

  it("only matches home exactly, so Home never lights up everywhere", () => {
    expect(isNavItemActive("/", "/")).toBe(true);
    expect(isNavItemActive("/", "/vendors")).toBe(false);
  });
});

describe("activeNavHref", () => {
  it("picks the deepest match so an ancestor page is not also current", () => {
    // /catering/confirm matches "/catering" by prefix too; only the exact page
    // may be highlighted, or both Pipeline and Confirmation Calls go red.
    expect(activeNavHref("/catering/confirm")).toBe("/catering/confirm");
    expect(activeNavHref("/checklists/templates")).toBe("/checklists/templates");
    expect(activeNavHref("/people/org-chart")).toBe("/people/org-chart");
  });

  it("falls back to the section landing page for an unmapped detail route", () => {
    expect(activeNavHref("/catering/orders/abc-123")).toBe("/catering");
    expect(activeNavHref("/maintenance/abc-123")).toBe("/maintenance");
  });

  it("matches the landing page itself when that is the route", () => {
    expect(activeNavHref("/catering")).toBe("/catering");
  });

  it("returns null when nothing in the map matches", () => {
    expect(activeNavHref("/nowhere")).toBeNull();
  });

  it("never returns home for a non-home route", () => {
    expect(activeNavHref("/vendors")).toBe("/vendors");
    expect(activeNavHref("/")).toBe("/");
  });
});

describe("activeNavGroupLabel", () => {
  it("finds the group holding a top-level route", () => {
    expect(activeNavGroupLabel("/vendors")).toBe("Vendors");
    expect(activeNavGroupLabel("/")).toBe("Home");
  });

  it("finds the group holding a nested route", () => {
    expect(activeNavGroupLabel("/checklists/templates")).toBe("Checklists");
    expect(activeNavGroupLabel("/settings/discord")).toBe("Settings");
  });

  it("prefers the longest matching href when two items overlap", () => {
    // Both /people and /people/org-chart match; the longer one wins, and both
    // happen to sit in People — the tie-break matters where they differ.
    expect(activeNavGroupLabel("/people/org-chart")).toBe("People");
    expect(activeNavGroupLabel("/training/grid")).toBe("Training");
  });

  it("still resolves an unmapped detail route via its section prefix", () => {
    expect(activeNavGroupLabel("/maintenance/abc-123")).toBe("Maintenance");
  });

  it("returns null when nothing in the map matches", () => {
    expect(activeNavGroupLabel("/nowhere")).toBeNull();
  });

  it("only considers the groups it is given, so gated-away sections never win", () => {
    const visible = visibleNavGroups(new Set<string>());
    // /reports is gated away for a user with no keys.
    expect(activeNavGroupLabel("/reports", visible)).toBeNull();
    expect(activeNavGroupLabel("/reports")).toBe("Reports");
  });
});

describe("nav group icons", () => {
  it("gives every group an icon so the collapsed rail can render it", () => {
    for (const group of NAV_GROUPS) {
      expect(group.icon, `${group.label} is missing an icon`).toBeTruthy();
    }
  });
});

describe("People > Rollout entry", () => {
  it("is gated by people.manage and hidden from base roles", () => {
    const item = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.href === "/people/rollout");
    expect(item).toMatchObject({ label: "Rollout", permission: "people.manage" });
    expect(allItems(visibleNavGroups(new Set(["people.view"])))).not.toContain("/people/rollout");
    expect(allItems(visibleNavGroups(new Set(["people.manage"])))).toContain("/people/rollout");
  });

  it("resolves its header and active state without lighting up the roster", () => {
    expect(resolveHeader("/people/rollout")).toMatchObject({ title: "Rollout", backHref: "/people" });
    expect(activeNavHref("/people/rollout")).toBe("/people/rollout");
    expect(activeNavGroupLabel("/people/rollout")).toBe("People");
  });
});

describe("People > Schedule emails entry", () => {
  it("is gated by people.manage and hidden from base roles", () => {
    const item = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.href === "/people/schedule-emails");
    expect(item).toMatchObject({ label: "Schedule emails", permission: "people.manage" });
    expect(allItems(visibleNavGroups(new Set(["people.view"])))).not.toContain("/people/schedule-emails");
    expect(allItems(visibleNavGroups(new Set(["people.manage"])))).toContain("/people/schedule-emails");
  });

  it("resolves its header and active state without lighting up the roster", () => {
    expect(resolveHeader("/people/schedule-emails")).toMatchObject({
      title: "Schedule emails",
      backHref: "/people",
    });
    expect(activeNavHref("/people/schedule-emails")).toBe("/people/schedule-emails");
  });
});
