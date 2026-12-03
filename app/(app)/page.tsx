import Link from "next/link";
import { ClipboardCheck, Coins } from "lucide-react";

import {
  HScroll,
  ListRow,
  MetricCard,
  SectionCard,
  StatTile,
  StatusBadge,
} from "@/components/mobile";
import { FirstRunGuideCard } from "@/components/home/first-run-guide-card";
import { MyDeliveriesCard } from "@/components/home/my-deliveries-card";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { BoardOrder } from "@/app/(app)/catering/drivers/logic";
import { loadMyDeliveries } from "@/app/(app)/catering/drivers/queries";
import { transactionKindLabel } from "@/app/(app)/tokens/logic";
import { canPlanCleaning } from "@/app/(app)/cleaning/queries";
import { SIDES, SIDE_LABEL, cleaningPath, sideOf, type Side } from "@/app/(app)/cleaning/sides";
import { trendPoints } from "@/app/(app)/cleaning/stats";
import { addDays } from "@/app/(app)/cleaning/week-logic";
import { hasPermission } from "@/lib/auth/permissions";
import type { Database } from "@/lib/db/types";
import { createClient } from "@/lib/supabase/server";
import { getBalance, getRecentTransactions } from "@/lib/tokens/ledger";
import { APP_FEATURES, isEventFeatureEnabled } from "@/lib/features";
import { storeLocalDate } from "@/lib/time";

function todayIso(): string {
  return storeLocalDate();
}

export interface HomeTaskSummary {
  openCount: number;
  overdueCount: number;
  titles: string[];
}

export interface CompletionSummary {
  completed: number;
  total: number;
  pct: number;
}

export interface TaskScopeSummary {
  assigned: number;
  overdue: number;
}

export interface ActivitySummary {
  unreadCount: number;
  priorityCount: number;
}

export interface HomeTokenActivityRow {
  id: string;
  label: string;
  delta: number;
}

const OPEN_TASK_STATUSES = new Set(["pending", "overdue"]);

/**
 * Notification kinds surfaced as "priority" on the home Activity card: the
 * ones a person is personally affected by and should not miss (a subset of
 * NOTIFIABLE_EVENT_KEYS, lib/notify/templates.ts). Purely a display grouping
 * for this card, not a delivery or permission rule.
 */
export const PRIORITY_NOTIFICATION_KINDS = new Set([
  "infraction_issued",
  "disciplinary_triggered",
  "follow_up_assigned",
  "reward_claim",
]);

/** Pure task-summary builder for the "To-Dos Today" card (FIQ parity R27). */
export function summarizeTasks(
  tasks: { title: string; status: string }[],
): HomeTaskSummary {
  const open = tasks.filter((t) => OPEN_TASK_STATUSES.has(t.status));
  return {
    openCount: open.length,
    overdueCount: tasks.filter((t) => t.status === "overdue").length,
    titles: open.slice(0, 3).map((t) => t.title),
  };
}

/**
 * Pure x/y + "% Completed" summarizer shared by the Checklists and Tasks
 * scoreboard tiles: how many of today's items are in `completedStatus`.
 */
export function summarizeCompletion(
  statuses: string[],
  completedStatus = "completed",
): CompletionSummary {
  const total = statuses.length;
  const completed = statuses.filter((s) => s === completedStatus).length;
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  return { completed, total, pct };
}

/** Pure "assigned / overdue" counter for the Assigned Tasks card's tiles. */
export function summarizeTaskScope(tasks: { status: string }[]): TaskScopeSummary {
  const open = tasks.filter((t) => OPEN_TASK_STATUSES.has(t.status));
  return {
    assigned: open.length,
    overdue: open.filter((t) => t.status === "overdue").length,
  };
}

/** Counts the signed-in user's own not-yet-acknowledged disciplinary actions. */
export function countActiveDisciplinaryActions(actions: { status: string }[]): number {
  return actions.filter((a) => a.status === "pending").length;
}

/** Unread / priority-unread counts for the home Activity card. */
export function summarizeActivity(
  notifications: { kind: string; read_at: string | null }[],
): ActivitySummary {
  const unread = notifications.filter((n) => n.read_at === null);
  return {
    unreadCount: unread.length,
    priorityCount: unread.filter((n) => PRIORITY_NOTIFICATION_KINDS.has(n.kind)).length,
  };
}

export interface CleaningHalfSummary {
  done: number;
  total: number;
}

/**
 * Today's AM and PM cleans for the home Cleaning card
 * (docs/CLEANING-PLAN.md "How a week runs" step 3: the lists show "on the
 * Cleaning screen and on Home"). Same rule as the Today screen
 * (today-view progressText): skipped cleans are not owed today, and a clean
 * a planner sent back leaves the count because its redo is its own clean on
 * the next shift, so Home and the Today screens always show the same numbers.
 */
export function summarizeCleaningToday(
  rows: { half: string; status: string; rejected_at: string | null }[],
): { am: CleaningHalfSummary; pm: CleaningHalfSummary } {
  const half = (which: string): CleaningHalfSummary => {
    const owed = rows.filter((r) => r.half === which && r.status !== "skipped" && r.rejected_at === null);
    const done = owed.filter((r) => r.status === "done" || r.status === "not_needed").length;
    return { done, total: owed.length };
  };
  return { am: half("am"), pm: half("pm") };
}

/** A clean with the side of its area, as the Home query nests it (clean, item, area). */
export interface CleaningTodayRow {
  half: string;
  status: string;
  rejected_at: string | null;
  item: { zone: { side: string } | null } | null;
}

export type CleaningTodayBySide = Partial<Record<Side, { am: CleaningHalfSummary; pm: CleaningHalfSummary }>>;

/**
 * Today's AM and PM progress for each side, through summarizeCleaningToday so
 * Home and the Today screens count the same way. A side with nothing planned
 * today is left out. A clean whose item or area cannot be resolved counts for
 * back of house, the module's default, so it is never dropped from both.
 */
export function summarizeCleaningTodayBySide(rows: CleaningTodayRow[]): CleaningTodayBySide {
  const result: CleaningTodayBySide = {};
  for (const side of SIDES) {
    const summary = summarizeCleaningToday(rows.filter((row) => sideOf(row.item?.zone?.side) === side));
    if (summary.am.total + summary.pm.total > 0) result[side] = summary;
  }
  return result;
}

function cleaningTone(summary: CleaningHalfSummary): "success" | "warning" | "neutral" {
  if (summary.total === 0) return "neutral";
  return summary.done >= summary.total ? "success" : "warning";
}

export interface StoreTrendSummary {
  pct: number;
  /** "Oct 26", the Monday the week starts. */
  weekLabel: string;
  /** The week is still running, so the percent covers only the days closed so far. */
  partial: boolean;
}

/**
 * The store's cleaning on-time % for the Home card, from cleaning_store_trend
 * (docs/CLEANING-PLAN.md "Decisions": Metrics, "Team members see only the
 * store trend on Home"). Shows the latest week that has ended with cleans
 * owed; before one exists (the first week the module runs) it shows the
 * current week so far and says so. A week has ended once Saturday, the last
 * open day, is behind us, so on Sunday the week just worked already counts.
 * Null hides the card: no history yet, or nothing owed.
 */
export function summarizeStoreTrend(
  rows: { week_start: string; owed: number; on_time: number; missed: number }[],
  today: string,
): StoreTrendSummary | null {
  const scored = trendPoints(rows)
    .filter((point) => point.owed > 0 && point.pct !== null)
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const ended = scored.filter((point) => addDays(point.weekStart, 5) < today);
  const pick = ended.at(-1) ?? scored.at(-1);
  if (!pick || pick.pct === null) return null;
  return { pct: pick.pct, weekLabel: pick.label, partial: ended.length === 0 };
}

type Client = SupabaseClient<Database>;

/**
 * Counts only: the function returns no items and no names, which is why every
 * signed-in user may call it while the assignments stay leaders-only.
 */
async function loadStoreTrend(supabase: Client) {
  const { data, error } = await supabase.rpc("cleaning_store_trend", { p_weeks: 2 });
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Formats recent token_transactions for the home Tokens card's short list. */
export function summarizeTokenActivity(
  transactions: { id: string; delta: number; kind: string; note: string | null }[],
): HomeTokenActivityRow[] {
  return transactions.map((t) => ({
    id: t.id,
    label: t.note && t.note.trim().length > 0 ? t.note : transactionKindLabel(t.kind),
    delta: t.delta,
  }));
}

/**
 * / (owned by the app-group -- FIQ parity R2). KitchenIQ-style home
 * dashboard: a scoreboard (checklists, active DAs, tasks), today's to-dos,
 * an activity summary, assigned-tasks tiles (to you / by you), and the
 * token balance with recent ledger activity. The AppShell (mounted by
 * app/(app)/layout.tsx) renders the home header/nav; this page only supplies
 * the content column.
 */
export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let checklists: CompletionSummary = { completed: 0, total: 0, pct: 0 };
  let activeDAs = 0;
  let tasksCompletion: CompletionSummary = { completed: 0, total: 0, pct: 0 };
  let todos: HomeTaskSummary = { openCount: 0, overdueCount: 0, titles: [] };
  let activity: ActivitySummary = { unreadCount: 0, priorityCount: 0 };
  let toYou: TaskScopeSummary = { assigned: 0, overdue: 0 };
  let byYou: TaskScopeSummary = { assigned: 0, overdue: 0 };
  let balance = 0;
  let tokenActivity: HomeTokenActivityRow[] = [];
  let myDeliveries: BoardOrder[] = [];
  let cleaning: CleaningTodayBySide = {};
  let storeTrend: StoreTrendSummary | null = null;

  if (user) {
    const today = todayIso();

    const [
      { data: checklistRuns },
      { data: disciplinaryActions },
      { data: tasksToday },
      { data: notifications },
      balanceResult,
      recentTransactions,
      deliveriesToday,
      { data: cleans },
      canComplete,
      canPlan,
      trendRows,
    ] = await Promise.all([
      supabase.from("checklist_runs").select("status").eq("run_date", today),
      supabase.from("disciplinary_actions").select("status").eq("user_id", user.id),
      (APP_FEATURES.setups
        ? supabase
            .from("tasks")
            .select("title, status, assigned_user_id, created_by")
            .eq("date", today)
        : supabase
        .from("tasks")
        .select("title, status, assigned_user_id, created_by")
        .eq("date", today)
        .neq("kind", "lead_duty")),
      supabase.from("notifications").select("kind, read_at").eq("user_id", user.id),
      getBalance(user.id, supabase),
      getRecentTransactions(user.id, 5, supabase),
      // An extra card on top of Home: a failed read (or a database that has
      // not caught up yet) hides the card instead of breaking the page.
      loadMyDeliveries(supabase, user.id, today).catch((error) => {
        console.error("home: could not load today's deliveries", error);
        return [] as BoardOrder[];
      }),
      // RLS returns these only to leaders and planners; everyone else gets
      // an empty list and no card.
      // The side comes with each row (clean, item, area), so no second lookup
      // and no unbounded read of the master list.
      supabase
        .from("cleaning_assignments")
        .select("half, status, rejected_at, item:cleaning_items(zone:cleaning_zones(side))")
        .eq("date", today),
      hasPermission("cleaning.complete"),
      canPlanCleaning(supabase),
      // For everyone, team members included. Like the deliveries card, a
      // failed read hides the card instead of breaking Home.
      loadStoreTrend(supabase).catch((error) => {
        console.error("home: could not load the store cleaning trend", error);
        return [] as Awaited<ReturnType<typeof loadStoreTrend>>;
      }),
    ]);

    checklists = summarizeCompletion((checklistRuns ?? []).map((r) => r.status));
    activeDAs = countActiveDisciplinaryActions(disciplinaryActions ?? []);

    const activeTasks = (tasksToday ?? []).filter((t) => t.status !== "cancelled");
    tasksCompletion = summarizeCompletion(activeTasks.map((t) => t.status));

    const assignedToMe = activeTasks.filter((t) => t.assigned_user_id === user.id);
    const createdByMe = activeTasks.filter((t) => t.created_by === user.id);
    todos = summarizeTasks(assignedToMe);
    toYou = summarizeTaskScope(assignedToMe);
    byYou = summarizeTaskScope(createdByMe);

    activity = summarizeActivity(
      (notifications ?? []).filter((notification) =>
        isEventFeatureEnabled(notification.kind),
      ),
    );
    balance = balanceResult;
    tokenActivity = summarizeTokenActivity(recentTransactions ?? []);
    myDeliveries = deliveriesToday;

    // The same readers as the Cleaning screens: leaders, plus anyone the
    // coordinator tag lets plan. A side is hidden on a day with no cleans
    // (Sunday, or before the first week is built) rather than showing 0 of 0.
    if (canComplete || canPlan) {
      cleaning = summarizeCleaningTodayBySide(cleans ?? []);
    }

    storeTrend = summarizeStoreTrend(trendRows, today);
  }

  return (
    <div className="mx-auto flex max-w-[480px] flex-col gap-4">
      {/* PWA-F3: the home screen's wordmark lives in the header as a <span>, so
          the content column had no top-level heading. This gives assistive tech
          a page-level h1 without changing the visual layout. */}
      <h1 className="sr-only">Home</h1>
      <FirstRunGuideCard />
      <MyDeliveriesCard orders={myDeliveries} />
      <HScroll>
        <MetricCard
          className="w-36"
          title="Checklists"
          value={`${checklists.completed}/${checklists.total}`}
          subline={`${checklists.pct}% Completed`}
        />
        <MetricCard
          className="w-36"
          title="Active DAs"
          value={<span className="text-danger">{activeDAs}</span>}
        />
        <MetricCard
          className="w-36"
          title="Tasks"
          value={`${tasksCompletion.completed}/${tasksCompletion.total}`}
          subline={`${tasksCompletion.pct}% Completed`}
        />
        {storeTrend ? (
          <MetricCard
            className="w-40"
            title="Cleaning on time"
            value={`${storeTrend.pct}%`}
            subline={`Week of ${storeTrend.weekLabel}${storeTrend.partial ? " so far" : ""}`}
          />
        ) : null}
      </HScroll>

      <SectionCard title="To-Dos Today" expandHref="/tasks" flush={todos.openCount > 0}>
        {todos.openCount === 0 ? (
          <p className="text-[15px] text-muted-ink">No To-Dos due Today.</p>
        ) : (
          <div className="divide-y divide-line">
            {todos.titles.map((title, i) => (
              <ListRow key={i} icon={ClipboardCheck} iconTone="accent" title={title} />
            ))}
            {todos.overdueCount > 0 && (
              <div className="px-4 py-3">
                <StatusBadge tone="danger" dot>
                  {todos.overdueCount} overdue
                </StatusBadge>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {SIDES.map((side) => {
        const progress = cleaning[side];
        if (!progress) return null;
        return (
          <SectionCard key={side} title={`Cleaning today: ${SIDE_LABEL[side]}`} expandHref={cleaningPath(side)}>
            <div className="grid grid-cols-2 gap-3">
              <StatTile
                value={`${progress.am.done}/${progress.am.total}`}
                label="AM done"
                tone={cleaningTone(progress.am)}
              />
              <StatTile
                value={`${progress.pm.done}/${progress.pm.total}`}
                label="PM done"
                tone={cleaningTone(progress.pm)}
              />
            </div>
          </SectionCard>
        );
      })}

      <SectionCard
        title="Activity"
        action={
          <Link href="/notifications" className="text-[13px] font-semibold text-accent">
            View all
          </Link>
        }
      >
        <div className="flex gap-3">
          <StatTile
            className="flex-1"
            value={activity.priorityCount}
            label="Priority"
            tone={activity.priorityCount > 0 ? "danger" : "neutral"}
          />
          <StatTile
            className="flex-1"
            value={activity.unreadCount}
            label="Unread"
            tone={activity.unreadCount > 0 ? "warning" : "neutral"}
          />
        </div>
      </SectionCard>

      <SectionCard title="Assigned Tasks" expandHref="/tasks">
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-[13px] font-semibold text-muted-ink">To you</p>
            <div className="grid grid-cols-2 gap-3">
              <StatTile value={toYou.assigned} label="Assigned" />
              <StatTile
                value={toYou.overdue}
                label="Overdue"
                tone={toYou.overdue > 0 ? "danger" : "neutral"}
              />
            </div>
          </div>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-muted-ink">By you</p>
            <div className="grid grid-cols-2 gap-3">
              <StatTile value={byYou.assigned} label="Assigned" />
              <StatTile
                value={byYou.overdue}
                label="Overdue"
                tone={byYou.overdue > 0 ? "danger" : "neutral"}
              />
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Tokens" expandHref="/tokens">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-warning-soft text-warning"
            >
              <Coins className="h-5 w-5" />
            </span>
            <span className="text-[30px] font-bold leading-none text-ink">{balance}</span>
          </div>
          {tokenActivity.length === 0 ? (
            <p className="text-[15px] text-muted-ink">No token activity yet.</p>
          ) : (
            <div className="flex flex-col divide-y divide-line">
              {tokenActivity.map((row) => (
                <div key={row.id} className="flex items-center justify-between py-2 text-[15px]">
                  <span className="text-ink">{row.label}</span>
                  <span
                    className={
                      row.delta >= 0
                        ? "font-semibold text-success"
                        : "font-semibold text-danger"
                    }
                  >
                    {row.delta >= 0 ? `+${row.delta}` : row.delta}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
