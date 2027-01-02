// The teacher's note about a student and the student's speed on their way to the server: the second kind of the pending-writes queue
// (`pending-writes.ts`). No React: unit-tested in tests/shell-pending-writes.test.ts.
import type { QueryClient } from '@tanstack/react-query';

import { ApiError, qk } from '@/api';
import type { ApiClient } from '@/api/client';
import type { AiProfileResponse, StudentOverviewResponse } from '@/api/types';
import { mergeQueryData } from '@/services/query/merge-query-data';

/** Kind of the write; `id` is the student. */
export const STUDENT_PROFILE_WRITE = 'teacherStudents.setStudentAiProfile';

/** Only what the teacher has changed. The request overwrites both fields, and the students are everybody's. */
export type StudentProfilePayload = { speed?: number | null; aiNote?: string | null };

/** An untouched field is sent as it was at most this long ago; an older page is read again first. */
const FRESH_MS = 60_000;

/** The only shape of a stored payload; an entry of another one is dropped when read. */
export function isStudentProfilePayload(payload: unknown): payload is StudentProfilePayload {
  if (typeof payload !== 'object' || payload === null) return false;
  const { speed, aiNote } = payload as Record<string, unknown>;
  const speedFits = speed === undefined || speed === null || typeof speed === 'number';
  const noteFits = aiNote === undefined || aiNote === null || typeof aiNote === 'string';
  return speedFits && noteFits && (speed !== undefined || aiNote !== undefined);
}

/**
 * Sends the change. A field the teacher has not touched is what the server has now, not what his page showed when the connection went
 * hours ago: a colleague may have changed it since.
 */
export async function sendStudentProfile(
  { id, payload }: { id: string; payload: StudentProfilePayload },
  { api, queryClient, isOver }: { api: ApiClient; queryClient: QueryClient; isOver: () => boolean },
): Promise<AiProfileResponse> {
  const queryKey = qk('teacherStudents', 'getStudentOverview', id);
  // He has signed out meanwhile — the read was cancelled by it, or has just come —: it is his note, and goes when he is back (`isPendingWriteHeld`), not in
  // the name of the next teacher.
  const stillHis = () => {
    if (isOver()) throw new ApiError({ code: 'sessionExpired', status: 401, message: '' });
  };
  const known =
    payload.speed !== undefined && payload.aiNote !== undefined
      ? null
      : await queryClient.fetchQuery({ queryKey, queryFn: () => api.teacherStudents.getStudentOverview(id), staleTime: FRESH_MS, retry: false }).catch((error: unknown) => {
          stillHis();
          throw error;
        });
  stillHis();
  const saved = await api.teacherStudents.setStudentAiProfile(id, {
    speed: payload.speed !== undefined ? payload.speed : (known?.speed ?? null),
    aiNote: payload.aiNote !== undefined ? payload.aiNote : (known?.aiNote ?? null),
  });
  // At once, and then read again: a write into the cache makes an entry look fresh.
  for (const [key] of queryClient.getQueriesData({ queryKey })) {
    mergeQueryData<StudentOverviewResponse>(queryClient, key, (overview) => ({ ...overview, speed: saved.speed, aiNote: saved.aiNote }));
  }
  void queryClient.invalidateQueries({ queryKey });
  return saved;
}
