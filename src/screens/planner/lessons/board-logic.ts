// Pure rules of the lesson board (docs/spec/05-teacher-lessons-plans.md §1.3, §4.8, §5.3; 95-sync-lessons §2.3, §2.4):
// parts of a set, the class rows and their one signal, the one action of the moment, set editing payloads and the
// schedule timers. No React, no RN imports — unit-tested in tests/planner-board.test.ts.
import type { AttendanceStatus, HomeworkNumberStatus, LessonBankTopic, LessonBoardItem, LessonBoardModel, LessonBoardParticipant } from '@/api/types';
import { acceptServerAttendance, type PendingAttendance } from '@/domain/attendance';
import { pickerTimeMissing, pickerValueInPast } from '@/domain/datetime-picker-value';
import { buildClassOverview, overviewSegment, type ClassOverview, type ClassOverviewParticipant, type ClassOverviewSignal } from '@/domain/lesson-class-overview';
import { computeSpentMinutes } from '@/domain/lesson-live';
import type { countLessonMarks } from '@/domain/lesson-live-panel';
import { applyPendingMarks, type PendingMarks } from '@/domain/lesson-pending-marks';
import { deriveLessonStatus, LESSON_OPEN_AFTER_MS, LESSON_OPEN_BEFORE_MS, lessonClosesAt, MAX_TIMER_DELAY_MS, type DerivedLessonStatus } from '@/domain/lesson-status';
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
  patch: Partial<Pick<LessonBoardItem, 'result' | 'studentStatus' | 'markedAt'>>,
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

/**
 * The board as the teacher must see it while the server has not confirmed his marks: a board read that left before a
 * mark was written does not switch it off (`applyPendingMarks`, 95-sync-lessons §2.4.8). Both times are the server's:
 * the read's own `serverNow` and the mark's `savedAt`. A mark such a read has already seen is forgotten.
 */
export function withPendingMarks(board: LessonBoardModel, pending: PendingMarks): LessonBoardModel {
  if (pending.size === 0) return board;
  // The port widens `result` to a string: what it puts there is a mark this app has sent.
  const participants = applyPendingMarks<LessonBoardItem, LessonBoardParticipant>(board.participants, pending, Date.parse(board.serverNow));
  return participants === board.participants ? board : { ...board, participants };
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

/**
 * A number the student has handed in and nobody has marked: its check is over — or has failed — and set no result. The
 * outlined tile of his sheet is the outlined segment of his row («ждёт отметки»): one rule.
 */
export function awaitsMark(item: Pick<LessonBoardItem, 'isExtra' | 'result' | 'submission'>): boolean {
  return overviewSegment(item) === 'awaiting';
}

/**
 * «Дальше: № 312» under the marks of a number: the next one of the student that waits for a mark, in the order of his tiles,
 * then from the beginning again — the numbers skipped on the way. Null — this was the last one.
 */
export function nextToMark<T extends Pick<LessonBoardItem, 'id' | 'isExtra' | 'result' | 'submission'>>(items: readonly T[], currentId: string): T | null {
  const order = [...items.filter((item) => !item.isExtra), ...items.filter((item) => item.isExtra)];
  const at = order.findIndex((item) => item.id === currentId);
  return [...order.slice(at + 1), ...order.slice(0, Math.max(at, 0))].find(awaitsMark) ?? null;
}

/**
 * The least height of the body of a student's sheet. The sheet stands on the bottom of the screen and is as high as what is
 * in it, so a shorter statement or a red line that has gone took the row of numbers down under the finger. `tallest` — the
 * most the body and the footer have had together since the sheet was opened, `footer` — what the footer has now (the line over
 * the marks comes and goes), `limit` — what both may have before the body scrolls: beyond it there would be empty space to scroll.
 */
export function steadyBodyHeight({ tallest, footer, limit }: { tallest: number; footer: number; limit: number }): number {
  return Math.max(0, Math.min(tallest, limit) - footer);
}

/** Why a number waits for the teacher, strongest reason first; `null` = it does not. */
export type ItemAttention = 'injection' | 'notChecked' | 'uncertain' | 'checkFailed';

/**
 * A submitted number the automatic check could not close: an instruction to the checker was found on the
 * photo, nobody checked it (the day's AI limit was over), the answer was not recognised, or the check failed.
 * Once the number has a result it is settled.
 */
export function itemAttention(item: Pick<LessonBoardItem, 'result' | 'submission'>): ItemAttention | null {
  const submission = item.submission;
  if (item.result !== null || !submission) return null;
  if (submission.status === 'FAILED') return 'checkFailed';
  if (submission.status !== 'DONE') return null;
  if (submission.injectionSuspected) return 'injection';
  if (submission.checkSkipped) return 'notChecked';
  return submission.verdict === 'UNCERTAIN' ? 'uncertain' : null;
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

// ───────────────────────────── the class: rows, order, the one signal (95-sync-lessons §2.4) ─────────────────────────────

type ClassLesson = Pick<LessonBoardModel, 'status' | 'startsAt' | 'durationMinutes' | 'idleWarnMinutes' | 'idleAlertMinutes'>;

/** A participant as the ported class overview reads him: when he appeared in the lesson is `createdAt`. */
function toClassParticipant(participant: LessonBoardParticipant): ClassOverviewParticipant {
  return {
    id: participant.id,
    studentName: participant.studentName,
    joinedAt: participant.joinedAt,
    addedAt: participant.createdAt,
    attendance: participant.attendance,
    items: participant.items,
  };
}

/** The class at `now` (server-corrected clock): rows in the order «к кому подойти», their scales, figures and signals. */
export function classOverviewOf(participants: readonly LessonBoardParticipant[], lesson: ClassLesson, now: number): ClassOverview {
  const startedAt = lesson.startsAt ? Date.parse(lesson.startsAt) : Number.NaN;
  const hasStart = Number.isFinite(startedAt);
  return buildClassOverview(participants.map(toClassParticipant), {
    live: lesson.status === 'ACTIVE',
    lessonStartedAt: hasStart ? startedAt : null,
    // After the end by schedule nobody is idle: the time to hand in is the student's own.
    lessonEndsAt: hasStart ? startedAt + Math.max(0, lesson.durationMinutes) * 60_000 : null,
    warnMinutes: lesson.idleWarnMinutes,
    alertMinutes: lesson.idleAlertMinutes,
    now,
  });
}

/** What a student's row says about him: the AI plan first, then the signal of the class overview; null = nothing. */
export type BoardSignal = { kind: 'planFailed' } | { kind: 'planPending' } | ClassOverviewSignal;

export function boardSignal(
  participant: LessonBoardParticipant,
  plan: { pending: boolean; stale: boolean; failed: boolean },
  lesson: ClassLesson,
  now: number,
): BoardSignal {
  if (plan.failed || plan.stale) return { kind: 'planFailed' };
  if (plan.pending) return { kind: 'planPending' };
  // Before the lesson there is nothing to report: the number of problems is on the right of the row.
  if (lesson.status === 'PLANNED') return null;
  return classOverviewOf([participant], lesson, now).rows[0]?.signal ?? null;
}

/** The signals drawn as the last line of a row: only what needs the teacher. Everything else is spoken. */
export function isDrawnSignal(signal: BoardSignal): boolean {
  switch (signal?.kind) {
    case 'planFailed':
    case 'idleAlert':
    case 'idleWarn':
    case 'awaiting':
    case 'noNumbers':
      return true;
    default:
      return false;
  }
}

/** The student the board should show first: a red signal, else any that asks for the teacher. */
export function needsTeacherNow(signal: BoardSignal): boolean {
  return signal !== null && (signal.kind === 'planFailed' || signal.kind === 'idleAlert' || signal.kind === 'awaiting');
}

/** How long the order of the rows stands still after a press on one of them (the site's `use-held-row.ts`). */
export const ROW_HOLD_MS = 3000;

/**
 * The order of the rows on the screen. The class is sorted by «к кому подойти» at every tick, but a row must not move
 * away from under a finger (owner 09.12.2026): while `held`, what is shown keeps its places — the gone ones leave, the
 * new ones are appended.
 */
export function heldRowOrder(shown: readonly string[], next: readonly string[], held: boolean): string[] {
  if (!held) return [...next];
  const kept = shown.filter((id) => next.includes(id));
  return [...kept, ...next.filter((id) => !kept.includes(id))];
}

/** Minutes spent on each submitted item, by item id; empty for a lesson without a start time. */
export function spentByItem(participant: Pick<LessonBoardParticipant, 'joinedAt' | 'items'>, startsAt: string | null): Record<string, number> {
  const startedAt = startsAt ? Date.parse(startsAt) : Number.NaN;
  if (!Number.isFinite(startedAt)) return {};
  const joinedAt = participant.joinedAt ? Date.parse(participant.joinedAt) : Number.NaN;
  const submitted = participant.items
    .flatMap((item) => (item.submission ? [{ itemId: item.id, at: Date.parse(item.submission.submittedAt) }] : []))
    .filter((entry) => Number.isFinite(entry.at))
    .sort((left, right) => left.at - right.at);
  const spent = computeSpentMinutes(
    submitted.map((entry) => entry.at),
    { lessonStartedAt: startedAt, joinedAt: Number.isFinite(joinedAt) ? joinedAt : null },
  );
  return Object.fromEntries(submitted.flatMap((entry, index) => (typeof spent[index] === 'number' ? [[entry.itemId, spent[index]]] : [])));
}

/** What the presence line of a student's sheet says (95-sync-lessons §7 item 4); null = nothing. */
export type PresenceLine = { kind: 'inClass'; at: string } | { kind: 'notOpened' } | { kind: 'joined'; at: string } | null;

/**
 * While the lesson runs: «в классе с 17:02» for who has entered; «ещё не в классе» only when nothing else says it — no
 * signal next to it («не в классе 23 мин») and no mark of the teacher on the attendance chip. After the end: «вход в
 * 17:02», or nothing. Before the lesson: nothing.
 */
export function presenceLine(
  participant: Pick<LessonBoardParticipant, 'joinedAt' | 'attendance'>,
  status: DerivedLessonStatus,
  hasSignal: boolean,
): PresenceLine {
  if (status === 'ACTIVE') {
    if (participant.joinedAt) return { kind: 'inClass', at: participant.joinedAt };
    return participant.attendance === 'UNKNOWN' && !hasSignal ? { kind: 'notOpened' } : null;
  }
  return status === 'FINISHED' && participant.joinedAt ? { kind: 'joined', at: participant.joinedAt } : null;
}

/** Whole minutes since `iso` (never negative); 0 = "just now". */
export function minutesAgo(iso: string, now: number): number {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return 0;
  return Math.max(0, Math.floor((now - at) / 60_000));
}

// ───────────────────────────── the action of the moment (95-sync-lessons §2.3.2) ─────────────────────────────

/** The one action a lesson has on the page: the handout before it, «Завершить» while it runs, the homework after it. */
export type LessonStateAction = 'handout' | 'finish' | 'homework';

/**
 * One action of the current state, never two. In the entry window (open for work, the start still ahead) there is none:
 * finishing then would be a cancellation — «не успел» and «не был» for everyone.
 */
export function lessonStateAction(
  lesson: Pick<LessonBoardModel, 'status' | 'startsAt' | 'durationMinutes' | 'finishedAt'>,
  now: number,
): LessonStateAction | null {
  if (lesson.status === 'FINISHED') return 'homework';
  if (lesson.status === 'PLANNED') return 'handout';
  if (isEntryWindow(lesson, now)) return null;
  const closesAt = lessonClosesAt(lesson);
  return closesAt === null || now < closesAt.getTime() ? 'finish' : null;
}

/** The students may enter already, the lesson has not started by schedule. */
export function isEntryWindow(lesson: Pick<LessonBoardModel, 'status' | 'startsAt'>, now: number): boolean {
  return lesson.status === 'ACTIVE' && lesson.startsAt !== null && now < Date.parse(lesson.startsAt);
}

/** A paragraph of the dialog «Завершить занятие сейчас?», in the site's order (95-sync-lessons §7 item 3). */
export type FinishLine =
  /** «По расписанию осталось 23 мин.» and, right after it, what finishing does. */
  | { kind: 'effect'; minutesLeft: number | null }
  | { kind: 'call' }
  | { kind: 'allMarked' }
  | { kind: 'unmarked'; count: number }
  | { kind: 'checking'; count: number }
  | { kind: 'unchecked'; count: number };

/**
 * What finishing will do to the numbers without a mark. A running check sets its own result; a solution nobody has
 * checked is not closed at all — it waits for the teacher.
 */
export function finishDialogLines(
  marks: ReturnType<typeof countLessonMarks>,
  { clockLeft, hasCall }: { clockLeft: number | null; hasCall: boolean },
): FinishLine[] {
  const unmarked = marks.total - marks.marked - marks.checking - marks.unchecked;
  const lines: FinishLine[] = [{ kind: 'effect', minutesLeft: clockLeft !== null && clockLeft > 0 ? clockLeft : null }];
  if (hasCall) lines.push({ kind: 'call' });
  if (marks.total > 0 && marks.marked === marks.total) lines.push({ kind: 'allMarked' });
  if (unmarked > 0) lines.push({ kind: 'unmarked', count: unmarked });
  if (marks.checking > 0) lines.push({ kind: 'checking', count: marks.checking });
  if (marks.unchecked > 0) lines.push({ kind: 'unchecked', count: marks.unchecked });
  return lines;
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

/** «Перенести»: a timed lesson that has not begun (93-sync-lessons §2.1; the server refuses it after the start, 96 §3). */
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
export type LeadersLineTexts = { you: string; noLeader: string; leadersOne: string; leadersMany: string };

export function leadersLine(leaders: readonly { id: string; name: string }[], viewerId: string, texts: LeadersLineTexts): string | null {
  if (leaders.length === 0) return texts.noLeader;
  // The viewer leads alone: he knows (98 O2).
  if (leaders.length === 1 && leaders[0]?.id === viewerId) return null;
  const names = leaders.map((leader) => (leader.id === viewerId ? texts.you : leader.name));
  return format(names.length > 1 ? texts.leadersMany : texts.leadersOne, { names: names.join(', ') });
}

/** «Занято 5 из 6», «Записано: 3» — the places of an open lesson in words; null while nobody has signed up without a limit. */
export function seatsLine(
  lesson: { isOpen: boolean; capacity: number | null; participants: readonly unknown[] },
  texts: { seats: string; seatsUnlimited: string },
): string | null {
  if (!lesson.isOpen) return null;
  const taken = lesson.participants.length;
  if (lesson.capacity !== null) return format(texts.seats, { taken, capacity: lesson.capacity });
  return taken > 0 ? format(texts.seatsUnlimited, { taken }) : null;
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

/** Whose set the AI changes: of an individual lesson, of an open one, or of a homework draft. */
export type AiPickTarget = 'solo' | 'open' | 'draft';

/**
 * The modes of the switch, the first is the default; none (no switch) while the set is empty — then the pick builds it. A
 * draft has no «Добавить к набору» — «добавь ещё две» is an edit — and may be picked anew as a whole: nobody has seen it.
 */
export function aiPickModes(hasItems: boolean, target: AiPickTarget): AiPickMode[] {
  if (!hasItems) return [];
  if (target === 'draft') return ['edit', 'replace'];
  return target === 'open' ? ['append', 'edit', 'replace'] : ['append', 'edit'];
}

/** «Сколько номеров добавить»: a whole number 1..10; anything else falls back to the default. */
export function normalizeAddCount(value: number): number {
  if (!Number.isFinite(value)) return AI_APPEND_DEFAULT;
  return Math.min(AI_APPEND_MAX, Math.max(1, Math.round(value)));
}

/**
 * Body of `regenerateParticipant` from the pick form, as the site builds it: an empty set is picked from the
 * note alone; «Изменить по просьбе» sends `edit: true` (the instruction is required); «Добавить к набору»
 * sends `addCount`; «Заменить набор» / «Подобрать заново» (an open lesson, a draft) sends the note alone. `null` — nothing
 * to send (an edit without an instruction).
 */
export function aiPickRequest(
  input: { mode: AiPickMode; note: string; addCount: number },
  hasItems: boolean,
  target: AiPickTarget,
): { teacherNote: string; addCount?: number } | { teacherNote: string; edit: true } | null {
  const teacherNote = input.note.trim();
  if (!hasItems) return { teacherNote };
  const modes = aiPickModes(hasItems, target);
  const mode = modes.includes(input.mode) ? input.mode : modes[0];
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
