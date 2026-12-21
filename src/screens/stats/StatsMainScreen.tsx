import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import { STATS_PERIODS, type PlatformStatisticsQuery, type StatsPeriod, type TeacherSort } from '@/api/types';
import { LoadFailure, isWaitingForNetwork } from '@/components/load-failure';
import type { RiskTextContext } from '@/domain/platform-statistics';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, type ScreenParams } from '@/navigation';
import { Hint } from '@/providers';
import { SectionTitleSwitch, ShellAppBar, screenTitle } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, IconButton, ListCard, LoadingState, Notice, Panel, Panels, Screen, SectionCaption, Segmented, Text, TextButton } from '@/ui';

import {
  countedCaption,
  footerView,
  newcomerFromDto,
  pulseCards,
  rangeCaption,
  riskFootnotes,
  riskHint,
  riskRowFromDto,
  riskRowView,
  statsJournalTarget,
  statsLink,
  statsNow,
  teacherBadge,
  teacherFigure,
  teacherRows,
  type PulseKey,
  type TeacherFigureContext,
} from './logic';
import { FooterCard } from './parts/footer-card';
import { NewcomersCard } from './parts/newcomers-card';
import { PulseCard } from './parts/pulse-card';
import { PulseSheet } from './parts/pulse-sheet';
import { RiskRow } from './parts/risk-row';
import { SortSheet } from './parts/sort-sheet';
import { TeacherRow } from './parts/teacher-row';
import { TeacherSheet } from './parts/teacher-sheet';

/** Route params of `stats.main`: `?period=30d` and `?sort=` (the week and the lessons sort are the defaults). */
export type StatsMainScreenProps = ScreenParams['stats.main'];

/**
 * `stats.main` — the developer's statistics (docs/spec/93-sync-developer.md C1, §3.5.1; the site's page of
 * 10.12.2026): one request, three blocks in the order of importance — «Пульс» (four figures with the trend
 * against the previous period), «Учителя», «Ученики в риске» with the newcomers — and «ИИ и банк» at the
 * bottom. The period is the header's switch and the URL (`?period=30d`); the teachers' order is a sheet.
 * A tablet puts Пульс + Учителя on the left and the rest on the right.
 */
export function StatsMainScreen({ period: periodParam, sort: sortParam }: StatsMainScreenProps = {}) {
  const theme = useTheme();
  const styles = useStyles();
  const api = useApi();
  const navigation = useAppNavigation();
  const { locale, dict, m, zone } = useI18n();
  const t = dict.planner.statistics;

  const period: StatsPeriod = periodParam ?? 'week';
  const routeSort: TeacherSort = sortParam ?? 'lessons';
  // The sort answers a tap at once and keeps the scroll position (the site's column links use
  // `scroll={false}`); a new `?sort=` of the route wins when it changes.
  const [sort, setSort] = useState<TeacherSort>(routeSort);
  const [seenRouteSort, setSeenRouteSort] = useState(routeSort);
  if (seenRouteSort !== routeSort) {
    setSeenRouteSort(routeSort);
    setSort(routeSort);
  }

  const query: PlatformStatisticsQuery = { period, sort };
  const stats = useQuery({
    queryKey: qk('stats', 'getPlatformStatistics', query),
    queryFn: () => api.stats.getPlatformStatistics(query),
    // A new sort keeps the figures on screen (the rows are re-sorted here) while the request runs.
    placeholderData: keepPreviousData,
  });
  useRefetchOnFocus([stats]);
  const { refreshing, refresh } = usePullRefresh([stats]);
  // Figures of the other period are never shown under this period's label.
  const data = stats.data?.period === period ? stats.data : undefined;

  const [pulseKey, setPulseKey] = useState<PulseKey | null>(null);
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const pageScroll = useRef<ScrollViewInstance>(null);
  const sideScroll = useRef<ScrollViewInstance>(null);
  const newcomersBlock = useRef<ViewInstance>(null);
  const toNewcomers = useRef(false);

  const view = useMemo(() => {
    if (!data) return null;
    const now = statsNow(data);
    const figureContext: TeacherFigureContext = { now, locale, zone, relative: dict.students.row, never: t.teachers.never };
    const riskContext: RiskTextContext = { now, locale, zone, texts: t.risk.reasons };
    return {
      range: rangeCaption(data.ranges, data.period, t, locale, zone, dict.student.weekdaysShort),
      cards: pulseCards(data, t, m.stats.pulse.short, locale),
      teachers: teacherRows(data, sort),
      liveLeaders: new Set(data.teachers.liveLeaderIds),
      figureContext,
      riskContext,
      risk: data.risk.rows.map((row) => riskRowView(riskRowFromDto(row), riskContext, m.stats.risk.moreReasons)),
      newcomers: data.risk.newcomers.map(newcomerFromDto),
      footnotes: riskFootnotes(data.risk, t, locale),
      footer: footerView(data, t, locale),
    };
  }, [data, sort, locale, zone, dict, t, m]);

  const pickPeriod = (next: StatsPeriod) => {
    // The URL is the state, as on the site: the page is opened again with the new period.
    if (next !== period) navigation.replace(statsLink(next, sort));
  };
  const openStudent = (studentId: string) => navigation.open({ screen: 'teacher.student.about', studentId });

  // The pulse sheet's «Ещё не начинали» link (the site's `#stats-newcomers` anchor): once the sheet has gone,
  // scroll the newcomers into view. WHY a state update and an effect, not a call from `onClosed`: the update
  // makes React flush the closed sheet's pending effects first — on web that is the modal's focus return to
  // the pressed card, which would scroll the page straight back to it.
  const [newcomersAsk, setNewcomersAsk] = useState(0);
  const tablet = theme.tablet;
  const gap = theme.space.block;
  useEffect(() => {
    if (newcomersAsk === 0) return;
    const scroller = tablet ? sideScroll.current : pageScroll.current;
    const content = scroller?.getInnerViewRef();
    if (!scroller || !content) return;
    newcomersBlock.current?.measureLayout(content, (_x, y) => scroller.scrollTo({ y: Math.max(0, y - gap), animated: true }));
  }, [newcomersAsk, tablet, gap]);

  const header = (
    <ShellAppBar
      title={screenTitle('stats.main', m.shell.tabs)}
      titleNode={<SectionTitleSwitch active="stats.main" />}
      aside={
        <Segmented
          // A phone gives the switch its own row; in the tablet header it is as wide as its labels.
          fill={!theme.tablet}
          role="tab"
          options={STATS_PERIODS.map((key) => ({ value: key, label: t.periods[key].label }))}
          value={period}
          onChange={pickPeriod}
          accessibilityLabel={t.periodAria}
          testID="stats-period"
        />
      }
    />
  );

  if (!view || !data) {
    return (
      <Screen testID="stats-main-screen" header={header} maxWidth="full">
        {stats.isError || isWaitingForNetwork(stats) ? (
          <LoadFailure query={stats} testID="stats-error" />
        ) : (
          <LoadingState count={4} accessibilityLabel={m.common.a11y.loading} testID="stats-loading" />
        )}
      </Screen>
    );
  }

  const span = t.periods[period].span;
  // Rows sit in a padded tablet panel (no inset of their own) or in a phone card (the card padding).
  const rowInset = theme.tablet ? 0 : undefined;
  const teacherSheetRow = view.teachers.find((row) => row.id === teacherId) ?? null;

  const intro = (
    <>
      {/* The figures stay on screen when a refresh fails (offline): say so instead of replacing them. */}
      {stats.isError ? <Notice tone="error" text={errorText(stats.error, m.common.errors.generic)} testID="stats-refresh-error" /> : null}
      <Text variant="small" color="textMuted" style={styles.line} testID="stats-range">
        {view.range}
      </Text>
    </>
  );

  const pulse = (
    <View style={styles.section} testID="stats-pulse">
      <SectionCaption>{t.pulse.title}</SectionCaption>
      <View style={styles.grid}>
        {view.cards.map((card) => (
          <PulseCard key={card.key} card={card} onPress={() => setPulseKey(card.key)} testID={`stats-pulse-${card.key}`} />
        ))}
      </View>
    </View>
  );

  const teachers = (
    <View style={styles.section} testID="stats-teachers">
      <View style={styles.captionRow}>
        <SectionCaption style={styles.captionText}>{t.teachers.title}</SectionCaption>
        {view.teachers.length > 0 ? (
          <View style={styles.sortControl}>
            <Text variant="small" color="textMuted" numberOfLines={1} style={styles.sortLabel} testID="stats-sort-label">
              {t.teachers.columns[sort]}
            </Text>
            <IconButton
              icon="sliders"
              variant="ghost"
              accessibilityLabel={`${m.stats.teachers.sortAria}. ${format(t.teachers.sortedBy, { column: t.teachers.columns[sort] })}`}
              onPress={() => setSortOpen(true)}
              testID="stats-sort-open"
            />
          </View>
        ) : null}
      </View>
      {view.teachers.length === 0 ? (
        <EmptyState title={t.teachers.empty} testID="stats-teachers-empty" />
      ) : (
        <ListCard testID="stats-teachers-list">
          {view.teachers.map((row, index) => (
            <TeacherRow
              key={row.id}
              row={row}
              sort={sort}
              figure={teacherFigure(row, sort, view.figureContext)}
              badge={teacherBadge(row, view.liveLeaders)}
              divider={index < view.teachers.length - 1}
              inset={rowInset}
              onPress={(picked) => setTeacherId(picked.id)}
            />
          ))}
        </ListCard>
      )}
      {data.teachers.lessonsWithoutTeacher > 0 ? (
        <Text variant="small" color="textMuted" style={styles.line} testID="stats-without-teacher">
          {plural(locale, data.teachers.lessonsWithoutTeacher, t.teachers.withoutTeacherForms)}
        </Text>
      ) : null}
      <Hint>
        <Text variant="small" color="textMuted" style={styles.line}>
          {format(t.teachers.hint, { span })}
        </Text>
      </Hint>
    </View>
  );

  const risk = (
    <View style={styles.section} testID="stats-risk">
      <SectionCaption>{countedCaption(t.risk.title, data.risk.total)}</SectionCaption>
      {view.risk.length === 0 ? (
        <EmptyState title={t.risk.empty} testID="stats-risk-empty" />
      ) : (
        <ListCard testID="stats-risk-list">
          {view.risk.map((row, index) => (
            <RiskRow key={row.id} view={row} divider={index < view.risk.length - 1} inset={rowInset} onPress={openStudent} />
          ))}
        </ListCard>
      )}
      {view.footnotes.shownOf ? (
        <Text variant="small" color="textMuted" style={styles.line} testID="stats-risk-shown">
          {view.footnotes.shownOf}
        </Text>
      ) : null}
      {view.footnotes.gone ? (
        <View style={styles.gone}>
          <Text variant="small" color="textMuted" testID="stats-risk-gone">
            {view.footnotes.gone}
          </Text>
          <TextButton
            label={t.risk.goneLink}
            onPress={() => navigation.open({ screen: 'developer.accounts', activity: 'inactive' })}
            style={styles.link}
            testID="stats-risk-gone-link"
          />
        </View>
      ) : null}
      <Hint>
        <Text variant="small" color="textMuted" style={styles.line}>
          {riskHint(t)}
        </Text>
      </Hint>
    </View>
  );

  const newcomers =
    data.risk.newcomersTotal > 0 ? (
      <NewcomersCard
        ref={newcomersBlock}
        newcomers={view.newcomers}
        total={data.risk.newcomersTotal}
        context={view.riskContext}
        onPress={openStudent}
      />
    ) : null;

  const footer = <FooterCard view={view.footer} onJournal={() => navigation.open(statsJournalTarget(period, { section: 'ai' }))} />;

  const sheets = (
    <>
      <PulseSheet
        card={view.cards.find((card) => card.key === pulseKey) ?? null}
        onClose={() => setPulseKey(null)}
        onNewcomers={() => {
          toNewcomers.current = true;
          setPulseKey(null);
        }}
        onClosed={() => {
          if (!toNewcomers.current) return;
          toNewcomers.current = false;
          setNewcomersAsk((count) => count + 1);
        }}
        onLesson={(lesson) => {
          setPulseKey(null);
          navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id });
        }}
      />
      <TeacherSheet
        row={teacherSheetRow}
        context={view.figureContext}
        onClose={() => setTeacherId(null)}
        onJournal={(row) => {
          setTeacherId(null);
          navigation.open(statsJournalTarget(period, { actor: row.id }));
        }}
      />
      <SortSheet
        visible={sortOpen}
        sort={sort}
        onPick={(next) => {
          setSort(next);
          setSortOpen(false);
        }}
        onClose={() => setSortOpen(false)}
      />
    </>
  );

  if (theme.tablet) {
    return (
      <Screen testID="stats-main-screen" header={header} scroll={false} maxWidth="full">
        <View style={styles.tablet}>
          {intro}
          <Panels testID="stats-panels">
            <Panel refreshing={refreshing} onRefresh={refresh} testID="stats-panel-main">
              <View style={styles.sections}>
                {pulse}
                {teachers}
              </View>
            </Panel>
            <Panel scrollRef={sideScroll} refreshing={refreshing} onRefresh={refresh} testID="stats-panel-side">
              <View style={styles.sections}>
                {risk}
                {newcomers}
                {footer}
              </View>
            </Panel>
          </Panels>
        </View>
        {sheets}
      </Screen>
    );
  }

  return (
    <Screen testID="stats-main-screen" header={header} maxWidth="full" scrollRef={pageScroll} refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.sections}>
        <View style={styles.introBlock}>{intro}</View>
        {pulse}
        {teachers}
        {risk}
        {newcomers}
        {footer}
      </View>
      {sheets}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  tablet: { flex: 1, gap: t.space.block },
  sections: { gap: t.space.sectionGap },
  introBlock: { gap: t.space.block },
  section: { gap: t.space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  captionRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  captionText: { flex: 1 },
  sortControl: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  sortLabel: { flexShrink: 1 },
  line: { paddingHorizontal: t.space.xxs },
  gone: { paddingHorizontal: t.space.xxs, gap: t.space.xxs },
  link: { alignSelf: 'flex-start' },
}));
