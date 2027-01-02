import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { hasErrorCode, qk, useApi } from '@/api';
import type { HomeworkNumberStatus, LessonItemDto, StudentNumberDetailResponse } from '@/api/types';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { findBrokenFormulas } from '@/components/math';
import { deadlineCaption } from '@/domain/deadline-caption';
import { homeworkAssignmentLabelWithTopics } from '@/domain/homework-label';
import { keepLead } from '@/domain/keep-together';
import { serverClockOffset } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenLive } from '@/navigation';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen, NumberSearchButton, useHomeworkNews } from '@/screens/shell';
import { useServerNow } from '@/services/clock';
import { liveLessonQuery } from '@/services/live-lesson';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Card, Panel, Panels, Screen, useWideTablet } from '@/ui';

import { NumberBody, NumberPlaceRows, numberName, type NumberPlaceRow } from './study/number-card';
import { numberInHomeworks, numberPlace, outcomeSaysMark, quotedHomeworkName } from './study/number-model';
import { NumberSkeleton } from './study/number-skeleton';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { useNumberVerdict } from './study/use-number-verdict';
import { isCheckRunning } from './work/logic';
import { marksOrigin } from './work/sync-model';
import { useFirstHandIn } from './work/use-first-hand-in';
import { useHomeworkRowWords } from './work/use-homework-row-state';
import { useLessonChecks } from './work/use-lesson-checks';
import { useHasLessonSpoken, useHearLessonWord, useLessonWord } from './work/use-lesson-word';

/** Route params of `student.number` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type StudentNumberScreenProps = ScreenParams['student.number'];

/** After the keyboard has opened, the note (the last element of the screen) is scrolled into view. */
const KEYBOARD_SETTLE_MS = 250;

/**
 * `student.number` — «Номер {number}» (docs/spec/02-student-study.md S3, 93-sync-student §2.6): one problem
 * with its statement (or the way to its topic's tasks PDF), the student's own status (read-only) and the
 * question to the teacher. Reached from the number search and from «Мой прогресс»; the recorded and the normalised
 * spelling open the same card (`010203` = `10203`). The page says where the number is set — in which homework, solved or not, on
 * the lesson that is on, or nowhere — and leads there with this number open: a solution is handed in there; under the statement
 * stands what the last check or the last lesson has said, and while that is being read its place is kept. Nothing of it is said until
 * the homeworks are read. Under those places stands the way to the theory of its topic, or that there is none. A tablet has two panels: the
 * problem with its note on the left, the places on the right — none, and the problem has the whole width.
 *
 * The next number is looked for from here: a phone has the search in this header too (Артём: back, search, an empty field for every number
 * of his list). While a solution handed in on the lesson is checked, the page has the mark the number had before: the server writes the new one
 * first, and «решено» stood over «Проверяется…» for a second.
 */
export function StudentNumberScreen({ number }: StudentNumberScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const wide = useWideTablet();
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const navigation = useAppNavigation();
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reducedMotion = useReducedMotion();
  // The number whose question has been opened on this visit.
  const [noteOpenOf, setNoteOpenOf] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: qk('studentStudy', 'getNumberDetail', number),
    queryFn: () => api.studentStudy.getNumberDetail(number),
  });
  const homeworks = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
  });
  // The lesson that is on: read here too, for the student may have come before he opened «Занятие», or the lesson has begun since.
  const lesson = useQuery(liveLessonQuery(api));
  const nowMs = useServerNow(homeworks.data ? serverClockOffset(homeworks.data.serverNow, homeworks.dataUpdatedAt) : 0);
  // One list for the whole app, in the phone as a rule: whether its topic has theory.
  const library = useQuery({ queryKey: qk('studentStudy', 'getTheoryLibrary'), queryFn: () => api.studentStudy.getTheoryLibrary() });
  const { refreshing, refresh } = usePullRefresh([detail, homeworks, lesson]);
  // 00 §2.3 (statements): a refetch when the screen is uncovered again with stale data.
  useRefetchOnFocus([detail, homeworks, lesson]);

  const data = detail.data;
  const known = data?.number ?? numberInHomeworks(homeworks.data?.assignments, number);
  const place = known && numberPlace(known, homeworks.data, lesson.data?.active, nowMs);
  const liveItem = place?.lessonItem ?? null;
  // Its check runs, or has just ended and the number is being read once more.
  const [held, setHeld] = useState<{ id: string; status: HomeworkNumberStatus | null; item: LessonItemDto } | null>(null);
  const before = held && held.id === known?.id && (isCheckRunning(liveItem?.submission?.status) || detail.isFetching) ? held : null;
  if (before === null && known && liveItem && isCheckRunning(liveItem.submission?.status)) setHeld({ id: known.id, status: known.status, item: liveItem });
  else if (before === null && held !== null) setHeld(null);
  const lessonItem = before?.item ?? liveItem;
  const shown = known && before ? { id: known.id, status: before.status } : known;
  const spoken = useHasLessonSpoken(known?.id ?? '', lessonItem);
  const news = useHomeworkNews();
  const wordsOf = useHomeworkRowWords(homeworks.data?.assignments ?? [], homeworks.data?.aiMode ?? 'on');
  const firstHandIn = useFirstHandIn();
  const { check, at: checkedAt, reading } = useNumberVerdict(place?.homework?.assignment ?? null, shown, spoken);
  // A solution of this number handed in on the lesson: its check is followed here as well, or the page said nothing of it until «Занятие»
  // was opened.
  const live = useScreenLive();
  useLessonChecks(lesson.data?.active && liveItem ? { lessonId: lesson.data.active.lessonId, items: [liveItem] } : null, live);
  const t = m.student.number;
  const isBroken = useMemo(() => findBrokenFormulas(data?.number.conditionLatex ?? '').length > 0, [data?.number.conditionLatex]);

  useEffect(
    () => () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
    },
    [],
  );

  const word = useLessonWord(place ? shown : null, { item: lessonItem, checkedAt, nowMs });
  // Heard when the check ends, as on «Занятие»; what the page was opened with is read by the finger.
  useHearLessonWord(word, lessonItem);

  // Bad format or an unknown number: the not-found shell (the search normally answers before navigating
  // here, so this is the fallback for a deep link or a number removed meanwhile).
  if (hasErrorCode(detail.error, 'numberNotFound', 'invalidNumber')) return <NotFoundScreen />;

  const refreshFailure = staleDataFailure([detail]);
  const homeworkRow = ((): NumberPlaceRow | undefined => {
    if (!place?.homework || !data) return undefined;
    const { assignment, done } = place.homework;
    const name = quotedHomeworkName(assignment);
    const words = done ? (name ? t.wasInNamedHomework : t.wasInHomework) : name ? t.inNamedHomework : t.inHomework;
    const deadline = done ? null : deadlineCaption(assignment.deadlineAt, false, nowMs, locale, m.common.deadline, zone, { withTime: true });
    // The one word for it (100 §3.1): what was sent in time stood here as «просрочено 1 день», in red.
    const state = done ? null : wordsOf(assignment, news.get(assignment.id), nowMs);
    const isCalm = state?.settled === true;
    return {
      // As its row in «дз» is called: with all its topics, or with the name the teacher gave it.
      text: format(words, { homework: keepLead(name ?? homeworkAssignmentLabelWithTopics(assignment, locale)) }),
      // «сдано, ждёт проверки», and «1 фото у учителя» of a large homework, whose rest is still his (102 · 9.13).
      waits: state && (state.waits || (state.calm && !state.settled)) ? state.text : undefined,
      caption: state?.waits === 'alone' ? undefined : (state?.deadline ?? deadline?.text),
      tone: isCalm ? 'muted' : deadline?.attention ? 'attention' : deadline?.urgent ? 'warning' : 'muted',
      onOpen: () => navigation.open({ screen: 'student.homework', assignmentId: assignment.id, number: data.number.number }),
    };
  })();
  const lessonRow: NumberPlaceRow | undefined = place?.lessonItem
    ? // That very lesson: of two that are on at once the tab would ask first which one to open (102 · 4.14).
      { text: t.atLesson, onOpen: () => navigation.open({ screen: 'student.lesson', lesson: lesson.data?.active?.lessonId, number: data?.number.number }) }
    : undefined;
  const topicTheory = data && library.data?.topics.find((topic) => topic.id === data.topic.id);
  const theoryRow: NumberPlaceRow | undefined = topicTheory && {
    text: format(dict.student.homework.theoryForTopic, { topic: topicTheory.title }),
    onOpen: () => {
      const { id, originalName, mimeType, size } = topicTheory.theoryFile;
      navigation.openFiles([{ id, originalName, mimeType, size }], { title: topicTheory.title });
    },
  };
  const openNote = () => setNoteOpenOf(data?.number.id ?? null);
  const revealNote = () => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => scroll.current?.scrollToEnd({ animated: !reducedMotion }), KEYBOARD_SETTLE_MS);
  };

  // The status of the page itself: the list of homeworks may be older or newer than it.
  const statusOf = (number: StudentNumberDetailResponse) => (before ? before.status : number.number.status);
  const markIsSaid = data !== undefined && outcomeSaysMark(statusOf(data), { verdict: check?.verdict ?? null, broken: isBroken, lesson: word, reading });
  // Nothing is known of it yet, and something may stand there in a moment: two pupils photographed a red number with nothing under it.
  // Of a solved one of a homework nothing would.
  const isRead = !lesson.isLoading && !homeworks.isLoading;
  const isAwaited = !isRead && !check && !word && (!place?.homework || shown?.status === null || shown?.status === 'RED');
  const homeworkOpen = place?.homework && !place.homework.done ? place.homework.assignment : null;
  const isOfOtherWork = homeworkOpen !== null && !check && !word && !spoken && isRead;
  // Who sets the marks: to one who has never handed in anything, at a number a photo of which is still to come.
  const isToHandIn = homeworkOpen !== null || lessonItem?.canSubmit === true;
  const explains = firstHandIn && isRead && isToHandIn && !check && !reading && !word && (shown?.status === null || shown?.status === 'RED');

  const bodyOf = (number: StudentNumberDetailResponse, rows: ReactNode) => (
    <NumberBody
      detail={number}
      status={statusOf(number)}
      markIsSaid={markIsSaid}
      // With all its photos before him the teacher has marked it: the mark is of this work.
      markOrigin={isOfOtherWork && !homeworkOpen.photosReviewed ? marksOrigin({ ...homeworkOpen, numbers: [{ status: statusOf(number) }] }) : null}
      explains={explains}
      check={check}
      checkReading={reading || isAwaited}
      lessonWord={word}
      nowhere={place?.nowhere}
      wasAtLesson={spoken}
      places={rows}
      atLesson={lessonRow !== undefined}
      // He reads the notes in the homeworks he has given, the finished ones too.
      noteReaches={place ? place.homework !== null : null}
      onNoteFocus={() => {
        openNote();
        revealNote();
      }}
      noteOpen={noteOpenOf === number.number.id}
      onOpenNote={openNote}
      onOpenTasks={() => {
        const file = number.topic.tasksFile;
        if (file) navigation.openFiles([{ id: file.id, originalName: file.originalName, mimeType: file.mimeType, size: file.size }], { title: number.topic.title });
      }}
    />
  );
  const hasNoTheory = data !== undefined && library.data !== undefined && !topicTheory;
  // Its place is kept while the library is read: the row came a second later and pushed the field of the question from under the finger
  // (Саша, on his first visit).
  const theoryReading = data !== undefined && library.isLoading;
  const hasRows = homeworkRow !== undefined || lessonRow !== undefined || theoryRow !== undefined || theoryReading;
  const isBeside = theme.tablet && hasRows;
  const placeRows =
    hasRows || hasNoTheory ? (
      <NumberPlaceRows homework={homeworkRow} lesson={lessonRow} theory={theoryRow} theoryReading={theoryReading} hasNoTheory={hasNoTheory} inset={isBeside ? theme.space.card : 0} />
    ) : null;
  // No mark is drawn: the card says it with the number.
  const cardName = data && (statusOf(data) === null || markIsSaid) ? numberName(data.number.number, statusOf(data), dict) : undefined;
  // Two panels down to the dock, from the first frame; only a failure is a page.
  const isInPanels = theme.tablet && (data !== undefined || !isLoadFailed(detail));

  return (
    <Screen
      testID="student-number-screen"
      header={
        // The title carries the RECORDED spelling once it is known; the eyebrow is the topic. The page is
        // reached from the search, «Мой прогресс» and a homework: «Назад» names no section (93 §2.6). The line of the topic is
        // there from the start: the card does not go down when the topic comes.
        <DetailAppBar
          title={format(dict.student.number.title, { number: data?.number.number ?? number })}
          subtitle={data?.topic.title}
          subtitleRoom={data ? undefined : '\u00a0'}
          backTitle={m.common.back}
          right={<NumberSearchButton />}
        />
      }
      scroll={!isInPanels}
      scrollRef={isInPanels ? undefined : scroll}
      // The header of a tablet stands where every page of it does: narrower here, its round buttons jumped.
      maxWidth={theme.tablet ? 'full' : undefined}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {data ? (
        <>
          {refreshFailure ? <RefreshError error={refreshFailure.error} testID="number-refresh-error" style={styles.notice} /> : null}
          {theme.tablet ? (
            <Panels>
              {/* Held upright, two equal halves: a third of it left «Задан в» alone on its line and cut the name of the homework (Илья, Саша). */}
              <Panel weight={wide ? 3 : 1} scrollRef={scroll} refreshing={refreshing} onRefresh={refresh} accessibilityLabel={cardName} testID="number-card">
                {bodyOf(data, isBeside ? null : placeRows)}
              </Panel>
              {isBeside ? (
                <Panel weight={wide ? 2 : 1} padded={false} testID="number-places">
                  {placeRows}
                </Panel>
              ) : null}
            </Panels>
          ) : (
            <Card accessibilityLabel={cardName} testID="number-card">
              {bodyOf(data, placeRows)}
            </Card>
          )}
        </>
      ) : isLoadFailed(detail) ? (
        <LoadFailure query={detail} testID="number-error" />
      ) : (
        <NumberSkeleton />
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  notice: { marginBottom: t.space.md },
}));
