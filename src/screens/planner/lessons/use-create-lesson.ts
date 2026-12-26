import { useMutation, useQueryClient } from '@tanstack/react-query';

import { isNetworkError, qk, useApi } from '@/api';
import type { CreateLessonInput } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { useAppNavigation, useStillHere } from '@/navigation';

import { invalidateAroundLesson } from '../shared/invalidate';
import { noteNewLesson } from '../shared/known-lesson';

/**
 * `POST /teacher/lessons`. The lesson exists for EVERY `plan` outcome (queued, skipped, unavailable,
 * budgetExhausted, queueFull), so success always leads to its board, which shows what happened to the
 * plan (docs/spec/00-unified-contract.md §3.1). The form is replaced, not covered: "back" from the board
 * must not return to a form that would create the lesson again. Only the form is replaced: a teacher who
 * has left it while the request ran stays where they are (the lists are refreshed either way).
 */
export function useCreateLesson({ onCreated }: { /** The lesson is there, also when the form has been left meanwhile. */ onCreated: () => void }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const stillHere = useStillHere();

  return useMutation({
    mutationFn: (input: CreateLessonInput) => api.planner.createLesson(input),
    onSuccess: (created, input) => {
      onCreated();
      if (input.startsAt) noteNewLesson(queryClient, created.lessonId, { title: input.title, startsAt: input.startsAt, durationMinutes: input.durationMinutes ?? META_LIMITS.lessonDurationMinutes.default });
      // The new lesson also appears on the student card ("Lessons" tab, "already used in a lesson" marks).
      invalidateAroundLesson(queryClient);
      void queryClient.invalidateQueries({ queryKey: qk('planner', 'getLessonNewForm') });
      if (stillHere()) navigation.replace({ screen: 'planner.lessonBoard', lessonId: created.lessonId });
    },
    onError: (error) => {
      // Only the answer may have been lost. The schedule is read again, and `BusyNotice` over the button names the lesson that is there
      // after all before a second one is made.
      if (isNetworkError(error)) invalidateAroundLesson(queryClient);
    },
  });
}
