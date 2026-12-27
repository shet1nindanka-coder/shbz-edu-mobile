import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { PlatformStatisticsResponse, StatisticsStudentsQuery } from '@/api/types';
import { DebouncedSearch } from '@/components/list-toolbar';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { StatBox } from '@/components/stat-box';
import { useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, type ScreenParams } from '@/navigation';
import { DetailAppBar } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, ListCard, ListCardTitle, LoadingState, Notice, Panel, Panels, Screen, Text, TextButton } from '@/ui';

import { journeyRowView, studentsListHead, topicFigures, type StatsTextContext } from './logic';
import { JourneyBody, JourneyCardLink } from './parts/journey-body';
import { StudentJourneyRow } from './parts/journey-row';
import { JourneySheet } from './parts/journey-sheet';
import { useHeld } from './parts/use-held';

export type StatsStudentsScreenProps = ScreenParams['stats.students'] & {
  /** Back to the statistics this page lies over, or to a fresh one when a link opened it (the route decides). */
  onBack: () => void;
};

type Shown = { topic?: string; q: string; show?: number };

/**
 * `stats.students` — «Прогресс учеников» in full (docs/spec/95-sync-developer.md C3, §3.6.2). The whole school is never
 * listed (owner 21.12.2026): a search by name, the students of one topic, or «Требуют внимания». Nothing stands over the
 * list as a heading (98 O1): the topic is the title of the page and «Все темы» stands beside the search, «Требуют внимания» is
 * the title inside the card, a search says how many it found in one line. A row opens the student's way through the topics — a sheet
 * on a phone, the panel next to the list on a tablet.
 *
 * `topic` and `q` of the route are what the page starts with; then they live here, so typing never reopens the page.
 */
export function StatsStudentsScreen({ topic: topicParam, q: qParam, onBack }: StatsStudentsScreenProps) {
  const theme = useTheme();
  const styles = useStyles();
  const api = useApi();
  const navigation = useAppNavigation();
  const { locale, dict, m, zone } = useI18n();
  const texts = dict.planner.statistics;
  const t = texts.progress;

  const routeKey = `${topicParam ?? ''}|${qParam ?? ''}`;
  const [shown, setShown] = useState<Shown>({ topic: topicParam, q: qParam ?? '' });
  const [seenRouteKey, setSeenRouteKey] = useState(routeKey);
  if (seenRouteKey !== routeKey) {
    setSeenRouteKey(routeKey);
    setShown({ topic: topicParam, q: qParam ?? '' });
  }

  const query: StatisticsStudentsQuery = { q: shown.q || undefined, topic: shown.topic, show: shown.show };
  const students = useQuery({
    queryKey: qk('stats', 'listStatisticsStudents', query),
    queryFn: () => api.stats.listStatisticsStudents(query),
    // The previous rows stay, dimmed, while the next selection loads.
    placeholderData: keepPreviousData,
  });
  useRefetchOnFocus([students]);
  const { refreshing, refresh } = usePullRefresh([students]);
  const page = students.data;
  const switching = students.isPlaceholderData;
  const growing = switching && shown.show !== undefined;

  // The statistics page this one lies over already knows the title of the topic: the header does not change under the eye.
  const queryClient = useQueryClient();
  const knownTitle = useMemo(() => {
    if (!shown.topic) return null;
    const pages = queryClient.getQueriesData<PlatformStatisticsResponse>({ queryKey: ['stats', 'getPlatformStatistics'] });
    for (const [, data] of pages) {
      const row = data?.progress.topics.find((candidate) => candidate.topicId === shown.topic);
      if (row) return row.title;
    }
    return null;
  }, [queryClient, shown.topic]);
  const title = shown.q ? t.title : page && !switching ? (page.topic?.title ?? t.title) : (knownTitle ?? t.title);

  const [studentId, setStudentId] = useState<string | null>(null);
  // «Не занимается 18 дней», the year of a date: a minute is as fine as they show.
  const now = useNowTick(60_000);
  const context = useMemo<StatsTextContext>(() => ({ now: new Date(now), locale, zone, texts }), [now, locale, zone, texts]);
  const rows = useMemo(
    () => (page ? page.rows.map((row) => journeyRowView(row, page.mode, page.topic?.topicId ?? null, context, m.stats.progress.rowCurrent)) : []),
    [page, context, m],
  );
  const picked = page?.rows.find((row) => row.id === studentId) ?? null;
  // The panel of a tablet always shows somebody: the tapped student while he is in the list, else the first one.
  const first = theme.tablet ? (picked ?? page?.rows[0] ?? null) : null;
  // A search that finds nobody leaves the student who was there: the panel would vanish and the search field stretch over
  // the whole window while it is typed in.
  const lastBeside = useHeld(first);
  const beside = first ?? (page && shown.q ? lastBeside : null);

  const openCard = (id: string) => {
    setStudentId(null);
    navigation.open({ screen: 'teacher.student.about', studentId: id });
  };

  const header = <DetailAppBar title={title} backTitle={dict.planner.devPanel.pages.statistics} onBack={onBack} />;
  const search = (
    <View style={styles.search}>
      <DebouncedSearch
        search={{
          value: shown.q,
          onChange: (value) => setShown((current) => ({ topic: current.topic, q: value.trim() })),
          placeholder: t.search.placeholder,
          accessibilityLabel: t.search.aria,
          clearLabel: t.search.clear,
        }}
        wide
        testID="stats-students-search"
      />
      {/* What is shown belongs to one row: the search, and the way from one topic back to them all. */}
      {shown.topic ? <TextButton label={t.topicList.reset} onPress={() => setShown({ q: '' })} style={styles.reset} testID="stats-students-reset" /> : null}
    </View>
  );

  const failure = refreshFailureOf(students);
  // A panel of rows runs to its edges, so the fill of the selected row does too: what stands between the rows brings the
  // side padding itself.
  const edge = theme.tablet ? styles.edge : null;
  const rowsLoading = <LoadingState variant="list" count={6} accessibilityLabel={m.common.a11y.loading} testID="stats-students-loading" />;
  // Bare on a phone: a wrapped skeleton would take part in the entrance of the page.
  const skeleton = theme.tablet ? <View style={edge}>{rowsLoading}</View> : rowsLoading;
  const head = page ? studentsListHead(page, texts, locale) : null;
  const list = page && head ? (
    <>
      {failure ? (
        <View style={edge}>
          <Notice tone="error" text={errorText(failure.error, m.common.errors.generic)} testID="stats-students-refresh-error" />
        </View>
      ) : null}
      <View style={[styles.list, switching && !growing ? styles.stale : null]} testID="stats-students-list">
        {page.mode === 'topic' && page.topic ? (
          <View style={[styles.boxes, edge]} testID="stats-topic-figures">
            {topicFigures(page.topic, texts, m.stats.progress.topicCurrent).map((figure) => (
              <StatBox
                key={figure.key}
                caption={figure.label}
                value={String(figure.value)}
                attention={figure.key === 'stuck' && figure.value > 0}
                compact
                style={styles.box}
                testID={`stats-topic-figure-${figure.key}`}
              />
            ))}
          </View>
        ) : null}
        {rows.length === 0 ? (
          <EmptyState
            variant={theme.tablet ? 'plain' : 'panel'}
            title={page.mode === 'search' ? t.search.nothing : t.attention.empty}
            // The panel of a tablet has no side padding: its rows bring it.
            inset={theme.space.card}
            testID="stats-students-empty"
          />
        ) : (
          <>
            {head.found ? (
              <Text variant="small" color="textMuted" style={theme.tablet ? styles.edge : styles.line} testID="stats-students-found">
                {head.found}
              </Text>
            ) : null}
            <ListCard accessibilityLabel={head.label}>
              {head.title ? (
                // The rows of the panel bring the card's padding of their own, and so does the title over them.
                <ListCardTitle inset={theme.space.card} testID="stats-students-title">
                  {head.title}
                </ListCardTitle>
              ) : null}
              {rows.map((row, index) => (
                <StudentJourneyRow
                  key={row.id}
                  view={row}
                  divider={index < rows.length - 1}
                  selected={beside?.id === row.id}
                  onPress={setStudentId}
                />
              ))}
            </ListCard>
            {page.nextShow !== null ? (
              <View style={edge}>
                <Button
                  label={t.showMore}
                  variant="outline"
                  loading={growing}
                  onPress={() => setShown((current) => ({ ...current, show: page.nextShow ?? undefined }))}
                  testID="stats-students-more"
                />
              </View>
            ) : null}
          </>
        )}
      </View>
    </>
  ) : isLoadFailed(students) ? (
    <LoadFailure query={students} style={edge} testID="stats-students-error" />
  ) : (
    skeleton
  );

  if (theme.tablet) {
    return (
      <Screen testID="stats-students-screen" header={header} scroll={false} maxWidth="full">
        <Panels>
          <Panel padded={false} edges refreshing={refreshing} onRefresh={refresh} header={search} testID="stats-students-panel">
            {list}
          </Panel>
          {beside ? (
            <Panel testID="stats-journey-panel" footerAt="content" footer={<JourneyCardLink onPress={() => openCard(beside.id)} />}>
              <Text variant="sectionTitle" accessibilityRole="header">
                {beside.name}
              </Text>
              <JourneyBody student={beside} context={context} />
            </Panel>
          ) : page || isLoadFailed(students) ? null : (
            // The place of the journey while the list loads: the first panel does not shrink when it arrives.
            <Panel>
              <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} />
            </Panel>
          )}
        </Panels>
      </Screen>
    );
  }

  return (
    <Screen testID="stats-students-screen" header={header} refreshing={refreshing} onRefresh={refresh}>
      {search}
      {list}
      <JourneySheet student={picked} context={context} onClose={() => setStudentId(null)} onOpenCard={openCard} />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  search: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  list: { gap: t.space.block },
  // Rows of the previous selection, while the new one loads.
  stale: { opacity: 0.55 },
  edge: { paddingHorizontal: t.space.card },
  // The line of information above the card of a search (98 §3.2).
  line: { paddingHorizontal: t.space.xxs },
  reset: { minHeight: t.sizes.minTouch, justifyContent: 'center' },
  boxes: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  box: { flexGrow: 1, flexBasis: '40%', minWidth: 0, gap: t.space.xxs },
}));
