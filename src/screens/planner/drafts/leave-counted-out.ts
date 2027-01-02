import type { TeacherPlannerApi } from '@/api/client';

import { countedToLeave } from './drafts-logic';

/**
 * [MOBILE] A set picked by hand for several goes to everybody as it is, also a number that one of them has solved already — and then «Выдать всем» refuses him
 * the whole homework (102 · 2.1). Right after the draft is made, before its page opens, such numbers leave his set; whose they are is read from the draft itself,
 * so it also holds for a student whose marks the form could not read. Silent: where it fails, the page says what is wrong with the set, as it always has.
 */
export async function leaveCountedOut(planner: Pick<TeacherPlannerApi, 'getHomeworkPlanBoard' | 'saveLessonItems'>, planId: string): Promise<void> {
  try {
    const { participants } = await planner.getHomeworkPlanBoard(planId);
    await Promise.allSettled(countedToLeave(participants).map(({ participantId, rest, known }) => planner.saveLessonItems(planId, participantId, rest, [], known)));
  } catch {
    // The draft is there; nothing of it is lost.
  }
}
