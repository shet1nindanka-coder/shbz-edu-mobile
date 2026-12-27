import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, View, type ScrollViewInstance } from 'react-native';

import { qk, useApi } from '@/api';
import { FilePane, createPicturePlace, useFileActions, type ViewerFile } from '@/components/files';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { formatInZone } from '@/domain/dates';
import { keepTogether } from '@/domain/keep-together';
import { dayOffset, pickNextLesson } from '@/domain/schedule-view';
import { correctedNow } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, useTabAgain, type ScreenParams } from '@/navigation';
import { DetailAppBar, ShellAppBar } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { SHARE_IS_DOWNLOAD } from '@/services/files';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Card, EmptyState, Icon, IconButton, ListCard, LoadingState, Notice, Panel, Panels, Screen, Text, TextField, type IconButtonProps } from '@/ui';

import { RefreshError, staleDataFailure } from './study/refresh-error';
import { asOfNow } from './study/schedule-model';
import { TheoryCard, isPreviewableTheory, type TheoryTopic } from './study/theory-card';
import { shouldDropTheoryLink, theoryLinkStep } from './study/theory-link';

function viewerFileOf(topic: TheoryTopic): ViewerFile {
  const { id, originalName, mimeType, size } = topic.theoryFile;
  return { id, originalName, mimeType, size };
}

/** The filter field appears once the list no longer fits a glance. */
const FILTER_FROM = 6;
/** The clock of his nearest lesson. */
const TICK_MS = 60_000;
/** The list has laid out (and the page's entrance has run) before the target row is measured. */
const LAYOUT_SETTLE_MS = 350;

/** Route params of `student.theory` (`?topic=`, 94 §4.3). */
export type StudentTheoryScreenProps = NonNullable<ScreenParams['student.theory']>;

/**
 * `student.theory` — «Теория» (docs/spec/02-student-study.md S2; layout: docs/design/glass-over-paper.md
 * §8, §1a): the topics that have a theory file as rows of one card — titles only, and of the topics of his nearest lesson when it is: «к
 * занятию: ср, 30 декабря»; the page does not wait for the schedule — and a field that narrows
 * the list by title. A PDF or an image opens in the full-screen viewer titled with the topic; a DOCX is
 * downloaded and handed to another app. Nothing is fetched from the file service until a row is pressed.
 *
 * A tablet shows the list in the left panel and the file of the selected topic in the right one, whole (`FilePane`): one press on a topic,
 * as on a phone, and only the selected one is downloaded. Its two buttons — the full-screen viewer, download or share — stand beside its
 * title. In a window that has become narrow the topic he has picked himself stands in the place of the list, with «‹ Теория» back to it.
 *
 * `?topic={id}` (a homework's «Теория по теме», the site's `#topic-{id}` anchor; 93-sync-student §3.8): the
 * list scrolls to that topic and its row has the soft fill for a moment; a tablet selects it and scrolls
 * its list panel. Every arrival of a link is followed, a second one to the same topic too (`theory-link.ts`).
 */
export function StudentTheoryScreen({ topicId }: StudentTheoryScreenProps = {}) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.student.theory;
  // Tablet: the topic shown in the right panel; null = the first of the list.
  const [pickedId, setPickedId] = useState<string | null>(null);
  // He has pressed it himself on a tablet: only then a narrow window goes on with its file. A phone never comes to it.
  const [byHand, setByHand] = useState(false);
  const navigation = useAppNavigation();
  const fileActions = useFileActions();
  // Read on through a turn and a split: the pane of the file is another one then.
  const [filePlace] = useState(createPicturePlace);
  const [filter, setFilter] = useState('');

  const library = useQuery({
    queryKey: qk('studentStudy', 'getTheoryLibrary'),
    queryFn: () => api.studentStudy.getTheoryLibrary(),
  });
  const { refreshing, refresh } = usePullRefresh([library]);
  useRefetchOnFocus([library]);
  const topics = library.data?.topics;
  const lessonCaption = useLessonTopics();
  const refreshFailure = staleDataFailure([library]);

  const shown = useMemo(() => {
    const needle = filter.trim().toLocaleLowerCase();
    return needle ? (topics ?? []).filter((topic) => topic.title.toLocaleLowerCase().includes(needle)) : (topics ?? []);
  }, [topics, filter]);

  const scroll = useRef<ScrollViewInstance>(null);
  const targetRow = useRef<ComponentRef<typeof View>>(null);
  const focused = useScreenFocused();
  // The link is followed once per arrival (`theoryLinkStep`). Following it is a state change made while
  // rendering — the props changed — so the list renders lit and unfiltered at once.
  const [followedId, setFollowedId] = useState<string | null>(null);
  const [litId, setLitId] = useState<string | null>(null);
  const step = theoryLinkStep({ followedId, litId }, { topicId, focused, known: (id) => topics?.some((topic) => topic.id === id) ?? false });
  if (step?.kind === 'forget') setFollowedId(null);
  if (step?.kind === 'follow') {
    setFollowedId(step.topicId);
    setFilter('');
    setPickedId(step.topicId);
    setByHand(theme.tablet);
    setLitId(step.topicId);
  }
  const dropLink = shouldDropTheoryLink({ followedId, litId }, { topicId, focused });
  useEffect(() => {
    if (dropLink) navigation.replace({ screen: 'student.theory' });
  }, [dropLink, navigation]);
  // Once the lit row has laid out (and the page's entrance has run), it is scrolled into view; the fill goes.
  useEffect(() => {
    if (!litId) return;
    const scrollTimer = setTimeout(() => {
      const content = scroll.current?.getInnerViewRef();
      if (!content) return;
      targetRow.current?.measureLayout(content, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - theme.space.block), animated: true }));
    }, LAYOUT_SETTLE_MS);
    const unlitTimer = setTimeout(() => setLitId(null), LAYOUT_SETTLE_MS + theme.motion.duration.freshMark);
    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(unlitTimer);
    };
  }, [litId, theme.space.block, theme.motion.duration.freshMark]);

  const alone = !theme.tablet && byHand ? (topics?.find((topic) => topic.id === pickedId) ?? null) : null;
  const isAlone = alone !== null;
  useEffect(() => {
    if (!isAlone || !focused) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setByHand(false);
      return true;
    });
    return () => subscription.remove();
  }, [isAlone, focused]);

  // «теория» pressed once more over the file: its list.
  useTabAgain(() => {
    if (isAlone) setByHand(false);
  });

  const pick = (topic: TheoryTopic) => {
    setPickedId(topic.id);
    setByHand(true);
  };
  const open = (topic: TheoryTopic) => {
    // The wide window and the narrow one have one memory: back in the wide one the panel shows what was opened last.
    setPickedId(topic.id);
    navigation.openFiles([viewerFileOf(topic)], { title: topic.title });
  };
  const download = (topic: TheoryTopic) => void fileActions.openExternally(viewerFileOf(topic));

  const filterField = (
    <TextField
      value={filter}
      onChangeText={setFilter}
      placeholder={m.student.theory.filter}
      accessibilityLabel={m.student.theory.filter}
      left={<Icon name="search" size={20} color="textMuted" />}
      autoCorrect={false}
      returnKeyType="search"
      testID="theory-filter"
    />
  );

  const fileError = fileActions.error ? (
    <Notice tone="error" text={fileActions.error} onDismiss={fileActions.dismissError} dismissLabel={m.common.actions.close} testID="theory-file-error" />
  ) : null;
  // Of the selected topic, beside its title: outlined in a panel, glass in a header.
  const fileButtons = (topic: TheoryTopic, variant?: IconButtonProps['variant']) => (
    <>
      {isPreviewableTheory(topic.theoryFile.mimeType) ? (
        <IconButton icon="maximize" variant={variant} accessibilityLabel={format(m.student.theory.openAria, { title: topic.title })} onPress={() => open(topic)} testID="theory-file-open" />
      ) : null}
      <IconButton
        icon={SHARE_IS_DOWNLOAD ? 'download' : 'share'}
        variant={variant}
        accessibilityLabel={SHARE_IS_DOWNLOAD ? format(m.student.theory.downloadAria, { title: topic.title }) : m.common.files.share}
        loading={fileActions.pending?.fileId === topic.theoryFile.id}
        onPress={() => void fileActions.share(viewerFileOf(topic))}
        testID="theory-file-share"
      />
    </>
  );

  if (alone) {
    return (
      <Screen
        testID="student-theory-screen"
        header={<DetailAppBar title={alone.title} backTitle={m.shell.tabs.theory} onBack={() => setByHand(false)} right={fileButtons(alone, 'glass')} />}
        scroll={false}
      >
        {fileError}
        <Card padded={false} style={styles.alone}>
          <FilePane file={viewerFileOf(alone)} onOpenFull={() => open(alone)} place={filePlace} testID="theory-file" />
        </Card>
      </Screen>
    );
  }

  if (theme.tablet && topics && topics.length > 0) {
    // Of all the topics, not of the found ones: every letter of the search would download another file.
    const selected = topics.find((topic) => topic.id === pickedId) ?? topics[0] ?? null;
    return (
      <Screen testID="student-theory-screen" header={<ShellAppBar title={m.shell.tabs.theory} />} scroll={false} maxWidth="full">
        {refreshFailure ? <RefreshError error={refreshFailure.error} testID="theory-refresh-error" /> : null}
        {fileError}
        <Panels>
          <Panel
            weight={2}
            padded={false}
            header={topics.length >= FILTER_FROM ? <View style={styles.filter}>{filterField}</View> : undefined}
            contentStyle={styles.listPanel}
            scrollRef={scroll}
            testID="theory-list"
          >
            {shown.length === 0 ? (
              <EmptyState variant="plain" inset={theme.space.card} title={dict.planner.common.nothingFound} testID="theory-filter-empty" />
            ) : (
              shown.map((topic, index) => {
                const card = (
                  <TheoryCard
                    key={topic.id}
                    topic={topic}
                    caption={lessonCaption(topic.title)}
                    onOpen={pick}
                    onDownload={pick}
                    downloading={false}
                    selected={topic.id === selected?.id}
                    divider={index < shown.length - 1}
                  />
                );
                // The row of the link is measured to scroll the panel to it.
                return topic.id === followedId ? (
                  <View key={topic.id} ref={targetRow} collapsable={false}>
                    {card}
                  </View>
                ) : (
                  card
                );
              })
            )}
          </Panel>
          <Panel
            weight={3}
            scroll={false}
            padded={false}
            edges
            header={
              selected ? (
                <View style={styles.fileHead}>
                  <Text variant="sectionTitle" accessibilityRole="header" style={styles.fileTitle} testID="theory-file-title">
                    {selected.title}
                  </Text>
                  {fileButtons(selected)}
                </View>
              ) : undefined
            }
            testID="theory-detail"
          >
            {selected ? <FilePane file={viewerFileOf(selected)} onOpenFull={() => open(selected)} place={filePlace} testID="theory-file" /> : null}
          </Panel>
        </Panels>
      </Screen>
    );
  }

  return (
    <Screen
      testID="student-theory-screen"
      header={<ShellAppBar title={m.shell.tabs.theory} />}
      // A tablet gets here while loading, after a failure and without theory: the header stands as over the panels.
      maxWidth={theme.tablet ? 'full' : undefined}
      scrollRef={scroll}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {topics ? (
        <>
          {refreshFailure ? <RefreshError error={refreshFailure.error} testID="theory-refresh-error" /> : null}
          {fileError}
          {topics.length === 0 ? (
            <EmptyState title={t.emptyTitle} testID="theory-empty" />
          ) : (
            <>
              {topics.length >= FILTER_FROM ? filterField : null}
              {shown.length === 0 ? (
                <EmptyState title={dict.planner.common.nothingFound} testID="theory-filter-empty" />
              ) : (
                <ListCard testID="theory-list">
                  {shown.map((topic, index) => {
                    const card = (
                      <TheoryCard
                        key={topic.id}
                        topic={topic}
                        caption={lessonCaption(topic.title)}
                        opens
                        onOpen={open}
                        onDownload={download}
                        downloading={fileActions.pending?.fileId === topic.theoryFile.id}
                        selected={topic.id === litId}
                        divider={index < shown.length - 1}
                      />
                    );
                    // The row of the link is measured to scroll it into view.
                    return topic.id === followedId ? (
                      <View key={topic.id} ref={targetRow} collapsable={false}>
                        {card}
                      </View>
                    ) : (
                      card
                    );
                  })}
                </ListCard>
              )}
            </>
          )}
        </>
      ) : isLoadFailed(library) ? (
        <LoadFailure query={library} testID="theory-error" />
      ) : (
        <LoadingState variant="list" count={5} accessibilityLabel={m.common.a11y.loading} testID="theory-loading" />
      )}
    </Screen>
  );
}

/** «к занятию: ср, 30 декабря» for a topic of the student's nearest lesson that is not over; nothing for the others. */
function useLessonTopics(): (topicTitle: string) => string | undefined {
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const { data, dataUpdatedAt } = useQuery({
    queryKey: qk('studentStudy', 'getSchedule'),
    queryFn: ({ signal }) => api.studentStudy.getSchedule({ signal }),
  });
  const now = correctedNow(data?.serverNow, dataUpdatedAt, useNowTick(TICK_MS));
  const own = asOfNow(data?.lessons ?? [], now).filter((lesson) => lesson.enrolled && lesson.status !== 'FINISHED');
  const next = pickNextLesson(own, now)?.lesson;
  if (!next) return () => undefined;
  const { today, tomorrow } = dict.planner.common.days;
  const offset = dayOffset(new Date(next.startsAt), new Date(now), zone);
  const when = offset === 0 ? today : offset === 1 ? tomorrow : (formatInZone(next.startsAt, 'weekdayDayMonth', locale, zone) ?? '');
  const caption = keepTogether(format(m.student.theory.forLesson, { when }));
  return (topicTitle) => (next.topicTitles.includes(topicTitle) ? caption : undefined);
}

const useStyles = makeStyles((t) => ({
  filter: { paddingHorizontal: t.space.card, paddingTop: t.space.card },
  listPanel: { gap: 0, paddingVertical: t.space.sm },
  // The buttons stand level with a title of one line; a longer one grows down.
  fileHead: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  fileTitle: { flex: 1, minWidth: 0, paddingTop: (t.sizes.minTouch - (t.typography.sectionTitle.lineHeight ?? t.sizes.icon.lg)) / 2 },
  alone: { flex: 1, minHeight: 0, overflow: 'hidden' },
}));
