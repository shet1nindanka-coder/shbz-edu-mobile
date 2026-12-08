import type { QueryClient } from '@tanstack/react-query';

import { qk } from '@/api';

/**
 * A student was added, removed or starred: every staff read that lists students is stale — the teacher's
 * lists, home and cards, the parent calls, the developer's accounts, lesson and draft participants. The
 * `students-changed` realtime event does the same 1.5 s later; this keeps the screen right when the stream
 * is down.
 */
export function invalidateStudents(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: qk('teacherStudents') });
  void queryClient.invalidateQueries({ queryKey: qk('calls') });
  void queryClient.invalidateQueries({ queryKey: qk('accounts') });
  void queryClient.invalidateQueries({ queryKey: qk('planner') });
}
