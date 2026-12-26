import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { errorText, qk, useApi } from '@/api';
import type { HomeworkMarkSeen, HomeworkNumberStatus, TeacherHomeworkAssignment, TeacherStudentHomeworks } from '@/api/types';
import { useRetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';

import { invalidateStudentData } from './invalidate';
import {
  applyStatuses,
  claimWrites,
  doubtKey,
  latestDoneCheck,
  markSeenOf,
  NOTHING_MARKED,
  patchHomeworkStatuses,
  releaseWrites,
  type MarkedHere,
  type StatusChangeEntry,
  type WriteOwners,
} from './review-logic';
import { useCheckedNumbers } from './use-checked-numbers';
import { useOpenDoubts } from './use-open-doubts';

type Statuses = Record<string, HomeworkNumberStatus | null>;
/** `answers` — the doubts of the AI this mark closes (`doubtKey`): the number may be in several homeworks. */
type MarkEntry = StatusChangeEntry & { seen: HomeworkMarkSeen; answers: readonly string[] };

const NO_ASSIGNMENTS: readonly TeacherHomeworkAssignment[] = [];

function without<T>(record: Record<string, T>, ids: readonly string[]): Record<string, T> {
  const next = { ...record };
  for (const id of ids) delete next[id];
  return next;
}

/**
 * Data and status writes of the homework review (docs/spec/04-teacher-students.md S4, §3.6, §4.3): the
 * homework list and optimistic traffic-light marks with rollback. A mark is highlighted at once; when the
 * request fails it is taken back and the reason is shown next to the number. The site has no "accept AI
 * verdicts" any more: a check sets the colours itself (CORRECT → green, INCORRECT → red).
 *
 * A mark says what the teacher had before him: the homework of the card and the time of its newest photo (99 §5.2, §7.4). A
 * photo sent while the card was open is newer than that, so his mark does not close it.
 *
 * A mark also answers the AI's doubt about the number (`useOpenDoubts`) — at once on the screen; refused, the number waits again.
 */
export function useReview(studentId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const t = dict.students.review;
  const focused = useScreenFocused();

  const key = qk('teacherStudents', 'getStudentHomeworks', studentId);
  // A check that starts, fails or ends with "under review" verdicts emits no realtime event (04 §5.1),
  // so the list is re-read every time the screen is opened or comes back into focus.
  const homeworks = useQuery({ queryKey: key, queryFn: () => api.teacherStudents.getStudentHomeworks(studentId), refetchOnMount: 'always' });
  const refetch = homeworks.refetch;
  const wasFocused = useRef(focused);
  useEffect(() => {
    const returned = focused && !wasFocused.current;
    wasFocused.current = focused;
    if (returned) void refetch();
  }, [focused, refetch]);

  // Colours of the writes that are in flight; a settled write lives in the query cache instead.
  const [overrides, setOverrides] = useState<Statuses>({});
  const [savingIds, setSavingIds] = useState<readonly string[]>([]);
  const [numberErrors, setNumberErrors] = useState<Record<string, string>>({});
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set());
  // The homeworks the teacher himself has marked a number of while the page is open.
  const [touchedIds, setTouchedIds] = useState<readonly string[]>([]);
  // … and those numbers, from the press on.
  const [markedHere, setMarkedHere] = useState<MarkedHere>(NOTHING_MARKED);
  // Status marks: 240 / 60 s.
  const wait = useRetryWait();
  const noteWait = wait.note;

  // The write each number's override and lock belong to (see `releaseWrites`).
  const owners = useRef<WriteOwners>(new Map());
  const nextToken = useRef(0);

  /** A write starts: its colours are shown and its numbers locked. Returns the write's token for `finish`. */
  const begin = useCallback((entries: readonly StatusChangeEntry[]) => {
    const ids = entries.map((entry) => entry.homeworkNumberId);
    nextToken.current += 1;
    const token = nextToken.current;
    claimWrites(owners.current, ids, token);
    setOverrides((current) => {
      const next = { ...current };
      for (const entry of entries) next[entry.homeworkNumberId] = entry.status;
      return next;
    });
    setSavingIds((current) => [...current.filter((id) => !ids.includes(id)), ...ids]);
    setNumberErrors((current) => without(current, ids));
    return token;
  }, []);

  /**
   * A write has settled: its numbers go back to the cache colours and are unlocked — only those a newer
   * tap on the same number has not taken over meanwhile.
   */
  const finish = useCallback(
    (ids: readonly string[], token: number | undefined) => {
      const released = token === undefined ? [] : releaseWrites(owners.current, ids, token);
      if (released.length > 0) {
        setOverrides((current) => without(current, released));
        setSavingIds((current) => current.filter((id) => !released.includes(id)));
      }
      invalidateStudentData(queryClient);
    },
    [queryClient],
  );

  const patchCache = useCallback(
    (changes: readonly StatusChangeEntry[]) => {
      queryClient.setQueryData<TeacherStudentHomeworks>(qk('teacherStudents', 'getStudentHomeworks', studentId), (current) =>
        current ? patchHomeworkStatuses(current, changes) : current,
      );
    },
    [queryClient, studentId],
  );

  // ───────────────────────────── one number ─────────────────────────────

  const mark = useMutation({
    mutationFn: (entry: MarkEntry) => api.teacherStudents.setNumberStatus(studentId, entry.homeworkNumberId, entry.status, entry.seen),
    onMutate: (entry) => {
      setAnswered((current) => new Set([...current, ...entry.answers]));
      setMarkedHere((current) => (current.has(entry.homeworkNumberId) ? current : new Set([...current, entry.homeworkNumberId])));
      return begin([entry]);
    },
    onSuccess: (result, entry) => {
      const { assignmentId } = entry.seen;
      setTouchedIds((current) => (current.includes(assignmentId) ? current : [...current, assignmentId]));
      patchCache([{ homeworkNumberId: entry.homeworkNumberId, status: result.status }]);
    },
    onError: (error, entry) => {
      // invalidData, studentOrNumberNotFound, unauthorized, rateLimited, serviceUnavailable, no connection:
      // the optimistic colour is taken back (dropping the override) and the message stays by the number.
      setNumberErrors((current) => ({ ...current, [entry.homeworkNumberId]: errorText(error, t.errors.saveStatus) }));
      setAnswered((current) => new Set([...current].filter((key) => !entry.answers.includes(key))));
      noteWait(error);
    },
    onSettled: (_result, _error, entry, token) => finish([entry.homeworkNumberId], token),
  });

  const data = homeworks.data;
  /** The homework list with the in-flight colours applied, counters included. */
  const assignments = useMemo(() => data?.assignments.map((assignment) => applyStatuses(assignment, overrides)), [data, overrides]);

  const doubts = useOpenDoubts(studentId, data?.assignments ?? NO_ASSIGNMENTS, answered);
  const checked = useCheckedNumbers(data?.assignments ?? NO_ASSIGNMENTS);

  return {
    homeworks,
    data,
    assignments,
    /** By homework id: the marked numbers that wait for the teacher all the same. */
    doubts,
    /** By homework id: the numbers its last check could have found. */
    checked,
    touchedIds,
    markedHere,
    savingIds,
    numberErrors,
    /** Status writes are cooling down after a refusal that named a wait. */
    wait,
    /** `assignment` — the homework as it is drawn at the press, not one of a list that came later. */
    setStatus: (assignment: TeacherHomeworkAssignment, homeworkNumberId: string, status: HomeworkNumberStatus | null) => {
      const answers = (data?.assignments ?? []).flatMap((entry) => {
        const check = latestDoneCheck(entry.checks);
        return check && entry.numbers.some((number) => number.homeworkNumberId === homeworkNumberId) ? [doubtKey({ checkId: check.id, homeworkNumberId })] : [];
      });
      mark.mutate({ homeworkNumberId, status, seen: markSeenOf(assignment), answers });
    },
  };
}
