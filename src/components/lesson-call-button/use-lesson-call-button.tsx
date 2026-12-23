import type { ReactElement } from 'react';

import type { LessonCallButtonProps } from './lesson-call-button.types';

/**
 * «Видеозвонок» of a lesson, always `outline` with the icon `video` (96 R3). A hook and not a component, because the
 * row around it has to know that there is no button now: null = none (no call for the lesson, not today, over).
 */
// SYNC-TODO(lesson-call): the state table of 95-sync-lesson-call §3.10.1 in `logic.ts` (`tests/lesson-call-button.test.ts`),
// the 10 s poll of `lessonCalls.getCall` while the screen is live and the call is open, the mark «В звонке».
export function useLessonCallButton(_call: LessonCallButtonProps | null, _size: 'sm' | 'md'): ReactElement | null {
  return null;
}
