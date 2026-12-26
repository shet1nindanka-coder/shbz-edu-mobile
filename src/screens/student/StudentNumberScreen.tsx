import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { hasErrorCode, qk, useApi } from '@/api';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { deadlineCaption } from '@/domain/deadline-caption';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { keepLead } from '@/domain/keep-together';
import { serverClockOffset } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen } from '@/screens/shell';
import { useServerNow } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Screen } from '@/ui';

import { NumberCard, type NumberPlaceRow } from './study/number-card';
import { numberInHomeworks, numberPlace } from './study/number-model';
import { NumberSkeleton } from './study/number-skeleton';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { useNumberVerdict } from './study/use-number-verdict';
import { lessonOutcome } from './work/logic';
import { useLessonOutcomeTexts } from './work/use-lesson-outcome-texts';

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
 * stands what the last check has said, and while that is being read its place is kept. Nothing of it is said until the homeworks
 * are read.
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
  const { refreshing, refresh } = usePullRefresh([detail, homeworks, lesson]);
  // 00 §2.3 (statements): a refetch when the screen is uncovered again with stale data.
  useRefetchOnFocus([detail, homeworks, lesson]);

  const data = detail.data;
  const known = data?.number ?? numberInHomeworks(homeworks.data?.assignments, number);
  const place = known && numberPlace(known, homeworks.data, lesson.data?.active, nowMs);
  const { check, reading } = useNumberVerdict(place?.homework?.assignment ?? null, known);
  const outcomeTexts = useLessonOutcomeTexts();

  useEffect(
    () => () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
    },
    [],
  );

  // Bad format or an unknown number: the not-found shell (the search normally answers before navigating
  // here, so this is the fallback for a deep link or a number removed meanwhile).
  if (hasErrorCode(detail.error, 'numberNotFound', 'invalidNumber')) return <NotFoundScreen />;

  const refreshFailure = staleDataFailure([detail]);
  const t = m.student.number;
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
    ? { text: t.atLesson, caption: lessonOutcome(place.lessonItem, outcomeTexts)?.text, onOpen: () => navigation.open({ screen: 'student.lesson', number: data?.number.number }) }
    : undefined;
  const revealNote = () => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), KEYBOARD_SETTLE_MS);
  };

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
      scrollRef={scroll}
      // The header of a tablet stands where every page of it does: narrower here, its round buttons jumped.
      maxWidth={theme.tablet ? 'full' : undefined}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {data ? (
        <>
          {refreshFailure ? <RefreshError error={refreshFailure.error} testID="number-refresh-error" style={styles.notice} /> : null}
          <NumberCard
            detail={data}
            check={check}
            checkReading={reading}
            homework={homeworkRow}
            lesson={lessonRow}
            nowhere={place?.nowhere}
            // He reads the notes in the homeworks he has given, the finished ones too.
            noteReaches={place ? place.homework !== null : null}
            onNoteFocus={revealNote}
            onOpenTasks={() => {
              const file = data.topic.tasksFile;
              if (file) navigation.openFiles([{ id: file.id, originalName: file.originalName, mimeType: file.mimeType, size: file.size }], { title: data.topic.title });
            }}
          />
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
