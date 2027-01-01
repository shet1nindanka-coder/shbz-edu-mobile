// Pure rules of the "Lessons" segment of the student card (docs/spec/04-teacher-students.md S6, §3.11 –
// §3.13, §5.2; 95-sync-teacher-students §2.9). No React, no RN imports — unit-tested in tests/teacher-card.test.ts.
import type { LessonBankTopic, LessonBoardItem, LessonItemResult, LessonPlanStatus, ScheduleLessonDto, TeacherStudentLesson } from '@/api/types';
import { LIMITS } from '@/api/types/limits';
import type { PickerTopic } from '@/components/lesson-number-picker/logic';
import { lessonRunning } from '@/components/lesson-row/logic';
import type { StudentNumberFacts } from '@/components/student-number-facts/use-student-number-facts';
import { FOLDED_LIST_STEP, nextFoldedShow } from '@/domain/folded-list';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { deriveScheduledLessonStatus } from '@/domain/lesson-status';
import { formatLessonWhen } from '@/domain/lesson-when';
import { capitalized } from '@/domain/text';
import type { DisplayZone } from '@/domain/time-zone';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';

import type { LessonOutcome } from './lesson-outcome';

export type LessonItem = TeacherStudentLesson['items'][number];

// ───────────────────────────── past lessons ─────────────────────────────

/** `past` — over (twenty minutes after its end, or finished early): hidden under «Прошедшие занятия (N)». */
export type LessonGroup = 'current' | 'past';

export function lessonGroup(lesson: Pick<TeacherStudentLesson, 'status'>): LessonGroup {
  return lesson.status === 'FINISHED' ? 'past' : 'current';
}

export type LessonRow =
  /** `folded`: it stands under «Прошедшие занятия», which already says that it is over. */
  | { kind: 'lesson'; key: string; lesson: TeacherStudentLesson; folded: boolean }
  /** His nearest lesson is with another teacher (`otherTeacherLessonAt`): it is not in the list. */
  | { kind: 'other'; key: 'other' }
  /** Under the open past lessons: those with other teachers are not among them. */
  | { kind: 'othersPast'; key: 'othersPast' }
  | { kind: 'pastToggle'; key: 'past'; count: number; open: boolean }
  /** «Показать ещё» under the open past lessons: the portion it asks for. */
  | { kind: 'pastMore'; key: 'pastMore'; next: number };

/**
 * The lessons in order of time, as in the «занятия» list: those without a time first, then the nearest. [MOBILE] The server
 * answers in the order they were created; a list whose rows are called by their days («Пн, 21 декабря», «Сб, 19 декабря»,
 * «Завтра») reads as shuffled in it. What is over goes back from the latest (`past`).
 */
export function lessonsByStart<T extends Pick<TeacherStudentLesson, 'startsAt'>>(lessons: readonly T[], past = false): T[] {
  const startOf = (lesson: T) => (lesson.startsAt ? Date.parse(lesson.startsAt) : Number.NEGATIVE_INFINITY);
  // Equal starts (two lessons without a time) keep the server's order.
  const compare = (left: T, right: T) => (startOf(left) === startOf(right) ? 0 : startOf(left) - startOf(right));
  return [...lessons].sort((left, right) => (past ? compare(right, left) : compare(left, right)));
}

/**
 * The lessons of a student beside the list of students: the one that is on, then those ahead in their order, those without a time last.
 * There a missing time is no news — it is a task of «Занятия» —, and first of all he is asked about the lesson he is at.
 */
export function lessonsForSummary<T extends Pick<TeacherStudentLesson, 'startsAt'>>(lessons: readonly T[], isOn: (lesson: T) => boolean): T[] {
  const rank = (lesson: T) => (isOn(lesson) ? 0 : lesson.startsAt ? 1 : 2);
  return lessonsByStart(lessons).sort((left, right) => rank(left) - rank(right));
}

/**
 * The rows of the segment: what is planned, going or has no time, then the line about another teacher's lesson (`other`), the
 * fold and — once it is opened — what is over. A line that came after the list was shown stands `last`: under the fold it moves nothing.
 * The groups are those each lesson was first seen in (`useStableGroups`): one that ends while the teacher looks at it
 * stays where it is. `othersPast` — he has had lessons with other teachers, and the open past ones end with a line that says so. Of the past ones
 * `shown` stand there, then the way to more.
 */
export function buildLessonRows(
  groups: ReadonlyMap<LessonGroup, readonly TeacherStudentLesson[]>,
  pastOpen: boolean,
  other: 'inPlace' | 'last' | null = null,
  othersPast = false,
  shown: number = FOLDED_LIST_STEP,
): LessonRow[] {
  const row = (folded: boolean) => (lesson: TeacherStudentLesson): LessonRow => ({ kind: 'lesson', key: lesson.id, lesson, folded });
  const past = lessonsByStart(groups.get('past') ?? [], true);
  const rows = lessonsByStart(groups.get('current') ?? []).map(row(false));
  // A list without lessons says it in its own empty state.
  const line: LessonRow[] = other && rows.length + past.length > 0 ? [{ kind: 'other', key: 'other' }] : [];
  if (other === 'inPlace') rows.push(...line);
  if (past.length > 0) rows.push({ kind: 'pastToggle', key: 'past', count: past.length, open: pastOpen });
  const next = pastOpen ? nextFoldedShow(shown, past.length) : null;
  if (pastOpen) rows.push(...past.slice(0, shown).map(row(true)));
  if (next !== null) rows.push({ kind: 'pastMore', key: 'pastMore', next });
  if (pastOpen && past.length > 0 && next === null && othersPast) rows.push({ kind: 'othersPast', key: 'othersPast' });
  return other === 'last' ? [...rows, ...line] : rows;
}

type OtherLesson = Pick<ScheduleLessonDto, 'startsAt' | 'isOpen' | 'hasTeacher'>;

/**
 * The student's nearest lesson when it is not among the shown ones: the list of students says «занятие сегодня в 17:40» of a
 * lesson with any teacher (99 R7), the card shows a teacher only his own, and one page seemed to deny the other. `null` — they
 * agree, it has begun, or an open lesson of that hour has nobody to lead it: then «с другим учителем» may be untrue.
 */
export function otherTeacherLessonAt(
  nextLessonAt: string | null,
  lessons: readonly Pick<TeacherStudentLesson, 'startsAt'>[],
  schedule: readonly OtherLesson[],
  now: number,
): string | null {
  if (nextLessonAt === null) return null;
  const at = Date.parse(nextLessonAt);
  const then = (lesson: { startsAt: string | null }) => lesson.startsAt !== null && Date.parse(lesson.startsAt) === at;
  if (!(at > now) || lessons.some(then)) return null;
  return schedule.some((lesson) => then(lesson) && lesson.isOpen && !lesson.hasTeacher) ? null : nextLessonAt;
}

type ScheduledLesson = OtherLesson & Pick<ScheduleLessonDto, 'canOpenBoard' | 'studentNames'>;

/**
 * The same of a row in the list of students, where only his name and the hour of his nearest lesson are known: that lesson is not the
 * teacher's own. Not said — the schedule is not read, or the lesson may be his: he leads an open one or one with this name at that very
 * minute —, and not of an open lesson nobody leads. «Занятие завтра в 16:00» of a colleague's lesson was taken for one's own (Ольга).
 */
export function isOtherTeachersLesson(
  { name, nextLessonAt }: { name: string; nextLessonAt: string | null },
  schedule: readonly ScheduledLesson[] | undefined,
  now: number,
): boolean {
  if (nextLessonAt === null || schedule === undefined) return false;
  const at = Date.parse(nextLessonAt);
  if (!(at > now)) return false;
  return !schedule.some(
    (lesson) => Date.parse(lesson.startsAt) === at && (lesson.canOpenBoard ? lesson.isOpen || lesson.studentNames.includes(name) : lesson.isOpen && !lesson.hasTeacher),
  );
}

// ───────────────────────────── how a lesson is named ─────────────────────────────

export type LessonCardTexts = {
  title: string;
  /**
   * One fact, the first that applies: «Идёт» · «Завершено» (not under the fold) · the time · «время не назначено» · «60 мин». The
   * last three of a lesson with several students also say how many: «60 мин · 5 учеников». Under the fold it is how the lesson ended:
   * «не был», «засчитано 5 из 7», after the time of one with a title of its own.
   */
  caption: string;
  /** `live` — the lesson runs. */
  tone: 'live' | 'muted';
  /** The one fact of the caption that is red: «время не назначено», as in the «занятия» list, «посещаемость не отмечена». The date is not. */
  alert: string | null;
  /** For a screen reader, after the full title: when, how long, the state. */
  spoken: string;
};

/**
 * One lesson of the student (98 §3.5). All of them are his, and «Математика» at each would tell nothing: a lesson without a
 * title of its own is named by its day and time («Пт, 18 декабря, 18:30»), one the teacher has named says when it is
 * under its name. «Идёт» and «Завершено» go by the timetable, as in the schedule: the server opens a lesson to the student five
 * minutes before its start and takes solutions twenty minutes after its end (`status`), and at 16:36 the card of 16:40 said «Идёт».
 * `students` — how many the lesson has, once the schedule is read: a class and an hour with him alone looked the same. `outcome` — how
 * one that is over has ended for him, once it is known (`lessonOutcome`): under the fold six rows of «60 мин» told nothing (Анна).
 */
export function lessonCardTexts(
  lesson: Pick<TeacherStudentLesson, 'autoTitle' | 'nameNearTime' | 'startsAt' | 'status' | 'durationMinutes'>,
  folded: boolean,
  now: number,
  locale: Locale,
  dict: Dictionary,
  zone: DisplayZone,
  students: number | null = null,
  outcome: LessonOutcome | null = null,
): LessonCardTexts {
  const t = dict.students.lessons;
  const { days, noTimeShort } = dict.planner.common;
  const when = lesson.startsAt ? formatLessonWhen(lesson.startsAt, now, locale, days, zone) : null;
  const minutes = format(t.minutes, { n: lesson.durationMinutes });
  const byTime = lesson.autoTitle && when !== null;
  const untimed = when === null && lesson.status === 'PLANNED';
  const running = lessonRunning(lesson, now);
  const over = lesson.status === 'FINISHED' || (!running && lesson.status === 'ACTIVE' && deriveScheduledLessonStatus(lesson, now) === 'FINISHED');
  const state = running ? t.status.ACTIVE : over ? t.status.FINISHED : null;
  const many = state === null && students !== null && students > 1 ? plural(locale, students, dict.planner.common.studentForms) : null;
  const facts = (...parts: (string | null)[]) => parts.filter(Boolean).join(' · ');
  const ended = over && folded ? outcome : null;
  const caption = state !== null && !(over && folded) ? state : ended ? facts(byTime ? null : (when ?? noTimeShort), ended.text) : facts(byTime ? minutes : (when ?? noTimeShort), many);
  return {
    title: byTime ? capitalized(when) : lesson.nameNearTime,
    caption,
    tone: running ? 'live' : 'muted',
    alert: ended?.toMark ? ended.text : untimed ? noTimeShort : null,
    spoken: facts(when ?? noTimeShort, minutes, many, state, ended?.text ?? null),
  };
}

// ───────────────────────────── the set ─────────────────────────────

/** The set as one list: the main part first, then the extra numbers; each part keeps the server order. */
export function lessonSetInOrder(items: readonly LessonItem[]): LessonItem[] {
  return [...items.filter((item) => !item.isExtra), ...items.filter((item) => item.isExtra)];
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
 * the set are not shown, a topic left without numbers is dropped; the statements are read when a topic is chosen. The bank knows no
 * student, `facts` do (`useStudentNumberFacts`): his mark, a lesson or a homework that has the number already. One he has solved can be
 * repeated on a lesson, and is folded after the others.
 */
export function bankPickerTopics(
  bank: readonly LessonBankTopic[],
  existingIds: readonly string[],
  facts?: Pick<StudentNumberFacts, 'statusOf' | 'inHomeworkUntil' | 'noteOf'>,
): PickerTopic[] {
  const taken = new Set(existingIds);
  return bank
    .map((topic) => {
      const numbers = topic.numbers
        .filter((number) => !taken.has(number.id))
        .map((number) => {
          if (!facts) return { id: number.id, number: number.number };
          const status = facts.statusOf(number.id);
          const counted = isCountedAsSolved(status);
          return {
            id: number.id,
            number: number.number,
            status,
            counted,
            // Done there already: until when it was given is no news.
            inHomeworkUntil: counted ? null : facts.inHomeworkUntil(number.id),
            note: counted ? null : facts.noteOf(number.id),
          };
        });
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
