// A mark of a lesson is given on two pages, the board of the lesson and «Занятия» of the student's card, and both may be open. One queue for each lesson
// (`useLastPress` / `useLastPresses` with the scope `lesson:<id>`): with one of its own on each page a mark that was still on its way was unknown to the other
// one, the next press there went out beside it, and the server kept whichever came last. So the press carries only what either page draws, and whoever sends
// it puts the answer into what both have read.
import type { QueryClient } from '@tanstack/react-query';

import { qk } from '@/api';
import type { LessonBoardItem, LessonBoardModel, LessonItemResult, TeacherStudentLesson } from '@/api/types';
import { mergeQueryData } from '@/services/query';

/** A press on an item of a lesson: the lesson is the scope of the queue, the item its key. */
export type LessonMark = Pick<LessonBoardItem, 'result' | 'markedAt'>;

/** Two presses that ask the server for the same. */
export const sameLessonMark = (left: LessonMark, right: LessonMark): boolean => left.result === right.result;

/** `now` — by the server's clock. «Не успел» has no time of its own: it does not change the colour, and the silence of the student is not counted from it. */
export const lessonMark = (result: LessonItemResult | null, now: number): LessonMark => ({
  result,
  markedAt: result !== null && result !== 'SKIPPED' ? new Date(now).toISOString() : null,
});

/** What the server has taken, on the board of the lesson. */
export function putMarkOnBoard(queryClient: QueryClient, lessonId: string, itemId: string, mark: Pick<LessonBoardItem, 'result' | 'studentStatus' | 'markedAt'>): void {
  mergeQueryData<LessonBoardModel>(queryClient, qk('planner', 'getLessonBoard', lessonId), (board) => ({
    ...board,
    participants: board.participants.map((participant) =>
      participant.items.some(({ id }) => id === itemId)
        ? { ...participant, items: participant.items.map((item) => (item.id === itemId ? { ...item, ...mark } : item)) }
        : participant,
    ),
  }));
}

/** … and in «Занятия» of whoever's card has been read. */
export function putMarkOnCards(queryClient: QueryClient, lessonId: string, itemId: string, result: LessonItemResult | null): void {
  for (const [key] of queryClient.getQueriesData({ queryKey: qk('teacherStudents', 'listStudentLessons') })) {
    mergeQueryData<{ lessons: TeacherStudentLesson[] }>(queryClient, key, (card) => {
      if (!card.lessons.some(({ id, items }) => id === lessonId && items.some((item) => item.id === itemId))) return card;
      return {
        ...card,
        lessons: card.lessons.map((lesson) =>
          lesson.id === lessonId ? { ...lesson, items: lesson.items.map((item) => (item.id === itemId ? { ...item, result } : item)) } : lesson,
        ),
      };
    });
  }
}
