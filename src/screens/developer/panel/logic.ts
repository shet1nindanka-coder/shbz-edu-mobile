// Pure decisions of the developer panel (docs/spec/07-developer-content.md §1.9 as changed by
// 91-sync-developer C4–C6 and 97-sync-developer §2.1; the site's `/developer/panel`): the «Сейчас» and «Платформа»
// stat blocks, the four counters of AI runs with the cost under them, the service actions and the broadcast form.
// Dates are shown in the device zone. No React, no RN — covered by tests/developer-panel-logic.test.ts.
import type { AiBudgetKey, AiBudgetUsage, BroadcastRequest, DeveloperPanelStats, Locale, PanelAction, PhotoRetentionQuestion } from '@/api/types';
import { pastMomentInWords, type NearDayTexts } from '@/domain/lesson-when';
import { aiBudgetPercent, formatRubAmount } from '@/domain/developer-stats';
import { formatFileSize } from '@/domain/files';
import { namesakeIds, studentSearchMatcher } from '@/domain/student-list';
import type { DisplayZone } from '@/domain/time-zone';
import { format, intlLocaleOf, plural, type Dictionary } from '@/lib/i18n';
import type { IconName } from '@/ui';

type DevPanelDict = Dictionary['planner']['devPanel'];

/** Share of the daily limit from which a budget warns (the site's bar turns red at 80 %). */
export const BUDGET_WARN_PERCENT = 80;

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
 * Rows of «Запуски ИИ сегодня»: the four bucket counters that really decide a refusal (homework checks,
 * lesson submissions, plans with homework edits, portraits), in the server's order.
 */
export function budgetRows(budgets: readonly AiBudgetUsage[] | undefined): BudgetRow[] {
  return (budgets ?? []).map((budget) => {
    const percent = aiBudgetPercent(budget.used, budget.limit);
    const state = budget.limit > 0 && budget.used >= budget.limit ? 'out' : percent >= BUDGET_WARN_PERCENT ? 'warn' : 'ok';
    return { key: budget.key, used: budget.used, limit: budget.limit, percent, state, resetAt: budget.resetAt };
  });
}

// ───────────────────────────── the answer of an action ─────────────────────────────

/**
 * «Модели отвечают, мс: gpt-6.1-sol — 640, gpt-6-luna — 410.» as a line for every model: a name has hyphens, a caption breaks at them, and
 * «gpt-6-» / «luna — 410» was hard to read. Any other answer stays as it came.
 */
export function modelLines(message: string): string {
  return message.replace(/: (?=[\w.-]+ — \d)/, ':\n').replace(/( — \d+), (?=[\w.-]+ — \d)/g, '$1\n');
}

// ───────────────────────────── status blocks ─────────────────────────────

export type StatTileKey =
  | 'queue'
  | 'aiQueue'
  | 'liveLessons'
  | 'staleChecks'
  | 'students'
  | 'teachers'
  | 'topics'
  | 'files'
  | 'lastRetention';

export type StatTile = {
  key: StatTileKey;
  /** One or two words: the captions of a row of tiles stay on one line, so their figures do too. */
  label: string;
  /** The site's full name, spoken instead of a shortened label. */
  spoken?: string;
  value: string;
  /** The line under the value that carries data («87 номеров», «42.8 МБ»): always shown. */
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
 * «Сейчас» and «Платформа» of the Status tab, in the site's order. A gauge keeps its zero (98 §3.4); a note stands only
 * where it adds something: «Зависших проверок» has one above 0. [MOBILE] «Занятий открыто» in place of «Занятий идёт»: the statistics said «Идут
 * 2 занятия» of the same minute.
 */
export function statSections(
  stats: DeveloperPanelStats,
  t: DevPanelDict,
  locale: Locale,
  days: NearDayTexts,
  zone: DisplayZone,
  now: number,
  /** Of `m.developer.status`, and `dict.topics.widgets.numberForms`. */
  short: { files: string; lessonsOpen: string; lessonsOpenHint: string; numberForms: readonly string[] },
): { now: StatTile[]; platform: StatTile[] } {
  const s = t.status;
  return {
    now: [
      { key: 'queue', label: s.queue, value: String(stats.queueLength), explanation: s.queueHint, wide: false },
      { key: 'aiQueue', label: s.aiQueue, value: String(stats.aiQueueLength), explanation: s.aiQueueHint, wide: false },
      { key: 'liveLessons', label: short.lessonsOpen, value: String(stats.liveLessons), explanation: short.lessonsOpenHint, wide: false },
      {
        key: 'staleChecks',
        label: s.staleChecks,
        value: String(stats.staleChecks),
        explanation: stats.staleChecks > 0 ? s.staleChecksHint : undefined,
        wide: false,
        attention: stats.staleChecks > 0,
      },
    ],
    platform: [
      { key: 'students', label: s.students, value: String(stats.studentsCount), wide: false },
      { key: 'teachers', label: s.teachers, value: String(stats.teachersCount), wide: false },
      { key: 'topics', label: s.topics, value: String(stats.topicsCount), hint: plural(locale, stats.numbersCount, short.numberForms), wide: false },
      { key: 'files', label: short.files, spoken: s.files, value: String(stats.filesCount), hint: formatFileSize(stats.filesSizeBytes, locale), wide: false },
      {
        key: 'lastRetention',
        label: s.lastRetention,
        value: (stats.lastRetentionAt ? pastMomentInWords(stats.lastRetentionAt, now, locale, days, zone) : '') || t.retentionNever,
        wide: true,
      },
    ],
  };
}

export type AiCostRow = { value: string; hint: string };

/** «Расход за 24 часа» — the last row of «Запуски ИИ сегодня»: what the runs cost, and «за 30 дней: 98,20 ₽» under it. */
export function aiCostRow(stats: Pick<DeveloperPanelStats, 'aiCostDayRub' | 'aiCostMonthRub'>, t: DevPanelDict, locale: Locale): AiCostRow {
  const intl = intlLocaleOf(locale);
  return {
    value: formatRubAmount(stats.aiCostDayRub, intl),
    hint: format(t.status.aiCostHint, { amount: formatRubAmount(stats.aiCostMonthRub, intl) }),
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
 * Whom Enter in the search ticks: the only one it has found, or the one whose login is typed whole; otherwise nobody — it does not choose among namesakes
 * (101 R28), nor does it take the other one once he has ticked the one he meant: that row stays in the list, and «Найти» is pressed to put the keyboard away.
 * Ticked already — nobody. `found` — as `filterRecipients` gives them: the whole login first.
 */
export function recipientOfEnter<T extends BroadcastStudent>(found: readonly T[], query: string, pickedIds: ReadonlySet<string>): T | null {
  const login = query.trim().toLowerCase();
  const [first] = found;
  return login && first && (found.length === 1 || first.login === login) && !pickedIds.has(first.id) ? first : null;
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

/** What is typed on «Рассылка» and not sent (`useKeptForm`; in memory only, as everything of the panel). */
export type BroadcastForm = { title: string; body: string; mode: BroadcastMode; pickedIds: readonly string[] };
export const EMPTY_BROADCAST: BroadcastForm = { title: '', body: '', mode: 'all', pickedIds: [] };

export function isBroadcastForm(value: unknown): value is BroadcastForm {
  if (typeof value !== 'object' || value === null) return false;
  const { title, body, mode, pickedIds } = value as Record<string, unknown>;
  return typeof title === 'string' && typeof body === 'string' && (mode === 'all' || mode === 'selected') && Array.isArray(pickedIds) && pickedIds.every((id) => typeof id === 'string');
}

export function isBroadcastEmpty({ title, body, mode, pickedIds }: BroadcastForm): boolean {
  return title === '' && body === '' && mode === 'all' && pickedIds.length === 0;
}
