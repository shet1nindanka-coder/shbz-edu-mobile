// Pure decisions of the developer panel (docs/spec/07-developer-content.md §1.9 as changed by
// 91-sync-developer C4–C6; the site's `/developer/panel`): the «Сейчас» and «Платформа» stat
// blocks, the four real AI budgets, the service actions and the broadcast form. Dates are shown in the
// device zone. No React, no RN — covered by tests/developer-panel-logic.test.ts.
import type { AiBudgetKey, AiBudgetUsage, BroadcastRequest, DeveloperPanelStats, Locale, PanelAction, PhotoRetentionQuestion } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { aiBudgetPercent, formatRubAmount } from '@/domain/developer-stats';
import { formatFileSize } from '@/domain/files';
import { namesakeIds, studentSearchMatcher } from '@/domain/student-list';
import { zonedDayKey, zonedYear, type DisplayZone } from '@/domain/time-zone';
import { format, intlLocaleOf, plural, type Dictionary } from '@/lib/i18n';
import type { IconName } from '@/ui';

type DevPanelDict = Dictionary['planner']['devPanel'];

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
  /** The site's line under the value that carries data («за 30 дней: 98,20 ₽», «42.8 МБ»): always shown. */
  hint?: string;
  /**
   * The site's line under the value that only explains the figure («открыты для работы прямо сейчас»): shown
   * under it only with hints on (docs/design/glass-over-paper.md §1a — a statistic is a figure and its name);
   * always spoken.
   */
  explanation?: string;
  /** Takes the whole row and uses the smaller value size: its value is a date-time, not a counter. */
  wide: boolean;
  /** The value signals a problem (stale checks). */
  attention?: boolean;
};

/**
 * «Сейчас» and «Платформа» of the Status tab, in the site's order. The last photo retention is a short date
 * (`shortDateTime`: no year inside the current year of `now`).
 */
export function statSections(
  stats: DeveloperPanelStats,
  t: DevPanelDict,
  locale: Locale,
  zone: DisplayZone,
  now: number,
): { now: StatTile[]; platform: StatTile[] } {
  const s = t.status;
  const intl = intlLocaleOf(locale);
  return {
    now: [
      { key: 'queue', label: s.queue, value: String(stats.queueLength), explanation: s.queueHint, wide: false },
      { key: 'aiQueue', label: s.aiQueue, value: String(stats.aiQueueLength), explanation: s.aiQueueHint, wide: false },
      { key: 'liveLessons', label: s.liveLessons, value: String(stats.liveLessons), explanation: s.liveLessonsHint, wide: false },
      {
        key: 'staleChecks',
        label: s.staleChecks,
        value: String(stats.staleChecks),
        explanation: stats.staleChecks > 0 ? s.staleChecksHint : s.staleChecksNone,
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
      { key: 'topics', label: s.topics, value: String(stats.topicsCount), hint: format(s.topicsHint, { n: stats.numbersCount }).replace(/ (?=\d)/, '\u00a0'), wide: false },
      { key: 'files', label: s.files, value: String(stats.filesCount), hint: formatFileSize(stats.filesSizeBytes, locale), wide: false },
      {
        key: 'lastRetention',
        label: s.lastRetention,
        value: (stats.lastRetentionAt ? shortDateTime(stats.lastRetentionAt, now, locale, zone) : '') || t.retentionNever,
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
  /** The site's icon of the action's button (components/developer-panel.tsx). */
  icon: IconName;
  label: keyof ActionsDict;
  hint: keyof ActionsDict;
  confirm: ActionConfirm | null;
};

/** The seven service buttons in the site's order (the availability check and the Telegram test after the caches, 94 R24). */
export const PANEL_ACTION_ROWS: readonly PanelActionRow[] = [
  { action: 'test-ai', icon: 'activity', label: 'testAi', hint: 'testAiHint', confirm: null },
  { action: 'run-retention', icon: 'trash', label: 'retention', hint: 'retentionHint', confirm: null },
  { action: 'reset-ai-budget', icon: 'refresh', label: 'resetBudget', hint: 'resetBudgetHint', confirm: 'resetBudget' },
  { action: 'unfreeze-checks', icon: 'play', label: 'unfreeze', hint: 'unfreezeHint', confirm: 'unfreeze' },
  { action: 'flush-caches', icon: 'refresh', label: 'flush', hint: 'flushHint', confirm: null },
  // The result texts of the two are the server's rendered audit templates (93-sync-developer C2); no confirm
  // dialog for them, as on the site.
  { action: 'check-availability', icon: 'activity', label: 'checkAvailability', hint: 'checkAvailabilityHint', confirm: null },
  { action: 'test-telegram', icon: 'send', label: 'testTelegram', hint: 'testTelegramHint', confirm: null },
];

// ───────────────────────────── the question before photos are deleted ─────────────────────────────

export type RetentionQuestionTexts = { title: string; description: string; confirm: string; pending: string };

/**
 * Words of the server's question (the site's `PhotoRetentionDialog`): the clean-up started now names how many
 * photos go and how old they are; a shorter term names the present one and what the next clean-up will delete.
 */
export function retentionQuestionTexts(question: PhotoRetentionQuestion, t: DevPanelDict['retentionConfirm'], locale: Locale): RetentionQuestionTexts {
  const { photos, days, previousDays } = question;
  const daysText = plural(locale, days, t.daysForms);
  if (previousDays === null) {
    return { title: plural(locale, photos, t.runTitleForms), description: format(t.runText, { days: daysText }), confirm: t.run, pending: t.running };
  }
  return {
    title: format(t.shorterTitle, { days: daysText }),
    description: [
      previousDays > 0 ? plural(locale, previousDays, t.currentForms) : t.currentNone,
      photos > 0 ? plural(locale, photos, t.shorterTextForms) : t.shorterTextNone,
    ].join(' '),
    confirm: t.shorten,
    pending: t.shortening,
  };
}

// ───────────────────────────── broadcast ─────────────────────────────

export const BROADCAST_TITLE_MAX = 120;
export const BROADCAST_BODY_MAX = 300;

export type BroadcastMode = 'all' | 'selected';
export type BroadcastStudent = { id: string; name: string; login: string };

/**
 * Students found by name or login, in any keyboard layout and in transliteration (`studentSearchMatcher`, the rules
 * of the accounts list); a login typed in full comes first — «ivan.petrov» would be lost among «ivan.petrov2» …
 * «ivan.petrov19» otherwise. A blank query keeps everyone.
 */
export function filterRecipients<T extends BroadcastStudent>(students: readonly T[], query: string): T[] {
  const login = query.trim().toLowerCase();
  if (!login) return [...students];
  const found = students.filter(studentSearchMatcher(query));
  return [...found.filter((student) => student.login === login), ...found.filter((student) => student.login !== login)];
}

/**
 * Whose login is written under the name: full namesakes always (nothing else tells them apart), everybody while a
 * search is typed (it may have matched the login). A login is no caption otherwise (docs/design/glass-over-paper.md §1a);
 * it is always spoken.
 */
export function loginShownIds(students: readonly BroadcastStudent[], query: string): ReadonlySet<string> {
  return new Set(query.trim() ? students.map((student) => student.id) : namesakeIds(students));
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
