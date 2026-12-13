/**
 * Single source of truth for the app's nav skeleton, mirroring
 * ARCHITECTURE.md "Page map" exactly. Used to render the sidebar AND the
 * placeholder content of every route not yet built out (PLAN.md P0 #1).
 *
 * `owner` is the PLAN.md stream that builds the real page in P1/P2; "P0"
 * means this repo (People & Teams) already has a real implementation.
 */

import { SIDE_LABEL, cleaningPath, type Side } from "@/app/(app)/cleaning/sides";
import type { PermissionKey } from "@/lib/auth/permissions";
import { APP_FEATURES } from "@/lib/features";

export interface NavItem {
  href: string;
  label: string;
  description: string;
  owner: string;
  /**
   * Permission key gating this destination. When set, the nav only shows the
   * item to a user who holds the key — it mirrors the destination page's own
   * requirePermission(...) so the sidebar never offers a link that throws on
   * click (S4 dead-end fix). Items with no `permission` are visible to all.
   */
  permission?: PermissionKey;
  /**
   * A real route that has a page-map entry (so resolveHeader, findNavItem and
   * the back chevron know its title) but no row in the sidebar or mobile menu.
   * visibleNavGroups() drops these, and activeNavHref() never picks one. Why
   * not just list it: a second item turns a single-destination group into a
   * fold-out, and in the icon rail that makes the group's icon open the
   * sidebar instead of navigating (Home hit exactly that with /guide).
   */
  hidden?: boolean;
  /**
   * Where the header's back chevron goes when it is not the parent path. A
   * side's Today screen lives at /cleaning/boh, whose parent path /cleaning is
   * only a redirect back to it, so the chevron would loop on itself.
   */
  backHref?: string;
}

/**
 * Icon key for a nav group, resolved to a lucide component by the nav renderer
 * (components/shell/nav-links.tsx). Kept as a string here — the same trick
 * PRIMARY_TABS uses — so this module stays free of React/lucide imports and
 * remains plain data the logic tests can read.
 */
export type NavIconName =
  | "home"
  | "menu"
  | "checklists"
  | "tasks"
  | "cleaning"
  | "guest_recovery"
  | "setups"
  | "ratings"
  | "waste"
  | "accountability"
  | "rewards"
  | "team"
  | "people"
  | "training"
  | "vendors"
  | "maintenance"
  | "catering"
  | "reports"
  | "notifications"
  | "settings";

export interface NavGroup {
  label: string;
  /** Icon shown beside the group in the sidebar, and alone in the icon rail. */
  icon: NavIconName;
  items: NavItem[];
}

/**
 * One Cleaning section per side of the house (docs/CLEANING-PLAN.md "Front and
 * back of house"). The same screens, so the same six rows and the hidden
 * Settings entry, each under that side's path. Built from one function so the
 * two sections can never drift apart.
 */
function cleaningNavGroup(side: Side): NavGroup {
  const owner = "Cleaning";
  return {
    label: `Cleaning: ${SIDE_LABEL[side]}`,
    icon: "cleaning",
    items: [
      {
        href: cleaningPath(side),
        permission: "cleaning.complete",
        label: "Today",
        description: `Today's AM and PM cleans for ${SIDE_LABEL[side].toLowerCase()}; photograph each one done.`,
        owner,
        backHref: "/",
      },
      {
        href: cleaningPath(side, "week"),
        permission: "cleaning.complete",
        label: "Week board",
        description: "The week's cleans by day: move, skip or pull in; print the paper sheet.",
        owner,
      },
      {
        href: cleaningPath(side, "finds"),
        permission: "cleaning.complete",
        label: "Found and fixed",
        description: "Leaders' log of problems spotted and fixed on the spot, each with a photo.",
        owner,
      },
      {
        href: cleaningPath(side, "items"),
        permission: "cleaning.complete",
        label: "Master list",
        description: "Every cleanable item by zone with last and next clean; review walkthrough drafts.",
        owner,
      },
      {
        href: cleaningPath(side, "walkthrough"),
        permission: "cleaning.complete",
        label: "Walkthrough",
        description: "Camera: photograph items and tag zone and cadence.",
        owner,
      },
      {
        href: cleaningPath(side, "stats"),
        permission: "cleaning.view_reports",
        label: "Stats",
        description:
          "Shift-leader on-time and misses by month, completion by area, the trend and the most overdue cleans.",
        owner,
      },
      {
        // Planners reach it from the week board, so it has a title for the
        // header but no sidebar row. Without this entry the header would fall
        // back to the "Today" label via the side's prefix.
        href: cleaningPath(side, "settings"),
        permission: "cleaning.complete",
        label: "Cleaning settings",
        description: "Slot caps, which zones are on the board, and cleaning coordinators.",
        owner,
        hidden: true,
      },
    ],
  };
}

const SETUPS_AND_SHIFTS_ITEMS: NavItem[] = [
  ...(APP_FEATURES.setups
    ? [
        {
          href: "/setups",
          permission: "setups.view" as const,
          label: "Setup board",
          description:
            "Setup board (visual layout or list) by date/day-part; auto-place suggestions; create/assign/post; shift notes.",
          owner: "S3",
        },
        {
          href: "/setups/templates",
          permission: "setups.manage" as const,
          label: "Setup templates",
          description: "Manage setup templates, groups, positions, and the store layout editor.",
          owner: "S3",
        },
      ]
    : []),
  ...(APP_FEATURES.breaks
    ? [
        {
          href: "/breaks",
          permission: "breaks.view" as const,
          label: "Breaks",
          description: "Break manager: today's entitlements, sequence, authorize/start/complete, overdue alerts.",
          owner: "S3",
        },
      ]
    : []),
];

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Home",
    icon: "home",
    items: [
      {
        href: "/",
        label: "Home",
        description: "My positions today, my to-dos, token balance, feed highlights.",
        owner: "P2 wiring",
      },
      {
        // Ungated on purpose: any signed-in user can read it, and it needs an
        // entry here or the header falls back to the generic app name. Hidden
        // because it is reached from the Home card, not the sidebar, and a
        // second visible item would turn the Home group into a fold-out.
        href: "/guide",
        label: "First-shift guide",
        description: "Five steps for a new leader's first shift.",
        owner: "P2 wiring",
        hidden: true,
      },
    ],
  },
  {
    label: "Menu",
    icon: "menu",
    items: [
      {
        href: "/menu",
        label: "Menu",
        description:
          "Mobile nav hub behind the bottom Menu tab: send recognition and accountability actions, assign checklists/tasks, and browse available modules.",
        owner: "P2 wiring",
      },
    ],
  },
  {
    label: "Checklists",
    icon: "checklists",
    items: [
      {
        href: "/checklists",
        permission: "checklists.complete",
        label: "Checklists",
        description: "Today's runs to complete; run player UI.",
        owner: "S1",
      },
      {
        href: "/checklists/templates",
        permission: "checklists.manage_templates",
        label: "Templates",
        description: "Build/edit templates, sections, questions, schedules.",
        owner: "S1",
      },
    ],
  },
  {
    label: "Tasks",
    icon: "tasks",
    items: [
      {
        href: "/tasks",
        permission: "tasks.complete",
        label: "Tasks",
        description: "My tasks + shift pool; create ad-hoc tasks.",
        owner: "S2",
      },
    ],
  },
  cleaningNavGroup("boh"),
  cleaningNavGroup("foh"),
  {
    label: "Guest Recovery",
    icon: "guest_recovery",
    items: [
      {
        href: "/guest-recovery",
        permission: "guest_recovery.log",
        label: "Recoveries",
        description: "Guests owed missing items: who, what, and whether they were reached. Managers also see Stats.",
        owner: "Guest Recovery",
      },
      {
        href: "/guest-recovery/new",
        permission: "guest_recovery.log",
        label: "Log a missing order",
        description: "A guest called: pick what was missing and send them the link and QR.",
        owner: "Guest Recovery",
      },
      {
        href: "/guest-recovery/scan",
        permission: "guest_recovery.log",
        label: "Scan a code",
        description: "Scan a guest's QR code with the camera, or paste their link, to hand over what they are owed.",
        owner: "Guest Recovery",
      },
      {
        // A tab on Recoveries, not a row of its own, so it stays out of the menu.
        href: "/guest-recovery/reporting",
        permission: "guest_recovery.manage",
        label: "Stats",
        description: "Recoveries by month, what goes missing, when, who logged them, follow-through.",
        owner: "Guest Recovery",
        hidden: true,
      },
      {
        href: "/guest-recovery/menu",
        permission: "guest_recovery.manage",
        label: "Menu & settings",
        description: "The items leaders pick from, how long a code is good for, and who sends app guests their rewards.",
        owner: "Guest Recovery",
      },
    ],
  },
  ...(SETUPS_AND_SHIFTS_ITEMS.length > 0
    ? [{ label: "Setups & Shifts", icon: "setups" as const, items: SETUPS_AND_SHIFTS_ITEMS }]
    : []),
  {
    label: "Ratings",
    icon: "ratings",
    items: [
      {
        href: "/ratings",
        permission: "ratings.view",
        label: "Ratings",
        description: "Skills matrix (people x positions, color-coded), rate/re-rate flows, re-rate queue.",
        owner: "S4",
      },
    ],
  },
  {
    label: "Waste",
    icon: "waste",
    items: [
      {
        href: "/waste",
        permission: "waste.log",
        label: "Waste",
        description: "Quick waste logging; admin: categories/items.",
        owner: "S5",
      },
    ],
  },
  {
    label: "Accountability",
    icon: "accountability",
    items: [
      {
        href: "/accountability",
        label: "Accountability",
        description: "Issue infractions; my record; admin: types, ladder, period settings.",
        owner: "S6",
      },
    ],
  },
  {
    label: "Tokens & Rewards",
    icon: "rewards",
    items: [
      {
        href: "/rewards",
        label: "Rewards",
        description: "Store + claims; admin: manage rewards.",
        owner: "S7",
      },
      {
        href: "/tokens",
        label: "Tokens",
        description: "Balance, history, send tokens.",
        owner: "S7",
      },
    ],
  },
  {
    label: "Team",
    icon: "team",
    items: [
      {
        href: "/team",
        label: "Team Feed",
        description: "Feed (recognitions and top performers), likes/comments.",
        owner: "S7",
      },
    ],
  },
  {
    label: "People",
    icon: "people",
    items: [
      {
        href: "/people",
        permission: "people.view",
        label: "Roster",
        description: "Roster, profiles, roles & permissions, teams.",
        owner: "P0",
      },
      {
        href: "/people/org-chart",
        permission: "training.view",
        label: "Org Chart",
        description: "Editable org chart: tiers, goal counts, filled and vacant slots.",
        owner: "S4",
      },
      {
        href: "/people/rollout",
        permission: "people.manage",
        label: "Rollout",
        description: "Who has signed in, linked Discord, and turned on push.",
        owner: "P0",
      },
      {
        href: "/people/schedule-emails",
        permission: "people.manage",
        label: "Schedule emails",
        description: "Backup for when the scheduling app is down: email each person their week from the store's address.",
        owner: "P0",
      },
    ],
  },
  {
    label: "Training",
    icon: "training",
    items: [
      {
        href: "/training",
        permission: "training.view",
        label: "Passports",
        description: "My progress, all passports, trainer sign-offs, leader stamping; admin: passport items, courses.",
        owner: "S4",
      },
      {
        href: "/training/grid",
        permission: "training.view",
        label: "Station Grid",
        description: "Station grid: trainees by stations, click-to-cycle and score, phase averages.",
        owner: "S4",
      },
      {
        href: "/training/schedule",
        permission: "training.view",
        label: "Trainee Schedule",
        description: "Trainee week schedule: station + time + trainer per day, session tags, print view.",
        owner: "S4",
      },
      {
        href: "/training/graduates",
        permission: "training.view",
        label: "Graduates",
        description: "Graduates list and 30-day audits (PASS / PIP).",
        owner: "S4",
      },
      {
        href: "/training/pipelines",
        permission: "training.view",
        label: "Pipelines",
        description: "Masters and leadership stage pipelines with per-person progress.",
        owner: "S4",
      },
    ],
  },
  {
    label: "Vendors",
    icon: "vendors",
    items: [
      {
        href: "/vendors",
        permission: "vendors.view",
        label: "Vendors",
        description: "Vendor directory.",
        owner: "S8",
      },
      {
        href: "/vendors-settings",
        permission: "vendors.view",
        label: "Vendor Settings",
        description: "Add, edit, deactivate, reactivate, and delete vendors.",
        owner: "S8",
      },
    ],
  },
  {
    label: "Maintenance",
    icon: "maintenance",
    items: [
      {
        href: "/maintenance",
        permission: "maintenance.request",
        label: "Maintenance",
        description: "Submit requests; triage queue; work order board & detail (comments, photos, cost).",
        owner: "S8",
      },
      {
        href: "/maintenance/equipment",
        permission: "maintenance.request",
        label: "Equipment",
        description: "Equipment registry, unit pages with history, PM schedules.",
        owner: "S8",
      },
    ],
  },
  {
    label: "Catering",
    icon: "catering",
    items: [
      {
        href: "/catering",
        permission: "catering.view",
        label: "Pipeline",
        description: "Order pipeline board: stage columns, drag/dropdown moves, new-order intake.",
        owner: "S9",
      },
      {
        href: "/catering/week",
        permission: "catering.view",
        label: "This Week",
        description: "This Week calendar of upcoming orders.",
        owner: "S9",
      },
      {
        href: "/catering/confirm",
        permission: "catering.view",
        label: "Confirmation Calls",
        description: "Confirmation-call queue with per-order call checklist.",
        owner: "S9",
      },
      {
        href: "/catering/setup",
        permission: "catering.view",
        label: "FOH Setup",
        description: "FOH setup queue: auto-scaled setup checklists per order.",
        owner: "S9",
      },
      {
        href: "/catering/dispatch",
        permission: "catering.view",
        label: "Dispatch",
        description: "Pickup/delivery queue with handoff checklist.",
        owner: "S9",
      },
      {
        href: "/catering/drivers",
        permission: "catering.view",
        label: "Drivers",
        description:
          "Delivery driver reservations: orders by day with open ones first, driver picker, roster, escalation contact.",
        owner: "S9",
      },
      {
        href: "/catering/history",
        permission: "catering.view",
        label: "History",
        description: "Contacts, follow-ups due, order history with period filters.",
        owner: "S9",
      },
      {
        href: "/catering/cancelled",
        permission: "catering.view",
        label: "Cancelled",
        description: "Cancelled orders, newest first, each linking to its order page.",
        owner: "S9",
      },
      {
        href: "/catering/analytics",
        permission: "catering.view",
        label: "Analytics",
        description: "Catering volume, revenue, busiest days, top guests.",
        owner: "S9",
      },
      {
        href: "/catering/menu",
        permission: "catering.view",
        label: "Menu",
        description: "Menu item catalog admin (components, scaling rules).",
        owner: "S9",
      },
      {
        href: "/catering/stale",
        permission: "catering.override",
        label: "Stale orders",
        description: "Manager cleanup: close past-event orders in bulk with one logged reason.",
        owner: "S9",
      },
    ],
  },
  {
    label: "Reports",
    icon: "reports",
    items: [
      {
        href: "/reports",
        permission: "reports.view",
        label: "Reports",
        description: "Store dashboard + per-module reports, CSV export.",
        owner: "P2 reporting",
      },
    ],
  },
  {
    label: "Notifications",
    icon: "notifications",
    items: [
      {
        href: "/notifications",
        permission: "notifications.view",
        label: "Notifications",
        description: "Notification center.",
        owner: "S10",
      },
    ],
  },
  {
    label: "Settings",
    icon: "settings",
    items: [
      {
        href: "/settings",
        permission: "settings.manage",
        label: "Settings",
        description: "Day-parts, earning rules, store settings.",
        owner: "S10",
      },
      {
        href: "/settings/setup",
        permission: "settings.manage",
        label: "Store setup",
        description:
          "Every store value that shipped as a default, with its editor and a Mark confirmed toggle (docs/STORE-SETUP.md).",
        owner: "S10",
      },
      {
        href: "/settings/positions",
        permission: "settings.manage",
        label: "Positions",
        description: "Position groups and positions: the Ratings matrix columns and the Training stations.",
        owner: "S10",
      },
      {
        href: "/settings/rubrics",
        permission: "training.manage",
        label: "Rating rubrics",
        description: "Which stations get a 4-category rubric instead of a quick rating, and the category names.",
        owner: "S10",
      },
      {
        href: "/settings/discord",
        permission: "discord.manage",
        label: "Discord",
        description: "Register channel webhooks, map event routes, link members' Discord IDs.",
        owner: "S10",
      },
    ],
  },
];

export function findNavItem(href: string): NavItem | undefined {
  for (const group of NAV_GROUPS) {
    const item = group.items.find((i) => i.href === href);
    if (item) return item;
  }
  return undefined;
}

/**
 * The distinct permission keys used to gate nav items. The server layout
 * checks these against the current user (via hasPermission) and passes back
 * only the ones the user holds, so the two never drift from NAV_GROUPS.
 */
export function navPermissionKeys(): PermissionKey[] {
  const keys = new Set<PermissionKey>();
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.permission) keys.add(item.permission);
    }
  }
  return [...keys];
}

/**
 * Returns NAV_GROUPS with gated items the user can't reach removed, dropping
 * any group left with no visible items. `allowed` is the set of permission
 * keys the current user holds; pass `null` to show everything (the default
 * when no permission context is threaded, e.g. tests). Ungated items
 * (no `permission`) are always kept — err toward showing. Items marked
 * `hidden` are dropped in every case: they are routes, not menu rows.
 */
export function visibleNavGroups(allowed: ReadonlySet<string> | null): NavGroup[] {
  const groups: NavGroup[] = [];
  for (const group of NAV_GROUPS) {
    const items = group.items.filter(
      (item) =>
        !item.hidden && (!allowed || !item.permission || allowed.has(item.permission)),
    );
    if (items.length > 0) groups.push({ ...group, items });
  }
  return groups;
}

/**
 * Whether a nav item is the current route. Exact match, or the current path is
 * nested under it — except "/" which only matches exactly, so Home does not
 * light up on every page. Shared by the sidebar links and the group accordion
 * so "which link is highlighted" and "which group auto-opens" never disagree.
 */
export function isNavItemActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * The single best nav match for a route: every ancestor matches by prefix
 * (/catering/confirm matches both "/catering" and "/catering/confirm"), so the
 * longest href wins and is the only one treated as current.
 */
function bestNavMatch(
  pathname: string,
  groups: readonly NavGroup[],
): { group: NavGroup; item: NavItem } | null {
  let best: { group: NavGroup; item: NavItem } | null = null;
  for (const group of groups) {
    for (const item of group.items) {
      // A hidden item has no row to highlight, so it can never be "current".
      if (item.hidden) continue;
      if (!isNavItemActive(item.href, pathname)) continue;
      if (!best || item.href.length > best.item.href.length) {
        best = { group, item };
      }
    }
  }
  return best;
}

/**
 * The href of the one nav item to highlight as current, or null when nothing
 * matches. Callers compare against this rather than calling isNavItemActive per
 * item: prefix matching alone would light up a section landing page *and* the
 * sub-page inside it (on /catering/confirm, both "Pipeline" and "Confirmation
 * Calls" went red), which only became visible once groups started showing
 * their siblings.
 */
export function activeNavHref(
  pathname: string,
  groups: readonly NavGroup[] = NAV_GROUPS,
): string | null {
  return bestNavMatch(pathname, groups)?.item.href ?? null;
}

/**
 * The label of the group holding the current route, or null when nothing
 * matches. The sidebar uses this to auto-open the section you're standing in,
 * so the collapsed nav still shows you where you are.
 */
export function activeNavGroupLabel(
  pathname: string,
  groups: readonly NavGroup[] = NAV_GROUPS,
): string | null {
  return bestNavMatch(pathname, groups)?.group.label ?? null;
}

/**
 * The four primary destinations on the mobile bottom tab bar. Each is a real
 * route; "Menu" opens the /menu hub page (quick actions plus every module).
 * Kept here so the shell and any nav tests share one source of truth.
 */
export type PrimaryTabId = "home" | "team" | "tasks" | "menu";

export interface PrimaryTab {
  id: PrimaryTabId;
  label: string;
  /** Route to navigate to. */
  href: string;
  /** lucide-react icon name, resolved by the tab bar. */
  icon: "home" | "users" | "tasks" | "menu";
}

export const PRIMARY_TABS: PrimaryTab[] = [
  { id: "home", label: "Home", href: "/", icon: "home" },
  { id: "team", label: "Team", href: "/team", icon: "users" },
  { id: "tasks", label: "Tasks", href: "/tasks", icon: "tasks" },
  { id: "menu", label: "Menu", href: "/menu", icon: "menu" },
];

/**
 * Resolves the header title + variant for a pathname. The home variant (with
 * wordmark, store pill, avatar and bell) shows on the primary tab routes; every
 * other route is a sub-page with a back chevron and a bold title.
 *
 * Longest-prefix match against the page map so nested routes
 * (e.g. /people/roles) inherit their section's label without an exact entry.
 */
export interface ResolvedHeader {
  variant: "home" | "subpage";
  title: string;
  /** href to return to when the back chevron is pressed */
  backHref: string;
  /** Whether the sub-page header shows a back chevron. Primary tabs don't. */
  showBack: boolean;
}

const HOME_VARIANT_PATHS = new Set(["/"]);

/** Primary-tab routes: a bold title, no back chevron (you tab straight here). */
const PRIMARY_TITLE_PATHS: Record<string, string> = {
  "/team": "Team",
  "/tasks": "Tasks",
  "/menu": "Menu",
};

/** The parent path, used for the sub-page back chevron. "/a/b" -> "/a". */
function parentPath(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length <= 1) return "/";
  return "/" + segments.slice(0, -1).join("/");
}

export function resolveHeader(pathname: string): ResolvedHeader {
  if (HOME_VARIANT_PATHS.has(pathname)) {
    return { variant: "home", title: "Home", backHref: "/", showBack: false };
  }

  if (PRIMARY_TITLE_PATHS[pathname]) {
    return {
      variant: "subpage",
      title: PRIMARY_TITLE_PATHS[pathname],
      backHref: "/",
      showBack: false,
    };
  }

  const backHref = parentPath(pathname);

  const exact = findNavItem(pathname);
  if (exact) {
    return { variant: "subpage", title: exact.label, backHref: exact.backHref ?? backHref, showBack: true };
  }

  // Longest-prefix match for nested/detail routes so they inherit their
  // section's label without needing an exact page-map entry.
  let best: { item: NavItem; length: number } | null = null;
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.href === "/") continue;
      if (
        pathname.startsWith(item.href + "/") &&
        (!best || item.href.length > best.length)
      ) {
        best = { item, length: item.href.length };
      }
    }
  }

  if (best) {
    return {
      variant: "subpage",
      title: best.item.label,
      backHref: best.item.href,
      showBack: true,
    };
  }

  return { variant: "subpage", title: "FarmingdaleIQ", backHref, showBack: true };
}

/** Deterministic soft avatar background + readable text color from a name. */
export const AVATAR_PALETTE: { bg: string; fg: string }[] = [
  { bg: "#FDE7EB", fg: "#9C0F28" }, // accent-soft / red
  { bg: "#DBEAFE", fg: "#1E40AF" }, // blue
  { bg: "#DCFCE7", fg: "#166534" }, // green
  { bg: "#FEF3C7", fg: "#92400E" }, // amber
  { bg: "#EDE9FE", fg: "#5B21B6" }, // violet
  { bg: "#CFFAFE", fg: "#155E75" }, // cyan
  { bg: "#FCE7F3", fg: "#9D174D" }, // pink
  { bg: "#E0E7FF", fg: "#3730A3" }, // indigo
];

export function avatarColor(name: string): { bg: string; fg: string } {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function initialsFromName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
