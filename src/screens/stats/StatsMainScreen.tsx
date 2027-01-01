import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { errorText, failedActionText, qk, useApi } from '@/api';
import type { PlatformStatisticsQuery, StatsSelection, TeacherSort } from '@/api/types';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { factsOf, keepEnd } from '@/domain/keep-together';
import { mskDate, mskParts } from '@/domain/moscow-time';
import { dayKeyOf, defaultCustomDays } from '@/domain/stats-period';
import { XLSX_CONTENT_TYPE } from '@/domain/xlsx';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, type ScreenParams } from '@/navigation';
import { SectionTitleSwitch, ShellAppBar, screenTitle } from '@/screens/shell';
import { downloadedFileUri, shareFile } from '@/services/files';
import { usePullRefresh } from '@/services/query';
import { WIDE_TABLET_MIN_WIDTH, makeStyles, useTheme } from '@/theme';
import { Button, Card, Chip, EmptyState, FactLine, IconButton, ListCard, ListRow, LoadingState, Notice, Panel, Panels, Screen, Text, TextButton, widthForText } from '@/ui';

import {
  TOPICS_PREVIEW,
  countedCaption,
  footerView,
  hoursCards,
  isSchoolYear,
  hoursFootnotes,
  hoursRows,
  journeyRowView,
  notCreditedLines,
  progressCards,
  rangeCaption,
  rangesFromDto,
  statsJournalTarget,
  statsLink,
  teacherFigure,
  teacherRows,
  topicRowView,
  type HowToBlock,
  type StatsTextContext,
  type TeacherFigureContext,
} from './logic';
import { BlockHead } from './parts/block-head';
import { FooterCard } from './parts/footer-card';
import { HoursCards } from './parts/hours-cards';
import { HoursRow } from './parts/hours-row';
import type { LessonsExport } from './parts/export-button';
import { HoursSheet } from './parts/hours-sheet';
import { HowToSheet } from './parts/how-to-sheet';
import { StudentJourneyRow } from './parts/journey-row';
import { JourneySheet } from './parts/journey-sheet';
import { NotCreditedSheet } from './parts/not-credited-sheet';
import { PeriodSheet } from './parts/period-sheet';
import { ProgressCards } from './parts/progress-cards';
import { SortSheet } from './parts/sort-sheet';
import { TeacherRow } from './parts/teacher-row';
import { TeacherSheet } from './parts/teacher-sheet';
import { TopicRow } from './parts/topic-row';
import { useStatsPeriod } from './period-memory';

/** Route params of `stats.main`: `?period=` with `?from=&to=` for «Свои даты», and `?sort=` (the defaults have none). */
export type StatsMainScreenProps = ScreenParams['stats.main'];

/**
 * The least window of a tablet with room for the period beside «Дев-панель · Журнал · Статистика» and the round buttons. An
 * upright iPad has less: the period stands in the line of its dates, or the title would wrap and the header of this page
 * be a row higher than on the two next to it.
 */
const PERIOD_IN_HEADER_MIN_WINDOW = WIDE_TABLET_MIN_WIDTH;

/**
 * `stats.main` — the developer's statistics, third version (docs/spec/95-sync-developer.md C1–C4, §3.6.1; owner
 * 21.12.2026). One request, top to bottom by importance: «Часы занятий» with the Excel file, «Прогресс учеников» by topic
 * with «Требуют внимания», «Работа учителей», and one quiet card about AI and the bank. The period is one button for the
 * whole page and lives in the URL; without one in it the page opens on the last that was shown (`useStatsPeriod`). What the period is compared with is said once, under the header; every definition is
 * behind the `info` mark of its block. Every block is one card with its title inside (98 R1, R10), «Тема», «Требуют внимания»
 * and «Учитель» are its parts. A tablet puts the hours and the work on the left, the progress on the right.
 */
export function StatsMainScreen({ period, from, to, sort: sortParam }: StatsMainScreenProps = {}) {
  const theme = useTheme();
  const styles = useStyles();
  const window = useWindowDimensions();
  const periodInHeader = !theme.tablet || window.width >= widthForText(PERIOD_IN_HEADER_MIN_WINDOW, window.fontScale);
  const api = useApi();
  const navigation = useAppNavigation();
  const { locale, dict, m, zone } = useI18n();
  const texts = dict.planner.statistics;

  const routeSort: TeacherSort = sortParam ?? 'homework';
  // The sort answers a tap at once and keeps the scroll position; a new `?sort=` of the route wins when it changes.
  const [sort, setSort] = useState<TeacherSort>(routeSort);
  const [seenRouteSort, setSeenRouteSort] = useState(routeSort);
  if (seenRouteSort !== routeSort) {
    setSeenRouteSort(routeSort);
    setSort(routeSort);
  }

  const { asked: periodQuery, remember } = useStatsPeriod({ period, from, to });
  const query: PlatformStatisticsQuery = { ...periodQuery, sort };
  const stats = useQuery({
    queryKey: qk('stats', 'getPlatformStatistics', query),
    queryFn: () => api.stats.getPlatformStatistics(query),
    // A new sort keeps the figures on screen (the rows are sorted here) while the request runs. Figures of another period
    // are never shown under this period's label.
    placeholderData: (previous, previousQuery) => {
      const last = previousQuery?.queryKey.at(-1) as PlatformStatisticsQuery | undefined;
      return last?.period === query.period && last?.from === query.from && last?.to === query.to ? previous : undefined;
    },
  });
  useRefetchOnFocus([stats]);
  const { refreshing, refresh } = usePullRefresh([stats]);
  const data = stats.data;

  const exportWait = useRetryWait();
  const [exportError, setExportError] = useState<string | null>(null);
  const exporter = useMutation({
    mutationFn: async () => {
      const file = await api.stats.exportTeacherHours(periodQuery);
      return shareFile({ uri: await downloadedFileUri(file), mimeType: XLSX_CONTENT_TYPE, name: file.fileName });
    },
    onMutate: () => setExportError(null),
    onSuccess: (result) => {
      // A dismissed share sheet is fine, and so is the lock over it; only a device that cannot share is worth a word.
      if (!result.ok && result.reason !== 'covered') setExportError(m.stats.hours.exportFailed);
    },
    onError: (failure) => {
      exportWait.note(failure);
      setExportError(failedActionText(failure, m.stats.hours.exportFailed));
    },
  });

  const lessonsFile: LessonsExport = { run: () => exporter.mutate(), pending: exporter.isPending, error: exportError, wait: exportWait };

  const [periodOpen, setPeriodOpen] = useState(false);
  const [howTo, setHowTo] = useState<HowToBlock | null>(null);
  const [hoursId, setHoursId] = useState<string | null>(null);
  const [notCreditedOpen, setNotCreditedOpen] = useState(false);
  const [allTopics, setAllTopics] = useState(false);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [sortOpen, setSortOpen] = useState(false);

  const view = useMemo(() => {
    if (!data) return null;
    const now = new Date(data.now);
    const ranges = rangesFromDto(data.ranges);
    // Before the school year there is the summer: nothing to compare it with.
    const compared = !isSchoolYear(data.selection, now);
    const context: StatsTextContext = { now, locale, zone, texts };
    const figures: TeacherFigureContext = { now, locale, zone, relative: dict.students.row, never: texts.work.never };
    return {
      now,
      ranges,
      context,
      figures,
      range: rangeCaption(ranges, now, texts, locale, compared),
      cards: hoursCards(data.hours, texts, locale, compared),
      hours: hoursRows(data.hours, texts, locale),
      notCredited: notCreditedLines(data.hours, texts, locale),
      footnotes: hoursFootnotes(data.hours, ranges.running, texts, locale),
      progress: progressCards(data.progress, texts, locale, compared),
      topics: data.progress.topics.map((row) => topicRowView(row, texts, m.stats.progress)),
      attention: data.progress.attention.rows.map((row) => journeyRowView(row, 'attention', null, context, m.stats.progress.rowCurrent)),
      footer: footerView(data, texts, locale, m.stats.footer.bankShares),
    };
  }, [data, locale, zone, texts, dict, m]);
  const teachers = useMemo(() => teacherRows(data?.work.rows ?? [], sort), [data, sort]);

  // The period of the page before its answer is there: what is asked for (the server clamps the dates).
  const [openedAt] = useState(() => new Date());
  const today = view?.now ?? openedAt;
  const defaults = defaultCustomDays(today);
  const asked: StatsSelection =
    periodQuery.period === 'custom' ? { preset: 'custom', from: periodQuery.from ?? defaults.from, to: periodQuery.to ?? defaults.to } : { preset: periodQuery.period };
  const selection = data?.selection ?? asked;
  const { year, month } = mskParts(today);

  const pickPeriod = (next: StatsSelection) => {
    setPeriodOpen(false);
    remember(next.preset === 'custom' ? { period: 'custom', from: next.from, to: next.to } : { period: next.preset });
    // The URL is the state, as on the site: the page is opened again with the new period.
    navigation.replace(statsLink(next, sort));
  };
  const openStudents = (topic?: string) => {
    // Pushed, not opened: `open` would go through the bare statistics page and lose the period (96 R33).
    navigation.push(topic ? { screen: 'stats.students', topic } : { screen: 'stats.students' });
  };

  const periodName = isSchoolYear(asked, today) ? m.stats.period.schoolYear : texts.periods[asked.preset].label;
  const periodButton = (
    <Button
      label={periodName}
      leftIcon="calendar"
      variant="outline"
      accessibilityLabel={`${texts.periodAria}: ${periodName}`}
      onPress={() => setPeriodOpen(true)}
      testID="stats-period"
    />
  );
  const header = (
    <ShellAppBar
      title={screenTitle('stats.main', m.shell.tabs)}
      titleNode={<SectionTitleSwitch active="stats.main" />}
      aside={periodInHeader ? periodButton : undefined}
    />
  );
  const periodSheet = (
    <PeriodSheet
      visible={periodOpen}
      selection={selection}
      customDays={selection.preset === 'custom' ? selection : defaults}
      now={today}
      minDay={dayKeyOf(mskDate({ year: year - 2, month, day: 1 }))}
      onPick={pickPeriod}
      onClose={() => setPeriodOpen(false)}
    />
  );

  if (!view || !data) {
    return (
      <>
        <Screen testID="stats-main-screen" header={header} maxWidth="full">
          {periodInHeader ? null : (
            <View style={styles.rangeRow}>
              <View style={styles.rangeText} />
              {periodButton}
            </View>
          )}
          {stats.isError || isWaitingForNetwork(stats) ? (
            <LoadFailure query={stats} testID="stats-error" />
          ) : (
            <LoadingState count={4} accessibilityLabel={m.common.a11y.loading} testID="stats-loading" />
          )}
        </Screen>
        {periodSheet}
      </>
    );
  }

  const failure = refreshFailureOf(stats);
  // Every row lies in a padded card or panel: it has no inset of its own.
  const rowInset = 0;
  const infoButton = (block: HowToBlock) => (
    <IconButton icon="info" variant="ghost" accessibilityLabel={texts.howTo} onPress={() => setHowTo(block)} testID={`stats-how-to-${block}`} />
  );
  const topics = allTopics ? view.topics : view.topics.slice(0, TOPICS_PREVIEW);
  const attentionTotal = data.progress.attention.total;

  const range = (
    // On a narrow screen it breaks between the two stretches, never inside a date, and the dot goes.
    <FactLine facts={factsOf(view.range)} accessibilityLabel={view.range} style={[styles.line, periodInHeader ? null : styles.rangeText]} testID="stats-range" />
  );
  const intro = (
    <>
      {/* The figures stay on screen when a refresh fails: say so instead of replacing them. */}
      {failure ? <Notice tone="error" text={errorText(failure.error, m.common.errors.generic)} testID="stats-refresh-error" /> : null}
      {periodInHeader ? (
        range
      ) : (
        <View style={styles.rangeRow}>
          {range}
          {periodButton}
        </View>
      )}
    </>
  );

  const hours = (
    <View style={styles.block} testID="stats-hours">
      <BlockHead title={texts.hours.title} level="block">
        {infoButton('hours')}
        <IconButton
          icon="download"
          variant="ghost"
          accessibilityLabel={texts.hours.download}
          accessibilityHint={texts.hours.downloadTitle}
          loading={exporter.isPending}
          disabled={exportWait.waiting}
          onPress={() => exporter.mutate()}
          testID="stats-hours-download"
        />
      </BlockHead>
      {exportError ? (
        <Notice
          tone="error"
          text={exportError}
          onDismiss={() => setExportError(null)}
          dismissLabel={m.common.actions.close}
          testID="stats-export-error"
        />
      ) : null}
      <RetryWaitLine wait={exportWait} testID="stats-export-wait" />
      <HoursCards cards={view.cards} />
      {view.hours.length === 0 ? <EmptyState variant="plain" title={texts.hours.empty} testID="stats-hours-empty" /> : null}
      {view.hours.length > 0 || view.notCredited ? (
        <ListCard testID="stats-hours-list">
          {view.hours.map((row, index) => (
            <HoursRow
              key={row.id}
              view={row}
              divider={index < view.hours.length - 1 || view.notCredited !== null}
              inset={rowInset}
              onPress={setHoursId}
            />
          ))}
          {view.notCredited ? (
            <ListRow
              title={texts.hours.notCreditedTitle}
              right={<Chip label={String(view.notCredited.count)} tone="yellow" />}
              onPress={() => setNotCreditedOpen(true)}
              divider={false}
              inset={rowInset}
              accessibilityLabel={[texts.hours.notCreditedTitle, ...view.notCredited.lines.map((line) => line.text)].join('. ')}
              testID="stats-not-credited"
            />
          ) : null}
        </ListCard>
      ) : null}
      {view.footnotes.length > 0 ? (
        <View style={styles.notes}>
          {view.footnotes.map((note) => (
            <Text key={note.key} variant="small" color="textMuted" testID={`stats-hours-note-${note.key}`}>
              {keepEnd(note.text)}
            </Text>
          ))}
          {/* Which lesson it is, only the file says. */}
          {view.footnotes.some((note) => note.key === 'withoutLeader') ? (
            <TextButton label={m.stats.hours.lessonsFile} disabled={exporter.isPending || exportWait.waiting} onPress={() => exporter.mutate()} style={styles.link} testID="stats-hours-note-file" />
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const progress = (
    <View style={styles.block} testID="stats-progress">
      <BlockHead title={texts.progress.title} level="block">
        {infoButton('progress')}
        <IconButton icon="search" variant="ghost" accessibilityLabel={texts.progress.search.aria} onPress={() => openStudents()} testID="stats-progress-search" />
      </BlockHead>
      <ProgressCards cards={view.progress} />
      {view.topics.length === 0 ? (
        <EmptyState variant="plain" title={texts.progress.topics.empty} testID="stats-topics-empty" />
      ) : (
        <View style={styles.part}>
          <BlockHead title={texts.progress.topics.columns.topic} testID="stats-topics-head">
            <Text variant="small" color="textMuted" style={styles.figureName}>
              {m.stats.progress.topicCurrent}
            </Text>
          </BlockHead>
          <ListCard testID="stats-topics">
            {topics.map((topic, index) => (
              <TopicRow key={topic.id} view={topic} divider={index < topics.length - 1} inset={rowInset} onPress={openStudents} />
            ))}
          </ListCard>
          {topics.length < view.topics.length ? (
            <TextButton label={texts.progress.showMore} onPress={() => setAllTopics(true)} style={styles.link} testID="stats-topics-more" />
          ) : null}
        </View>
      )}
      <View style={styles.part}>
        <BlockHead title={countedCaption(texts.progress.attention.title, attentionTotal)} testID="stats-attention-head" />
        {view.attention.length === 0 ? (
          <Text variant="small" color="textMuted" testID="stats-attention-empty">
            {texts.progress.attention.empty}
          </Text>
        ) : (
          <ListCard testID="stats-attention">
            {view.attention.map((row, index) => (
              <StudentJourneyRow key={row.id} view={row} divider={index < view.attention.length - 1} inset={rowInset} onPress={setStudentId} />
            ))}
          </ListCard>
        )}
        {attentionTotal > view.attention.length ? (
          <TextButton
            label={format(texts.progress.attention.all, { n: attentionTotal })}
            onPress={() => openStudents()}
            style={styles.link}
            testID="stats-attention-all"
          />
        ) : null}
      </View>
    </View>
  );

  const work = (
    <View style={styles.block} testID="stats-work">
      <BlockHead title={texts.work.title} level="block">
        {infoButton('work')}
      </BlockHead>
      {teachers.length === 0 ? (
        <EmptyState variant="plain" title={texts.work.empty} testID="stats-work-empty" />
      ) : (
        <View>
          {/* The button names the figures of the list under it, so it stands over them. */}
          <BlockHead title={texts.work.columns.name}>
            <Button
              label={texts.work.columns[sort]}
              leftIcon="sliders"
              variant="outline"
              size="sm"
              accessibilityLabel={`${m.stats.work.sortAria}. ${format(texts.work.sortedBy, { column: texts.work.columns[sort] })}`}
              onPress={() => setSortOpen(true)}
              testID="stats-sort-open"
            />
          </BlockHead>
          <ListCard testID="stats-work-list">
            {teachers.map((row, index) => (
              <TeacherRow
                key={row.id}
                row={row}
                sort={sort}
                figure={teacherFigure(row, sort, view.figures)}
                led={data.hours.rows.some((entry) => entry.id === row.id && entry.total.minutes > 0)}
                divider={index < teachers.length - 1}
                inset={rowInset}
                onPress={setTeacherId}
              />
            ))}
          </ListCard>
        </View>
      )}
    </View>
  );

  const footer = <FooterCard view={view.footer} onJournal={() => navigation.open(statsJournalTarget(view.ranges, view.now, { section: 'ai' }))} />;

  const sheets = (
    <>
      <HowToSheet block={howTo} onClose={() => setHowTo(null)} />
      <HoursSheet row={view.hours.find((row) => row.id === hoursId) ?? null} file={lessonsFile} onClose={() => setHoursId(null)} />
      <NotCreditedSheet visible={notCreditedOpen} lines={view.notCredited?.lines ?? []} file={lessonsFile} onClose={() => setNotCreditedOpen(false)} />
      <JourneySheet
        student={data.progress.attention.rows.find((row) => row.id === studentId) ?? null}
        context={view.context}
        onClose={() => setStudentId(null)}
        onOpenCard={(id) => {
          setStudentId(null);
          navigation.open({ screen: 'teacher.student.about', studentId: id });
        }}
      />
      <TeacherSheet
        row={teachers.find((row) => row.id === teacherId) ?? null}
        context={view.figures}
        onClose={() => setTeacherId(null)}
        onJournal={(id) => {
          setTeacherId(null);
          navigation.open(statsJournalTarget(view.ranges, view.now, { actor: id }));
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

  return (
    <>
      {theme.tablet ? (
        <Screen testID="stats-main-screen" header={header} scroll={false} maxWidth="full">
          <View style={styles.tablet}>
            {intro}
            <Panels testID="stats-panels">
              <Panel refreshing={refreshing} onRefresh={refresh} testID="stats-panel-main">
                <View style={styles.sections}>
                  {hours}
                  {work}
                </View>
              </Panel>
              <Panel refreshing={refreshing} onRefresh={refresh} testID="stats-panel-side">
                <View style={styles.sections}>
                  {progress}
                  {footer}
                </View>
              </Panel>
            </Panels>
          </View>
        </Screen>
      ) : (
        <Screen testID="stats-main-screen" header={header} maxWidth="full" refreshing={refreshing} onRefresh={refresh}>
          {intro}
          <Card>{hours}</Card>
          <Card>{progress}</Card>
          <Card>{work}</Card>
          {footer}
        </Screen>
      )}
      {/* Beside the screen and at one place in every form of the page: a chosen period and an open row outlive a turn and a split. */}
      {periodSheet}
      {sheets}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  tablet: { flex: 1, gap: t.space.block },
  // A tablet panel holds two blocks: more air between them than inside one.
  sections: { gap: t.space.sectionGap },
  block: { gap: t.space.md },
  // A list with a caption of its own inside a block.
  part: { gap: t.space.xxs, paddingTop: t.space.xs },
  notes: { gap: t.space.xs },
  // The line of information above the cards (98 §3.2).
  line: { paddingHorizontal: t.tablet ? 0 : t.space.xxs },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  rangeText: { flex: 1, minWidth: 0 },
  // On the line of the caption at the other end of the row (`SectionCaption` stands a little under its top).
  figureName: { paddingTop: t.space.xxs },
  link: { alignSelf: 'flex-start', marginTop: t.space.xs },
}));
