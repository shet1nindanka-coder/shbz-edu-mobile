// Pure rules of the lesson board (docs/spec/05-teacher-lessons-plans.md §1.3, §4.8, §5.3): parts of a set,
// live monitoring numbers, set editing payloads and the schedule timers. No React, no RN imports —
// unit-tested in tests/planner-board.test.ts.
import type { AttendanceStatus, HomeworkNumberStatus, LessonBankTopic, LessonBoardItem, LessonBoardModel, LessonBoardParticipant, LessonItemResult } from '@/api/types';
import { acceptServerAttendance, type PendingAttendance } from '@/domain/attendance';
import { pickerTimeMissing, pickerValueInPast } from '@/domain/datetime-picker-value';
import { computeIdleLevel, computeSpentMinutes, type IdleLevel } from '@/domain/lesson-live';
import { deriveLessonStatus, LESSON_OPEN_AFTER_MS, LESSON_OPEN_BEFORE_MS, MAX_TIMER_DELAY_MS, type DerivedLessonStatus } from '@/domain/lesson-status';
import { DEVICE_ZONE, parseLocalDateTimeInput, type DisplayZone } from '@/domain/time-zone';
import { whiteboardPhase } from '@/domain/whiteboard';
import { format } from '@/lib/i18n/format';
import type { PickerTopic } from '@/components/lesson-number-picker/logic';

// ───────────────────────────── set ─────────────────────────────

export type SetParts = { main: LessonBoardItem[]; extra: LessonBoardItem[] };

/** Main part first, then the extra part; each keeps the server order. */
export function splitParts(items: readonly LessonBoardItem[]): SetParts {
  return { main: items.filter((item) => !item.isExtra), extra: items.filter((item) => item.isExtra) };
}

export type SetIds = { mainIds: string[]; extraIds: string[] };

/** The complete set as the two id lists `saveLessonItems` takes. */
export function setIdsOf(items: readonly Pick<LessonBoardItem, 'homeworkNumberId' | 'isExtra'>[]): SetIds {
  return {
    mainIds: items.filter((item) => !item.isExtra).map((item) => item.homeworkNumberId),
    extraIds: items.filter((item) => item.isExtra).map((item) => item.homeworkNumberId),
  };
}

export function withoutNumber(ids: SetIds, homeworkNumberId: string): SetIds {
  return {
    mainIds: ids.mainIds.filter((id) => id !== homeworkNumberId),
    extraIds: ids.extraIds.filter((id) => id !== homeworkNumberId),
  };
}

/** A manually added number goes to the end of the chosen part. */
export function withNumber(ids: SetIds, homeworkNumberId: string, toExtra: boolean): SetIds {
  return toExtra
    ? { mainIds: ids.mainIds, extraIds: [...ids.extraIds, homeworkNumberId] }
    : { mainIds: [...ids.mainIds, homeworkNumberId], extraIds: ids.extraIds };
}

/** Numbers of a bank topic that are not in the participant's set yet (manual add offers only these). */
export function availableNumbers(
  topic: LessonBankTopic | undefined,
  existingIds: readonly string[],
): { id: string; number: string }[] {
  if (!topic) return [];
  const taken = new Set(existingIds);
  return topic.numbers.filter((number) => !taken.has(number.id));
}

/**
 * The topics of «+ Добавить номер» (93-sync-lessons §2.7.7): the bank minus the participant's numbers, no
 * status badges (the bank knows none), no «был на занятии» marks, the «уже в ДЗ до …» footnote from the
 * participant's active homework; a topic with nothing left to add is dropped. Statements are read per topic.
 */
export function addPickerTopics(
  bank: readonly LessonBankTopic[],
  existingIds: readonly string[],
  inHomeworkUntil: Readonly<Record<string, string>>,
): PickerTopic[] {
  const taken = new Set(existingIds);
  return bank.flatMap((topic) => {
    const numbers = topic.numbers
      .filter((number) => !taken.has(number.id))
      .map((number) => ({ id: number.id, number: number.number, lessonMark: null, inHomeworkUntil: inHomeworkUntil[number.id] ?? null }));
    if (numbers.length === 0) return [];
    return [{ id: topic.topicId, title: topic.topicTitle, totalNumbers: numbers.length, conditionsLoaded: false, numbers }];
  });
}

/** Several manually added numbers go to the end of the chosen part, in the order they were picked, once. */
export function withNumbers(ids: SetIds, homeworkNumberIds: readonly string[], toExtra: boolean): SetIds {
  const taken = new Set([...ids.mainIds, ...ids.extraIds]);
  const added = homeworkNumberIds.filter((id, index) => !taken.has(id) && homeworkNumberIds.indexOf(id) === index);
  return toExtra ? { mainIds: ids.mainIds, extraIds: [...ids.extraIds, ...added] } : { mainIds: [...ids.mainIds, ...added], extraIds: ids.extraIds };
}

/** Replaces one participant's set in a cached board (the response of a set save). */
export function replaceParticipantItems(board: LessonBoardModel, participantId: string, items: LessonBoardItem[]): LessonBoardModel {
  return {
    ...board,
    participants: board.participants.map((participant) => (participant.id === participantId ? { ...participant, items } : participant)),
  };
}

/** Patches one item of a cached board (optimistic result, then the server's answer). */
export function patchBoardItem(
  board: LessonBoardModel,
  participantId: string,
  itemId: string,
  patch: Partial<Pick<LessonBoardItem, 'result' | 'studentStatus'>>,
): LessonBoardModel {
  return {
    ...board,
    participants: board.participants.map((participant) =>
      participant.id === participantId
        ? { ...participant, items: participant.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)) }
        : participant,
    ),
  };
}

/** Result marks sent and not yet answered, by item id. */
export type PendingResults = Readonly<Record<string, { participantId: string; result: LessonItemResult | null }>>;

/**
 * The board as the teacher must see it while result marks are in flight: a board read that left the server
 * before a mark was written (a realtime refresh of the previous mark, a poll) does not switch the
 * optimistic traffic light off until that mark's own request has settled.
 */
export function applyPendingResults(board: LessonBoardModel, pending: PendingResults): LessonBoardModel {
  let next = board;
  for (const [itemId, mark] of Object.entries(pending)) {
    const participant = next.participants.find((row) => row.id === mark.participantId);
    const item = participant?.items.find((row) => row.id === itemId);
    if (!item || item.result === mark.result) continue;
    next = patchBoardItem(next, mark.participantId, itemId, { result: mark.result });
  }
  return next;
}

/** A regenerate was accepted: the participant is pending again; its set and summary stay until the new plan arrives. */
export function markParticipantPending(board: LessonBoardModel, participantId: string): LessonBoardModel {
  return {
    ...board,
    participants: board.participants.map((participant) =>
      participant.id === participantId ? { ...participant, planGeneratedAt: null, planError: null } : participant,
    ),
  };
}

// ───────────────────────────── the class list and the tiles ─────────────────────────────

/**
 * Colour of a number's tile on the board: the lesson result as a number status (solved → green, with
 * mistakes → yellow, not solved → red). «Не успел» and a number without a result carry no mark.
 */
export function boardTileStatus(item: Pick<LessonBoardItem, 'result'>): HomeworkNumberStatus | null {
  if (item.result === 'SOLVED') return 'GREEN';
  if (item.result === 'PARTIAL') return 'YELLOW';
  if (item.result === 'NOT_SOLVED') return 'RED';
  return null;
}

/** «2/7» of a row: the numbers the student has solved (also with mistakes) out of the whole set. */
export function solvedCount(items: readonly Pick<LessonBoardItem, 'result'>[]): number {
  return items.filter((item) => item.result === 'SOLVED' || item.result === 'PARTIAL').length;
}

/** Why a number waits for the teacher, strongest reason first; `null` = it does not. */
export type ItemAttention = 'injection' | 'uncertain' | 'checkFailed';

/**
 * A submitted number the automatic check could not close: an instruction to the checker was found on the
 * photo, the answer was not recognised, or the check failed. Once the number has a result it is settled.
 */
export function itemAttention(item: Pick<LessonBoardItem, 'result' | 'submission'>): ItemAttention | null {
  const submission = item.submission;
  if (item.result !== null || !submission) return null;
  if (submission.status === 'FAILED') return 'checkFailed';
  if (submission.status !== 'DONE') return null;
  if (submission.injectionSuspected) return 'injection';
  return submission.verdict === 'UNCERTAIN' ? 'uncertain' : null;
}

/** The latest submission of the number is waiting for its check or being checked. */
export function isItemChecking(item: Pick<LessonBoardItem, 'submission'>): boolean {
  return item.submission?.status === 'PENDING' || item.submission?.status === 'CHECKING';
}

/**
 * The number whose card the board shows for a student: the picked one while it is still in the set, else
 * the first that waits for the teacher, else the first submitted one without a result, else the first
 * without a result, else the first.
 */
export function pickBoardItemId(items: readonly Pick<LessonBoardItem, 'id' | 'result' | 'submission'>[], pickedId?: string | null): string | null {
  if (pickedId && items.some((item) => item.id === pickedId)) return pickedId;
  return (
    items.find((item) => itemAttention(item) !== null) ??
    items.find((item) => item.result === null && item.submission !== null) ??
    items.find((item) => item.result === null) ??
    items[0]
  )?.id ?? null;
}

/** The one caption of a student's row: what the student is at, the thing that needs the teacher first. */
export type ParticipantCaption =
  | { kind: 'planFailed' }
  | { kind: 'planPending' }
  | { kind: 'attention'; reason: ItemAttention; number: string }
  | { kind: 'notOpened'; alert: boolean }
  | { kind: 'idle'; minutes: number; alert: boolean }
  | { kind: 'checking' }
  | { kind: 'inClass'; joinedAt: string }
  | { kind: 'tasks'; count: number };

export function participantCaption(
  participant: Pick<LessonBoardParticipant, 'joinedAt' | 'items'>,
  plan: { pending: boolean; stale: boolean; failed: boolean },
  live: Pick<ParticipantLive, 'idle'>,
  lessonStatus: DerivedLessonStatus,
): ParticipantCaption {
  if (plan.failed || plan.stale) return { kind: 'planFailed' };
  if (plan.pending) return { kind: 'planPending' };
  const waiting = participant.items.find((item) => itemAttention(item) !== null);
  const reason = waiting ? itemAttention(waiting) : null;
  if (waiting && reason) return { kind: 'attention', reason, number: waiting.number };
  if (lessonStatus === 'ACTIVE') {
    const idle = live.idle && live.idle.level !== 'ok' ? live.idle : null;
    if (!participant.joinedAt) return { kind: 'notOpened', alert: idle?.level === 'alert' };
    if (idle?.level === 'alert') return { kind: 'idle', minutes: idle.idleMinutes, alert: true };
    if (participant.items.some(isItemChecking)) return { kind: 'checking' };
    if (idle) return { kind: 'idle', minutes: idle.idleMinutes, alert: false };
    return { kind: 'inClass', joinedAt: participant.joinedAt };
  }
  return { kind: 'tasks', count: participant.items.length };
}

// ───────────────────────────── live monitoring ─────────────────────────────

export type ParticipantLive = {
  /** Items that have a latest submission. */
  submittedCount: number;
  /** All items, main + extra. */
  totalCount: number;
  /** max(joinedAt, every latest submission's submittedAt); `null` = no activity at all. */
  lastActivityAt: number | null;
  /** Only while the lesson is ACTIVE and has a start time. */
  idle: { level: IdleLevel; idleMinutes: number } | null;
  /** Minutes spent on a submitted item, by item id (only when the lesson has a start time). */
  spentByItemId: Record<string, number>;
};

export function participantLive(
  participant: Pick<LessonBoardParticipant, 'joinedAt' | 'items'>,
  lesson: { status: DerivedLessonStatus; startsAt: string | null; idleWarnMinutes: number; idleAlertMinutes: number },
  now: number,
): ParticipantLive {
  const joinedAt = participant.joinedAt ? Date.parse(participant.joinedAt) : null;
  const submitted = participant.items
    .filter((item) => item.submission !== null)
    .map((item) => ({ itemId: item.id, at: Date.parse(item.submission?.submittedAt ?? '') }))
    .filter((entry) => Number.isFinite(entry.at))
    .sort((left, right) => left.at - right.at);

  let lastActivityAt: number | null = joinedAt !== null && Number.isFinite(joinedAt) ? joinedAt : null;
  for (const entry of submitted) {
    if (lastActivityAt === null || entry.at > lastActivityAt) lastActivityAt = entry.at;
  }

  const startedAt = lesson.startsAt ? Date.parse(lesson.startsAt) : Number.NaN;
  const hasStart = Number.isFinite(startedAt);

  const idle =
    lesson.status === 'ACTIVE' && hasStart
      ? computeIdleLevel(
          { lastActivityAt, lessonStartedAt: startedAt, warnMinutes: lesson.idleWarnMinutes, alertMinutes: lesson.idleAlertMinutes },
          now,
        )
      : null;

  const spentByItemId: Record<string, number> = {};
  if (hasStart) {
    const spent = computeSpentMinutes(
      submitted.map((entry) => entry.at),
      { lessonStartedAt: startedAt, joinedAt: joinedAt !== null && Number.isFinite(joinedAt) ? joinedAt : null },
    );
    submitted.forEach((entry, index) => {
      const minutes = spent[index];
      if (typeof minutes === 'number') spentByItemId[entry.itemId] = minutes;
    });
  }

  return {
    submittedCount: participant.items.filter((item) => item.submission !== null).length,
    totalCount: participant.items.length,
    lastActivityAt,
    idle,
    spentByItemId,
  };
}

/** Whole minutes since `iso` (never negative); 0 = "just now". */
export function minutesAgo(iso: string, now: number): number {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return 0;
  return Math.max(0, Math.floor((now - at) / 60_000));
}

// ───────────────────────────── schedule ─────────────────────────────

type ScheduledLesson = Pick<LessonBoardModel, 'status' | 'startsAt' | 'durationMinutes' | 'finishedAt'>;

/**
 * The status the schedule gives at `now` (server-corrected clock). A lesson without a start keeps the
 * status it arrived with; an early finish and a reschedule are learned only from a refetch (A4 §3.4 L5).
 */
export function scheduledStatus(lesson: ScheduledLesson, now: number): DerivedLessonStatus {
  if (!lesson.startsAt) return lesson.status;
  return deriveLessonStatus({ startsAt: lesson.startsAt, durationMinutes: lesson.durationMinutes, status: lesson.status, finishedAt: lesson.finishedAt }, now);
}

const STATUS_RANK: Record<DerivedLessonStatus, number> = { PLANNED: 0, ACTIVE: 1, FINISHED: 2 };

/**
 * True when the schedule has moved the lesson past the status the board arrived with (it has started, or
 * its time is over): the board is then re-read. Only forward moves count, so a clock that is a little
 * behind the server's never asks for a read that cannot change anything.
 */
export function hasScheduleMovedOn(lesson: ScheduledLesson, now: number): boolean {
  return STATUS_RANK[scheduledStatus(lesson, now)] > STATUS_RANK[lesson.status];
}

/**
 * Whole minutes until a running lesson ends by its schedule (never negative); `null` for a lesson that is
 * not running or has no start time.
 */
export function minutesLeft(lesson: Pick<LessonBoardModel, 'status' | 'startsAt' | 'durationMinutes'>, now: number): number | null {
  if (lesson.status !== 'ACTIVE' || !lesson.startsAt) return null;
  const start = Date.parse(lesson.startsAt);
  if (!Number.isFinite(start)) return null;
  const end = start + Math.max(0, lesson.durationMinutes) * 60_000;
  return Math.max(0, Math.ceil((end - now) / 60_000));
}

/** Grace after a schedule edge, so the server already reports the new status when the board is re-read. */
const SCHEDULE_EDGE_GRACE_MS = 1000;

/**
 * Milliseconds until the board should be re-read because the schedule changes what it offers: the lesson
 * opens (5 minutes before the start), **starts by schedule** (a co-leader can no longer step down, «Перенести»
 * goes, the results open; 93-sync-lessons §2.7.8) and closes (20 minutes after the end); `null` when no edge
 * is ahead (no time, finished) or it is further than a timer can wait.
 */
export function nextScheduleRefreshDelay(lesson: ScheduledLesson, now: number): number | null {
  if (!lesson.startsAt || lesson.status === 'FINISHED') return null;
  const scheduledStart = Date.parse(lesson.startsAt);
  if (!Number.isFinite(scheduledStart)) return null;
  const edges = [
    scheduledStart - LESSON_OPEN_BEFORE_MS,
    scheduledStart,
    scheduledStart + Math.max(0, lesson.durationMinutes) * 60_000 + LESSON_OPEN_AFTER_MS,
  ];
  const edge = edges.find((at) => now < at);
  if (edge === undefined) return null;
  const delay = edge - now + SCHEDULE_EDGE_GRACE_MS;
  return delay <= MAX_TIMER_DELAY_MS ? delay : null;
}

/** The "no time" banner: an unscheduled lesson that is not finished. */
export function needsSchedule(lesson: Pick<LessonBoardModel, 'startsAt' | 'status'>): boolean {
  return lesson.startsAt === null && lesson.status !== 'FINISHED';
}

/** «Перенести»: a timed lesson that has not begun (93-sync-lessons §2.1). */
export function canMove(lesson: Pick<LessonBoardModel, 'startsAt' | 'status'>): boolean {
  return Boolean(lesson.startsAt) && lesson.status === 'PLANNED';
}

/**
 * The new start of «Перенести» can be sent: picked with its time, not in the past (device clock) and not the
 * current start. `value` is the device wall clock of the picker.
 */
export function moveReady(value: string, currentStartsAt: string | null, now: Date = new Date(), zone: DisplayZone = DEVICE_ZONE): boolean {
  const trimmed = value.trim();
  if (!trimmed || pickerTimeMissing(trimmed) || pickerValueInPast(trimmed, now)) return false;
  const instant = parseLocalDateTimeInput(trimmed, zone);
  if (!instant) return false;
  return currentStartsAt === null || instant.getTime() !== Date.parse(currentStartsAt);
}

/** Results are not set before the lesson starts (owner 09.12.2026): the toggle is hidden then (93-sync-lessons §2.7.2). */
export function resultsHidden(lesson: Pick<LessonBoardModel, 'status'>): boolean {
  return lesson.status === 'PLANNED';
}

/** The result toggle of one number: shown once the lesson has started, or to clear a result set earlier. */
export function showsResultToggle(lesson: Pick<LessonBoardModel, 'status'>, item: Pick<LessonBoardItem, 'result'>): boolean {
  return !resultsHidden(lesson) || item.result !== null;
}

/** A finished lesson's empty set stays empty: no «+ Добавить номер», no AI pick (93-sync-lessons §2.7.4). */
export function canAddToParticipant(lesson: Pick<LessonBoardModel, 'status'>, participant: Pick<LessonBoardParticipant, 'items'>): boolean {
  return !(lesson.status === 'FINISHED' && participant.items.length === 0);
}

/** «Ведут: Анна Петрова, вы» — the leaders, primary first, the viewer as «вы» (owner 09.12.2026). */
export type LeadersLineTexts = { you: string; noLeader: string; leadersSelf: string; leadersOne: string; leadersMany: string };

export function leadersLine(leaders: readonly { id: string; name: string }[], viewerId: string, texts: LeadersLineTexts): string {
  if (leaders.length === 0) return texts.noLeader;
  if (leaders.length === 1 && leaders[0]?.id === viewerId) return texts.leadersSelf;
  const names = leaders.map((leader) => (leader.id === viewerId ? texts.you : leader.name));
  return format(names.length > 1 ? texts.leadersMany : texts.leadersOne, { names: names.join(', ') });
}

/** The «Доска» button: a timed lesson inside its whiteboard window (30 min before the start … 1 h after the end). */
export function showsWhiteboardButton(lesson: Pick<LessonBoardModel, 'startsAt' | 'durationMinutes'>, now: number): boolean {
  return Boolean(lesson.startsAt) && whiteboardPhase({ startsAt: lesson.startsAt, durationMinutes: lesson.durationMinutes }, now) === 'open';
}

export type { PendingAttendance };

/**
 * The attendance the chip shows: the server's, unless it differs from a fresh local click — a board read
 * that left before the click was saved must not switch it back for `ATTENDANCE_SYNC_GRACE_MS`.
 */
export function shownAttendance(server: AttendanceStatus, pending: PendingAttendance | undefined, now: number): AttendanceStatus {
  if (!pending) return server;
  return acceptServerAttendance(server, pending, now) ? server : (pending.value as AttendanceStatus);
}

// ───────────────────────────── AI pick, attendance, join requests, leaders ─────────────────────────────

/** What «Подобрать ИИ» / «Изменить с ИИ» does with the set (the site's `LessonBoardAiPickForm`). */
export type AiPickMode = 'append' | 'edit' | 'replace';

/** Default and cap of «Сколько номеров добавить» (the site's `DEFAULT_APPEND_PLAN_ITEMS` / `MAX_APPEND_PLAN_ITEMS`). */
export const AI_APPEND_DEFAULT = 3;
export const AI_APPEND_MAX = 10;

/**
 * Whether the student's card offers the AI pick: the planner is on, no plan is being built and the lesson
 * has not finished. An empty set is picked («Подобрать ИИ»); a set with numbers is appended to or edited on
 * request («Изменить с ИИ») — a regular lesson has no «Пересобрать» (owner's decision), only an open lesson
 * may replace the set.
 */
export function canAiPick(lesson: Pick<LessonBoardModel, 'aiAvailable' | 'status'>, planPending: boolean): boolean {
  return lesson.aiAvailable && !planPending && lesson.status !== 'FINISHED';
}

/** The modes of the switch; none (no switch) while the set is empty — then the pick builds it. */
export function aiPickModes(hasItems: boolean, isOpen: boolean): AiPickMode[] {
  if (!hasItems) return [];
  return isOpen ? ['append', 'edit', 'replace'] : ['append', 'edit'];
}

/** «Сколько номеров добавить»: a whole number 1..10; anything else falls back to the default. */
export function normalizeAddCount(value: number): number {
  if (!Number.isFinite(value)) return AI_APPEND_DEFAULT;
  return Math.min(AI_APPEND_MAX, Math.max(1, Math.round(value)));
}

/**
 * Body of `regenerateParticipant` from the pick form, as the site builds it: an empty set is picked from the
 * note alone; «Изменить по просьбе» sends `edit: true` (the instruction is required); «Добавить к набору»
 * sends `addCount`; «Заменить набор» (open lessons only) sends the note alone. `null` — nothing to send
 * (an edit without an instruction).
 */
export function aiPickRequest(
  input: { mode: AiPickMode; note: string; addCount: number },
  hasItems: boolean,
  isOpen: boolean,
): { teacherNote: string; addCount?: number } | { teacherNote: string; edit: true } | null {
  const teacherNote = input.note.trim();
  if (!hasItems) return { teacherNote };
  const mode = input.mode === 'replace' && !isOpen ? 'append' : input.mode;
  if (mode === 'edit') return teacherNote ? { teacherNote, edit: true } : null;
  if (mode === 'append') return { teacherNote, addCount: normalizeAddCount(input.addCount) };
  return { teacherNote };
}

/** The attendance chip appears once the lesson has begun (the site: `status !== "PLANNED"`). */
export function showsAttendance(lesson: Pick<LessonBoardModel, 'status'>): boolean {
  return lesson.status !== 'PLANNED';
}

/** One participant patched in the cached board (an optimistic attendance mark). */
export function patchParticipant(
  board: LessonBoardModel,
  participantId: string,
  patch: Partial<Pick<LessonBoardParticipant, 'attendance'>>,
): LessonBoardModel {
  return {
    ...board,
    participants: board.participants.map((participant) => (participant.id === participantId ? { ...participant, ...patch } : participant)),
  };
}

/** A decided request leaves the list at once; the board re-read brings the admitted student in. */
export function withoutJoinRequest(board: LessonBoardModel, requestId: string): LessonBoardModel {
  return { ...board, joinRequests: board.joinRequests.filter((request) => request.id !== requestId) };
}

/** Join requests are decided only while the lesson runs (the site shows the block on ACTIVE only). */
export function showsJoinRequests(lesson: Pick<LessonBoardModel, 'status' | 'joinRequests'>): boolean {
  return lesson.status === 'ACTIVE' && lesson.joinRequests.length > 0;
}

/** The developer's leaders list after adding a teacher: at the end, once (the first one is the primary). */
export function withLeader(ids: readonly string[], teacherId: string): string[] {
  return ids.includes(teacherId) ? [...ids] : [...ids, teacherId];
}

/** …and after removing one: the next in the list becomes the primary, as on the site. */
export function withoutLeader(ids: readonly string[], teacherId: string): string[] {
  return ids.filter((id) => id !== teacherId);
}
