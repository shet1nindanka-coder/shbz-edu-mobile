import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { ServerMonitorView } from '@/api/types';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, Chip, EmptyState, ListCard, ListRow, LoadingState, SectionCaption, Segmented, Text, useInsideSurface, useRowInset } from '@/ui';

import { ServerAvailabilityStrip } from './server-availability-strip';
import { ServerMetricTile } from './server-metric-tile';
import {
  availabilityCaption,
  availabilityStatusOf,
  availabilityTone,
  incidentRows,
  metricCeiling,
  metricTiles,
  sampledAtText,
  sparkAria,
  stripAria,
  stripAxis,
  telegramCaption,
  telegramStateOf,
  telegramTone,
  type AttentionTone,
  type MonitorPeriod,
} from './server-monitor-logic';
import { ServerMonitorSheet, type ServerSheet } from './server-monitor-sheet';

/**
 * «Сервер» — the first block of the panel's status tab (93-sync-developer C2, §3.5.2; 94 R24; the site's
 * `DeveloperServerMonitor`): the caption with the time and host of the last sample; the external availability
 * and the Telegram delivery as two rows (a coloured chip only when something is wrong, else the muted status
 * word); a card with the «Сутки | Неделя» switch, the metric tiles with their sparklines and, when the monitor
 * is on, the strip of external checks; the week's incidents. Every element opens its details in a sheet —
 * there is no hover on touch. Read-only: the query is refreshed on entry, on return and after each action.
 */
export function ServerMonitorBlock({ query }: { query: UseQueryResult<ServerMonitorView> }) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.planner.devPanel.status.server;
  const [period, setPeriod] = useState<MonitorPeriod>('day');
  const [sheet, setSheet] = useState<ServerSheet | null>(null);
  // In the tablet panel (already a card) the charts lie on it and the rows lose their side padding: two floors only.
  const inside = useInsideSurface();
  const inset = useRowInset();
  const view = query.data;

  if (!view) {
    return (
      <View style={styles.root} testID="server-monitor">
        <SectionCaption>{t.title}</SectionCaption>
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
  const sampled = sampledAtText(view.latest, t, now, locale, zone);
  const status = availabilityStatusOf(view.availability);
  const telegram = telegramStateOf(view.telegram);
  const tiles = view.latest ? metricTiles(view.latest, t, locale) : [];
  const incidents = incidentRows(view, t, locale, zone);
  const availabilityNote = availabilityCaption(view.availability.latest, t, now, locale, zone);
  const telegramNote = telegramCaption(view.telegram, t, now, locale, zone);

  return (
    <View style={styles.root} testID="server-monitor">
      <View style={styles.captionRow}>
        <SectionCaption>{t.title}</SectionCaption>
        {sampled ? (
          <Text variant="small" color="textMuted" tabular numberOfLines={1} style={styles.sampled} testID="server-sampled">
            {sampled}
          </Text>
        ) : null}
      </View>

      <ListCard testID="server-states">
        <ListRow
          title={t.availability}
          subtitle={availabilityNote ?? undefined}
          subtitleLines={2}
          right={<StateMark label={t.statuses[status]} tone={availabilityTone(status)} />}
          accessibilityLabel={[t.availability, t.statuses[status], availabilityNote].filter(Boolean).join(', ')}
          onPress={() => setSheet({ kind: 'availability' })}
          inset={inset}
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
          inset={inset}
          divider={false}
          testID="server-telegram"
        />
      </ListCard>

      <Charts inside={inside}>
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
      </Charts>

      <SectionCaption>{t.incidents.title}</SectionCaption>
      {incidents.length > 0 ? (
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
              inset={inset}
              divider={index < incidents.length - 1}
              testID={`server-incident-${index}`}
            />
          ))}
        </ListCard>
      ) : (
        <Text variant="small" color="textMuted" style={styles.none} testID="server-incidents-none">
          {t.incidents.none}
        </Text>
      )}

      <ServerMonitorSheet view={view} period={period} sheet={sheet} onClose={() => setSheet(null)} />
    </View>
  );
}

/** The card of the period switch, the tiles and the strip; inside a surface — the same block without a card. */
function Charts({ inside, children }: { inside: boolean; children: ReactNode }) {
  const styles = useStyles();
  return inside ? (
    <View style={styles.card} testID="server-charts">
      {children}
    </View>
  ) : (
    <Card style={styles.card} testID="server-charts">
      {children}
    </Card>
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
  root: { gap: t.space.sm },
  captionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space.md },
  sampled: { flexShrink: 1, textAlign: 'right' },
  card: { gap: t.space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  // Two columns: the basis is below half, the tiles grow to fill the row.
  tile: { flexBasis: '46%', flexGrow: 1, minWidth: 0 },
  none: { paddingHorizontal: t.space.xxs },
}));
