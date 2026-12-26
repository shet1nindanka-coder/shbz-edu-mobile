import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, type ReactNode } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { hasErrorCode, qk, useApi } from '@/api';
import type { StudentNumberDetailResponse } from '@/api/types';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { deadlineCaption } from '@/domain/deadline-caption';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { keepLead } from '@/domain/keep-together';
import { serverClockOffset } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenLive } from '@/navigation';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen } from '@/screens/shell';
import { useServerNow } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Card, Panel, Panels, Screen, useEventAnnouncement } from '@/ui';

import { NumberBody, NumberPlaceRows, numberName, type NumberPlaceRow } from './study/number-card';
import { numberInHomeworks, numberPlace } from './study/number-model';
import { NumberSkeleton } from './study/number-skeleton';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { useNumberVerdict } from './study/use-number-verdict';
import { isCheckRunning } from './work/logic';
import { useLessonChecks } from './work/use-lesson-checks';
import { useLessonWord } from './work/use-lesson-word';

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
 * the homeworks are read. Under those places stands the way to the theory of its topic. A tablet has two panels: the problem with its note
 * on the left, the places on the right — none, and the problem has the whole width.
 */
export function StudentNumberScreen({ number }: StudentNumberScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const navigation = useAppNavigation();
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const detail = useQuery({
    queryKey: qk('studentStudy', 'getNumberDetail', number),
    queryFn: () => api.studentStudy.getNumberDetail(number),
  });
  const homeworks = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
  });
  // The lesson that is on: read here too, for the student may have come before he opened «Занятие», or the lesson has begun since.
  const lesson = useQuery({ queryKey: qk('studentWork', 'getLiveLesson'), queryFn: ({ signal }) => api.studentWork.getLiveLesson({ signal }) });
  const nowMs = useServerNow(homeworks.data ? serverClockOffset(homeworks.data.serverNow, homeworks.dataUpdatedAt) : 0);
  // One list for the whole app, in the phone as a rule: whether its topic has theory.
  const library = useQuery({ queryKey: qk('studentStudy', 'getTheoryLibrary'), queryFn: () => api.studentStudy.getTheoryLibrary() });
  const { refreshing, refresh } = usePullRefresh([detail, homeworks, lesson]);
  // 00 §2.3 (statements): a refetch when the screen is uncovered again with stale data.
  useRefetchOnFocus([detail, homeworks, lesson]);

  const data = detail.data;
  const known = data?.number ?? numberInHomeworks(homeworks.data?.assignments, number);
  const place = known && numberPlace(known, homeworks.data, lesson.data?.active, nowMs);
  const { check, at: checkedAt, reading } = useNumberVerdict(place?.homework?.assignment ?? null, known);
  // A solution of this number handed in on the lesson: its check is followed here as well, or the page said nothing of it until «Занятие»
  // was opened.
  const live = useScreenLive();
  const lessonItem = place?.lessonItem ?? null;
  useLessonChecks(lesson.data?.active && lessonItem ? { lessonId: lesson.data.active.lessonId, items: [lessonItem] } : null, live);
  const t = m.student.number;

  useEffect(
    () => () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
    },
    [],
  );

  const word = useLessonWord(place ? known : null, { item: lessonItem, checkedAt, nowMs });
  // Heard when the check ends, as on «Занятие»; what the page was opened with is read by the finger.
  const announce = useEventAnnouncement(live);
  const checking = isCheckRunning(lessonItem?.submission?.status);
  const wasChecking = useRef(false);
  const heard = checking || !word ? null : [word.text, word.remark].filter(Boolean).join('. ');
  useEffect(() => {
    if (wasChecking.current && !checking && heard) announce(heard);
    wasChecking.current = checking;
  }, [announce, checking, heard]);

  // Bad format or an unknown number: the not-found shell (the search normally answers before navigating
  // here, so this is the fallback for a deep link or a number removed meanwhile).
  if (hasErrorCode(detail.error, 'numberNotFound', 'invalidNumber')) return <NotFoundScreen />;

  const refreshFailure = staleDataFailure([detail]);
  const homeworkRow = ((): NumberPlaceRow | undefined => {
    if (!place?.homework || !data) return undefined;
    const { assignment, done } = place.homework;
    const named = Boolean(assignment.title?.trim());
    const words = done ? (named ? t.wasInNamedHomework : t.wasInHomework) : named ? t.inNamedHomework : t.inHomework;
    const deadline = done ? null : deadlineCaption(assignment.deadlineAt, false, nowMs, locale, m.common.deadline, zone, { withTime: true });
    return {
      text: format(words, { homework: keepLead(homeworkAssignmentLabel(assignment, locale)) }),
      caption: deadline?.text,
      tone: deadline?.attention ? 'attention' : deadline?.urgent ? 'warning' : 'muted',
      onOpen: () => navigation.open({ screen: 'student.homework', assignmentId: assignment.id, number: data.number.number }),
    };
  })();
  const lessonRow: NumberPlaceRow | undefined = place?.lessonItem
    ? { text: t.atLesson, onOpen: () => navigation.open({ screen: 'student.lesson', number: data?.number.number }) }
    : undefined;
  const topicTheory = data && library.data?.topics.find((topic) => topic.id === data.topic.id);
  const theoryRow: NumberPlaceRow | undefined = topicTheory && {
    text: format(dict.student.homework.theoryForTopic, { topic: topicTheory.title }),
    onOpen: () => {
      const { id, originalName, mimeType, size } = topicTheory.theoryFile;
      navigation.openFiles([{ id, originalName, mimeType, size }], { title: topicTheory.title });
    },
  };
  const revealNote = () => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), KEYBOARD_SETTLE_MS);
  };

  const bodyOf = (number: StudentNumberDetailResponse, rows: ReactNode) => (
    <NumberBody
      detail={number}
      check={check}
      checkReading={reading}
      lessonWord={word}
      nowhere={place?.nowhere}
      places={rows}
      atLesson={lessonRow !== undefined}
      // He reads the notes in the homeworks he has given, the finished ones too.
      noteReaches={place ? place.homework !== null : null}
      onNoteFocus={revealNote}
      onOpenTasks={() => {
        const file = number.topic.tasksFile;
        if (file) navigation.openFiles([{ id: file.id, originalName: file.originalName, mimeType: file.mimeType, size: file.size }], { title: number.topic.title });
      }}
    />
  );
  const placeRows = homeworkRow || lessonRow || theoryRow ? <NumberPlaceRows homework={homeworkRow} lesson={lessonRow} theory={theoryRow} inset={theme.tablet ? theme.space.card : 0} /> : null;
  const unmarkedName = data && data.number.status === null ? numberName(data.number, dict) : undefined;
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
              <Panel weight={3} scrollRef={scroll} refreshing={refreshing} onRefresh={refresh} accessibilityLabel={unmarkedName} testID="number-card">
                {bodyOf(data, null)}
              </Panel>
              {placeRows ? (
                <Panel weight={2} padded={false} testID="number-places">
                  {placeRows}
                </Panel>
              ) : null}
            </Panels>
          ) : (
            <Card accessibilityLabel={unmarkedName} testID="number-card">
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
