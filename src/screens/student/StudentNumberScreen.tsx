import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { hasErrorCode, qk, useApi } from '@/api';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { deadlineCaption } from '@/domain/deadline-caption';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { serverClockOffset } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import type { ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen } from '@/screens/shell';
import { useServerNow } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles } from '@/theme';
import { Screen } from '@/ui';

import { NumberCard } from './study/number-card';
import { NumberSkeleton } from './study/number-skeleton';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { homeworkOfNumber } from './work/logic';

/** Route params of `student.number` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type StudentNumberScreenProps = ScreenParams['student.number'];

/** After the keyboard has opened, the note (the last element of the screen) is scrolled into view. */
const KEYBOARD_SETTLE_MS = 250;

/**
 * `student.number` — «Номер {number}» (docs/spec/02-student-study.md S3, 93-sync-student §2.6): one problem
 * with its statement (or the way to its topic's tasks PDF), the student's own status (read-only) and the
 * question to the teacher. Reached from the number search and from «Мой прогресс»; the recorded and the normalised
 * spelling open the same card (`010203` = `10203`). An unsolved number that stands in a homework says in which, and leads to it
 * with this number open: a solution is handed in there.
 */
export function StudentNumberScreen({ number }: StudentNumberScreenProps) {
  const styles = useStyles();
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const navigation = useAppNavigation();
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const detail = useQuery({
    queryKey: qk('studentStudy', 'getNumberDetail', number),
    queryFn: () => api.studentStudy.getNumberDetail(number),
  });
  // The list of homeworks as the app has it; asked for only when it has none.
  const homeworks = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
    staleTime: Infinity,
  });
  const nowMs = useServerNow(homeworks.data ? serverClockOffset(homeworks.data.serverNow, homeworks.dataUpdatedAt) : 0);
  const { refreshing, refresh } = usePullRefresh([detail]);
  // 00 §2.3 (statements): a refetch when the screen is uncovered again with stale data.
  useRefetchOnFocus([detail]);

  useEffect(
    () => () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
    },
    [],
  );

  // Bad format or an unknown number: the not-found shell (the search normally answers before navigating
  // here, so this is the fallback for a deep link or a number removed meanwhile).
  if (hasErrorCode(detail.error, 'numberNotFound', 'invalidNumber')) return <NotFoundScreen />;

  const data = detail.data;
  const refreshFailure = staleDataFailure([detail]);
  const waitsIn = data ? homeworkOfNumber(homeworks.data?.assignments ?? [], data.number, nowMs) : null;
  const homework = (() => {
    if (!waitsIn || !data) return undefined;
    const caption = deadlineCaption(waitsIn.deadlineAt, false, nowMs, locale, m.common.deadline, zone);
    const t = m.student.number;
    return {
      text: format(waitsIn.title?.trim() ? t.inNamedHomework : t.inHomework, { homework: homeworkAssignmentLabel(waitsIn, locale) }),
      deadline: caption.text,
      tone: caption.attention ? ('attention' as const) : caption.urgent ? ('warning' as const) : ('muted' as const),
      onOpen: () => navigation.open({ screen: 'student.homework', assignmentId: waitsIn.id, number: data.number.number }),
    };
  })();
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
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {data ? (
        <>
          {refreshFailure ? <RefreshError error={refreshFailure.error} testID="number-refresh-error" style={styles.notice} /> : null}
          <NumberCard
            detail={data}
            homework={homework}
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
