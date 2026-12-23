import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { qk, useApi } from '@/api';
import { FileCard, useFileActions, type ViewerFile } from '@/components/files';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, type ScreenParams } from '@/navigation';
import { ShellAppBar } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, Icon, ListCard, LoadingState, Notice, Panel, Panels, Screen, Text, TextField } from '@/ui';

import { RefreshError, staleDataFailure } from './study/refresh-error';
import { TheoryCard, type TheoryTopic } from './study/theory-card';
import { shouldDropTheoryLink, theoryLinkStep } from './study/theory-link';

function viewerFileOf(topic: TheoryTopic): ViewerFile {
  const { id, originalName, mimeType, size } = topic.theoryFile;
  return { id, originalName, mimeType, size };
}

/** The filter field appears once the list no longer fits a glance. */
const FILTER_FROM = 6;
/** The list has laid out (and the page's entrance has run) before the target row is measured. */
const LAYOUT_SETTLE_MS = 350;

/** Route params of `student.theory` (`?topic=`, 94 §4.3). */
export type StudentTheoryScreenProps = NonNullable<ScreenParams['student.theory']>;

/**
 * `student.theory` — «Теория» (docs/spec/02-student-study.md S2; layout: docs/design/glass-over-paper.md
 * §8, §1a): the topics that have a theory file as rows of one card — titles only — and a field that narrows
 * the list by title. A PDF or an image opens in the full-screen viewer titled with the topic; a DOCX is
 * downloaded and handed to another app. Nothing is fetched from the file service until a row is pressed.
 *
 * A tablet shows the list in the left panel and the selected topic — its title and its file — in the
 * right one.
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
  const navigation = useAppNavigation();
  const fileActions = useFileActions();
  const [filter, setFilter] = useState('');

  const library = useQuery({
    queryKey: qk('studentStudy', 'getTheoryLibrary'),
    queryFn: () => api.studentStudy.getTheoryLibrary(),
  });
  const { refreshing, refresh } = usePullRefresh([library]);
  useRefetchOnFocus([library]);
  const topics = library.data?.topics;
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

  const open = (topic: TheoryTopic) => navigation.openFiles([viewerFileOf(topic)], { title: topic.title });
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

  if (theme.tablet && topics && topics.length > 0) {
    const selected = shown.find((topic) => topic.id === pickedId) ?? shown[0] ?? null;
    return (
      <Screen testID="student-theory-screen" header={<ShellAppBar title={m.shell.tabs.theory} />} scroll={false} maxWidth="full">
        {refreshFailure ? <RefreshError error={refreshFailure.error} testID="theory-refresh-error" /> : null}
        {fileActions.error ? (
          <Notice tone="error" text={fileActions.error} onDismiss={fileActions.dismissError} dismissLabel={m.common.actions.close} testID="theory-file-error" />
        ) : null}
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
              <EmptyState variant="plain" title={dict.planner.common.nothingFound} testID="theory-filter-empty" />
            ) : (
              shown.map((topic, index) => {
                const card = (
                  <TheoryCard
                    key={topic.id}
                    topic={topic}
                    onOpen={(picked) => setPickedId(picked.id)}
                    onDownload={(picked) => setPickedId(picked.id)}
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
          <Panel weight={3} testID="theory-detail">
            {selected ? (
              <>
                <Text variant="sectionTitle" accessibilityRole="header">
                  {selected.title}
                </Text>
                <FileCard title={dict.topics.view.theory} file={viewerFileOf(selected)} onOpen={() => open(selected)} testID="theory-file" />
              </>
            ) : null}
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
          {fileActions.error ? (
            <Notice
              tone="error"
              text={fileActions.error}
              onDismiss={fileActions.dismissError}
              dismissLabel={m.common.actions.close}
              testID="theory-file-error"
            />
          ) : null}
          {topics.length === 0 ? (
            <EmptyState title={t.emptyTitle} testID="theory-empty" />
          ) : (
            <>
              {topics.length >= FILTER_FROM ? filterField : null}
              {shown.length === 0 ? (
                <EmptyState variant="plain" title={dict.planner.common.nothingFound} testID="theory-filter-empty" />
              ) : (
                <ListCard testID="theory-list">
                  {shown.map((topic, index) => {
                    const card = (
                      <TheoryCard
                        key={topic.id}
                        topic={topic}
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

const useStyles = makeStyles((t) => ({
  filter: { paddingHorizontal: t.space.card, paddingTop: t.space.card },
  listPanel: { gap: 0, paddingVertical: t.space.sm },
}));
