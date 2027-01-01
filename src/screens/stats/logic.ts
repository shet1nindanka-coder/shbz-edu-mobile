/**
 * Pure logic of the statistics (`stats.main`, `stats.students`; docs/spec/95-sync-developer.md §3.6, §3.7): what a card, a
 * row and a sheet show, built from the responses of the `stats` member. The rules are the site's
 * (`src/domain/{stats-period,teacher-hours,topic-progress,platform-statistics}.ts`); this file only turns the wire DTO (ISO
 * instants) into the domain shapes (Date) and picks what a phone has room for. No React — `tests/stats-logic.test.ts`.
 */
import type {
  HoursBucket,
  PlatformStatisticsResponse,
  RiskReason as RiskReasonDto,
  StatsSelection,
  StatsStudentRow,
  StatsTopicRow,
  StatsTopicStep,
  StatsTrend,
  TeacherHoursRow,
  TeacherHoursSummary,
  TeacherSort,
  TeacherStatsRow as TeacherStatsRowDto,
  StatisticsStudentsPage,
} from '@/api/types';
import { shortDay } from '@/domain/dates';
import { formatRubAmount } from '@/domain/developer-stats';
import {
  collapseFinalDot,
  describeRiskReason,
  describeTrend,
  riskChipLabel,
  sortTeacherRows,
  type RiskReason,
  type StatisticsTexts,
  type TeacherStatsRow,
} from '@/domain/platform-statistics';
import { dayKeyOf, formatDayRange, journalDaysFor, rangeLastMoment, trendOf, type StatsRanges, type TimeRange } from '@/domain/stats-period';
import { completionPercent } from '@/domain/statuses';
import { relativeDay } from '@/domain/student-row-details';
import { mskParts } from '@/domain/moscow-time';
import { academicYearStart } from '@/domain/report-period';
import { formatDuration } from '@/domain/teacher-hours';
import type { DisplayZone } from '@/domain/time-zone';
import { MAX_NUMBER_LEVEL, TROUBLE_MIN_RED, solvedCount } from '@/domain/topic-progress';
import { format, plural } from '@/lib/i18n/format';
import { intlLocaleOf, type Locale } from '@/lib/i18n/locale';
import type { AppLink } from '@/navigation/routes';

/** What every view needs to print a date: the server's «now», the language, the reader's zone. */
export type StatsTextContext = { now: Date; locale: Locale; zone: DisplayZone; texts: StatisticsTexts };

/* ── Wire DTO → domain ──────────────────────────────────────────────────── */

const toRange = (range: { from: string; to: string }): TimeRange => ({ from: new Date(range.from), to: new Date(range.to) });

export function rangesFromDto(ranges: PlatformStatisticsResponse['ranges']): StatsRanges {
  return { current: toRange(ranges.current), previous: toRange(ranges.previous), running: ranges.running };
}

export function teacherRowFromDto(row: TeacherStatsRowDto): TeacherStatsRow {
  return { ...row, lastActiveAt: row.lastActiveAt ? new Date(row.lastActiveAt) : null };
}

export function riskReasonFromDto(reason: RiskReasonDto): RiskReason {
  switch (reason.kind) {
    case 'overdue':
      return { kind: 'overdue', count: reason.count, oldestDeadline: new Date(reason.oldestDeadline) };
    case 'notSolved':
      return { kind: 'notSolved', red: reason.red, marked: reason.marked };
    case 'inactive':
      return { kind: 'inactive', since: reason.since ? new Date(reason.since) : null };
    case 'neverStarted':
      return { kind: 'neverStarted', createdAt: new Date(reason.createdAt) };
  }
}

/* ── Period and links ───────────────────────────────────────────────────── */

/** `stats.main` with the site's defaults left out: no `period` for this month, no `sort` for the homework issued. */
export function statsLink(selection: StatsSelection, sort: TeacherSort): AppLink {
  const sorted = sort === 'homework' ? {} : { sort };
  if (selection.preset === 'custom') {
    return { screen: 'stats.main', period: 'custom', from: selection.from, to: selection.to, ...sorted };
  }
  return selection.preset === 'month' ? { screen: 'stats.main', ...sorted } : { screen: 'stats.main', period: selection.preset, ...sorted };
}

/**
 * «Учебный год»: from the 1st of September to today, asked of the server as «Свои даты» — nothing longer than a month was one press away, and the year is
 * what is counted for a report (разработчик, round 9).
 */
export function schoolYearDays(now: Date): Extract<StatsSelection, { preset: 'custom' }> {
  return { preset: 'custom', from: dayKeyOf(academicYearStart(now)), to: dayKeyOf(now) };
}

/** Exactly these dates are chosen: then they are called by their name. */
export function isSchoolYear(selection: StatsSelection, now: Date): boolean {
  const year = schoolYearDays(now);
  return selection.preset === 'custom' && selection.from === year.from && selection.to === year.to;
}

/** The journal's own default period: it needs no param. */
const JOURNAL_DEFAULT_DAYS = 7;

/** The journal of the same period: a teacher's actions (`actor`) or the AI section (`section: "ai"`). */
export function statsJournalTarget(ranges: StatsRanges, now: Date, filters: { actor?: string; section?: string } = {}): AppLink {
  const days = journalDaysFor(ranges, now);
  return {
    screen: 'developer.journal',
    ...(filters.section ? { section: filters.section } : {}),
    ...(filters.actor ? { actor: filters.actor } : {}),
    ...(days === JOURNAL_DEFAULT_DAYS ? {} : { days }),
  };
}

/**
 * «1–21 дек. · сравнение с 1–21 нояб.» — said once for the page. The days are those that set the bounds (Moscow), not the
 * reader's; the year is written only when one of the ends is outside the current one. `compared: false` — of the school year the stretch before it is the
 * summer: the days alone, and no arrows on the cards.
 */
export function rangeCaption(ranges: StatsRanges, now: Date, texts: StatisticsTexts, locale: Locale, compared = true): string {
  const year = mskParts(now).year;
  const span = (range: TimeRange) => {
    const inYear = mskParts(range.from).year === year && mskParts(rangeLastMoment(range)).year === year;
    return formatDayRange(range, inYear ? 'short' : 'shortYear', locale);
  };
  if (!compared) return span(ranges.current);
  return collapseFinalDot(format(texts.range, { range: span(ranges.current), previous: span(ranges.previous) }));
}

/** A caption with its count: «Требуют внимания · 5»; the count only when there is one. */
export function countedCaption(title: string, count: number): string {
  return count > 0 ? `${title} · ${count}` : title;
}

/* ── Trends ─────────────────────────────────────────────────────────────── */

export type TrendTone = StatsTrend['direction'];
export type TrendView = {
  icon: 'arrowUp' | 'arrowDown' | 'forward';
  tone: TrendTone;
  /** The signed difference («+3», «−2 ч»); null — no change: the arrow alone says it. */
  text: string | null;
  /** The site's sentence «+3 · было 9» / «без изменений» — the spoken trend. */
  spoken: string;
};

/** The trend row of a card: an arrow and the signed difference. `value` prints a duration instead of a number. */
export function trendView(trend: StatsTrend, texts: StatisticsTexts, value: (amount: number) => string = String): TrendView {
  const spoken = describeTrend(trend, texts, value);
  const amount = value(Math.abs(trend.delta));
  switch (trend.direction) {
    case 'up':
      return { icon: 'arrowUp', tone: 'up', text: `+${amount}`, spoken };
    case 'down':
      return { icon: 'arrowDown', tone: 'down', text: `−${amount}`, spoken };
    case 'same':
      return { icon: 'forward', tone: 'same', text: null, spoken };
  }
}

/* ── «Часы занятий» ─────────────────────────────────────────────────────── */

type HoursTexts = StatisticsTexts['hours'];

/** «10 ч 15 мин» — exact, or the rows would not add up to the total. */
export const hoursText = (minutes: number, t: HoursTexts) => formatDuration(minutes, t.duration);
export const lessonsText = (count: number, t: HoursTexts, locale: Locale) => plural(locale, count, t.lessonsForms);

export type HoursCardKey = 'total' | 'group' | 'individual';
export type HoursCardView = {
  key: HoursCardKey;
  label: string;
  hours: string;
  lessons: string;
  /** null — the period is compared with nothing. */
  trend: TrendView | null;
  accessibilityLabel: string;
};

/** The three figures of the period: всего, групповые, индивидуальные. */
export function hoursCards(hours: TeacherHoursSummary, texts: StatisticsTexts, locale: Locale, compared = true): HoursCardView[] {
  const t = texts.hours;
  const card = (key: HoursCardKey, bucket: HoursBucket, previous: HoursBucket): HoursCardView => {
    const trend = compared ? trendView(trendOf(bucket.minutes, previous.minutes), texts, (minutes) => hoursText(minutes, t)) : null;
    const view = { label: t.cards[key], hours: hoursText(bucket.minutes, t), lessons: lessonsText(bucket.lessons, t, locale) };
    return { key, ...view, trend, accessibilityLabel: [`${view.label}: ${view.hours}, ${view.lessons}`, trend?.spoken].filter(Boolean).join('. ') };
  };
  return [
    card('total', hours.total.all, hours.previous.all),
    card('group', hours.total.group, hours.previous.group),
    card('individual', hours.total.individual, hours.previous.individual),
  ];
}

export type HoursRowView = {
  id: string;
  name: string;
  /** «разработчик» — the lesson was led by a developer; null for a teacher. */
  developer: string | null;
  total: string;
  /** Percent of the longest row, 2 … 100. */
  bar: number;
  /** The figures of the sheet; a kind without lessons is «—». */
  figures: { key: HoursCardKey; label: string; hours: string; lessons: string | null }[];
  accessibilityLabel: string;
};

export function hoursRowView(row: TeacherHoursRow, maxMinutes: number, texts: StatisticsTexts, locale: Locale): HoursRowView {
  const t = texts.hours;
  const figure = (key: HoursCardKey, bucket: HoursBucket) => ({
    key,
    label: t.columns[key],
    hours: bucket.lessons > 0 ? hoursText(bucket.minutes, t) : '—',
    lessons: bucket.lessons > 0 ? lessonsText(bucket.lessons, t, locale) : null,
  });
  const developer = row.isDeveloper ? t.developer : null;
  const total = hoursText(row.total.minutes, t);
  return {
    id: row.id,
    name: row.name,
    developer,
    total,
    bar: Math.max(2, (row.total.minutes / Math.max(1, maxMinutes)) * 100),
    figures: [figure('group', row.group), figure('individual', row.individual), figure('total', row.total)],
    accessibilityLabel: `${[row.name, developer].filter(Boolean).join(', ')}: ${total}, ${lessonsText(row.total.lessons, t, locale)}`,
  };
}

/** Every row against the longest one. */
export function hoursRows(hours: TeacherHoursSummary, texts: StatisticsTexts, locale: Locale): HoursRowView[] {
  const max = Math.max(0, ...hours.rows.map((row) => row.total.minutes));
  return hours.rows.map((row) => hoursRowView(row, max, texts, locale));
}

const NOT_CREDITED = ['absent', 'unmarked', 'empty'] as const;

/** «Не засчитано»: how many lessons and a line per reason that has any; null when every lesson counted. */
export function notCreditedLines(
  hours: Pick<TeacherHoursSummary, 'notCredited'>,
  texts: StatisticsTexts,
  locale: Locale,
): { count: number; lines: { key: (typeof NOT_CREDITED)[number]; text: string }[] } | null {
  const t = texts.hours;
  const forms = { absent: t.absentForms, unmarked: t.unmarkedForms, empty: t.emptyForms };
  const kinds = NOT_CREDITED.filter((key) => hours.notCredited[key].lessons > 0);
  if (kinds.length === 0) return null;
  return {
    count: kinds.reduce((sum, key) => sum + hours.notCredited[key].lessons, 0),
    lines: kinds.map((key) => ({
      key,
      text: format(plural(locale, hours.notCredited[key].lessons, forms[key]), { hours: hoursText(hours.notCredited[key].minutes, t) }),
    })),
  };
}

/** The muted lines under the teachers: lessons without a leader, teachers without lessons, lessons that run now. */
export function hoursFootnotes(
  hours: TeacherHoursSummary,
  running: boolean,
  texts: StatisticsTexts,
  locale: Locale,
): { key: 'withoutLeader' | 'idle' | 'live'; text: string }[] {
  const t = texts.hours;
  const { withoutLeader, idleTeachers, live } = hours;
  const lines: { key: 'withoutLeader' | 'idle' | 'live'; text: string }[] = [];
  if (withoutLeader.lessons > 0) {
    lines.push({
      key: 'withoutLeader',
      text: format(plural(locale, withoutLeader.lessons, t.withoutLeaderForms), { hours: hoursText(withoutLeader.minutes, t) }),
    });
  }
  if (idleTeachers.length > 0) lines.push({ key: 'idle', text: format(t.idle, { names: idleTeachers.map((teacher) => teacher.name).join(', ') }) });
  if (running && live > 0) lines.push({ key: 'live', text: plural(locale, live, t.liveForms) });
  return lines;
}

/* ── «Прогресс учеников» ────────────────────────────────────────────────── */

export type ProgressCardKey = 'active' | 'started' | 'leveled';
export type ProgressCardView = { key: ProgressCardKey; label: string; value: number; suffix: string | null; trend: TrendView | null; accessibilityLabel: string };

export function progressCards(progress: PlatformStatisticsResponse['progress'], texts: StatisticsTexts, locale: Locale, compared = true): ProgressCardView[] {
  const t = texts.progress;
  const card = (key: ProgressCardKey, trend: StatsTrend, suffix: string | null): ProgressCardView => {
    const view = compared ? trendView(trend, texts) : null;
    const count = suffix ? `${trend.current} ${suffix}` : `${trend.current} ${plural(locale, trend.current, t.studentsWordForms)}`;
    const { label } = t.cards[key];
    return { key, label, value: trend.current, suffix, trend: view, accessibilityLabel: [`${label}: ${count}`, view?.spoken].filter(Boolean).join('. ') };
  };
  return [
    card('active', progress.active, format(t.cards.active.of, { total: progress.studentsTotal })),
    card('started', progress.startedTopic, null),
    card('leveled', progress.leveledUp, null),
  ];
}

/** Topics of the page before «Показать ещё»: a real bank has about thirty. */
export const TOPICS_PREVIEW = 8;

export type TopicRowView = {
  id: string;
  title: string;
  /** «Застряли: 3» — drawn red, only when somebody is stuck. */
  stuck: string | null;
  /** How many students are on the topic now; «—» for nobody. */
  current: string;
  accessibilityLabel: string;
};

/** `t` — `m.stats.progress`. */
export function topicRowView(row: StatsTopicRow, texts: StatisticsTexts, t: { topicStuck: string; topicCurrent: string }): TopicRowView {
  const { openAria } = texts.progress.topics;
  return {
    id: row.topicId,
    title: row.title,
    stuck: row.stuck > 0 ? format(t.topicStuck, { n: row.stuck }) : null,
    current: row.current > 0 ? String(row.current) : '—',
    // Every figure of the site's table is spoken; the eye gets the two the list is opened for.
    accessibilityLabel: [format(openAria, { topic: row.title }), ...topicFigures(row, texts, t.topicCurrent).map(({ label, value }) => `${label}: ${value}`)].join('. '),
  };
}

/**
 * The four figures of a topic, in the order учеников · решают · до 3 уровня · застряли. `current` — `m.stats.progress.topicCurrent`, as over the
 * list of topics: the site's «Сейчас» was another word for the same three students.
 */
export function topicFigures(row: StatsTopicRow, texts: StatisticsTexts, current: string): { key: 'worked' | 'current' | 'mastered' | 'stuck'; label: string; value: number }[] {
  const { columns } = texts.progress.topics;
  return (['worked', 'current', 'mastered', 'stuck'] as const).map((key) => ({ key, label: key === 'current' ? current : columns[key], value: row[key] }));
}

/* ── A student's way through the topics ─────────────────────────────────── */

/** The level of a step: 1 … 3 is drawn, 0 — nothing solved yet — is only said; null — not even that (solved numbers that carry no level, or no step). */
export type LevelView = { level: number; label: string } | null;

/**
 * The level is said when it is known or nothing is solved. Numbers whose label is not a six-digit code carry no level:
 * «nothing solved» beside solved ones would be untrue.
 */
export function levelView(step: Pick<StatsTopicStep, 'level' | 'green' | 'yellow'> | undefined, texts: StatisticsTexts): LevelView {
  if (!step || (step.level === null && solvedCount(step) > 0)) return null;
  const { levelAria, noLevel } = texts.progress.row;
  return step.level ? { level: step.level, label: format(levelAria, { level: step.level, max: MAX_NUMBER_LEVEL }) } : { level: 0, label: noLevel };
}

export type JourneyMode = StatisticsStudentsPage['mode'];
export type JourneyRowView = {
  id: string;
  name: string;
  /** What stands under the name, in its order; more than one only of a student who is on the topic and stuck in it. */
  facts: readonly { text: string; tone: 'attention' | 'muted' }[];
  level: LevelView;
  accessibilityLabel: string;
};

const isUrgent = (reason: RiskReason) => reason.kind === 'overdue' || reason.kind === 'notSolved';

/**
 * A student's row: the caption and the dots depend on what the list is opened for. «Требуют внимания» is opened for the reason and has
 * no dots: under it nobody could say what they count (разработчик). `working` — `m.stats.progress.rowCurrent`, the word of the figure over
 * the list of a topic.
 */
export function journeyRowView(row: StatsStudentRow, mode: JourneyMode, topicId: string | null, context: StatsTextContext, working: string): JourneyRowView {
  const t = context.texts.progress;
  const current = row.steps.find((step) => step.isCurrent);
  const shown = mode === 'topic' ? row.steps.find((step) => step.topicId === topicId) : current;
  const level = levelView(shown, context.texts);
  const reasons = row.attention.map(riskReasonFromDto);
  const facts: JourneyRowView['facts'][number][] = [];
  if (mode === 'attention') {
    const first = reasons[0];
    if (first) facts.push({ text: riskChipLabel(first, { now: context.now, locale: context.locale, zone: context.zone, texts: t.chips }), tone: isUrgent(first) ? 'attention' : 'muted' });
  } else if (mode === 'topic') {
    // Both, or «Решают — 3» stood over two students who are on it: the third had «трудно» alone.
    if (shown?.isCurrent) facts.push({ text: working, tone: 'muted' });
    if (shown?.trouble) facts.push({ text: t.row.trouble, tone: 'attention' });
  } else {
    facts.push({ text: current?.title ?? t.row.noTopics, tone: 'muted' });
  }
  return {
    id: row.id,
    name: row.name,
    facts,
    level: mode === 'attention' ? null : level,
    // Every reason in full: the row draws only the first one.
    accessibilityLabel: [row.name, ...(mode === 'attention' ? reasonTexts(row, context) : facts.map((fact) => fact.text)), shown && level ? `${shown.title}, ${level.label}` : null]
      .filter(Boolean)
      .join('. '),
  };
}

/** Every reason of «Требует внимания» in full. */
export function reasonTexts(row: Pick<StatsStudentRow, 'attention'>, context: StatsTextContext): string[] {
  const { now, locale, zone, texts } = context;
  return row.attention.map((reason) => describeRiskReason(riskReasonFromDto(reason), { now, locale, zone, texts: texts.risk.reasons }));
}

/** When the student worked on the topic: «с 1 дек.» (the current one), «3 нояб. — 12 дек.», «10 дек.»; "" — unknown. */
export function stepWhen(step: Pick<StatsTopicStep, 'firstAt' | 'lastAt' | 'isCurrent'>, context: StatsTextContext): string {
  if (!step.firstAt) return '';
  const { since, span } = context.texts.progress.table;
  const { locale, zone, now } = context;
  const from = shortDay(step.firstAt, locale, zone, now);
  if (step.isCurrent) return format(since, { from });
  const to = step.lastAt ? shortDay(step.lastAt, locale, zone, now) : from;
  return from === to ? from : format(span, { from, to });
}

export type StepView = {
  id: string;
  title: string;
  when: string;
  /** «трудно» — the site's word of a topic he is stuck on. That a topic is the one of now is said by its date, «с 18 дек.», and spoken. */
  trouble: string | null;
  counts: { green: number; yellow: number; red: number; none: number };
  /** «не решено 1 · из 6», the words under the bar in the student's card. */
  marks: string;
  level: LevelView;
  accessibilityLabel: string;
};

/**
 * The way of a student: a step per topic, in the order of the first work. The bar is that of his card, of all numbers of the topic: of the
 * marks alone one red number of six filled it. `marksText` — `markedCounts` of the card.
 */
export function journeySteps(
  row: Pick<StatsStudentRow, 'steps'>,
  context: StatsTextContext,
  marksText: (marks: { green: number; yellow: number; red: number; total: number }) => string,
): StepView[] {
  const t = context.texts.progress;
  return row.steps.map((step) => {
    const level = levelView(step, context.texts);
    const when = stepWhen(step, context);
    const trouble = step.trouble ? t.row.trouble : null;
    const marks = marksText({ green: step.green, yellow: step.yellow, red: step.red, total: step.numberCount });
    return {
      id: step.topicId,
      title: step.title,
      when,
      trouble,
      counts: { green: step.green, yellow: step.yellow, red: step.red, none: Math.max(0, step.numberCount - step.green - step.yellow - step.red) },
      marks,
      level,
      accessibilityLabel: [step.title, step.isCurrent ? t.row.currentBadge : null, trouble, when, marks, level?.label]
        .filter(Boolean)
        .join('. '),
    };
  });
}

export type StudentsListHead = {
  /** «Требуют внимания» — the title inside the card of the list: neither the page nor every row says it. No count (98 §3.4). */
  title: string | null;
  /** «Найдено 3 ученика» — a line of information above the rows of a search. */
  found: string | null;
  /** The spoken name of the list, with how many it holds: «7 учеников», «Требуют внимания · 5». */
  label: string;
};

/**
 * What stands at the list of `stats.students`. The students of a topic have nothing: the page is called by the topic and its
 * first figure says how many they are.
 */
export function studentsListHead(page: Pick<StatisticsStudentsPage, 'mode' | 'total'>, texts: StatisticsTexts, locale: Locale): StudentsListHead {
  const t = texts.progress;
  return {
    title: page.mode === 'attention' ? t.attention.title : null,
    found: page.mode === 'search' ? plural(locale, page.total, t.search.foundForms) : null,
    label:
      page.mode === 'search'
        ? plural(locale, page.total, t.search.foundForms)
        : page.mode === 'topic'
          ? plural(locale, page.total, t.topicList.countForms)
          : countedCaption(t.attention.title, page.total),
  };
}

/* ── «Как считаем» ──────────────────────────────────────────────────────── */

export type HowToBlock = 'hours' | 'progress' | 'work';

export function howToText(block: HowToBlock, texts: StatisticsTexts, locale: Locale): string {
  if (block === 'progress') return format(texts.progress.rules, { numbers: plural(locale, TROUBLE_MIN_RED, texts.progress.numberForms) });
  return texts[block].rules;
}

/* ── «Работа учителей» ──────────────────────────────────────────────────── */

export type TeacherFigureContext = {
  now: Date;
  locale: Locale;
  zone: DisplayZone;
  /** `dict.students.row` (today / yesterday / days ago). */
  relative: Parameters<typeof relativeDay>[4];
  /** `work.never`. */
  never: string;
};

/** The value of one column of the site's table: a count, or for `active` «сегодня» / «3 дня назад» / «не было». */
export function teacherFigure(row: TeacherStatsRow, sort: TeacherSort, context: TeacherFigureContext): string {
  switch (sort) {
    case 'homework':
      return String(row.homeworkIssued);
    case 'checked':
      return String(row.homeworkChecked);
    case 'calls':
      return String(row.calls);
    case 'students':
      return String(row.students);
    case 'active':
      return row.lastActiveAt ? relativeDay(row.lastActiveAt, context.now, context.locale, context.zone, context.relative) : context.never;
  }
}

/** The rows in the order of `sort` — applied on the client too, so a new sort shows at once. */
export function teacherRows(rows: readonly TeacherStatsRowDto[], sort: TeacherSort): TeacherStatsRow[] {
  return sortTeacherRows(rows.map(teacherRowFromDto), sort);
}

/* ── ИИ и банк ──────────────────────────────────────────────────────────── */

export type FooterView = {
  /** Null — the spend of the period is not kept any more: no figure is drawn. */
  runs: number | null;
  /** The site's sentence — the spoken name of the AI figure. */
  aiSentence: string;
  /**
   * The line under the figures: the cost and the failures, or why there is no figure; null — nothing to add. The cost
   * never stands beside the number of runs: «25 100 ₽» reads as one amount.
   */
  aiLine: string | null;
  bankTotal: number;
  /** The site's sentence about the bank — the spoken name of its figure. */
  bankSentence: string;
  /** What the figure does not say yet: the shares of numbers with a condition and with an answer. */
  bankLine: string;
};

export function footerView(
  data: Pick<PlatformStatisticsResponse, 'footer' | 'selection'>,
  texts: StatisticsTexts,
  locale: Locale,
  sharesTemplate: string,
): FooterView {
  const t = texts.more;
  const { ai, aiExpiredDays, bank } = data.footer;
  const { span } = texts.periods[data.selection.preset];
  const cost = formatRubAmount(ai.totalCostRub, intlLocaleOf(locale));
  const failed = ai.entries.reduce((sum, entry) => sum + entry.failed, 0);
  const failures = failed > 0 ? plural(locale, failed, t.aiFailedForms) : null;
  const shares = {
    conditionPercent: completionPercent(bank.withCondition, bank.total),
    answerPercent: completionPercent(bank.withAnswer, bank.total),
  };
  const bankView = {
    bankTotal: bank.total,
    bankSentence: format(t.bank, { numbers: plural(locale, bank.total, t.bankNumbersForms), ...shares }),
    bankLine: format(sharesTemplate, shares),
  };
  if (aiExpiredDays !== null) {
    const expired = format(t.aiExpired, { days: aiExpiredDays });
    return { runs: null, aiSentence: expired, aiLine: expired, ...bankView };
  }
  if (ai.totalRuns === 0) return { runs: 0, aiSentence: format(t.aiNone, { span }), aiLine: null, ...bankView };
  const sentence = format(t.ai, { span, runs: plural(locale, ai.totalRuns, t.aiRunsForms), cost });
  const aiLine = [cost, failures].filter(Boolean).join(' · ');
  return { runs: ai.totalRuns, aiSentence: failures ? `${sentence}, ${failures}` : sentence, aiLine, ...bankView };
}
