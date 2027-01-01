// Pure decisions of the «Сервер» block of the panel's status tab (93-sync-developer C2, §3.5.2; 94 R24): the
// status words and their attention tones, the metric tiles in the site's order with their values and hints,
// the sparkline geometry, the availability strip and the incident rows. Mirrors the site's
// components/developer-server-monitor.tsx; what the site shows on hover is a sheet here. Dates in the device
// zone. No React, no RN — covered by tests/developer-server-monitor-logic.test.ts.
import {
  SERVER_METRIC_ORDER,
  type AvailabilitySlotDto,
  type AvailabilityStatus,
  type JournalFeed,
  type JournalOutcome,
  type JournalSection,
  type Locale,
  type ServerIncidentDto,
  type ServerMetricKey,
  type ServerMonitorPeriodDto,
  type ServerMonitorView,
} from '@/api/types';
import { availabilityErrorText } from '@/domain/availability-errors';
import { SOURCE_LABELS } from '@/domain/availability-sources';
import { formatInZone, shortDateTime } from '@/domain/dates';
import { keepTimes, keepTogether } from '@/domain/keep-together';
import { pastMomentInWords, type NearDayTexts } from '@/domain/lesson-when';
import { zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import { format, type Dictionary } from '@/lib/i18n';

import { aiFailureText, failureToName } from './ai-failure';

export type ServerDict = Dictionary['planner']['devPanel']['status']['server'];
type DurationsDict = ServerDict['durations'];

export type MonitorPeriod = 'day' | 'week';
/** The site's `StatusKey`: a check's verdict, or no check yet (`none`), or the monitor switched off (`off`). */
export type MonitorStatusKey = AvailabilityStatus | 'none' | 'off';
export type TelegramState = 'off' | 'ok' | 'failing' | 'unknown';
export type VideoState = 'off' | 'ok' | 'failing';
/** A coloured chip only where attention is needed (94 R25: monitor states in red / yellow). */
export type AttentionTone = 'red' | 'yellow';

// ───────────────────────────── states ─────────────────────────────

export function availabilityStatusOf(availability: ServerMonitorView['availability']): MonitorStatusKey {
  if (!availability.enabled) return 'off';
  return availability.latest ? availability.latest.status : 'none';
}

/** Failing while the last failure is newer than the last success (the site's `telegramState`). */
export function telegramStateOf(telegram: ServerMonitorView['telegram']): TelegramState {
  if (!telegram.configured) return 'off';
  const { lastFailure, lastSuccess } = telegram;
  if (lastFailure && (!lastSuccess || Date.parse(lastFailure.at) > Date.parse(lastSuccess.at))) return 'failing';
  return lastSuccess ? 'ok' : 'unknown';
}

/** DEGRADED yellow, DOWN red; every other state is a muted word. */
export function availabilityTone(status: MonitorStatusKey): AttentionTone | null {
  if (status === 'DOWN') return 'red';
  if (status === 'DEGRADED') return 'yellow';
  return null;
}

export function telegramTone(state: TelegramState): AttentionTone | null {
  return state === 'failing' ? 'red' : null;
}

/** The video server of the lesson calls: not configured, answers, does not answer (95-sync-developer C8). */
export function videoStateOf(video: ServerMonitorView['video']): VideoState {
  if (!video) return 'off';
  return video.ok ? 'ok' : 'failing';
}

/** «звонков сейчас: 2 · участников: 5 · ответ за 41 мс»; null while there is nobody to ask. */
export function videoNowText(video: ServerMonitorView['video'], t: ServerDict): string | null {
  if (!video?.ok) return null;
  return format(t.videoNow, { calls: video.calls, people: video.people, ms: video.latencyMs ?? 0 });
}

/** The journal of what the AI has broken down on since yesterday: the row counts it, and leads to these very entries. */
export const AI_FAILURES_QUERY: { section: JournalSection[]; outcome: JournalOutcome; days: number } = { section: ['ai'], outcome: 'broken', days: 1 };

export type AiState = {
  label: string;
  failing: boolean;
  /** «Кончилась квота у поставщика ИИ: пополните счёт» and «сегодня, 13:30»: the failure to do something about (`failureToName`). */
  facts: readonly string[];
};

/** Whether the AI works: the panel had the site, Telegram and the calls, and an empty quota was found in the journal by chance. Not read — «нет данных», never «работает». */
export function aiStateOf(
  { enabled, failures }: { enabled: boolean; failures: Pick<JournalFeed, 'entries' | 'total'> | null },
  m: MobileDictionary['developer'],
  { now, locale, days, zone }: { now: number; locale: Locale; days: NearDayTexts; zone: DisplayZone },
): AiState {
  if (!enabled) return { label: m.ai.off, failing: false, facts: [] };
  if (failures === null) return { label: m.ai.unknown, failing: false, facts: [] };
  const failure = failureToName(failures.entries);
  if (!failure) return { label: m.ai.quiet, failing: false, facts: [] };
  const cause = aiFailureText(failure.error, m.ai) ?? failure.error;
  const when = pastMomentInWords(failure.createdAt, now, locale, days, zone);
  return { label: format(m.ai.failures, { n: failures.total }), failing: true, facts: [cause, when.replace(/ /g, '\u00a0')].filter((fact): fact is string => Boolean(fact)) };
}

// ───────────────────────────── numbers and durations ─────────────────────────────

/**
 * What `Intl.NumberFormat(intl, { min/maxFractionDigits: digits })` prints for ru-RU and en-GB (the site's
 * `fmt.number`): ru groups by a no-break space with a decimal comma, en by a comma with a decimal point.
 */
export function formatDecimal(value: number, digits: 0 | 1, locale: Locale): string {
  const ru = locale === 'ru';
  const factor = 10 ** digits;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  const [whole, fraction] = Math.abs(rounded).toFixed(digits).split('.');
  const sign = rounded < 0 ? '-' : '';
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ru ? '\u00a0' : ',');
  return `${sign}${grouped}${fraction ? `${ru ? ',' : '.'}${fraction}` : ''}`;
}

/** Small database latencies with a tenth, the rest whole (the site's `fractionDigits`). */
export function fractionDigits(key: ServerMetricKey, value: number): 0 | 1 {
  return key === 'db' && value < 10 ? 1 : 0;
}

/** «12 %», «3,1 мс». */
export function metricValueText(key: ServerMetricKey, value: number, t: ServerDict, locale: Locale): string {
  return format(t.metrics[key].value, { value: formatDecimal(value, fractionDigits(key, value), locale) });
}

/** «7 мин», «3 ч 5 мин», «2 д 4 ч» (the site's `useDuration`; at least one minute). */
export function formatDuration(ms: number, d: DurationsDict): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return format(d.minutes, { m: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return format(d.hours, { h: hours, m: minutes % 60 });
  return format(d.days, { d: Math.floor(hours / 24), h: hours % 24 });
}

// ───────────────────────────── metric tiles ─────────────────────────────

type Latest = NonNullable<ServerMonitorView['latest']>;

/** The site's order; swap only when the server has a swap file. */
export function visibleMetrics(latest: Pick<Latest, 'swapTotalMb'>): ServerMetricKey[] {
  return SERVER_METRIC_ORDER.filter((key) => key !== 'swap' || latest.swapTotalMb > 0);
}

export type MetricTile = {
  key: ServerMetricKey;
  label: string;
  /** The latest value («12 %»; the database without an answer — «нет ответа»). */
  value: string;
  /** What the name and the figure do not say: «нагрузка за 5 минут · ядер: 2». The database has nothing to add. */
  hint?: string;
};

/** One tile per visible metric, with the latest sample's value and the site's hint. */
export function metricTiles(latest: Latest, t: ServerDict, locale: Locale): MetricTile[] {
  const value = (key: ServerMetricKey, raw: number) => metricValueText(key, raw, t, locale);
  const facts: Record<ServerMetricKey, { value: string; hint?: string }> = {
    cpu: {
      value: value('cpu', (latest.load5 / Math.max(1, latest.cpuCount)) * 100),
      hint: format(t.metrics.cpu.hint, { n: latest.cpuCount }),
    },
    memory: {
      value: value('memory', latest.memTotalMb ? (1 - latest.memAvailableMb / latest.memTotalMb) * 100 : 0),
      hint: format(t.metrics.memory.hint, {
        free: formatDecimal(latest.memAvailableMb / 1024, 1, locale),
        total: formatDecimal(latest.memTotalMb / 1024, 1, locale),
      }),
    },
    disk: { value: value('disk', latest.diskUsedPct), hint: format(t.metrics.disk.hint, { total: Math.round(latest.diskTotalGb) }) },
    db: { value: latest.dbLatencyMs === null ? t.dbNoAnswer : value('db', latest.dbLatencyMs) },
    rss: {
      value: value('rss', latest.processRssMb),
      hint: format(t.metrics.rss.hint, { uptime: formatDuration(latest.processUptimeSec * 1000, t.durations) }),
    },
    // The longest freeze of five minutes; a sample from before it was measured has only its p99.
    eventLoop: { value: value('eventLoop', latest.eventLoopMaxMs ?? latest.eventLoopP99Ms), hint: t.metrics.eventLoop.hint },
    swap: { value: value('swap', latest.swapUsedMb), hint: format(t.metrics.swap.hint, { total: latest.swapTotalMb }) },
  };
  return visibleMetrics(latest).map((key) => ({ key, label: t.metrics[key].label, ...facts[key] }));
}

/**
 * Something of the server itself is wrong now: an incident that is not over (a restart is a moment, its `to` is always null), or the database has not
 * answered the last sample. The metrics have no thresholds of their own, on the site neither — a tile is never red.
 */
export function metricsNeedAttention({ latest, incidents }: Pick<ServerMonitorView, 'latest' | 'incidents'>): boolean {
  return (latest !== null && latest.dbLatencyMs === null) || incidents.some((incident) => incident.to === null && !isMoment(incident));
}

/** The chart's ceiling: percentages 0–100, the rest from zero to the maximum with a margin (`metricCeiling`). */
export function metricCeiling(key: ServerMetricKey, values: readonly (number | null)[]): number {
  const present = values.map((value) => value ?? 0);
  if (key === 'cpu' || key === 'memory' || key === 'disk') return Math.max(100, ...present);
  const max = Math.max(0, ...present);
  const floor = key === 'db' ? 20 : key === 'eventLoop' ? 100 : 1;
  return Math.max(floor, max * 1.15);
}

/** Start of bucket `index` of a period (bucket i covers [from + i·step, from + (i+1)·step)). */
export function bucketStart(period: Pick<ServerMonitorPeriodDto, 'from' | 'to'>, index: number, length: number): number {
  const from = Date.parse(period.from);
  const step = length > 0 ? (Date.parse(period.to) - from) / length : 0;
  return from + index * step;
}

export type SeriesSummary = { min: number; max: number; last: number; lastIndex: number };

/** Min / max / the last present value of a series; null when the period has no sample. */
export function seriesSummary(values: readonly (number | null)[]): SeriesSummary | null {
  let min = Infinity;
  let max = -Infinity;
  let lastIndex = -1;
  values.forEach((value, index) => {
    if (value === null) return;
    min = Math.min(min, value);
    max = Math.max(max, value);
    lastIndex = index;
  });
  if (lastIndex < 0) return null;
  return { min, max, last: values[lastIndex] as number, lastIndex };
}

/** «Процессор за период: от 3 % до 41 %», or «Процессор: нет данных за период». */
export function sparkAria(key: ServerMetricKey, values: readonly (number | null)[], t: ServerDict, locale: Locale): string {
  const label = t.metrics[key].label;
  const summary = seriesSummary(values);
  if (!summary) return `${label}: ${t.sparkEmpty}`;
  return format(t.sparkAria, { label, min: metricValueText(key, summary.min, t, locale), max: metricValueText(key, summary.max, t, locale) });
}

/** Vertical position of a value in a chart `height` high (2 px of air at both edges, as on the site). */
function sparkY(value: number, ceiling: number, height: number): number {
  return height - 2 - (Math.min(value, ceiling) / ceiling) * (height - 4);
}

/** The line's path with a break at every empty bucket (a gap, not a zero). */
export function sparkPath(values: readonly (number | null)[], width: number, height: number, ceiling: number): string {
  const step = values.length > 1 ? width / (values.length - 1) : width;
  let path = '';
  let open = false;
  values.forEach((value, index) => {
    if (value === null) {
      open = false;
      return;
    }
    path += `${open ? 'L' : 'M'}${(index * step).toFixed(1)},${sparkY(value, ceiling, height).toFixed(1)}`;
    open = true;
  });
  return path;
}

/** Where the last value's dot sits; null without a value. */
export function sparkLastPoint(values: readonly (number | null)[], width: number, height: number, ceiling: number): { x: number; y: number } | null {
  const summary = seriesSummary(values);
  if (!summary) return null;
  const step = values.length > 1 ? width / (values.length - 1) : width;
  return { x: summary.lastIndex * step, y: sparkY(summary.last, ceiling, height) };
}

/** A point's time: the clock for the day, a short date-time for the week (the site's `pointTime`). */
export function pointTime(at: number, period: MonitorPeriod, now: number, locale: Locale, zone: DisplayZone): string {
  const iso = new Date(at).toISOString();
  return period === 'day' ? (formatInZone(iso, 'time', locale, zone) ?? '') : shortDateTime(iso, locale, zone, now);
}

/**
 * The last bucket of a metric, shown in its sheet instead of the site's hover tip «{time}: {value}»: its time
 * (the clock for the day, a short date-time for the week) and its value apart — «14:15: 12 %» read as a clock
 * on the pair's value side.
 */
export function lastPoint(
  key: ServerMetricKey,
  period: MonitorPeriod,
  view: Pick<ServerMonitorPeriodDto, 'from' | 'to'>,
  values: readonly (number | null)[],
  t: ServerDict,
  now: number,
  locale: Locale,
  zone: DisplayZone,
): { time: string; value: string } | null {
  const summary = seriesSummary(values);
  if (!summary) return null;
  const at = bucketStart(view, summary.lastIndex, values.length);
  return { time: pointTime(at, period, now, locale, zone), value: metricValueText(key, summary.last, t, locale) };
}

// ───────────────────────────── availability ─────────────────────────────

const STRIP_STATUSES = ['UP', 'DEGRADED', 'DOWN', 'UNKNOWN'] as const;

export function stripCounts(slots: readonly AvailabilitySlotDto[]): Record<AvailabilityStatus, number> {
  const counts: Record<AvailabilityStatus, number> = { UP: 0, DEGRADED: 0, DOWN: 0, UNKNOWN: 0 };
  for (const slot of slots) if (slot.status) counts[slot.status] += 1;
  return counts;
}

/** «Доступен — 140, Частично — 4», or «Нет проверок» for a period without a check. */
export function stripCountsText(slots: readonly AvailabilitySlotDto[], t: ServerDict): string {
  const counts = stripCounts(slots);
  const parts = STRIP_STATUSES.filter((key) => counts[key] > 0).map((key) => `${t.statuses[key]} — ${counts[key]}`);
  return parts.join(', ') || t.statuses.none;
}

/** «Доступность сайта по внешним проверкам: Доступен — 140, Частично — 4» (the site's strip label). */
export function stripAria(slots: readonly AvailabilitySlotDto[], t: ServerDict): string {
  return `${t.stripAria}: ${stripCountsText(slots, t)}`;
}

export type StripSlotRow = { index: number; status: AvailabilityStatus; text: string };

/**
 * The slots whose check was not «Доступен», newest first, each as the site's hover tip («сегодня, 14:10 · Частично ·
 * 14 из 20»): the strip's sheet on a phone, which has no hover. [MOBILE] The time is the end of the slot, when its check was made, with
 * its day: the site's start of it was ten minutes off the incident it had begun, and yesterday's «16:50» stood in the future (разработчик). A day has 144 slots — the sheet lists only
 * the ones that need attention, under the counts of every status (`stripCountsText`); empty slots are the
 * strip's bare track.
 */
export function stripSlotRows(
  period: MonitorPeriod,
  view: Pick<ServerMonitorPeriodDto, 'from' | 'to' | 'availability'>,
  t: ServerDict,
  days: NearDayTexts,
  now: number,
  locale: Locale,
  zone: DisplayZone,
): StripSlotRow[] {
  const slots = view.availability;
  const rows: StripSlotRow[] = [];
  slots.forEach((slot, index) => {
    if (!slot.status || slot.status === 'UP') return;
    const at = bucketStart(view, index + 1, slots.length);
    const time = period === 'day' ? pastMomentInWords(at, now, locale, days, zone) : pointTime(at, period, now, locale, zone);
    rows.push({
      index,
      status: slot.status,
      text: format(t.stripTip, { time, status: t.statuses[slot.status], ok: slot.okCount, total: slot.totalCount }),
    });
  });
  return rows.reverse();
}

/** The three labels under the strip: the clock for the day, the dates for the week (the site's `axis`). */
export function stripAxis(period: MonitorPeriod, view: Pick<ServerMonitorPeriodDto, 'from' | 'to'>, locale: Locale, zone: DisplayZone): [string, string, string] {
  const from = Date.parse(view.from);
  const to = Date.parse(view.to);
  const style = period === 'day' ? 'time' : 'dayMonthShort';
  const label = (at: number) => formatInZone(new Date(at).toISOString(), style, locale, zone) ?? '';
  return [label(from), label((from + to) / 2), label(to)];
}

type LatestCheck = NonNullable<ServerMonitorView['availability']['latest']>;

/** «17 из 20 узлов · Россия 7/10 · за границей 10/10», broken only between the facts; null when the check has no node verdicts. */
export function availabilityNodesText(check: LatestCheck, t: ServerDict): string | null {
  if (check.totalCount <= 0) return null;
  const line = format(t.availabilityNodes, {
    ok: check.okCount,
    total: check.totalCount,
    ruOk: check.ruOk,
    ruTotal: check.ruTotal,
    abroadOk: check.abroadOk,
    abroadTotal: check.abroadTotal,
  });
  return keepTimes(line.split(' · ').map(keepTogether).join(' · '));
}

/** «Не открылось: ru3 (нет соединения), …» — the first five failed nodes, as on the site; the reason in the language of the panel, an unknown one as it came. */
export function failedNodesText(check: LatestCheck, t: ServerDict): string | null {
  if (check.failures.length === 0) return null;
  return format(t.failedNodes, { list: check.failures.slice(0, 5).map((failure) => `${failure.node} (${availabilityErrorText(failure.error, t.errors)})`).join(', ') });
}

export type SourceLine = { key: string; text: string; reportUrl: string | null };

/**
 * What each of the two sources saw: «check-host: 20 из 20», «Globalping: нет ответа (HTTP 502)». A silent source says
 * nothing about the site, so its line is no alarm. [] for a check made before the second source (23.12.2026).
 */
export function sourceLines(check: Pick<LatestCheck, 'sources'>, t: ServerDict): SourceLine[] {
  return check.sources.map((item) => {
    const source = SOURCE_LABELS[item.source];
    const text =
      item.status === 'UNKNOWN'
        ? format(t.sourceSilent, { source, error: item.error ? availabilityErrorText(item.error, t.errors) : '—' })
        : format(t.sourceNodes, { source, ok: item.okCount, total: item.totalCount });
    return { key: item.source, text, reportUrl: item.reportUrl };
  });
}

/**
 * The one caption of the «Доступность снаружи» row: the nodes when the site was not reachable everywhere
 * (the fact the row is opened for), else when it was checked. Nothing while there is no check.
 */
export function availabilityCaption(check: LatestCheck | null, t: ServerDict, now: number, locale: Locale, days: NearDayTexts, zone: DisplayZone): string | null {
  if (!check) return null;
  const nodes = availabilityNodesText(check, t);
  if ((check.status === 'DEGRADED' || check.status === 'DOWN') && nodes) return nodes;
  return format(t.availabilityAt, { time: pastMomentInWords(check.at, now, locale, days, zone) });
}

/** The one caption of the «Telegram» row: the failure while failing, else the last delivery. */
export function telegramCaption(telegram: ServerMonitorView['telegram'], t: ServerDict, now: number, locale: Locale, days: NearDayTexts, zone: DisplayZone): string | null {
  const state = telegramStateOf(telegram);
  if (state === 'failing' && telegram.lastFailure) {
    return format(t.telegramLastFail, { time: pastMomentInWords(telegram.lastFailure.at, now, locale, days, zone), error: telegram.lastFailure.error });
  }
  if (telegram.lastSuccess) {
    const line = format(t.telegramLastOk, {
      time: keepTogether(pastMomentInWords(telegram.lastSuccess.at, now, locale, days, zone)),
      route: t.telegramRoutes[telegram.lastSuccess.route],
    });
    // «напрямую» alone on the second line of a narrow phone reads as a mistake: one word stays with the time.
    return line.replace(/, (?=\S+$)/, ',\u00a0');
  }
  return null;
}

// ───────────────────────────── incidents ─────────────────────────────

/** Unreachable and gap are DOWN, degraded is DEGRADED, a restart or reboot is a neutral point. */
export function incidentStatus(kind: ServerIncidentDto['kind']): AvailabilityStatus {
  if (kind === 'unreachable' || kind === 'gap') return 'DOWN';
  if (kind === 'degraded') return 'DEGRADED';
  return 'UNKNOWN';
}

export type IncidentRow = {
  key: string;
  kind: ServerIncidentDto['kind'];
  title: string;
  /** When: «вчера, 16:40 — 17:10», «началось сегодня, 03:10 · продолжается», «21 дек., 14:05». */
  caption: string;
  /** The length on the right; null for a point event (restart, reboot). */
  duration: string | null;
  /** The whole line («… · 40 мин · В худший момент…»): its spoken name. */
  full: string;
  /** `hints.*` or `worst`; null when there is nothing to add. */
  hint: string | null;
  /** «Прошло само, длилось 20 мин» / «Продолжается» of what was seen from outside; null — its hint says how it was. */
  state: string | null;
};

/** It happened and was over: it has no length. */
const isMoment = ({ kind }: Pick<ServerMonitorView['incidents'][number], 'kind'>) => kind === 'restart' || kind === 'reboot';

/** A template without its «· {name}» part: the duration stands on the right of the row, not in the caption. */
function withoutPart(template: string, name: string): string {
  return template.replace(new RegExp(`\\s*·\\s*\\{${name}\\}`), '');
}

export function incidentRows(
  view: Pick<ServerMonitorView, 'now' | 'incidents'>,
  t: ServerDict,
  m: MobileDictionary['developer']['server'],
  locale: Locale,
  days: NearDayTexts,
  zone: DisplayZone,
): IncidentRow[] {
  const now = Date.parse(view.now);
  const at = (iso: string) => pastMomentInWords(iso, now, locale, days, zone);
  const i = t.incidents;
  return view.incidents.map((incident) => {
    const point = isMoment(incident);
    const from = at(incident.from);
    const length = point ? null : formatDuration((incident.to ? Date.parse(incident.to) : now) - Date.parse(incident.from), t.durations);
    let caption: string;
    let when: string;
    if (point) {
      caption = from;
      when = caption;
    } else if (incident.to === null) {
      // «с {from}» of the site takes a date, and here stands «сегодня».
      const since = format(m.since, { from });
      caption = `${since} · ${i.ongoing}`;
      when = `${since} · ${length} · ${i.ongoing}`;
    } else {
      // The date is not said twice: an incident of half an hour ends on the day it began.
      const sameDay = zonedDayKey(incident.from, zone) === zonedDayKey(incident.to, zone);
      const to = (sameDay ? formatInZone(incident.to, 'time', locale, zone) : null) ?? at(incident.to);
      caption = format(withoutPart(i.range, 'duration'), { from, to });
      when = format(i.range, { from, to, duration: length ?? '' });
    }
    const hint =
      incident.kind === 'gap' || incident.kind === 'restart'
        ? i.hints[incident.kind]
        : incident.totalCount
          ? format(m.worst, {
              ok: incident.okCount ?? 0,
              total: incident.totalCount,
              ruOk: incident.ruOk ?? 0,
              ruTotal: incident.ruTotal ?? 0,
              abroadOk: incident.abroadOk ?? 0,
              abroadTotal: incident.abroadTotal ?? 0,
            })
          : null;
    return {
      key: `${incident.kind}-${incident.from}`,
      kind: incident.kind,
      title: i.kinds[incident.kind],
      caption,
      duration: length,
      full: hint ? `${when} · ${hint}` : when,
      hint,
      state: incident.kind !== 'unreachable' && incident.kind !== 'degraded' ? null : incident.to === null ? m.ongoing : format(m.over, { duration: length ?? '' }),
    };
  });
}

/** The «Сервер» caption's aside: «снимок сегодня, 14:15 · shbz-mock». */
export function sampledAtText(latest: Pick<Latest, 'at' | 'hostname'> | null, t: ServerDict, now: number, locale: Locale, days: NearDayTexts, zone: DisplayZone): string | null {
  if (!latest) return null;
  return format(t.sampledAt, { time: pastMomentInWords(latest.at, now, locale, days, zone), host: latest.hostname });
}
