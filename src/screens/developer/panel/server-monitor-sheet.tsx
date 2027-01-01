import { Linking, View } from 'react-native';

import type { ServerMetricKey, ServerMonitorView } from '@/api/types';
import { availabilityErrorText } from '@/domain/availability-errors';
import { pastMomentInWords } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Chip, Text, TextButton } from '@/ui';

import { slotColor } from './server-availability-strip';
import {
  availabilityNodesText,
  availabilityStatusOf,
  availabilityTone,
  failedNodesText,
  incidentRows,
  lastPoint,
  metricTiles,
  metricValueText,
  seriesSummary,
  sourceLines,
  stripCountsText,
  stripSlotRows,
  telegramStateOf,
  telegramTone,
  videoNowText,
  videoStateOf,
  type AttentionTone,
  type MonitorPeriod,
} from './server-monitor-logic';

/** What a tap in the «Сервер» block opened. */
export type ServerSheet =
  | { kind: 'availability' }
  | { kind: 'telegram' }
  | { kind: 'video' }
  | { kind: 'metric'; key: ServerMetricKey }
  | { kind: 'strip' }
  | { kind: 'incident'; key: string };

export type ServerMonitorSheetProps = {
  view: ServerMonitorView;
  period: MonitorPeriod;
  sheet: ServerSheet | null;
  onClose: () => void;
};

/**
 * The details behind one element of the «Сервер» block (93-sync-developer §3.5.2): what the site shows in its
 * tiles and hover tips does not fit a phone row, so a tap opens it here — the check's nodes, what each of the two sources
 * saw, the failed nodes; the Telegram deliveries; the calls running now and the video server's answer; a metric's hint with its minimum, maximum and last point; the list of the
 * strip's slots; an incident's whole line. Explanations stay inside `<Hint>`.
 */
export function ServerMonitorSheet({ view, period, sheet, onClose }: ServerMonitorSheetProps) {
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.devPanel.status.server;
  const titleOf = (shown: ServerSheet): string | undefined => {
    switch (shown.kind) {
      case 'availability':
        return t.availability;
      case 'telegram':
        return t.telegram;
      case 'video':
        return t.video;
      case 'metric':
        return t.metrics[shown.key].label;
      case 'strip':
        return m.developer.server.stripSheetTitle;
      case 'incident':
        return incidentRows(view, t, m.developer.server, locale, dict.planner.common.days, zone).find((row) => row.key === shown.key)?.title;
    }
  };

  return (
    <BottomSheet visible={sheet !== null} onClose={onClose} closeLabel={m.common.actions.close} title={sheet ? titleOf(sheet) : undefined} testID="server-sheet">
      {sheet ? <SheetBody view={view} period={period} sheet={sheet} /> : null}
    </BottomSheet>
  );
}

function SheetBody({ view, period, sheet }: { view: ServerMonitorView; period: MonitorPeriod; sheet: ServerSheet }) {
  switch (sheet.kind) {
    case 'availability':
      return <AvailabilityBody view={view} />;
    case 'telegram':
      return <TelegramBody view={view} />;
    case 'video':
      return <VideoBody view={view} />;
    case 'metric':
      return <MetricBody view={view} period={period} metric={sheet.key} />;
    case 'strip':
      return <StripBody view={view} period={period} />;
    case 'incident':
      return <IncidentBody view={view} incidentKey={sheet.key} />;
  }
}

/** The state in words; coloured only when it needs attention. */
function StateLine({ label, tone }: { label: string; tone: AttentionTone | null }) {
  return tone ? <Chip label={label} tone={tone} /> : <Text variant="bodyStrong">{label}</Text>;
}

function Line({ children, color = 'textMuted' }: { children: string; color?: 'textMuted' | 'textStrong' | 'redText' }) {
  return (
    <Text variant="small" color={color} tabular selectable>
      {children}
    </Text>
  );
}

function AvailabilityBody({ view }: { view: ServerMonitorView }) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.planner.devPanel.status.server;
  const status = availabilityStatusOf(view.availability);
  const check = view.availability.latest;
  const now = Date.parse(view.now);
  const sources = check ? sourceLines(check, t) : [];
  // Before the second source (23.12.2026) a check had one report and one reason; now they are those of its sources.
  const oldReport = sources.length === 0 ? (check?.reportUrl ?? null) : null;
  const oldError = sources.length === 0 ? (check?.error ?? null) : null;
  return (
    <View style={styles.body} testID="server-sheet-availability">
      <StateLine label={t.statuses[status]} tone={availabilityTone(status)} />
      {status === 'off' ? (
        <Hint>
          <Line>{t.availabilityOffHint}</Line>
        </Hint>
      ) : null}
      {status === 'none' ? (
        <Hint>
          <Line>{t.availabilityNoneHint}</Line>
        </Hint>
      ) : null}
      {check ? (
        <>
          {availabilityNodesText(check, t) ? <Line color="textStrong">{availabilityNodesText(check, t) ?? ''}</Line> : null}
          {sources.length > 0 ? (
            <View style={styles.sources} testID="server-sheet-sources">
              {sources.map(({ key, text, reportUrl }) =>
                // The mock never has a report (nobody is asked); a real server gives the link of each source.
                reportUrl ? (
                  <TextButton key={key} label={text} onPress={() => void Linking.openURL(reportUrl)} testID={`server-sheet-source-${key}`} />
                ) : (
                  // Muted when silent too: a source that did not answer says nothing about the site.
                  <Line key={key}>{text}</Line>
                ),
              )}
            </View>
          ) : null}
          {oldError ? <Line color="redText">{format(t.availabilityError, { error: availabilityErrorText(oldError, t.errors) })}</Line> : null}
          {failedNodesText(check, t) ? <Line>{failedNodesText(check, t) ?? ''}</Line> : null}
          <Line>
            {[
              format(t.availabilityAt, { time: pastMomentInWords(check.at, now, locale, dict.planner.common.days, zone) }),
              check.avgMs !== null ? format(t.availabilityAvg, { ms: check.avgMs }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Line>
          {oldReport ? <TextButton label={t.availabilityReport} onPress={() => void Linking.openURL(oldReport)} testID="server-sheet-report" /> : null}
        </>
      ) : null}
    </View>
  );
}

function TelegramBody({ view }: { view: ServerMonitorView }) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.planner.devPanel.status.server;
  const telegram = view.telegram;
  const state = telegramStateOf(telegram);
  const now = Date.parse(view.now);
  return (
    <View style={styles.body} testID="server-sheet-telegram">
      <StateLine label={t.telegramStates[state]} tone={telegramTone(state)} />
      {telegram.lastSuccess ? (
        <Line>
          {format(t.telegramLastOk, {
            time: pastMomentInWords(telegram.lastSuccess.at, now, locale, dict.planner.common.days, zone),
            route: t.telegramRoutes[telegram.lastSuccess.route],
          })}
        </Line>
      ) : null}
      {telegram.lastFailure ? (
        <Line color={state === 'failing' ? 'redText' : 'textMuted'}>
          {format(t.telegramLastFail, { time: pastMomentInWords(telegram.lastFailure.at, now, locale, dict.planner.common.days, zone), error: telegram.lastFailure.error })}
        </Line>
      ) : null}
      {telegram.configured ? (
        <Hint>
          <Line>{t.telegramSince}</Line>
        </Hint>
      ) : null}
    </View>
  );
}

function VideoBody({ view }: { view: ServerMonitorView }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.planner.devPanel.status.server;
  const state = videoStateOf(view.video);
  const now = videoNowText(view.video, t);
  return (
    <View style={styles.body} testID="server-sheet-video">
      <StateLine label={t.videoStates[state]} tone={state === 'failing' ? 'red' : null} />
      {now ? <Line>{now}</Line> : null}
      {state === 'off' ? (
        <Hint>
          <Line>{t.videoOffHint}</Line>
        </Hint>
      ) : null}
    </View>
  );
}

function MetricBody({ view, period, metric }: { view: ServerMonitorView; period: MonitorPeriod; metric: ServerMetricKey }) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.devPanel.status.server;
  const latest = view.latest;
  const tile = latest ? metricTiles(latest, t, locale).find((item) => item.key === metric) : undefined;
  const window = view.periods[period];
  const values = window.series[metric];
  const summary = seriesSummary(values);
  const last = lastPoint(metric, period, window, values, t, Date.parse(view.now), locale, zone);
  const value = (raw: number) => metricValueText(metric, raw, t, locale);
  return (
    <View style={styles.body} testID={`server-sheet-metric-${metric}`}>
      {tile ? (
        <View style={styles.head}>
          <Text variant="miniStat" tabular>
            {tile.value}
          </Text>
          {tile.hint ? <Line>{tile.hint}</Line> : null}
        </View>
      ) : null}
      {summary ? (
        <View style={styles.pairs}>
          <Pair label={m.developer.server.min} value={value(summary.min)} />
          <Pair label={m.developer.server.max} value={value(summary.max)} />
          {/* The time goes with the name, the pair's value is the figure alone («Последнее · 01:32» — «19 мс»). */}
          <Pair label={last ? format(m.developer.server.lastAt, { time: last.time }) : m.developer.server.last} value={last?.value ?? value(summary.last)} />
        </View>
      ) : (
        <Line>{t.sparkEmpty}</Line>
      )}
    </View>
  );
}

function Pair({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.pair} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="small" color="textMuted">
        {label}
      </Text>
      <Text variant="bodyStrong" tabular style={styles.pairValue}>
        {value}
      </Text>
    </View>
  );
}

function StripBody({ view, period }: { view: ServerMonitorView; period: MonitorPeriod }) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, locale, zone } = useI18n();
  const t = dict.planner.devPanel.status.server;
  const slots = view.periods[period];
  const rows = stripSlotRows(period, slots, t, dict.planner.common.days, Date.parse(view.now), locale, zone);
  return (
    <View style={styles.body} testID="server-sheet-strip">
      <Hint>
        <Line>{t.stripTitle}</Line>
      </Hint>
      <Line color="textStrong">{stripCountsText(slots.availability, t)}</Line>
      {rows.map((row) => (
        <View key={row.index} style={styles.slotRow}>
          <View style={[styles.dot, { backgroundColor: slotColor(row.status, theme) }, row.status === 'UNKNOWN' ? styles.faded : null]} />
          <Text variant="small" tabular style={styles.slotText}>
            {row.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

function IncidentBody({ view, incidentKey }: { view: ServerMonitorView; incidentKey: string }) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.devPanel.status.server;
  const row = incidentRows(view, t, m.developer.server, locale, dict.planner.common.days, zone).find((item) => item.key === incidentKey);
  if (!row) return null;
  return (
    <View style={styles.body} testID="server-sheet-incident">
      {row.state ? <Text variant="bodyStrong">{row.state}</Text> : null}
      <Line color="textStrong">{[row.caption, row.state ? null : row.duration].filter(Boolean).join(' · ')}</Line>
      {row.hint ? <Line>{row.hint}</Line> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.sm, alignItems: 'flex-start' },
  head: { gap: t.space.xxs },
  sources: { alignSelf: 'stretch', alignItems: 'flex-start', gap: t.space.xxs },
  pairs: { alignSelf: 'stretch', gap: t.space.xs },
  pair: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space.md },
  pairValue: { flexShrink: 1, textAlign: 'right' },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, alignSelf: 'stretch' },
  dot: { width: t.space.xs, height: t.space.xs, borderRadius: t.radii.full },
  faded: { opacity: 0.45 },
  slotText: { flex: 1 },
}));
