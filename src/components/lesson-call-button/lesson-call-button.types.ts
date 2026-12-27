import type { LessonCallView } from '@/api/types';

/** The call of the lesson the screen shows, as its header button needs it. */
export type LessonCallButtonProps = {
  lessonId: string;
  /** Display title of the lesson: the name of the call. */
  title: string;
  /** From the lesson's DTO (`ActiveLessonDto.call`, `LessonBoardModel.call`); null = calls are not enabled for it. */
  call: LessonCallView | null;
  /** Server clock − device clock, ms: the button appears and leaves by the server's time. */
  serverOffsetMs: number;
  /** Who leads the lesson, for a student: a tablet keeps the room for the name in the button (`callButtonRoom`). */
  leaderName?: string;
};
