import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { HIGHLIGHT_FLASH_MS, errorText, hasErrorCode, qk, useApi } from '@/api';
import type { StudentCheckResultDto } from '@/api/types';
import { ActionSheet } from '@/components/action-sheet';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { NumbersOverview } from '@/components/numbers';
import { homeworkLabel } from '@/domain/auto-title';
import { deadlineCaption } from '@/domain/deadline-caption';
import { pickFocusNumberId } from '@/domain/number-focus';
import { serverClockOffset } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint } from '@/providers';
import { useServerNow } from '@/services/clock';
import { refreshQueries, usePullRefresh } from '@/services/query';
import { makeStyles } from '@/theme';
import { Card, IconButton, LoadingState, Notice, Text } from '@/ui';

import { HomeworkCheckBlock } from './homework-check-block';
import { HomeworkNumberCard } from './homework-number-card';
import { HomeworkPhotosBlock } from './homework-photos-block';
import { HomeworkSentPhotos } from './homework-sent-photos';
import { UNAVAILABLE_RECHECK_MS, isHomeworkCompleted } from './logic';
import { deadlineTone, homeworkHint, homeworkTitles, homeworkUrgency, numbersByTopic, theoryTopics, topicCount } from './sync-model';
import { useHomeworkCheck } from './use-homework-check';
import { useHomeworkTasksPdf } from './use-homework-tasks-pdf';
import { useOnReturn, useScreenLive } from './use-screen-live';

export type HomeworkDetailParts = {
  /** The homework's own name, or «ДЗ 2 · Логарифмы, Дроби» — the words of its row in the list. */
  title: string;
  /** Its topics under an own name (98 §3.7); nothing under a title that names them. */
  subtitle?: string;
  /** The title names several topics: longer than a header usually holds, and the last topic must not be cut. */
  longTitle: boolean;
  /**
   * The header's round buttons: «Скачать задания» (tasks only) and «Теория по теме» when a topic has a theory
   * file (93-sync-student §2.5 item 3); null until the homework is loaded.
   */
  action: ReactNode;
  /** The blocks of the homework: the numbers overview, the selected number, photos and the AI check. */
  body: ReactNode;
  refreshing: boolean;
  refresh: () => void;
};

export type HomeworkDetailProps = {
  assignmentId: string;
  /** Show every number as a grid of tiles instead of one row (a tablet panel has the room). */
  grid?: boolean;
  /** «Перерешать № N» selected a number: bring its card (at the top) into view. */
  onScrollToTop?: () => void;
  /** Places the parts: the phone screen puts them into a `Screen`, the tablet list into its right panel. */
  children: (parts: HomeworkDetailParts) => ReactNode;
};

/**
 * One homework (docs/spec/03-student-homework-lesson.md §1 H2 – H4; layout: docs/design/
 * glass-over-paper.md §7, principle 5). It does not grow with the number of problems: «Осталось 13 из
 * 50», the bar by status, one row of tiles with the numbers that still need work and ONE card — of the
 * selected number, with its statement and the student's note; every number is in the sheet «Все номера».
 * Below: the photo batch, the batches already sent for a check, and the AI check with its verdicts. The
 * header offers the tasks as a PDF.
 * A homework that no longer exists (cancelled by the teacher) leads back to the list (00 §3.3).
 *
 * The same blocks are a pushed screen on a phone and the right panel of the homework list on a tablet,
 * so the owner places them through `children`.
 */
export function HomeworkDetail({ assignmentId, grid = false, onScrollToTop, children }: HomeworkDetailProps) {
  const styles = useStyles();
  const [theoryOpen, setTheoryOpen] = useState(false);
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const live = useScreenLive();

  // The number whose card is shown; null = let the screen choose (the first that needs help).
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
    },
    [],
  );

  const detail = useQuery({
    queryKey: qk('studentWork', 'getHomework', assignmentId),
    queryFn: ({ signal }) => api.studentWork.getHomework(assignmentId, { signal }),
    // The start button is off while the AI check is reported as switched off: keep asking.
    refetchInterval: (query) => (live && query.state.data && !query.state.data.aiCheckAvailable ? UNAVAILABLE_RECHECK_MS : false),
  });
  const data = detail.data;
  const { isStale } = detail;

  // `404 homeworkNotFound`: an unknown id, or a homework the teacher has cancelled — also when it is
  // discovered by an upload, a check start or a poll. The list is the place to land on (00 §3.3).
  const [reportedGone, setReportedGone] = useState(false);
  const leave = useCallback(() => setReportedGone(true), []);
  const gone = reportedGone || hasErrorCode(detail.error, 'homeworkNotFound');
  const left = useRef(false);
  useEffect(() => {
    // Only while this screen is in front: a 404 that arrives while the student is on another tab or in
    // the photo viewer (a realtime re-read, a request that was still in flight) must not pull them here.
    if (!gone || !live || left.current) return;
    left.current = true;
    queryClient.removeQueries({ queryKey: qk('studentWork', 'getHomework', assignmentId) });
    // The teacher cancelled it (a server-side change): a list read already on its way is kept.
    void refreshQueries(queryClient, { queryKey: qk('studentWork', 'listHomeworks') });
    void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getHomeworkDeadlines') });
    // `open`, not `replace`: the tab's stack always holds the list under a detail (its layout anchors
    // it), so replacing the detail with the list would leave two lists and "back" would show the same
    // screen again. Opening a tab root returns the stack to that one list and puts `?gone=1` on it.
    navigation.open({ screen: 'student.homeworks', gone: true });
  }, [assignmentId, gone, live, navigation, queryClient]);

  const check = useHomeworkCheck({
    assignmentId,
    check: data?.assignment.latestCheck ?? null,
    loaded: data !== undefined,
    live,
    onGone: leave,
  });

  // Back on the screen (another tab, the photo viewer, the background): statuses and the batch may have
  // changed meanwhile, and a check that is still running resumes its polling by itself.
  // Server-side changes: a read already on its way (a realtime re-read) is kept, not cancelled.
  useOnReturn(live, () => {
    if (isStale) void refreshQueries(queryClient, { queryKey: qk('studentWork', 'getHomework', assignmentId), exact: true });
  });

  const nowMs = useServerNow(data ? serverClockOffset(data.serverNow, detail.dataUpdatedAt) : 0);

  const pull = usePullRefresh([detail]);
  const { refreshing } = pull;
  const refresh = () => {
    check.retryPoll();
    pull.refresh();
  };

  // «Перерешать № N» of a verdict: that number becomes the shown card, the screen returns to it and the
  // card is ringed for a moment.
  const redo = (result: StudentCheckResultDto) => {
    if (!data) return;
    if (!data.assignment.numbers.some((number) => number.homeworkNumberId === result.homeworkNumberId)) return;
    setPickedId(result.homeworkNumberId);
    onScrollToTop?.();
    setHighlighted(result.homeworkNumberId);
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlighted(null), HIGHLIGHT_FLASH_MS);
  };

  const assignment = data?.assignment;
  // Until it is read: «Домашнее задание» — the name of its section already stands in the link above.
  const { title, subtitle } = assignment ? homeworkTitles(assignment, dict.common) : { title: m.studentWork.homework.titleLoading, subtitle: undefined };
  // The file is named by the main topic alone: a list of topics makes a poor file name.
  const tasks = useHomeworkTasksPdf(assignmentId, assignment ? homeworkLabel(assignment, dict.common) : title);

  let body;
  if (data && assignment && !gone) {
    const completed = isHomeworkCompleted(assignment);
    const deadline = deadlineCaption(assignment.deadlineAt, completed, nowMs, locale, m.common.deadline, zone);
    const daysLeft = homeworkUrgency(assignment.deadlineAt, completed, nowMs, zone);
    // The site's topic order (main topic first): the strip and «Все номера» keep it inside each status group.
    const ordered = numbersByTopic(assignment.topicId, assignment.numbers);
    const numbers = ordered.map((number) => ({ id: number.homeworkNumberId, number: number.number, status: number.status }));
    const selectedId = pickFocusNumberId(numbers, pickedId);
    // The number the screen chose itself is kept as well, from the first settled read on: the check that marks it solved
    // must not swap the card — and move the verdicts under it — while the student reads.
    if (selectedId !== null && pickedId !== selectedId && !detail.isFetching) setPickedId(selectedId);
    const selected = assignment.numbers.find((number) => number.homeworkNumberId === selectedId);
    const manyTopics = topicCount(assignment.numbers) > 1;
    const mistakes = Math.min(assignment.mistakesCount, assignment.solvedCount);
    // One hint per screen: an overdue homework that can still be handed in says so, else how marks are set.
    const refreshFailure = refreshFailureOf(detail);
    const hint = homeworkHint(deadline.attention) === 'overdue' ? dict.student.homework.overdueStillOpen : dict.student.homework.statusHint;

    body = (
      <>
        {/* The cached homework stays on screen when a refresh fails: say so instead of replacing it. */}
        {refreshFailure ? (
          <Notice tone="error" text={errorText(refreshFailure.error, m.studentWork.homework.refreshFailed)} testID="homework-refresh-error" />
        ) : null}
        {tasks.error ? (
          <Notice tone="error" text={tasks.error} onDismiss={tasks.dismissError} dismissLabel={m.common.actions.close} testID="homework-pdf-error" />
        ) : null}

        {numbers.length > 0 ? (
          <Card style={styles.numbers} testID="homework-numbers">
            <NumbersOverview
              numbers={numbers}
              selectedId={selectedId}
              onSelect={setPickedId}
              // «Все номера решены» says it already: no «выполнено» beside it.
              aside={completed ? undefined : deadline.text}
              asideTone={deadlineTone(deadline.attention, daysLeft)}
              caption={mistakes > 0 ? format(dict.student.deadlineList.withMistakes, { n: mistakes }) : undefined}
              grid={grid}
              testID="homework-overview"
            />
            {/* About the deadline or the marks of this card, so inside it: nothing stands above a card (98 §3.2). */}
            <Hint>
              <Text variant="hint" testID="homework-hint">
                {hint}
              </Text>
            </Hint>
          </Card>
        ) : null}

        {selected ? (
          <HomeworkNumberCard
            // Another number must not carry this one's unsaved draft.
            key={selected.homeworkNumberId}
            number={selected}
            notesEnabled={data.notesEnabled}
            noteMaxLength={data.limits.noteMaxLength}
            highlighted={highlighted === selected.homeworkNumberId}
            topicTitle={manyTopics ? selected.topicTitle : null}
          />
        ) : null}

        <Card style={styles.work}>
          <HomeworkPhotosBlock
            assignmentId={assignmentId}
            photos={assignment.photos}
            maxPhotos={data.limits.maxPhotosPerAssignment}
            onGone={leave}
          />
          <HomeworkSentPhotos gallery={assignment.photoGallery} />
          <HomeworkCheckBlock
            check={assignment.latestCheck}
            hasPhotos={assignment.photos.length > 0}
            available={data.aiCheckAvailable}
            state={check}
            onRedo={redo}
          />
        </Card>
      </>
    );
  } else if (isLoadFailed(detail) && !gone) {
    body = <LoadFailure query={detail} testID="homework-error" />;
  } else {
    body = <LoadingState variant="cards" accessibilityLabel={m.common.a11y.loading} testID="homework-loading" />;
  }

  // Topics with a theory file, main first: one opens the theory tab on it, several are a sheet of rows.
  const theory = assignment && !gone ? theoryTopics(assignment.topicId, assignment.numbers) : [];
  const openTheory = (topicId: string) => navigation.open({ screen: 'student.theory', topicId });
  const buttonVariant = grid ? 'circle' : 'glass';

  return children({
    title,
    subtitle,
    longTitle: subtitle === undefined && assignment !== undefined && topicCount(assignment.numbers) > 1,
    action:
      assignment && !gone ? (
        <View style={styles.actions}>
          {theory.length > 0 ? (
            <IconButton
              icon="bookOpen"
              variant={buttonVariant}
              accessibilityLabel={dict.student.homework.theory}
              onPress={() => (theory.length === 1 ? openTheory(theory[0].topicId) : setTheoryOpen(true))}
              testID="homework-theory"
            />
          ) : null}
          <IconButton
            icon="download"
            variant={buttonVariant}
            accessibilityLabel={dict.student.homework.downloadTasks}
            loading={tasks.pending}
            onPress={tasks.download}
            testID="homework-download-tasks"
          />
          <ActionSheet
            visible={theoryOpen}
            title={dict.student.homework.theory}
            actions={theory.map((topic) => ({
              key: topic.topicId,
              label: format(dict.student.homework.theoryForTopic, { topic: topic.topicTitle }),
              icon: 'bookOpen',
              onPress: () => openTheory(topic.topicId),
            }))}
            onClose={() => setTheoryOpen(false)}
            testID="homework-theory-sheet"
          />
        </View>
      ) : null,
    body,
    refreshing,
    refresh,
  });
}

const useStyles = makeStyles((t) => ({
  numbers: { gap: t.space.sm },
  work: { gap: t.space.md },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
}));
