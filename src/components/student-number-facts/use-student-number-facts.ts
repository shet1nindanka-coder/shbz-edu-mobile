import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { qk, useApi } from '@/api';
import type { AssignBoardTopic, HomeworkNumberStatus } from '@/api/types';
import { loadFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { useNowTick } from '@/services/clock';

import { hasLessonBegun, numberNote, numbersOnLessons, openingTopicId, unfinishedHomeworkNumbers, unmarkedLessonNumbers } from './logic';

/** A sheet does not wait longer for what only adds a line to its cards. */
const WAIT_MS = 1_500;

export type StudentNumberFacts = {
  /** Every read has answered or failed, or has been waited for long enough: the cards can be drawn and will not change under the finger. */
  settled: boolean;
  /** The student's mark; null — «не отмечено»; undefined — not known (nobody is chosen, the read has failed): the card has no badge. */
  statusOf: (homeworkNumberId: string) => HomeworkNumberStatus | null | undefined;
  /** The deadline of a homework that is still ahead: `PickerNumber.inHomeworkUntil`. */
  inHomeworkUntil: (homeworkNumberId: string) => string | null;
  /** `PickerNumber.note`: «На занятии сегодня, ещё без отметки», «На занятии завтра, 19:00», «Уже в ДЗ до 25 дек., просрочено». */
  noteOf: (homeworkNumberId: string) => string | null;
  /** A lesson that has begun holds it without a mark: that is in the note, and the bank's own «Уже был на занятии» would say one lesson twice. */
  isOnLesson: (homeworkNumberId: string) => boolean;
  /** The note names a lesson ahead: the bank's own «Есть в запланированном занятии» would say it twice as well. */
  isOnLessonAhead: (homeworkNumberId: string) => boolean;
  /**
   * `PickerNumber.given`: he has the number to solve already — in a homework whose deadline is ahead, in one that is over and not done, in a lesson that
   * is ahead or on. «Уже заданы (7)» of the picker (round 9).
   */
  isGiven: (homeworkNumberId: string) => boolean;
  /** The topic the student works on now, or the next one with a number he has not been given yet; null — not known. */
  openingTopicId: string | null;
};

type BoardNumber = AssignBoardTopic['numbers'][number];

const isAnswered = (query: { data: unknown } & Parameters<typeof loadFailureOf>[0]) => query.data !== undefined || loadFailureOf(query) !== null;

/**
 * What the platform knows of every number for ONE student, for a sheet that offers him the bank: the bank knows no student, and a number
 * he had solved, was given for home or solves at a lesson right now looked like a new one there. It reads what his card has read
 * («Выдать», «Сводка», «Занятия», «ДЗ» — the same keys), nothing new is asked of the server. Every read may fail in silence: then its
 * fact is not said. Nor is that of a read that comes after the wait: the solved numbers would fold away from over the card the finger is on,
 * and another number would be given. It is said the next time the sheet is opened. `studentId` null — a sheet that is for nobody yet.
 */
export function useStudentNumberFacts(studentId: string | null, enabled: boolean): StudentNumberFacts {
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const now = useNowTick(60_000);
  const id = studentId ?? '';
  const asks = enabled && studentId !== null;
  const board = useQuery({ queryKey: qk('teacherStudents', 'getAssignBoard', id), queryFn: () => api.teacherStudents.getAssignBoard(id), enabled: asks });
  const overview = useQuery({ queryKey: qk('teacherStudents', 'getStudentOverview', id), queryFn: () => api.teacherStudents.getStudentOverview(id), enabled: asks });
  const lessons = useQuery({ queryKey: qk('teacherStudents', 'listStudentLessons', id), queryFn: () => api.teacherStudents.listStudentLessons(id), enabled: asks });
  const homeworks = useQuery({ queryKey: qk('teacherStudents', 'getStudentHomeworks', id), queryFn: () => api.teacherStudents.getStudentHomeworks(id), enabled: asks });

  // Whose reads have been waited for: every opening of the sheet, and every other student, waits anew.
  const [waitedFor, setWaitedFor] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || studentId === null) return;
    const timer = setTimeout(() => setWaitedFor(studentId), WAIT_MS);
    return () => {
      clearTimeout(timer);
      setWaitedFor(null);
    };
  }, [enabled, studentId]);

  const reads = [board, overview, lessons, homeworks];
  const isWaited = waitedFor !== null && waitedFor === studentId;
  /** The reads that had not answered when the wait was over. */
  const [late, setLate] = useState<readonly boolean[] | null>(null);
  if (isWaited && late === null) setLate(reads.map((read) => !isAnswered(read)));
  if (!isWaited && late !== null) setLate(null);
  const [isBoardLate, isOverviewLate, isLessonsLate, isHomeworksLate] = late ?? [];

  const topics = isBoardLate ? undefined : board.data?.topics;
  const numbers = useMemo(() => new Map<string, BoardNumber>(topics?.flatMap((topic) => topic.numbers.map((number) => [number.id, number] as const))), [topics]);
  const lessonRows = isLessonsLate ? undefined : lessons.data?.lessons;
  const heldByLessons = useMemo(() => numbersOnLessons(lessonRows ?? []), [lessonRows]);
  const onLessons = useMemo(() => unmarkedLessonNumbers(lessonRows ?? [], now), [lessonRows, now]);
  const assignments = isHomeworksLate ? undefined : homeworks.data?.assignments;
  const unfinished = useMemo(() => unfinishedHomeworkNumbers(assignments ?? [], now), [assignments, now]);

  const lessonBegun = (homeworkNumberId: string) => {
    const lessonAt = onLessons.get(homeworkNumberId);
    return lessonAt === undefined ? null : hasLessonBegun(lessonAt, now);
  };
  const inHomeworkUntil = (homeworkNumberId: string) => numbers.get(homeworkNumberId)?.inHomeworkUntil ?? null;

  const isGiven = (homeworkNumberId: string) => inHomeworkUntil(homeworkNumberId) !== null || unfinished.has(homeworkNumberId) || heldByLessons.has(homeworkNumberId);

  return {
    settled: studentId === null || isWaited || reads.every(isAnswered),
    statusOf: (homeworkNumberId) => numbers.get(homeworkNumberId)?.status,
    inHomeworkUntil,
    noteOf: (homeworkNumberId) =>
      numberNote(
        {
          lessonAt: onLessons.get(homeworkNumberId),
          // Given once more with a deadline ahead: that one is said by the card itself.
          unfinished: inHomeworkUntil(homeworkNumberId) === null ? unfinished.get(homeworkNumberId) : undefined,
        },
        { days: dict.planner.common.days, facts: m.common.numberFacts },
        locale,
        now,
        zone,
      ),
    isOnLesson: (homeworkNumberId) => lessonBegun(homeworkNumberId) === true,
    isOnLessonAhead: (homeworkNumberId) => lessonBegun(homeworkNumberId) === false,
    isGiven,
    openingTopicId: topics ? openingTopicId(topics, isOverviewLate ? null : (overview.data?.overview.current ?? null), isGiven) : null,
  };
}
