import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';

import { qk, useApi } from '@/api';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { correctedNow } from '@/domain/server-clock';
import { useAppNavigation } from '@/navigation';
import { useNowTick } from '@/services/clock';
import { markNoEnter } from '@/ui';

import { ScheduleLessonSheet } from './schedule-lesson-sheet';
import { asOfNow } from './schedule-model';
import { useScheduleAction } from './use-schedule-action';

/** The clock of the schedule (site `TICK_MS`): «Перейти к занятию» appears without a refetch. */
const TICK_MS = 20_000;

/**
 * The window of a lesson over whichever page of the student it was pressed on — «Обзор», «Занятие», «Расписание»: its cross leaves
 * him where the press was (Илья ended up in the middle of the schedule). The page draws `sheet` once, anywhere, and calls
 * `open(lessonId)`; everything else — the lesson from the shared schedule, the requests of its buttons, the ways to the lesson, to
 * its whiteboard and to the PDF of that — is in here. An id the schedule does not have opens nothing. `inLessonTab` — the page is «Занятие»
 * itself: the way in is here, not «во вкладке «Занятие»».
 */
export function useLessonSheet({ inLessonTab = false }: { inLessonTab?: boolean } = {}): { open: (lessonId: string) => void; sheet: ReactElement | null } {
  const [asked, setAsked] = useState<{ lessonId: string; visible: boolean } | null>(null);
  const open = useCallback((lessonId: string) => setAsked({ lessonId, visible: true }), []);
  const close = useCallback(() => setAsked((current) => current && { ...current, visible: false }), []);
  // Kept after the window has left: the question «Отменить запись?» comes when it is gone.
  return { open, sheet: asked ? <LessonSheet {...asked} inLessonTab={inLessonTab} onOpen={open} onClose={close} /> : null };
}

type LessonSheetProps = { lessonId: string; visible: boolean; inLessonTab: boolean; onOpen: (lessonId: string) => void; onClose: () => void };

function LessonSheet({ lessonId, visible, inLessonTab, onOpen, onClose }: LessonSheetProps) {
  const api = useApi();
  const navigation = useAppNavigation();
  const schedule = useQuery({
    queryKey: qk('studentStudy', 'getSchedule'),
    queryFn: ({ signal }) => api.studentStudy.getSchedule({ signal }),
  });
  const { data, refetch } = schedule;
  // One list for the whole app, in the phone as a rule.
  const library = useQuery({ queryKey: qk('studentStudy', 'getTheoryLibrary'), queryFn: () => api.studentStudy.getTheoryLibrary() });
  const now = correctedNow(data?.serverNow, schedule.dataUpdatedAt, useNowTick(TICK_MS));
  // «Занятие» does not re-read the schedule at the start and at the end of a lesson; where the page does, the two reads are one.
  useScheduleChangeRefresh(visible ? data?.lessons : undefined, data?.serverNow, () => refetch({ cancelRefetch: false }));
  const action = useScheduleAction();

  // Always the latest: after a request the window shows what has come of it. One that has left the schedule closes the window and
  // stays in it until it has slid away.
  const lessons = useMemo(() => asOfNow(data?.lessons ?? [], now), [data, now]);
  const found = lessons.find((lesson) => lesson.id === lessonId) ?? null;
  const [kept, setKept] = useState(found);
  if (found !== null && found !== kept) setKept(found);
  const lesson = found ?? kept;
  // One answer with «Занятие»: the last request, for twenty minutes after the end of its lesson. Later nobody knows that he had asked.
  const isOverForOthers = lesson !== null && lesson.status === 'FINISHED' && !lesson.enrolled;
  const live = useQuery({
    queryKey: qk('studentWork', 'getLiveLesson'),
    queryFn: ({ signal }) => api.studentWork.getLiveLesson({ signal }),
    enabled: isOverForOthers,
  });
  const gone = visible && data !== undefined && found === null;
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);

  return (
    <ScheduleLessonSheet
      lesson={lesson}
      lessons={lessons}
      visible={visible && found !== null}
      now={now}
      readAt={data && Date.parse(data.serverNow)}
      unanswered={isOverForOthers && (live.isLoading ? null : live.data?.pendingJoinRequest?.lessonId === lesson.id)}
      action={action}
      inLessonTab={inLessonTab}
      library={library.data?.topics}
      libraryReading={library.isLoading}
      onClose={onClose}
      onEnterLesson={() => {
        onClose();
        navigation.open({ screen: 'student.lesson' });
      }}
      onOpenBoard={(id) => {
        onClose();
        navigation.open({ screen: 'board.main', lessonId: id });
      }}
      onOpenBoardPdf={(id) => {
        onClose();
        navigation.open({ screen: 'board.pdf', lessonId: id });
      }}
      onOpenTheory={({ title, theoryFile: { id, originalName, mimeType, size } }) => {
        onClose();
        navigation.openFiles([{ id, originalName, mimeType, size }], { title });
      }}
      onOpenProfile={() => {
        onClose();
        navigation.open({ screen: 'shell.settings' });
      }}
      onReopen={onOpen}
    />
  );
}

// A window of its own: it is no block of the page it is drawn on.
markNoEnter(LessonSheet);
