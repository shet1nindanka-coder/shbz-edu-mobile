import type { UseQueryResult } from '@tanstack/react-query';
import { View } from 'react-native';

import type { DeveloperPanelData, JournalFeed, ServerMonitorView } from '@/api/types';
import { StatBox } from '@/components/stat-box';
import { useI18n } from '@/i18n';
import { useHintsEnabled } from '@/providers';
import { useNowTick } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { Card, Panel, Panels, Text } from '@/ui';

import { BudgetsBlock } from './budgets-block';
import { aiCostRow, budgetRows, statSections, type StatTile } from './logic';
import { ServerMonitorBlock } from './server-monitor-block';

export type StatusTabProps = {
  data: DeveloperPanelData;
  monitor: UseQueryResult<ServerMonitorView>;
  /** What the site and its services broke down on in the calls of the AI, of the last day (`AI_FAILURES_QUERY`). */
  aiFailures: UseQueryResult<JournalFeed>;
};

/**
 * Status tab (07 §1.9 as changed by 91-sync-developer C4–C5, 93-sync-developer C2 and 97-sync-developer §2.1; the site's
 * «Статус»), four groups of bare figures, each with its title inside: «Сервер» (the server monitor), «Запуски ИИ сегодня»
 * (the four daily counters and what the runs cost), «Сейчас» (queues, live lessons, stale checks) and «Платформа»
 * (accounts, topics, files, the last photo retention). A note that carries data stands under its figure; one that only
 * explains it shows with hints on. Phone: a card per group, the money and the people before the queues; tablet: the server in the left panel, the rest in the right one.
 */
export function StatusTab({ data, monitor, aiFailures }: StatusTabProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const hintsOn = useHintsEnabled();
  const now = useNowTick(60_000);
  const t = dict.planner.devPanel;
  const sections = statSections(data.stats, t, locale, dict.planner.common.days, zone, now, { ...m.developer.status, numberForms: dict.topics.widgets.numberForms });
  const budgets = budgetRows(data.aiBudgets);

  const noteOf = (tile: StatTile) => tile.hint ?? (hintsOn ? tile.explanation : undefined);
  const figures = (title: string, tiles: readonly StatTile[], testID: string) => (
    <View style={styles.figures} testID={testID}>
      <Text variant="sectionTitle" accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.grid}>
        {tiles.map((tile) => (
          <StatBox
            key={tile.key}
            caption={tile.label}
            value={tile.value}
            hint={noteOf(tile)}
            hintBeside={tiles.some((other) => noteOf(other) !== undefined)}
            accessibilityLabel={[tile.spoken ?? tile.label, tile.value, tile.hint, tile.explanation].filter(Boolean).join(', ')}
            attention={tile.attention}
            compact={tile.wide}
            style={tile.wide ? styles.tileWide : styles.tile}
            testID={`panel-stat-${tile.key}`}
          />
        ))}
      </View>
    </View>
  );

  const server = <ServerMonitorBlock folded={!theme.tablet} query={monitor} ai={{ enabled: data.settings.aiEnabled, failures: aiFailures.data ?? null }} />;
  const runs = budgets.length > 0 ? <BudgetsBlock budgets={budgets} cost={aiCostRow(data.stats, t, locale)} /> : null;
  const current = figures(t.status.nowTitle, sections.now, 'panel-now');
  const platform = figures(t.status.platformTitle, sections.platform, 'panel-platform');

  if (theme.tablet) {
    return (
      <Panels testID="panel-status">
        <Panel weight={3}>{server}</Panel>
        <Panel weight={2} contentStyle={styles.column}>
          {runs}
          {current}
          {platform}
        </Panel>
      </Panels>
    );
  }

  return (
    <View style={styles.cards} testID="panel-status">
      <Card>{server}</Card>
      {runs ? <Card>{runs}</Card> : null}
      <Card>{platform}</Card>
      <Card>{current}</Card>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cards: { gap: t.space.block },
  // A tablet panel holds three groups: more air between them than inside one (as on «Настройки»).
  column: { gap: t.space.xl },
  figures: { gap: t.space.md },
  // The gap of the server's tiles in the panel beside it.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  // Two columns, on a phone and in the tablet's narrower right panel (the server takes the wider one): the
  // basis is below the column's share, the boxes grow.
  tile: { flexBasis: '46%', flexGrow: 1, minWidth: 0 },
  tileWide: { flexBasis: '100%' },
}));
