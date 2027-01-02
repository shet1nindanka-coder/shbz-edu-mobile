// A mark of a lesson is given on two pages, the board of the lesson and «Занятия» of the student's card, and both may be open. One queue for each lesson
// (`useLastPress` / `useLastPresses` with the scope `lesson:<id>`): with one of its own on each page a mark that was still on its way was unknown to the other
// one, the next press there went out beside it, and the server kept whichever came last.
//
// So the request of one page may carry the press of the other, and what comes of it is the lesson's, not the page's: both send with `sendLessonMark`, which puts
// the answer into what both have read and leaves what was saved, why a mark was refused and how long marks wait beside the queue (`@/services/lost-marks`). A
// page that kept any of it for itself drew its own older mark over the new one, or did not know why the last press was refused (101 §18.3).
import type { QueryClient } from '@tanstack/react-query';

import { qk, type ApiClient } from '@/api';
import type { LessonBoardItem, LessonBoardModel, LessonItemResult, TeacherStudentLesson } from '@/api/types';
import { dropLostMark, keepLostMark, lastPressOf } from '@/services/lost-marks';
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

const queueOf = (lessonId: string) => lastPressOf<LessonMark>(`lesson:${lessonId}`, sameLessonMark);

/** A number of a lesson that has been pressed; its name and its pupil's, for the words of a mark that is lost. */
export type PressedNumber = { lessonId: string; participantId: string; studentName: string; itemId: string; number: string };

/** A mark is pressed on either page; one of this number that was lost goes. `true` — start the mutation (`sendLessonMark`); `false` — the one on its way takes it along. */
export function pressLessonMark({ lessonId, itemId }: PressedNumber, mark: LessonMark): boolean {
  dropLostMark(`lesson:${lessonId}`, itemId);
  return queueOf(lessonId).press(itemId, mark);
}

/** The `mutationFn` of a mark, once `pressLessonMark` has claimed the number: sends what waits there until nothing does. */
export function sendLessonMark(api: Pick<ApiClient, 'planner'>, queryClient: QueryClient, { lessonId, participantId, studentName, itemId, number }: PressedNumber) {
  return queueOf(lessonId).run(itemId, {
    send: ({ result }) => api.planner.setItemResult(lessonId, participantId, itemId, result),
    savedAt: (answer) => Date.parse(answer.savedAt),
    // What the number goes back to when the next press is refused: what is on its way is not in the cache, it lies over it.
    taken: ({ markedAt }, { result, studentStatus }) => {
      putMarkOnBoard(queryClient, lessonId, itemId, { result, studentStatus, markedAt });
      putMarkOnCards(queryClient, lessonId, itemId, result);
    },
    // It stands at the number, in the row of the student and on the card over the page until it is saved or closed: with his sheet shut «7/9» used to be
    // back at «4/9» without a word. Sent again only by a press (96 R38).
    refused: ({ result: value }, refusal) =>
      keepLostMark(`lesson:${lessonId}`, { key: itemId, number, who: { id: participantId, name: studentName }, value, at: Date.now(), refusal }),
  });
}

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
