import type { UseQueryResult } from '@tanstack/react-query';
import { View } from 'react-native';

import type { DeveloperPanelData, ServerMonitorView } from '@/api/types';
import { StatBox } from '@/components/stat-box';
import { useI18n } from '@/i18n';
import { useHintsEnabled } from '@/providers';
import { useNowTick } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { Card, Panel, Panels, SectionCaption } from '@/ui';

import { BudgetsBlock } from './budgets-block';
import { budgetRows, statSections, type StatTile } from './logic';
import { ServerMonitorBlock } from './server-monitor-block';

/**
 * Status tab (07 §1.9 as changed by 91-sync-developer C4–C5 and 93-sync-developer C2; the site's «Статус»):
 * first «Сервер» (the server monitor), then the four daily AI budgets, then «Сейчас» (queues, live lessons,
 * stale checks, AI cost) and «Платформа» (accounts, topics, files, the last photo retention) as plain figures
 * with the site's notes that carry data; the notes that only explain a figure show with hints on. Phone:
 * blocks one under another; tablet: the server in the left panel, the budgets and the figures in the right one.
 */
export function StatusTab({ data, monitor }: { data: DeveloperPanelData; monitor: UseQueryResult<ServerMonitorView> }) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, locale, zone } = useI18n();
  const hintsOn = useHintsEnabled();
  const now = useNowTick(60_000);
  const t = dict.planner.devPanel;
  const sections = statSections(data.stats, t, locale, zone, now);
  const budgets = budgetRows(data.aiBudgets);

  const section = (title: string, tiles: readonly StatTile[], testID: string) => (
    <View style={styles.section} testID={testID}>
      <SectionCaption style={theme.tablet ? styles.captionInside : null}>{title}</SectionCaption>
      <View style={styles.grid}>
        {tiles.map((tile) => (
          <StatBox
            key={tile.key}
            caption={tile.label}
            value={tile.value}
            hint={tile.hint ?? (hintsOn ? tile.explanation : undefined)}
            accessibilityLabel={[tile.label, tile.value, tile.hint, tile.explanation].filter(Boolean).join(', ')}
            attention={tile.attention}
            compact={tile.wide}
            style={tile.wide ? styles.tileWide : styles.tile}
            testID={`panel-stat-${tile.key}`}
          />
        ))}
      </View>
    </View>
  );

  const figures = (
    <View style={styles.root}>
      {section(t.status.nowTitle, sections.now, 'panel-now')}
      {section(t.status.platformTitle, sections.platform, 'panel-platform')}
    </View>
  );

  if (theme.tablet) {
    return (
      <Panels testID="panel-status">
        <Panel weight={3}>
          <ServerMonitorBlock query={monitor} />
        </Panel>
        <Panel weight={2}>
          {budgets.length > 0 ? <BudgetsBlock budgets={budgets} /> : null}
          {figures}
        </Panel>
      </Panels>
    );
  }

  return (
    <View style={styles.root} testID="panel-status">
      <ServerMonitorBlock query={monitor} />
      {budgets.length > 0 ? (
        <Card>
          <BudgetsBlock budgets={budgets} />
        </Card>
      ) : null}
      {figures}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.block },
  section: { gap: t.space.sm },
  // In the tablet's panel the caption lines up with the boxes under it.
  captionInside: { paddingHorizontal: 0 },
  // The gap of the server's tiles in the panel beside it.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  // Two columns, on a phone and in the tablet's narrower right panel (the server takes the wider one): the
  // basis is below the column's share, the boxes grow.
  tile: { flexBasis: '46%', flexGrow: 1, minWidth: 0 },
  tileWide: { flexBasis: '100%' },
}));
