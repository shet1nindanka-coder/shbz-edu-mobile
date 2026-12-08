// Pure decisions of the developer panel (docs/spec/07-developer-content.md §1.9 as changed by
// 91-sync-developer C4–C6; the site's `/developer/panel`): header chips, the «Сейчас» and «Платформа» stat
// blocks, the four real AI budgets, the service actions and the broadcast form. Dates are shown in the
// device zone. No React, no RN — covered by tests/developer-panel-logic.test.ts.
import type { AiBudgetKey, AiBudgetUsage, BroadcastRequest, DeveloperPanelStats, Locale, PanelAction } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { aiBudgetPercent, formatRubAmount } from '@/domain/developer-stats';
import { formatFileSize } from '@/domain/files';
import { zonedDayKey, zonedYear, type DisplayZone } from '@/domain/time-zone';
import { format, intlLocaleOf, type Dictionary } from '@/lib/i18n';

type DevPanelDict = Dictionary['planner']['devPanel'];

/** Above this the storage chip turns yellow (512 MiB) — the site's `STORAGE_WARN_BYTES`. */
export const STORAGE_WARN_BYTES = 512 * 1024 * 1024;
/** Share of the daily limit from which a budget warns (the site's bar turns red at 80 %). */
export const BUDGET_WARN_PERCENT = 80;

// ───────────────────────────── short dates ─────────────────────────────

/**
 * «24 нояб., 16:00» — the short date-time of the panel and the journal rows in the display zone (docs/design/
 * glass-over-paper.md §1a): no year inside the current year, no seconds. With `timeOnlyToday` an instant of
 * today is the time alone («17:32»). The full date is in the entry's detail.
 */
export function shortDateTime(value: string, now: number, locale: Locale, zone: DisplayZone, timeOnlyToday = false): string {
  const day = formatInZone(value, 'dayMonthShort', locale, zone);
  const time = formatInZone(value, 'time', locale, zone);
  if (day === null || time === null) return '';
  if (timeOnlyToday && zonedDayKey(value, zone) === zonedDayKey(now, zone)) return time;
  const year = zonedYear(value, zone);
  return year === zonedYear(now, zone) ? `${day}, ${time}` : `${day} ${year}, ${time}`;
}

// ───────────────────────────── real AI budgets ─────────────────────────────

export type BudgetRow = {
  key: AiBudgetKey;
  used: number;
  limit: number;
  percent: number;
  /** `out` — the next request is refused; `warn` — 80 % and more is spent. */
  state: 'ok' | 'warn' | 'out';
  resetAt: string;
};

/**
 * Rows of «Дневные бюджеты ИИ»: the four bucket counters that really decide a refusal (homework checks,
 * lesson submissions, plans with homework edits, portraits), in the server's order.
 */
export function budgetRows(budgets: readonly AiBudgetUsage[] | undefined): BudgetRow[] {
  return (budgets ?? []).map((budget) => {
    const percent = aiBudgetPercent(budget.used, budget.limit);
    const state = budget.limit > 0 && budget.used >= budget.limit ? 'out' : percent >= BUDGET_WARN_PERCENT ? 'warn' : 'ok';
    return { key: budget.key, used: budget.used, limit: budget.limit, percent, state, resetAt: budget.resetAt };
  });
}

/** The busiest budget (the site's `mostLoadedAiBudget`): the first of the highest share. */
export function busiestBudget(rows: readonly BudgetRow[]): BudgetRow | null {
  let worst: BudgetRow | null = null;
  for (const row of rows) if (!worst || row.percent > worst.percent) worst = row;
  return worst;
}

// ───────────────────────────── header chips ─────────────────────────────

export type PanelChip = { key: 'queue' | 'budget' | 'stale' | 'storage'; label: string; tone: 'green' | 'yellow' | 'muted' };

/**
 * The chips next to the panel tabs, as the site's: the check queue (always green), the busiest AI budget
 * (yellow from 80 %), stale checks (only when there are any) and the storage (yellow above 512 MiB).
 */
export function panelChips(stats: DeveloperPanelStats, budgets: readonly BudgetRow[], t: DevPanelDict, locale: Locale): PanelChip[] {
  const chips: PanelChip[] = [{ key: 'queue', label: format(t.chipQueue, { n: stats.queueLength }), tone: 'green' }];
  const busiest = busiestBudget(budgets);
  if (busiest) {
    chips.push({
      key: 'budget',
      label: format(t.chipBudget, { name: t.status.budgets[busiest.key].label, used: busiest.used, limit: busiest.limit }),
      tone: busiest.percent >= BUDGET_WARN_PERCENT ? 'yellow' : 'green',
    });
  }
  if (stats.staleChecks > 0) chips.push({ key: 'stale', label: format(t.chipStale, { n: stats.staleChecks }), tone: 'yellow' });
  chips.push({
    key: 'storage',
    label: format(t.chipStorage, { size: formatFileSize(stats.filesSizeBytes, locale) }),
    tone: stats.filesSizeBytes > STORAGE_WARN_BYTES ? 'yellow' : 'muted',
  });
  return chips;
}

// ───────────────────────────── status blocks ─────────────────────────────

export type StatTileKey =
  | 'queue'
  | 'aiQueue'
  | 'liveLessons'
  | 'staleChecks'
  | 'aiCost'
  | 'students'
  | 'teachers'
  | 'topics'
  | 'files'
  | 'lastRetention';

export type StatTile = {
  key: StatTileKey;
  label: string;
  value: string;
  /** The site's line under the value. */
  hint?: string;
  /** Takes the whole row and uses the smaller value size: its value is a date-time, not a counter. */
  wide: boolean;
  /** The value signals a problem (stale checks). */
  attention?: boolean;
};

/** «Сейчас» and «Платформа» of the Status tab, in the site's order. */
export function statSections(
  stats: DeveloperPanelStats,
  t: DevPanelDict,
  locale: Locale,
  zone: DisplayZone,
): { now: StatTile[]; platform: StatTile[] } {
  const s = t.status;
  const intl = intlLocaleOf(locale);
  return {
    now: [
      { key: 'queue', label: s.queue, value: String(stats.queueLength), hint: s.queueHint, wide: false },
      { key: 'aiQueue', label: s.aiQueue, value: String(stats.aiQueueLength), hint: s.aiQueueHint, wide: false },
      { key: 'liveLessons', label: s.liveLessons, value: String(stats.liveLessons), hint: s.liveLessonsHint, wide: false },
      {
        key: 'staleChecks',
        label: s.staleChecks,
        value: String(stats.staleChecks),
        hint: stats.staleChecks > 0 ? s.staleChecksHint : s.staleChecksNone,
        wide: false,
        attention: stats.staleChecks > 0,
      },
      {
        key: 'aiCost',
        label: s.aiCost,
        value: formatRubAmount(stats.aiCostDayRub, intl),
        hint: format(s.aiCostHint, { amount: formatRubAmount(stats.aiCostMonthRub, intl) }),
        wide: false,
      },
    ],
    platform: [
      { key: 'students', label: s.students, value: String(stats.studentsCount), wide: false },
      { key: 'teachers', label: s.teachers, value: String(stats.teachersCount), wide: false },
      { key: 'topics', label: s.topics, value: String(stats.topicsCount), hint: format(s.topicsHint, { n: stats.numbersCount }), wide: false },
      { key: 'files', label: s.files, value: String(stats.filesCount), hint: formatFileSize(stats.filesSizeBytes, locale), wide: false },
      {
        key: 'lastRetention',
        label: s.lastRetention,
        value: formatInZone(stats.lastRetentionAt, 'dateTime', locale, zone) ?? t.retentionNever,
        wide: true,
      },
    ],
  };
}

// ───────────────────────────── service actions ─────────────────────────────

type ActionsDict = DevPanelDict['actions'];

/**
 * Which actions ask before running. The site asks for none; the spec proposes a confirmation for exactly
 * these two (07 §1.9 phone mapping, §7 item 12) — see the SPEC-GAP note in actions-tab.tsx.
 */
export type ActionConfirm = 'resetBudget' | 'unfreeze';

export type PanelActionRow = {
  action: PanelAction;
  label: keyof ActionsDict;
  hint: keyof ActionsDict;
  confirm: ActionConfirm | null;
};

/** The five service buttons in the site's order. */
export const PANEL_ACTION_ROWS: readonly PanelActionRow[] = [
  { action: 'test-ai', label: 'testAi', hint: 'testAiHint', confirm: null },
  { action: 'run-retention', label: 'retention', hint: 'retentionHint', confirm: null },
  { action: 'reset-ai-budget', label: 'resetBudget', hint: 'resetBudgetHint', confirm: 'resetBudget' },
  { action: 'unfreeze-checks', label: 'unfreeze', hint: 'unfreezeHint', confirm: 'unfreeze' },
  { action: 'flush-caches', label: 'flush', hint: 'flushHint', confirm: null },
];

// ───────────────────────────── broadcast ─────────────────────────────

export const BROADCAST_TITLE_MAX = 120;
export const BROADCAST_BODY_MAX = 300;

export type BroadcastMode = 'all' | 'selected';
export type BroadcastStudent = { id: string; name: string };

/** Students whose name contains the query (case-insensitive); a blank query keeps everyone. */
export function filterRecipients<T extends BroadcastStudent>(students: readonly T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  return needle ? students.filter((student) => student.name.toLowerCase().includes(needle)) : [...students];
}

/** Picked students in the order of the full list (by name), dropping ids that left the list. */
export function pickedStudents<T extends BroadcastStudent>(students: readonly T[], pickedIds: readonly string[]): T[] {
  const picked = new Set(pickedIds);
  return students.filter((student) => picked.has(student.id));
}

export function toggleRecipient(pickedIds: readonly string[], id: string): string[] {
  return pickedIds.includes(id) ? pickedIds.filter((picked) => picked !== id) : [...pickedIds, id];
}

/**
 * The site's title field is `required`: an empty title never leaves the form. Everything else (a blank
 * title made of spaces, "selected" with nobody picked) is answered by the server with `ok: false`.
 */
export function canSubmitBroadcast(title: string): boolean {
  return title.length > 0;
}

/** Body of `POST /developer/broadcast`; the server trims and cuts the texts itself. */
export function broadcastRequest(input: { title: string; body: string; mode: BroadcastMode; pickedIds: readonly string[] }): BroadcastRequest {
  const request: BroadcastRequest = { title: input.title, toAll: input.mode === 'all' };
  if (input.body.trim()) request.body = input.body;
  if (input.mode === 'selected') request.recipientIds = [...input.pickedIds];
  return request;
}
