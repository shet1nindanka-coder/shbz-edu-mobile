// Pure decisions of the developer journal (07 §1.10 as changed by 91-sync-developer C7–C8, 93-sync-developer
// C3 and 97-sync-developer §2.4; the site's `/developer/panel/journal`, a feed after GitHub's audit log and Stripe's
// events): the list state ⇄ query, the groups and chips of the «что показано» sheet (period, sections — several at
// once —, outcome; the person, the legacy category and action as chips) and the texts of a row, of the feed's end and
// of an entry's detail. No React, no RN — covered by tests/developer-panel-journal.test.ts.
import type { AttendanceStatus, AuditCategory, JournalEntry, JournalExportFormat, JournalOutcome, JournalQuery, Locale, UserRole } from '@/api/types';
import { journalSubline } from '@/domain/audit-target';
import { attendanceLabelFor } from '@/domain/attendance';
import { resolveAuditText, type AuditTextKey } from '@/domain/audit-text';
import { formatInZone } from '@/domain/dates';
import { yearMatters } from '@/domain/time-zone';
import {
  JOURNAL_DEFAULT_DAYS,
  JOURNAL_MAX,
  JOURNAL_PERIODS,
  JOURNAL_SECTIONS,
  JOURNAL_STEP,
  journalSectionOf,
  parseJournalSections,
  type JournalSection,
} from '@/domain/journal-query';
import { factsOf } from '@/domain/keep-together';
import { formatPastMoment } from '@/domain/lesson-when';
import { uncapitalized } from '@/domain/text';
import { zonedDayNumber, type DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import { format, plural, type Dictionary } from '@/lib/i18n';

import { aiFailureText } from './ai-failure';

import { chipsOf, type ToolbarChip, type ToolbarGroup } from '@/components/list-toolbar/logic';

type JournalDict = Dictionary['planner']['journal'];

export { JOURNAL_DEFAULT_DAYS, JOURNAL_PERIODS };

export const JOURNAL_CATEGORIES: readonly AuditCategory[] = ['AI', 'DATA', 'AUTH'];
/** The site cuts a long error in the collapsed row to this many characters. */
export const ERROR_PREVIEW_MAX = 140;

/** What the feed shows: the site's `?q=&section=&category=&actor=&action=&outcome=&days=&show=`, kept by the screen. */
export type JournalState = {
  /** People search, as typed. */
  q: string;
  /** The picked sections in the order of `JOURNAL_SECTIONS` (OR); [] = every section. */
  sections: JournalSection[];
  /** Legacy (`?category=` of an old link): a removable chip, no longer a group of the sheet. */
  category: AuditCategory | null;
  /** Actor id («Только этот человек»). */
  actor: string | null;
  /** Legacy substring filter kept for links. */
  action: string | null;
  /** `failed` — everything that did not work out, `broken` — «Только сбои сайта»; null = any (99 §7.9). */
  outcome: JournalOutcome | null;
  days: number;
  show: number;
};

/** The route params a journal opens with (`developer.journal`): a notification or a link of the statistics. */
export type JournalRouteParams = { outcome?: JournalOutcome; days?: number; section?: string; actor?: string };

/**
 * The state a screen opens with: the route's `outcome` / `days` (a `dev_errors` notification), `section`
 * («homework,ai» — unknown and repeated sections dropped, the site's order) and `actor` (a teacher of the
 * statistics), else the defaults.
 */
export function initialJournalState(params: JournalRouteParams = {}): JournalState {
  const actor = params.actor?.trim();
  return {
    q: '',
    sections: parseJournalSections(params.section),
    category: null,
    actor: actor ? actor : null,
    action: null,
    outcome: params.outcome ?? null,
    days: params.days ?? JOURNAL_DEFAULT_DAYS,
    show: JOURNAL_STEP,
  };
}

/** Query of `GET /developer/journal` (and of the export, which ignores `show`); defaults are left out. */
export function toJournalQuery(state: JournalState): JournalQuery {
  const query: JournalQuery = {};
  const q = state.q.trim();
  if (q) query.q = q;
  if (state.sections.length > 0) query.section = [...state.sections];
  if (state.category) query.category = state.category;
  if (state.actor) query.actor = state.actor;
  if (state.action) query.action = state.action;
  if (state.outcome) query.outcome = state.outcome;
  if (state.days !== JOURNAL_DEFAULT_DAYS) query.days = state.days;
  if (state.show !== JOURNAL_STEP) query.show = state.show;
  return query;
}

/** The export takes the page's filters and search, never the portion. */
export function toJournalExportQuery(state: JournalState): JournalQuery {
  const { show: _show, ...query } = toJournalQuery(state);
  void _show;
  return query;
}

/** A new search starts from the first portion. */
export function withJournalQuery(state: JournalState, q: string): JournalState {
  return q === state.q ? state : { ...state, q, show: JOURNAL_STEP };
}

/**
 * One choice of the sheet (`days`, `section` — the comma list of the picked sections —, `outcome`; `category`
 * only goes back to "" through its chip); every change starts from the first portion.
 */
export function withJournalChoice(state: JournalState, key: string, value: string): JournalState {
  switch (key) {
    case 'days': {
      const days = Number(value);
      return { ...state, days: Number.isInteger(days) && days >= 0 ? days : JOURNAL_DEFAULT_DAYS, show: JOURNAL_STEP };
    }
    case 'section':
      return { ...state, sections: parseJournalSections(value), show: JOURNAL_STEP };
    case 'category':
      return { ...state, category: (JOURNAL_CATEGORIES as readonly string[]).includes(value) ? (value as AuditCategory) : null, show: JOURNAL_STEP };
    case 'outcome':
      return { ...state, outcome: value === 'failed' || value === 'broken' ? value : null, show: JOURNAL_STEP };
    default:
      return state;
  }
}

/**
 * The chip's × resets its one filter (also the person, the legacy category and action, which have no group).
 * A section chip goes through `withJournalChoice` with the list without it (the toolbar's `remove`).
 */
export function withoutJournalChip(state: JournalState, key: string): JournalState {
  switch (key) {
    case 'section':
      return withJournalChoice(state, 'section', '');
    case 'actor':
      return { ...state, actor: null, show: JOURNAL_STEP };
    case 'action':
      return { ...state, action: null, show: JOURNAL_STEP };
    case 'category':
      return withJournalChoice(state, 'category', '');
    case 'outcome':
      return withJournalChoice(state, 'outcome', '');
    case 'days':
      return withJournalChoice(state, 'days', String(JOURNAL_DEFAULT_DAYS));
    default:
      return state;
  }
}

/** «Только этот человек» of an entry. */
export function withJournalActor(state: JournalState, actorId: string): JournalState {
  return { ...state, actor: actorId, show: JOURNAL_STEP };
}

/** Everything back to the defaults, the search too («Сбросить фильтры» of an empty feed). */
export function withoutJournalFilters(): JournalState {
  return initialJournalState();
}

/** The next portion («Показать ещё» by 50), never above 500. */
export function withJournalMore(state: JournalState, nextShow: number | null): JournalState {
  if (nextShow === null) return state;
  return { ...state, show: Math.min(JOURNAL_MAX, Math.max(state.show, nextShow)) };
}

/** The search or a filter narrows the feed (the site's `hasNarrowing`): the empty text and the reset depend on it. */
export function journalNarrowed(state: JournalState): boolean {
  return Boolean(state.q.trim() || state.sections.length > 0 || state.category || state.actor || state.action || state.outcome);
}

/** The label of the filter button: the period in force («За неделю»); a hand-made period is counted in days. */
export function journalPeriodLabel(days: number, t: JournalDict, locale: Locale, dayForms: readonly string[]): string {
  return t.periodLabels[String(days)] ?? plural(locale, days, dayForms);
}

/**
 * Groups of «Какие записи показаны», in the site's order: the period (no chip), the sections (several at once,
 * «Все» clears; one chip per picked section), the outcome.
 */
export function journalGroups(state: JournalState, t: JournalDict): ToolbarGroup[] {
  return [
    {
      key: 'days',
      legend: t.filters.period,
      value: String(state.days),
      defaultValue: String(JOURNAL_DEFAULT_DAYS),
      chip: false,
      options: JOURNAL_PERIODS.map((days) => ({ value: String(days), label: t.periodLabels[String(days)] ?? String(days) })),
    },
    {
      key: 'section',
      legend: t.filters.section,
      multiple: true,
      value: state.sections.join(','),
      options: [{ value: '', label: t.filters.all }, ...JOURNAL_SECTIONS.map((section) => ({ value: section, label: t.sections[section] }))],
    },
    {
      key: 'outcome',
      legend: t.filters.outcome,
      value: state.outcome ?? '',
      options: [
        { value: '', label: t.filters.anyOutcome },
        { value: 'failed', label: t.filters.onlyFailed },
        { value: 'broken', label: t.filters.onlyBroken },
      ],
    },
  ];
}

/**
 * Chips under the toolbar, in the site's order: each picked section and the outcome, then «Кто: {name}» (the
 * name the feed resolves, «…» until it has), the legacy «Категория: {category}» and «Действие: {action}».
 */
export function journalChips(state: JournalState, actorName: string | null, t: JournalDict): ToolbarChip[] {
  const chips = chipsOf(journalGroups(state, t));
  if (state.actor) chips.push({ key: 'actor', label: format(t.actorChip, { name: actorName ?? '…' }) });
  if (state.category) chips.push({ key: 'category', label: format(t.categoryChip, { category: t.categories[state.category] }) });
  if (state.action) chips.push({ key: 'action', label: format(t.actionChip, { action: state.action }) });
  return chips;
}

// ───────────────────────────── the feed ─────────────────────────────

/**
 * «Показано 50 из 214» under the feed: only while something is not shown. Opened to the end the feed says nothing —
 * the toolbar has counted it already («За неделю 64»).
 */
export function journalCountShown(shown: number, total: number): boolean {
  return shown > 0 && total > shown;
}

/** The row's phrase «кто → что»: the name snapshot (or «Система») and the action's label. */
export function entryActor(entry: Pick<JournalEntry, 'actorName'>, t: JournalDict): string {
  return entry.actorName ?? t.system;
}

/** Where an entry belongs — the first line of its detail, spoken in the row: the section's label, else (an unknown action) the category's. */
export function entrySectionLabel(entry: Pick<JournalEntry, 'action' | 'category'>, t: JournalDict): string {
  const section = journalSectionOf(entry);
  return section ? t.sections[section] : t.categories[entry.category];
}

type SummaryFields = Pick<JournalEntry, 'action' | 'actionLabel' | 'summary' | 'meta'>;

/**
 * The summary when it says more than the action: null when it only repeats it — the same words as the action's
 * label («Вход в систему» under «Вход в систему»), or the action's own audit template without parameters (en
 * «Signed in» under «Sign in»). Design doc §1 rule 4: no duplicated captions; the title of the detail names
 * the action.
 */
export function entrySummary(entry: SummaryFields): string | null {
  const summary = entry.summary?.trim() || null;
  if (!summary) return null;
  const label = (entry.actionLabel ?? entry.action).trim();
  if (summary.toLocaleLowerCase() === label.toLocaleLowerCase()) return null;
  const text = resolveAuditText(entry.meta);
  if (text && text.key === entry.action && Object.keys(text.params ?? {}).length === 0) return null;
  return entry.summary;
}

/**
 * The object of an entry as the interface writes a number: it is stored with «№», «№ 312 · Логарифмы», and stood like that in English too (site
 * `JournalEntry`, 26.12.2026). `numberSign` — «№ {n}» / «No. {n}».
 */
export function entryTargetLabel(entry: Pick<JournalEntry, 'targetLabel'>, numberSign: string): string | null {
  return entry.targetLabel?.replace(/^№\s*([^\s·]+)/, (_, n: string) => format(numberSign, { n })) ?? null;
}

type SublineFields = SummaryFields & Pick<JournalEntry, 'category' | 'progressTarget' | 'targetLabel' | 'error'>;

/** What the error of an AI call means (`aiFailureText`); null for any other entry, whose own text stands. */
export function entryFailure(entry: Pick<JournalEntry, 'category' | 'error'>, m: MobileDictionary['developer']): string | null {
  return entry.category === 'AI' ? aiFailureText(entry.error, m.ai) : null;
}

/**
 * The second line of a row: «над чем» (`journalSubline` — the progress target, the object unless the summary
 * or the target already name it, the summary unless it repeats the action) and what went wrong: in words where they are known, else
 * the start of the error.
 */
export function entrySubline(entry: SublineFields, m: MobileDictionary['developer'], numberSign: string): string {
  const subline = journalSubline({ progressTarget: entry.progressTarget, targetLabel: entryTargetLabel(entry, numberSign), summary: entrySummary(entry) });
  if (!entry.error) return subline;
  const error = entryFailure(entry, m) ?? (entry.error.length > ERROR_PREVIEW_MAX ? `${entry.error.slice(0, ERROR_PREVIEW_MAX)}…` : entry.error);
  return subline ? `${subline} · ${error}` : error;
}

const textOf = (entry: Pick<JournalEntry, 'action' | 'meta'>, key: AuditTextKey): Record<string, unknown> | null => {
  const text = entry.action === key ? resolveAuditText(entry.meta) : null;
  return text?.key === key ? (text.params ?? {}) : null;
};

/** «Математика, четверг 15:00» → «Математика»: the time of the row stands beside it, and the lesson was called by another one. */
const lessonWithoutTime = (title: string) => title.replace(/,\s\p{L}+\s\d{1,2}:\d{2}$/u, '');

/**
 * Which numbers the AI has put into a homework and taken out of it, «добавлены № 161004, 162012; убран № 151022», from what the row has kept (`meta`): the
 * sentence of the site says how many, and a parent asks which (разработчик, round 9). Null — another row, or an old one that has kept nothing.
 */
export function editedNumbers(entry: Pick<JournalEntry, 'action' | 'meta'>, script: MobileDictionary['teacher']['aiEditScript']): string | null {
  if (entry.action !== 'homework.ai_edit') return null;
  const numbersOf = (key: string) => {
    const value = entry.meta?.[key];
    return typeof value === 'string' && value !== '' ? value : null;
  };
  const many = (numbers: string) => numbers.includes(',');
  const added = numbersOf('addedNumbers');
  const removed = numbersOf('removedNumbers');
  const parts = [
    added && format(many(added) ? script.addedMany : script.addedOne, { numbers: added }),
    removed && format(many(removed) ? script.removedMany : script.removedOne, { numbers: removed }),
  ];
  return parts.filter((part) => part !== null).map(uncapitalized).join('; ') || null;
}

/**
 * The same line for the eye. Of a mark it is the one thing the row is opened for — «Кирилл Зайцев · № 312 · отметка не изменилась», «…
 * · не решено → решено»: with the topic and the whole sentence of the site it was cut before it said so, and six rows of one
 * lesson looked alike. So it is of an attendance, «Мария Волкова: по уважительной · Математика», and of an edit of the AI, «Варвара Соловьёва: убран №
 * 151022». The sentence stands in the detail and is spoken.
 */
export function entryRowLine(entry: SublineFields, m: MobileDictionary, dict: Dictionary): string {
  const full = entrySubline(entry, m.developer, dict.common.numberSign);
  if (entry.error) return full;

  const attendance = textOf(entry, 'lesson.attendance');
  if (attendance && typeof attendance.name === 'string' && typeof attendance.status === 'string' && attendance.status in dict.planner.attendance.labels) {
    const label = attendanceLabelFor(dict.planner.attendance.labels[attendance.status as AttendanceStatus], attendance.name);
    return [`${attendance.name}: ${label}`, entry.targetLabel ? lessonWithoutTime(entry.targetLabel) : null].filter(Boolean).join(' · ');
  }

  const edited = editedNumbers(entry, m.teacher.aiEditScript);
  if (edited !== null) return entry.targetLabel ? `${entry.targetLabel}: ${edited}` : edited;

  const params = textOf(entry, 'progress.status');
  if (!params || !entry.progressTarget || !('previousStatus' in params) || !('status' in params)) return full;
  const [student, number] = factsOf(entry.progressTarget);
  const target = [student, number].filter(Boolean).join(' · ');
  const { statuses } = m.common;
  const word = (status: unknown) => (status === 'GREEN' || status === 'YELLOW' || status === 'RED' ? statuses[status] : statuses.none).label;
  const t = m.developer.journal;
  return params.previousStatus === params.status ? format(t.markSame, { target }) : format(t.markChanged, { target, from: word(params.previousStatus), to: word(params.status) });
}

/**
 * When, at the right of a row: «16:37», «вчера, 15:30» and, of an older day, with its weekday — «чт, 24 дек., 20:05»: a lesson is remembered by it, and no
 * names of days stand over the rows (owner 23.12.2026).
 */
export function journalMoment(at: string, now: number, locale: Locale, days: Dictionary['planner']['common']['days'], zone: DisplayZone): string {
  const near = zonedDayNumber(now, zone) - zonedDayNumber(at, zone) <= 1;
  if (near || yearMatters(at, now)) return formatPastMoment(at, now, locale, days, zone);
  const day = formatInZone(at, 'weekdayDayMonthShort', locale, zone) ?? '';
  // “Thu 24 Dec” of the tables, with the comma that parts it in a row.
  return `${locale === 'en' ? day.replace(' ', ', ') : day}, ${formatInZone(at, 'time', locale, zone) ?? ''}`;
}

/** The same as it stands in a row: of an older day the time goes under it — in one line it took a third of a phone from the words beside it. */
export function momentLines(moment: string): string {
  return moment.length > MOMENT_MAX ? moment.replace(/, (?=\d{1,2}:\d{2}$)/, ',\n') : moment;
}
/** «вчера, 15:30», “yesterday, 15:30”. */
const MOMENT_MAX = 16;

/** The "who" field of the detail: the name snapshot (or «Система»), then ` · role` when the role is known. */
export function whoText(entry: Pick<JournalEntry, 'actorName' | 'actorRole'>, t: JournalDict): string {
  const name = entry.actorName ?? t.system;
  return entry.actorRole ? `${name} · ${t.roles[entry.actorRole as UserRole]}` : name;
}

/** `{input ?? 0} → {output ?? 0}`, or null when the row has no token counts at all. */
export function tokensText(entry: Pick<JournalEntry, 'inputTokens' | 'outputTokens'>): string | null {
  if (entry.inputTokens === null && entry.outputTokens === null) return null;
  return `${entry.inputTokens ?? 0} → ${entry.outputTokens ?? 0}`;
}

/** «12,50 ₽» / «12.50 ₽» — two decimals in the locale's form; null when the row has no cost. */
export function costText(costRub: string | null, locale: Locale): string | null {
  if (costRub === null) return null;
  const value = Number(costRub);
  if (!Number.isFinite(value)) return null;
  const [whole = '0', fraction = '00'] = value.toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'ru' ? '\u00a0' : ',');
  return `${grouped}${locale === 'ru' ? ',' : '.'}${fraction} ₽`;
}

/** «1,2 с» — the duration in seconds with at most one decimal; null without one. */
export function durationText(durationMs: number | null, t: JournalDict, locale: Locale): string | null {
  if (durationMs === null) return null;
  const seconds = Math.round(durationMs / 100) / 10;
  const text = Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1);
  return format(t.durationSeconds, { n: locale === 'ru' ? text.replace('.', ',') : text });
}

/** `meta` pretty-printed for the detail. */
export function metaJson(meta: Record<string, unknown>): string {
  return JSON.stringify(meta, null, 2);
}

/** The MIME type of an export, for the share sheet. */
export function exportMimeType(kind: JournalExportFormat): string {
  return kind === 'json' ? 'application/json' : 'text/csv';
}
