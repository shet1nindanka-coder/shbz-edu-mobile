import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import type { JournalFeed, ServerMonitorView } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { factsOf, keepTogether } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles } from '@/theme';
import { Chip, EmptyState, FactLine, ListCard, ListRow, LoadingState, SectionCaption, Segmented, Text } from '@/ui';

import { ServerAvailabilityStrip } from './server-availability-strip';
import { ServerMetricTile } from './server-metric-tile';
import {
  AI_FAILURES_QUERY,
  aiStateOf,
  availabilityCaption,
  availabilityStatusOf,
  availabilityTone,
  incidentRows,
  metricCeiling,
  metricsNeedAttention,
  metricTiles,
  sampledAtText,
  sourceLines,
  sparkAria,
  stripAria,
  stripAxis,
  telegramCaption,
  telegramStateOf,
  telegramTone,
  videoNowText,
  videoStateOf,
  type AttentionTone,
  type MonitorPeriod,
} from './server-monitor-logic';
import { ServerMonitorSheet, type ServerSheet } from './server-monitor-sheet';

export type ServerMonitorBlockProps = {
  query: UseQueryResult<ServerMonitorView>;
  ai: { enabled: boolean; failures: JournalFeed | null };
  /** On a phone the tiles with their charts stand under a fold, after the incidents: six of them came before the cost and the students. */
  folded?: boolean;
};

/**
 * «Сервер» — the first block of the panel's status tab (93-sync-developer C2, §3.5.2; 94 R24; 97-sync-developer §2.2; the
 * site's `DeveloperServerMonitor`): the title with the time and host of the last sample; the external availability,
 * the Telegram delivery and the video server of the lesson calls as three rows under the one of the AI (a coloured chip only when
 * something is wrong, else the muted status word; [MOBILE] the site has no row of the AI, though its journal knows of every failure); the «Сутки | Неделя» switch, the metric tiles with their sparklines and,
 * when the monitor is on, the strip of external checks; the week's incidents — a part with its caption, or one muted line
 * for a quiet week. On a phone the switch with the tiles and the strip are folded under it, closed while nothing is wrong (`metricsNeedAttention`). Every
 * element opens its details in a sheet — there is no hover on touch. Rendered inside one card (a
 * phone) or a panel (a tablet): the rows and the tiles lie on it. Read-only: the query is refreshed on entry, on return and
 * after each action.
 */
export function ServerMonitorBlock({ query, ai, folded = false }: ServerMonitorBlockProps) {
  const styles = useStyles();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.devPanel.status.server;
  const { days } = dict.planner.common;
  const [period, setPeriod] = useState<MonitorPeriod>('day');
  const [sheet, setSheet] = useState<ServerSheet | null>(null);
  // As the person has left it on this visit; until then it opens by itself when something is wrong there.
  const [chartsToggled, setChartsToggled] = useState<boolean | null>(null);
  const view = query.data;

  if (!view) {
    return (
      <View style={styles.section} testID="server-monitor">
        <Text variant="sectionTitle" accessibilityRole="header">
          {t.title}
        </Text>
        {isLoadFailed(query) ? (
          <LoadFailure query={query} testID="server-monitor-error" />
        ) : (
          <LoadingState variant="cards" count={1} testID="server-monitor-loading" />
        )}
      </View>
    );
  }

  const now = Date.parse(view.now);
  const window = view.periods[period];
  const sampled = sampledAtText(view.latest, t, now, locale, days, zone);
  const status = availabilityStatusOf(view.availability);
  const telegram = telegramStateOf(view.telegram);
  const video = videoStateOf(view.video);
  const tiles = view.latest ? metricTiles(view.latest, t, locale) : [];
  const incidents = incidentRows(view, t, m.developer.server, locale, days, zone);
  const availabilityNote = availabilityCaption(view.availability.latest, t, now, locale, days, zone);
  const sources = view.availability.latest ? sourceLines(view.availability.latest, t) : [];
  const aiState = aiStateOf(ai, m.developer, { now, locale, days, zone });
  const telegramNote = telegramCaption(view.telegram, t, now, locale, days, zone);

  const charts = (
    <View style={styles.charts} testID="server-charts">
      <Segmented<MonitorPeriod>
        options={[
          { value: 'day', label: t.periodDay },
          { value: 'week', label: t.periodWeek },
        ]}
        value={period}
        onChange={setPeriod}
        accessibilityLabel={t.periodAria}
        fill
        testID="server-period"
      />
      {tiles.length > 0 ? (
        <View style={styles.grid}>
          {tiles.map((tile) => (
            <ServerMetricTile
              key={tile.key}
              tile={tile}
              values={window.series[tile.key]}
              ceiling={metricCeiling(tile.key, window.series[tile.key])}
              sparkLabel={sparkAria(tile.key, window.series[tile.key], t, locale)}
              onPress={() => setSheet({ kind: 'metric', key: tile.key })}
              style={styles.tile}
            />
          ))}
        </View>
      ) : (
        <EmptyState title={t.noSamples} testID="server-no-samples" />
      )}
      {view.availability.enabled ? (
        <ServerAvailabilityStrip
          slots={window.availability}
          title={t.stripTitle}
          accessibilityLabel={stripAria(window.availability, t)}
          axis={stripAxis(period, window, locale, zone)}
          onPress={() => setSheet({ kind: 'strip' })}
        />
      ) : null}
    </View>
  );
  const chartsOpen = chartsToggled ?? metricsNeedAttention(view);

  return (
    <View style={styles.root} testID="server-monitor">
      <View style={styles.section}>
        <View style={styles.captionRow}>
          <Text variant="sectionTitle" accessibilityRole="header">
            {t.title}
          </Text>
          {sampled ? (
            // «снимок сегодня, 16:30» is longer than the date was: on a narrow phone the name of the machine goes under it rather than lose its end.
            <FactLine facts={factsOf(sampled).map(keepTogether)} tabular accessibilityLabel={sampled} style={styles.sampled} testID="server-sampled" />
          ) : null}
        </View>

        <ListCard testID="server-states">
          {/* First of them: it is what the panel is opened for when a teacher says that nothing is being checked. */}
          <ListRow
            title={m.developer.ai.title}
            // The time at its end is half of the answer: it is never cut, and no dot is left at the end of the line before it.
            subtitleNode={aiState.facts.length > 0 ? <FactLine facts={aiState.facts} color="redText" /> : undefined}
            right={<StateMark label={aiState.label} tone={aiState.failing ? 'red' : null} />}
            accessibilityLabel={[m.developer.ai.title, aiState.label, ...aiState.facts].join(', ')}
            onPress={() => navigation.open({ screen: 'developer.journal', section: AI_FAILURES_QUERY.section.join(','), outcome: AI_FAILURES_QUERY.outcome, days: AI_FAILURES_QUERY.days })}
            inset={0}
            testID="server-ai"
          />
          <ListRow
            title={t.availability}
            subtitle={availabilityNote ?? undefined}
            subtitleLines={2}
            right={<StateMark label={t.statuses[status]} tone={availabilityTone(status)} />}
            // The row has room for one fact; what each of the two sources saw is spoken and stands in the sheet.
            accessibilityLabel={[t.availability, t.statuses[status], availabilityNote, ...sources.map((line) => line.text)].filter(Boolean).join(', ')}
            onPress={() => setSheet({ kind: 'availability' })}
            inset={0}
            testID="server-availability"
          />
          <ListRow
            title={t.telegram}
            subtitle={telegramNote ?? undefined}
            subtitleLines={2}
            subtitleTone={telegram === 'failing' ? 'attention' : 'muted'}
            right={<StateMark label={t.telegramStates[telegram]} tone={telegramTone(telegram)} />}
            accessibilityLabel={[t.telegram, t.telegramStates[telegram], telegramNote].filter(Boolean).join(', ')}
            onPress={() => setSheet({ kind: 'telegram' })}
            inset={0}
            testID="server-telegram"
          />
          <ListRow
            title={t.video}
            // «Видеосервер не отвечает» does not fit a chip next to the title: the words are the red caption, the chip is short.
            subtitle={video === 'failing' ? t.videoStates.failing : undefined}
            subtitleLines={2}
            subtitleTone="attention"
            right={<StateMark label={video === 'failing' ? dict.planner.common.error : t.videoStates[video]} tone={video === 'failing' ? 'red' : null} />}
            accessibilityLabel={[t.video, t.videoStates[video], videoNowText(view.video, t)].filter(Boolean).join(', ')}
            onPress={() => setSheet({ kind: 'video' })}
            inset={0}
            divider={false}
            testID="server-video"
          />
        </ListCard>
      </View>

      {folded ? null : charts}

      {incidents.length > 0 ? (
        <View>
          <SectionCaption style={styles.part}>{t.incidents.title}</SectionCaption>
          <ListCard testID="server-incidents">
            {incidents.map((row, index) => (
              <ListRow
                key={row.key}
                title={row.title}
                titleLines={2}
                subtitle={row.caption}
                meta={row.duration ?? undefined}
                accessibilityLabel={`${row.title}, ${row.full}`}
                onPress={() => setSheet({ kind: 'incident', key: row.key })}
                inset={0}
                divider={index < incidents.length - 1}
                testID={`server-incident-${index}`}
              />
            ))}
          </ListCard>
        </View>
      ) : (
        <Text variant="small" color="textMuted" testID="server-incidents-none">
          {t.incidents.none}
        </Text>
      )}

      {folded ? (
        <View>
          <DisclosureRow label={m.developer.status.metrics} expanded={chartsOpen} onToggle={() => setChartsToggled(!chartsOpen)} testID="server-charts-toggle" />
          {chartsOpen ? charts : null}
        </View>
      ) : null}

      <ServerMonitorSheet view={view} period={period} sheet={sheet} onClose={() => setSheet(null)} />
    </View>
  );
}

/** The state of a row: a coloured chip when it needs attention, else the muted word. */
function StateMark({ label, tone }: { label: string; tone: AttentionTone | null }) {
  if (tone) return <Chip label={label} tone={tone} />;
  return (
    <Text variant="meta" color="textMuted" numberOfLines={1}>
      {label}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.block },
  section: { gap: t.space.sm },
  captionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space.md },
  sampled: { flexShrink: 1 },
  // On the edge of the rows under it.
  part: { paddingHorizontal: 0 },
  charts: { gap: t.space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  // Two columns: the basis is below half, the tiles grow to fill the row.
  tile: { flexBasis: '46%', flexGrow: 1, minWidth: 0 },
}));
