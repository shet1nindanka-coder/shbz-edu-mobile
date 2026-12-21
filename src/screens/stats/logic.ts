/**
 * Pure logic of the statistics page (`stats.main`, docs/spec/93-sync-developer.md C1, §3.5.1): what a card,
 * a row and a sheet show, built from the one response of `stats.getPlatformStatistics`. The rules are the
 * site's (`src/domain/platform-statistics.ts`); this file only turns the wire DTO (ISO instants) into the
 * domain shapes (Date) and picks the short phone wording. No React — `tests/stats-logic.test.ts`.
 */
import type {
  PlatformStatisticsResponse,
  RiskNewcomer as RiskNewcomerDto,
  RiskReason as RiskReasonDto,
  RiskRow as RiskRowDto,
  StatsLiveLesson,
  StatsPeriod,
  StatsTrend,
  TeacherSort,
  TeacherStatsRow as TeacherStatsRowDto,
} from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { formatRubAmount } from '@/domain/developer-stats';
import {
  collapseFinalDot,
  describeRiskReason,
  describeTrend,
  isIdleTeacher,
  RISK_GONE_DAYS,
  RISK_INACTIVE_DAYS,
  RISK_OVERDUE_WINDOW_DAYS,
  RISK_RED_WINDOW_DAYS,
  sortTeacherRows,
  type RiskLevel,
  type RiskNewcomer,
  type RiskReason,
  type RiskRow,
  type RiskTextContext,
  type StatisticsTexts,
  type TeacherStatsRow,
} from '@/domain/platform-statistics';
import { completionPercent } from '@/domain/statuses';
import { relativeDay } from '@/domain/student-row-details';
import { zonedParts, type DisplayZone } from '@/domain/time-zone';
import { format, plural } from '@/lib/i18n/format';
import { intlLocaleOf, type Locale } from '@/lib/i18n/locale';
import type { AppLink } from '@/navigation/routes';

/* ── Wire DTO → domain ──────────────────────────────────────────────────── */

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

export function riskRowFromDto(row: RiskRowDto): RiskRow {
  return { ...row, reasons: row.reasons.map(riskReasonFromDto) };
}

export function newcomerFromDto(newcomer: RiskNewcomerDto): RiskNewcomer {
  return { ...newcomer, createdAt: new Date(newcomer.createdAt) };
}

/** The server's «now» of the response: the end of the current range (the site renders with the same `now`). */
export function statsNow(data: Pick<PlatformStatisticsResponse, 'ranges'>): Date {
  return new Date(data.ranges.current.to);
}

/* ── Links ──────────────────────────────────────────────────────────────── */

/** `stats.main` with the site's defaults left out (`statsHref`: no `period` for the week, no `sort` for lessons). */
export function statsLink(period: StatsPeriod, sort: TeacherSort): AppLink {
  return {
    screen: 'stats.main',
    ...(period === '30d' ? { period: '30d' as const } : {}),
    ...(sort !== 'lessons' ? { sort } : {}),
  };
}

/**
 * The journal of the same period (`statsJournalHref`, same rule): a teacher's actions (`actor`) or the AI
 * section (`section: "ai"`); 30 days only for the 30-day period, the journal's default otherwise.
 */
export function statsJournalTarget(period: StatsPeriod, filters: { actor?: string; section?: string } = {}): AppLink {
  return {
    screen: 'developer.journal',
    ...(filters.section ? { section: filters.section } : {}),
    ...(filters.actor ? { actor: filters.actor } : {}),
    ...(period === '30d' ? { days: 30 } : {}),
  };
}

/* ── The period caption ─────────────────────────────────────────────────── */

/**
 * «Неделя с пн, 14 дек. по сейчас. Сравнение — … пн, 7 дек. — пн, 14 дек., 15:20.» (`describeRanges` of the
 * site) in the reader's zone: weekday short + `dayMonthShort`; the end of the week's comparison adds the time.
 */
export function rangeCaption(
  ranges: PlatformStatisticsResponse['ranges'],
  period: StatsPeriod,
  texts: StatisticsTexts,
  locale: Locale,
  zone: DisplayZone,
  weekdaysShort: readonly string[],
): string {
  const day = (value: string) => {
    const weekday = weekdaysShort[zonedParts(value, zone).weekday] ?? '';
    const date = formatInZone(value, 'dayMonthShort', locale, zone) ?? '';
    // Intl's short weekday: «пн, 7 дек.» in Russian, «Mon 7 Dec» in English.
    return locale === 'ru' ? `${weekday.toLowerCase()}, ${date}` : `${weekday} ${date}`;
  };
  const dayTime = (value: string) => `${day(value)}, ${formatInZone(value, 'time', locale, zone) ?? ''}`;
  const previousEnd = period === 'week' ? dayTime : day;

  return collapseFinalDot(
    format(texts.periods[period].range, {
      from: day(ranges.current.from),
      prevFrom: day(ranges.previous.from),
      prevTo: previousEnd(ranges.previous.to),
    }),
  );
}

/* ── Пульс ──────────────────────────────────────────────────────────────── */

export type TrendTone = 'up' | 'down' | 'same';
export type TrendView = { icon: 'arrowUp' | 'arrowDown' | 'forward'; tone: TrendTone; text: string };

/** The card's trend row: an arrow and the signed difference («+3», «−2» with the minus sign, «0»). */
export function trendView(trend: StatsTrend): TrendView {
  switch (trend.direction) {
    case 'up':
      return { icon: 'arrowUp', tone: 'up', text: `+${Math.abs(trend.delta)}` };
    case 'down':
      return { icon: 'arrowDown', tone: 'down', text: `−${Math.abs(trend.delta)}` };
    case 'same':
      return { icon: 'forward', tone: 'same', text: '0' };
  }
}

export const PULSE_KEYS = ['active', 'sent', 'checked', 'lessons'] as const;
export type PulseKey = (typeof PULSE_KEYS)[number];

export type PulseCardView = {
  key: PulseKey;
  trend: StatsTrend;
  /** The site's label with the period («Занимались за эту неделю»): the sheet title and the spoken name. */
  label: string;
  /** Two words for the card. */
  short: string;
  /** «+3 к прошлой неделе (было 1)» / «как на прошлой неделе». */
  trendText: string;
  /** The site's note lines, in its order (`of`, `note`, `month` …). */
  notes: string[];
  /** «Ещё не начинали: 2» — the active card's link to the newcomers (only when there are any). */
  newcomers: string | null;
  /** «сейчас идёт 1» — the lessons card, only while a lesson runs. */
  live: string | null;
  liveLessons: StatsLiveLesson[];
};

function pulseTrend(data: PlatformStatisticsResponse, key: PulseKey): StatsTrend {
  switch (key) {
    case 'active':
      return data.pulse.active;
    case 'sent':
      return data.pulse.homeworkSent;
    case 'checked':
      return data.pulse.homeworkChecked;
    case 'lessons':
      return data.pulse.lessonsHeld;
  }
}

/** The four pulse cards (the site's `PulseCard`s): figure, short label, trend and what the sheet says. */
export function pulseCards(
  data: PlatformStatisticsResponse,
  texts: StatisticsTexts,
  short: Record<PulseKey, string>,
  locale: Locale,
): PulseCardView[] {
  const t = texts.pulse;
  const { period, pulse, risk } = data;
  const span = texts.periods[period].span;
  const notes: Record<PulseKey, string[]> = {
    active: [
      format(t.active.of, { total: pulse.students }),
      t.active.note,
      ...(period === '30d' ? [] : [format(t.active.month, { n: pulse.active30 })]),
    ],
    sent: [format(t.sent.note, { issued: pulse.homeworkIssued.current })],
    checked: [t.checked.note],
    lessons: [format(t.lessons.note, { open: pulse.lessonsHeldOpen })],
  };

  return PULSE_KEYS.map((key) => {
    const trend = pulseTrend(data, key);
    return {
      key,
      trend,
      label: format(t[key].label, { span }),
      short: short[key],
      trendText: describeTrend(trend, period, texts),
      notes: notes[key],
      newcomers: key === 'active' && risk.newcomersTotal > 0 ? format(t.newcomers, { n: risk.newcomersTotal }) : null,
      live: key === 'lessons' && pulse.lessonsLive > 0 ? plural(locale, pulse.lessonsLive, t.lessons.liveForms) : null,
      liveLessons: key === 'lessons' ? pulse.liveLessons : [],
    };
  });
}

/* ── Учителя ────────────────────────────────────────────────────────────── */

export type TeacherFigureContext = {
  now: Date;
  locale: Locale;
  zone: DisplayZone;
  /** `dict.students.row` (today / yesterday / days ago). */
  relative: Parameters<typeof relativeDay>[4];
  /** `teachers.never`. */
  never: string;
};

/** The value of one column of the site's table: a count, or for `active` «сегодня» / «3 дня назад» / «не было». */
export function teacherFigure(row: TeacherStatsRow, sort: TeacherSort, context: TeacherFigureContext): string {
  switch (sort) {
    case 'lessons':
      return String(row.lessonsHeld);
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

/** The one label of a row: «ведёт занятие сейчас» wins over «ничего за период» (the site's order). */
export function teacherBadge(row: TeacherStatsRow, liveLeaderIds: ReadonlySet<string>): 'live' | 'idle' | null {
  if (liveLeaderIds.has(row.id)) return 'live';
  return isIdleTeacher(row) ? 'idle' : null;
}

/** The rows in the order of `sort` — applied on the client too, so a new sort shows at once. */
export function teacherRows(data: PlatformStatisticsResponse, sort: TeacherSort): TeacherStatsRow[] {
  return sortTeacherRows(data.teachers.rows.map(teacherRowFromDto), sort);
}

/* ── Ученики в риске ────────────────────────────────────────────────────── */

export type RiskRowView = {
  id: string;
  title: string;
  /** The first (most important) reason. */
  caption: string;
  /** Red caption for an overdue homework or a run of «не решено» (the site's red chips); muted otherwise. */
  tone: 'attention' | 'muted';
  /** «+1» when the row has more reasons than it shows. */
  more: string | null;
  level: RiskLevel;
  /** Every reason, for the row's accessible name and the card it opens. */
  reasons: string[];
  accessibilityLabel: string;
};

export function riskRowView(row: RiskRow, context: RiskTextContext, moreTemplate: string): RiskRowView {
  const reasons = row.reasons.map((reason) => describeRiskReason(reason, context));
  const first = row.reasons[0];
  const hidden = reasons.length - 1;
  return {
    id: row.id,
    title: row.name,
    caption: reasons[0] ?? '',
    tone: first && (first.kind === 'overdue' || first.kind === 'notSolved') ? 'attention' : 'muted',
    more: hidden > 0 ? format(moreTemplate, { n: hidden }) : null,
    level: row.level,
    reasons,
    accessibilityLabel: [row.name, ...reasons].join('. '),
  };
}

/** The muted lines under the risk list: «Показаны 15 самых срочных из 18.» and the «gone» count. */
export function riskFootnotes(risk: PlatformStatisticsResponse['risk'], texts: StatisticsTexts, locale: Locale): { shownOf: string | null; gone: string | null } {
  const t = texts.risk;
  return {
    shownOf: risk.total > risk.rows.length ? format(t.shownOf, { shown: risk.rows.length, total: risk.total }) : null,
    gone: risk.gone > 0 ? format(plural(locale, risk.gone, t.goneForms), { days: RISK_GONE_DAYS }) : null,
  };
}

/** «Кому стоит написать…» with the site's windows. */
export function riskHint(texts: StatisticsTexts): string {
  return format(texts.risk.hint, {
    overdueDays: RISK_OVERDUE_WINDOW_DAYS,
    redDays: RISK_RED_WINDOW_DAYS,
    inactiveDays: RISK_INACTIVE_DAYS,
  });
}

/** A section caption with its count: «Ученики в риске · 6»; the count only when there is one. */
export function countedCaption(title: string, count: number): string {
  return count > 0 ? `${title} · ${count}` : title;
}

/* ── ИИ и банк ──────────────────────────────────────────────────────────── */

export type FooterView = {
  runs: number;
  /** «3,68 ₽». */
  cost: string;
  /** The site's sentence «ИИ за эту неделю: 2 запуска, 3,68 ₽» — the spoken name of the AI figure. */
  aiSentence: string;
  /** «2 сбоя · ≈ 0,61 ₽ на ученика, который занимался» or «ИИ за эту неделю не вызывался.». */
  aiLine: string;
  /** Whether the journal note (`aiJournalRows`) applies: only when there were runs. */
  aiJournalNote: boolean;
  bankTotal: number;
  bankLine: string;
};

export function footerView(data: PlatformStatisticsResponse, texts: StatisticsTexts, locale: Locale): FooterView {
  const t = texts.more;
  const { ai, bank } = data.footer;
  const span = texts.periods[data.period].span;
  const intlLocale = intlLocaleOf(locale);
  const cost = formatRubAmount(ai.totalCostRub, intlLocale);
  const failed = ai.entries.reduce((sum, entry) => sum + entry.failed, 0);
  const active = data.pulse.active.current;
  const aiLine =
    ai.totalRuns > 0
      ? [
          failed > 0 ? plural(locale, failed, t.aiFailedForms) : null,
          active > 0 ? format(t.aiPerStudent, { cost: formatRubAmount(ai.totalCostRub / active, intlLocale) }) : null,
        ]
          .filter((part): part is string => part !== null)
          .join(' · ')
      : format(t.aiNone, { span });

  return {
    runs: ai.totalRuns,
    cost,
    aiSentence: format(t.ai, { span, runs: plural(locale, ai.totalRuns, t.aiRunsForms), cost }),
    aiLine,
    aiJournalNote: ai.totalRuns > 0,
    bankTotal: bank.total,
    bankLine: format(t.bank, {
      numbers: plural(locale, bank.total, t.bankNumbersForms),
      withCondition: bank.withCondition,
      conditionPercent: completionPercent(bank.withCondition, bank.total),
      withAnswer: bank.withAnswer,
      answerPercent: completionPercent(bank.withAnswer, bank.total),
    }),
  };
}
