// Pure rules of the "Lessons" segment of the student card (docs/spec/04-teacher-students.md S6, §3.11 –
// §3.13, §5.2; 95-sync-teacher-students §2.9). No React, no RN imports — unit-tested in tests/teacher-card.test.ts.
import type { LessonBankTopic, LessonBoardItem, LessonItemResult, LessonPlanStatus, TeacherStudentLesson } from '@/api/types';
import { LIMITS } from '@/api/types/limits';
import type { PickerTopic } from '@/components/lesson-number-picker/logic';

export type LessonItem = TeacherStudentLesson['items'][number];

// ───────────────────────────── past lessons ─────────────────────────────

/** `past` — over (twenty minutes after its end, or finished early): hidden under «Прошедшие занятия (N)». */
export type LessonGroup = 'current' | 'past';

export function lessonGroup(lesson: Pick<TeacherStudentLesson, 'status'>): LessonGroup {
  return lesson.status === 'FINISHED' ? 'past' : 'current';
}

export type LessonRow =
  | { kind: 'lesson'; key: string; lesson: TeacherStudentLesson }
  | { kind: 'pastToggle'; key: 'past'; count: number; open: boolean };

/**
 * The rows of the segment: what is planned, going or has no time, then the fold, then — once it is opened — what is over.
 * The groups are those each lesson was first seen in (`useStableGroups`): one that ends while the teacher looks at it
 * stays where it is.
 */
export function buildLessonRows(groups: ReadonlyMap<LessonGroup, readonly TeacherStudentLesson[]>, pastOpen: boolean): LessonRow[] {
  const row = (lesson: TeacherStudentLesson): LessonRow => ({ kind: 'lesson', key: lesson.id, lesson });
  const past = groups.get('past') ?? [];
  const rows = (groups.get('current') ?? []).map(row);
  if (past.length > 0) rows.push({ kind: 'pastToggle', key: 'past', count: past.length, open: pastOpen });
  return pastOpen ? [...rows, ...past.map(row)] : rows;
}

// ───────────────────────────── the set ─────────────────────────────

export type LessonParts = { main: LessonItem[]; extra: LessonItem[] };

/** Main part first, then the extra part; each keeps the server order. */
export function splitLessonParts(items: readonly LessonItem[]): LessonParts {
  return { main: items.filter((item) => !item.isExtra), extra: items.filter((item) => item.isExtra) };
}

export type LessonSetIds = { mainIds: string[]; extraIds: string[] };

/** The complete set as the two id lists `saveLessonItems` takes (main part, then extra part). */
export function lessonSetIds(items: readonly Pick<LessonItem, 'homeworkNumberId' | 'isExtra'>[]): LessonSetIds {
  return {
    mainIds: items.filter((item) => !item.isExtra).map((item) => item.homeworkNumberId),
    extraIds: items.filter((item) => item.isExtra).map((item) => item.homeworkNumberId),
  };
}

export function setWithoutNumber(ids: LessonSetIds, homeworkNumberId: string): LessonSetIds {
  return {
    mainIds: ids.mainIds.filter((id) => id !== homeworkNumberId),
    extraIds: ids.extraIds.filter((id) => id !== homeworkNumberId),
  };
}

/** Manually added numbers go to the end of the chosen part, in the order they were picked (one write). */
export function setWithNumbers(ids: LessonSetIds, homeworkNumberIds: readonly string[], toExtra: boolean): LessonSetIds {
  return toExtra
    ? { mainIds: ids.mainIds, extraIds: [...ids.extraIds, ...homeworkNumberIds] }
    : { mainIds: [...ids.mainIds, ...homeworkNumberIds], extraIds: ids.extraIds };
}

/**
 * The bank as the topics of the number grid (the site's `LessonManualAdd`, 93 §2.13.4): numbers already in
 * the set are not shown, a topic left without numbers is dropped. The bank has no student statuses (no badge
 * on a card) and no statements (read when a topic is chosen).
 */
export function bankPickerTopics(bank: readonly LessonBankTopic[], existingIds: readonly string[]): PickerTopic[] {
  const taken = new Set(existingIds);
  return bank
    .map((topic) => {
      const numbers = topic.numbers.filter((number) => !taken.has(number.id)).map((number) => ({ id: number.id, number: number.number }));
      return { id: topic.topicId, title: topic.topicTitle, totalNumbers: numbers.length, conditionsLoaded: false, numbers };
    })
    .filter((topic) => topic.numbers.length > 0);
}

/**
 * The result toggle of an item is hidden while the lesson has not started and the item has no result (93
 * §2.13.3; the server answers a result on a not-started lesson with `notStarted`).
 */
export function showsItemResult(lesson: Pick<TeacherStudentLesson, 'status'>, item: Pick<LessonItem, 'result'>): boolean {
  return !(lesson.status === 'PLANNED' && item.result === null);
}

// ───────────────────────────── cache patches ─────────────────────────────

type LessonsData = { lessons: TeacherStudentLesson[] };

function patchLesson(data: LessonsData, lessonId: string, update: (lesson: TeacherStudentLesson) => TeacherStudentLesson): LessonsData {
  return { ...data, lessons: data.lessons.map((lesson) => (lesson.id === lessonId ? update(lesson) : lesson)) };
}

/** Optimistic lesson result of one item, and the server's answer afterwards. */
export function patchItemResult(data: LessonsData, lessonId: string, itemId: string, result: LessonItemResult | null): LessonsData {
  return patchLesson(data, lessonId, (lesson) => ({
    ...lesson,
    items: lesson.items.map((item) => (item.id === itemId ? { ...item, result } : item)),
  }));
}

/** The set after a save: the response is the whole set of board items; the card keeps its six fields. */
export function patchLessonItems(data: LessonsData, lessonId: string, items: readonly LessonBoardItem[]): LessonsData {
  return patchLesson(data, lessonId, (lesson) => ({
    ...lesson,
    items: items.map((item) => ({
      id: item.id,
      homeworkNumberId: item.homeworkNumberId,
      number: item.number,
      topicTitle: item.topicTitle,
      isExtra: item.isExtra,
      result: item.result,
    })),
  }));
}

/** A regenerate was accepted: the plan is pending again; the previous set stays until the new one replaces it. */
export function markLessonPending(data: LessonsData, lessonId: string): LessonsData {
  return patchLesson(data, lessonId, (lesson) => ({ ...lesson, planPending: true, planError: null }));
}

// ───────────────────────────── AI plan state ─────────────────────────────

export type LessonPlanState = 'ready' | 'pending' | 'stale' | 'failed';

/**
 * State of this student's plan in a lesson. A plan that has been "running" for more than 15 minutes was
 * lost (the server does not expose the queue time). Like the site's lessons tab (04 §5.2), the anchor is
 * when THIS client first saw the lesson pending (`pendingSince`, epoch ms) — never `lesson.createdAt`, so a
 * plan still being built after an app restart or a retry made elsewhere shows the spinner — or the latest
 * "Retry" the app had accepted for this participant, whichever is later. Not seen yet → pending.
 *
 * Every term is DEVICE time: `now`, `pendingSince` and `requestedAt` (the accepted Retry converted with
 * `planRequestDeviceAnchor`). Comparing the server's `planRequestedAt` with the device clock would let a
 * device that runs behind the server keep the spinner for 15 minutes plus the skew, while the lesson
 * board — which corrects its clock by the server's — already says the plan was lost (09 §6.2 rule 6).
 */
export function lessonPlanState(
  lesson: Pick<TeacherStudentLesson, 'planPending' | 'planError'>,
  now: number,
  pendingSince: number | undefined,
  requestedAt?: number,
): LessonPlanState {
  if (lesson.planError !== null) return 'failed';
  if (!lesson.planPending) return 'ready';
  const seen = pendingSince ?? Number.NaN;
  const requested = requestedAt ?? Number.NaN;
  const anchor = Number.isNaN(requested) ? seen : Number.isNaN(seen) ? requested : Math.max(seen, requested);
  return !Number.isNaN(anchor) && now - anchor > LIMITS.stalePlanMs ? 'stale' : 'pending';
}

/** An accepted "Retry" (`raw` = the server's `planRequestedAt`) and the same moment on the device clock. */
export type PlanRequestAnchor = { raw: string; deviceMs: number };

/**
 * Converts the server's `planRequestedAt` into device time, once per accepted Retry (`previous` is kept
 * while `raw` is unchanged). With the server-clock offset the lesson board used (`serverOffsetMs`, server
 * minus device) the result is exactly the board's anchor, so the two screens turn "lost" together. Without
 * one (the board was never read, or its cache is gone) the moment the card first saw the Retry
 * (`observedAt`) is used: never before the real request, so the card can only be late, never early — the
 * same guarantee as `pendingSince`. A Retry made on the card itself is stamped with the device time at which
 * the response arrived (`{ raw, deviceMs: Date.now() }`) and never goes through here.
 */
export function planRequestDeviceAnchor(
  previous: PlanRequestAnchor | undefined,
  raw: string | null,
  serverOffsetMs: number | null,
  observedAt: number,
): PlanRequestAnchor | undefined {
  if (raw === null) return undefined;
  if (previous && previous.raw === raw) return previous;
  const server = Date.parse(raw);
  if (Number.isNaN(server)) return undefined;
  return { raw, deviceMs: serverOffsetMs === null ? observedAt : server - serverOffsetMs };
}

/**
 * Keeps the "first seen pending" map in step with the current pending set (the site's `pendingSinceRef`):
 * a newly pending lesson is stamped with `now`, a lesson that left the set is forgotten. Mutates `since`.
 */
export function syncPendingSince(since: Map<string, number>, pendingIds: readonly string[], now: number): void {
  const pending = new Set(pendingIds);
  for (const id of pending) if (!since.has(id)) since.set(id, now);
  for (const id of [...since.keys()]) if (!pending.has(id)) since.delete(id);
}

/** The status poll answered: has this student's plan been built (or failed) since the list was read? */
export function planSettled(status: Pick<LessonPlanStatus, 'participants'> | undefined, participantId: string): boolean {
  const participant = status?.participants.find((entry) => entry.participantId === participantId);
  return participant !== undefined && (participant.planGeneratedAt !== null || participant.planError !== null);
}
