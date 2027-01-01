// Pure rules of the lesson board (docs/spec/05-teacher-lessons-plans.md §1.3, §4.8, §5.3; 95-sync-lessons §2.3, §2.4):
// parts of a set, the class rows and their one signal, the one action of the moment, set editing payloads and the
// schedule timers. No React, no RN imports — unit-tested in tests/planner-board.test.ts.
import type { AttendanceStatus, HomeworkNumberStatus, JoinDecision, LessonBankTopic, LessonBoardItem, LessonBoardModel, LessonBoardParticipant, LessonJoinRequestRow } from '@/api/types';
import { acceptServerAttendance, type PendingAttendance } from '@/domain/attendance';
import { pickerTimeMissing, pickerValueInPast } from '@/domain/datetime-picker-value';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { buildClassOverview, overviewSegment, type ClassOverview, type ClassOverviewParticipant, type ClassOverviewRow, type ClassOverviewSignal } from '@/domain/lesson-class-overview';
import { computeSpentMinutes, openLessonWork } from '@/domain/lesson-live';
import { applyPendingMarks, type PendingMarks } from '@/domain/lesson-pending-marks';
import { deriveLessonStatus, LESSON_OPEN_AFTER_MS, LESSON_OPEN_BEFORE_MS, lessonClosesAt, lessonOpensAt, MAX_TIMER_DELAY_MS, type DerivedLessonStatus } from '@/domain/lesson-status';
import { DEVICE_ZONE, parseLocalDateTimeInput, zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import { whiteboardPhase, whiteboardWindow } from '@/domain/whiteboard';
import { format } from '@/lib/i18n/format';
import type { PickerTopic } from '@/components/lesson-number-picker/logic';

import { lessonPickerNumber, type LessonPickerFacts } from '../shared/lesson-picker-topics';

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
 * The topics of «+ Добавить номер» (93-sync-lessons §2.7.7): the bank minus the participant's numbers, the «уже в ДЗ до …» footnote
 * from the participant's active homework; a topic with nothing left to add is dropped. Statements are read per topic. `facts` — what
 * else is known of him (`useStudentNumberFacts`; not read — a card has no badge): his mark, a lesson that still holds the number, a
 * homework that is overdue (`lessonPickerNumber`).
 */
export function addPickerTopics(
  bank: readonly LessonBankTopic[],
  existingIds: readonly string[],
  inHomeworkUntil: Readonly<Record<string, string>>,
  facts?: LessonPickerFacts,
): PickerTopic[] {
  const taken = new Set(existingIds);
  return bank.flatMap((topic) => {
    const numbers = topic.numbers
      .filter((number) => !taken.has(number.id))
      .map(({ id, number }) => lessonPickerNumber({ id, number, inHomeworkUntil: inHomeworkUntil[id] ?? null }, facts));
    if (numbers.length === 0) return [];
    return [{ id: topic.topicId, title: topic.topicTitle, totalNumbers: numbers.length, conditionsLoaded: false, numbers }];
  });
}

/** Before the lesson: the student has this number solved already — at home, at an earlier lesson —, and it may be left out while there is time. */
export function isSolvedBefore(item: Pick<LessonBoardItem, 'result' | 'studentStatus'>, status: DerivedLessonStatus): boolean {
  return status === 'PLANNED' && item.result === null && isCountedAsSolved(item.studentStatus);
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
 * The least height of the body of a student's sheet: with it the sheet has one height, the greatest a sheet may have (`limit` —
 * what the body and the footer take before the body scrolls), whatever is in it. A sheet stands on the bottom of the screen: as
 * high as its content, it took the ✕, the numbers and the bin away from under the finger with every statement and every answer
 * of the AI. The footer grows upwards (a line over the marks comes and goes), so the body gives that room up.
 */
export function steadyBodyHeight({ footer, limit }: { footer: number; limit: number }): number {
  return Math.max(0, limit - footer);
}

/** Why a number waits for the teacher, strongest reason first; `null` = it does not. */
export type ItemAttention = 'injection' | 'notChecked' | 'uncertain' | 'checkFailed';

/**
 * A submitted number the automatic check could not close: an instruction to the checker was found on the
 * photo, nobody checked it (the AI may not look at his work, it is off, or the day's limit was over), the answer was not recognised, or the
 * check failed.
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

/** The student whose numbers are open, and those of them that have waited for the teacher at any moment since. */
export type OpenedForSolution = { who: string | null; ids: readonly string[] };

/** The same with what waits now (`waiting`); another student, or the same one opened again, begins anew. The same object when nothing is new. */
export function openedForSolution(opened: OpenedForSolution, who: string | null, waiting: readonly string[]): OpenedForSolution {
  if (opened.who !== who) return { who, ids: waiting };
  return waiting.every((id) => opened.ids.includes(id)) ? opened : { who, ids: [...new Set([...opened.ids, ...waiting])] };
}

// ───────────────────────────── solutions nobody has looked at ─────────────────────────────

/** Which solution of a number this device has shown to the teacher: the item's id → when that solution was handed in. */
export type SeenSolutions = Readonly<Record<string, string>>;

const NOTHING_SEEN: SeenSolutions = {};

/**
 * A number that has its result and a solution the teacher has not looked at. Two of them:
 *
 * — the lesson is over, and the last photo was judged by nobody: the check could not read it or failed. During the lesson such a hand-in
 *   after «не решил» takes the mark off and waits for him; the closing puts it back (a rule of the site), and the finished board had a plain
 *   red tile. One the closing leaves without a mark (`staysOpen`) is not this.
 * — he has seen a solution of this number, or marked it, the student has handed it in again, and the AI has judged that one by itself: red
 *   once more, «с ошибками» or right. Nothing waits for a mark, and the board looked as it did before: «Она пересдала, а у меня он как был
 *   красный». A first solution the AI has judged by itself is not raised, whatever it is.
 */
export function unseenSolution(item: Pick<LessonBoardItem, 'id' | 'result' | 'submission'>, status: DerivedLessonStatus, seen: SeenSolutions): boolean {
  const { result, submission } = item;
  if (status === 'PLANNED' || result === null || result === 'SKIPPED' || !submission) return false;
  // What the closing leaves open can only have been marked by a person.
  if (staysOpen(submission)) return false;
  const shown = seen[item.id];
  if (shown === submission.submittedAt) return false;
  if (submission.status === 'DONE' && (result !== 'NOT_SOLVED' || submission.verdict === 'INCORRECT')) return shown !== undefined;
  return result === 'NOT_SOLVED' && status === 'FINISHED' && (submission.status === 'FAILED' || (submission.status === 'DONE' && submission.verdict === 'UNCERTAIN'));
}

/** With what the teacher has just looked at; the same object when there is nothing new in it. */
export function withSeen(seen: SeenSolutions, looked: SeenSolutions): SeenSolutions {
  return Object.entries(looked).every(([itemId, submittedAt]) => seen[itemId] === submittedAt) ? seen : { ...seen, ...looked };
}

/**
 * The number the board itself shows for a student whose number nobody has picked: the first that waits for the teacher, else the
 * first submitted one without a result, else the first without a result, else the first. What the teacher has picked, and what
 * stands in its place once it is taken out, is `shownNumber` (`shared/number-pick`).
 */
export function boardChoice<T extends Pick<LessonBoardItem, 'result' | 'submission'>>(items: readonly T[]): T | null {
  return (
    items.find((item) => itemAttention(item) !== null) ??
    items.find((item) => item.result === null && item.submission !== null) ??
    items.find((item) => item.result === null) ??
    items[0] ??
    null
  );
}

/**
 * The number a press on a student's row opens him on: the one the row speaks of — a mark that was not saved, else one that waits for a
 * mark, else a solution nobody has looked at; of several that wait the one he was left on stays. Nothing waits — he is where he was left: the board
 * chose anew with every press, and the teacher looked for the number he had just closed. Null — he has not been opened in this visit, and
 * the board chooses (`boardChoice`).
 */
export function numberOnPress<T extends Pick<LessonBoardItem, 'homeworkNumberId' | 'isExtra' | 'result' | 'submission'>>(
  items: readonly T[],
  { left, isLost, isUnseen }: { left: string | null; isLost: (item: T) => boolean; isUnseen: (item: T) => boolean },
): T | null {
  const stays = items.find((item) => item.homeworkNumberId === left) ?? null;
  const lost = items.find(isLost);
  if (lost) return lost;
  return stays !== null && awaitsMark(stays) ? stays : (items.find(awaitsMark) ?? items.find(isUnseen) ?? stays);
}

/**
 * What a set is asked for at first when it is empty: the topic of the class — of most main numbers of the other participants, of
 * two equal ones the first met. An empty wish goes to the AI as it is, and at a lesson on logarithms it picked linear equations.
 * Null — nobody has numbers yet.
 */
export function classTopic(participants: readonly Pick<LessonBoardParticipant, 'id' | 'items'>[], exceptId: string): string | null {
  const counts = new Map<string, number>();
  for (const participant of participants) {
    if (participant.id === exceptId) continue;
    for (const item of participant.items) {
      const title = item.topicTitle.trim();
      if (!item.isExtra && title) counts.set(title, (counts.get(title) ?? 0) + 1);
    }
  }
  let best: string | null = null;
  for (const [title, count] of counts) if (best === null || count > (counts.get(best) ?? 0)) best = title;
  return best;
}

// ───────────────────────────── the class: rows, order, the one signal (95-sync-lessons §2.4) ─────────────────────────────

type ClassLesson = Pick<LessonBoardModel, 'status' | 'startsAt' | 'durationMinutes' | 'idleWarnMinutes' | 'idleAlertMinutes'>;

/**
 * A participant as the ported class overview reads him: when he appeared in the lesson is `createdAt`. Of who has not come in the numbers
 * go without the time they were given: his absence is counted from the start of the lesson, or from when he was let in.
 */
// SPEC-GAP: on the site (`workGivenAt`) numbers just given to somebody who is not here set «не в классе 12 мин» back to nothing, and the
// teacher took him for a student at work. «N мин без сдач» of who is here goes on as there: he had nothing to hand in before.
function toClassParticipant(participant: LessonBoardParticipant): ClassOverviewParticipant {
  return {
    id: participant.id,
    studentName: participant.studentName,
    joinedAt: participant.joinedAt,
    addedAt: participant.createdAt,
    attendance: participant.attendance,
    items: participant.joinedAt === null ? participant.items.map(({ createdAt: _given, ...item }) => item) : participant.items,
  };
}

/** A student of the class as his row shows him. */
export type ClassRow = ClassOverviewRow & {
  /** The mark on the attendance chip: «входа не было» of a finished lesson gives way to it. */
  attendance: AttendanceStatus;
  /** All that is left for him to hand in are numbers marked «не решил»: his silence is «без пересдачи», nothing was never handed in. */
  redoOnly: boolean;
};

export type ClassRows = Omit<ClassOverview, 'rows'> & { rows: ClassRow[] };

/**
 * The class at `now` (server-corrected clock): the scales, figures and signals of the port, and ONE order for the whole lesson, before,
 * during and after it — the server's, by name. The port sorts by «к кому подойти»: two teachers opened somebody else, because the rows had
 * changed places since they last looked, and a pause after a press did not cure it. The site sorts its overview alone; the cards under it
 * stay where they are, and these rows are the cards.
 */
export function classOverviewOf(participants: readonly LessonBoardParticipant[], lesson: ClassLesson, now: number): ClassRows {
  const startedAt = lesson.startsAt ? Date.parse(lesson.startsAt) : Number.NaN;
  const hasStart = Number.isFinite(startedAt);
  const { rows, ...totals } = buildClassOverview(participants.map(toClassParticipant), {
    live: lesson.status === 'ACTIVE',
    lessonStartedAt: hasStart ? startedAt : null,
    // After the end by schedule nobody is idle: the time to hand in is the student's own.
    lessonEndsAt: hasStart ? startedAt + Math.max(0, lesson.durationMinutes) * 60_000 : null,
    warnMinutes: lesson.idleWarnMinutes,
    alertMinutes: lesson.idleAlertMinutes,
    now,
  });
  const byId = new Map(rows.map((row) => [row.id, row] as const));
  return {
    ...totals,
    rows: participants.flatMap((participant) => {
      const row = byId.get(participant.id);
      return row ? [{ ...row, attendance: participant.attendance, redoOnly: redoOnly(participant.items) }] : [];
    }),
  };
}

/** What he can hand in now (`openLessonWork`, the rule his own page has) are only numbers marked «не решил». */
function redoOnly(items: readonly LessonBoardItem[]): boolean {
  const open = openLessonWork(
    items.map((item) => ({
      isExtra: item.isExtra,
      result: item.result,
      latestVerdict: item.submission?.status === 'DONE' ? item.submission.verdict : null,
      checkSkipped: item.submission?.checkSkipped ?? false,
      submissionStatus: item.submission?.status ?? null,
    })),
  );
  return open.length > 0 && open.every((item) => item.result === 'NOT_SOLVED');
}

type AwaitingSignal = Extract<ClassOverviewSignal, { kind: 'awaiting' }>;

/**
 * What a student's row says about him: the AI plan first, then the signal of the class overview, and among them a solution nobody has looked
 * at (`unseenSolution`); null = nothing. `unseen` of what waits for a mark — there are such solutions beside it, and the line says both.
 */
export type BoardSignal =
  | { kind: 'planFailed' }
  | { kind: 'planPending' }
  | { kind: 'unseen'; count: number }
  | (AwaitingSignal & { unseen?: number })
  | Exclude<ClassOverviewSignal, AwaitingSignal>;

export function boardSignal(
  participant: LessonBoardParticipant,
  plan: { pending: boolean; stale: boolean; failed: boolean },
  lesson: ClassLesson,
  now: number,
  seen: SeenSolutions = NOTHING_SEEN,
): BoardSignal {
  // Only an empty set waits for the teacher because of its pick. An edit that changed nothing has left the numbers where they were:
  // the student goes on working, and what the AI has answered is a quiet line of his sheet.
  if ((plan.failed || plan.stale) && participant.items.length === 0) return { kind: 'planFailed' };
  if (plan.pending) return { kind: 'planPending' };
  // Before the lesson there is nothing to report: the number of problems is on the right of the row.
  if (lesson.status === 'PLANNED') return null;
  const signal = classOverviewOf([participant], lesson, now).rows[0]?.signal ?? null;
  const unseen = participant.items.filter((item) => unseenSolution(item, lesson.status, seen)).length;
  // What waits for a mark comes before it, also once the lesson is over: «1 новое решение» stood under «ждут отметки: 2». So does a silence
  // that is red already.
  if (signal?.kind === 'awaiting') return unseen > 0 ? { ...signal, unseen } : signal;
  if (unseen > 0 && signal?.kind !== 'idleAlert') return { kind: 'unseen', count: unseen };
  // Let in a minute ago and not here yet, he has no numbers either: the move is the teacher's, and the row was a bare name. The
  // port says it of a student in class only; the order of the rows stays the port's.
  return signal?.kind === 'noSubmissions' && participant.items.length === 0 && lesson.status === 'ACTIVE' ? { kind: 'noNumbers' } : signal;
}

/** The signals drawn as the last line of a row: only what needs the teacher. Everything else is spoken. */
export function isDrawnSignal(signal: BoardSignal): boolean {
  switch (signal?.kind) {
    case 'planFailed':
    case 'idleAlert':
    case 'idleWarn':
    case 'awaiting':
    case 'noNumbers':
    case 'unseen':
      return true;
    default:
      return false;
  }
}

/** The student the board should show first: a red signal, else any that asks for the teacher. */
export function needsTeacherNow(signal: BoardSignal): boolean {
  return signal !== null && (signal.kind === 'planFailed' || signal.kind === 'idleAlert' || signal.kind === 'awaiting' || signal.kind === 'unseen');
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

/** The one action a lesson has on the page: the handout before it, «Завершить» while it runs, the homework after it — for who was there. */
export type LessonStateAction = 'handout' | 'finish' | 'homework';

/**
 * One action of the current state, never two. In the entry window (open for work, the start still ahead) there is none:
 * finishing then would be a cancellation — «не успел» and «не был» for everyone.
 */
export function lessonStateAction(
  lesson: Pick<LessonBoardModel, 'status' | 'startsAt' | 'durationMinutes' | 'finishedAt' | 'participants'>,
  now: number,
): LessonStateAction | null {
  // Nobody came: the only bright button of the page led to «Некому выдавать».
  if (lesson.status === 'FINISHED') return lesson.participants.length > 0 ? 'homework' : null;
  if (lesson.status === 'PLANNED') return 'handout';
  if (isEntryWindow(lesson, now)) return null;
  const closesAt = lessonClosesAt(lesson);
  return closesAt === null || now < closesAt.getTime() ? 'finish' : null;
}

/** The students may enter already, the lesson has not started by schedule. */
export function isEntryWindow(lesson: Pick<LessonBoardModel, 'status' | 'startsAt'>, now: number): boolean {
  return lesson.status === 'ACTIVE' && lesson.startsAt !== null && now < Date.parse(lesson.startsAt);
}

/** A line of the dialog «Завершить занятие сейчас?», in the order they are read. */
export type FinishLine =
  /**
   * Handed in and not marked: how many numbers, and whose — the figure of the page («ждут отметки: 3»). `closes` of them finishing writes down
   * as «не решил», `stays` it does not close at all: the teacher marks them later.
   */
  | { kind: 'awaiting'; count: number; closes: number; stays: number; names: string[] }
  /** Something was handed in and nothing of it waits. */
  | { kind: 'allMarked' }
  /** Not handed in: «не успел». */
  | { kind: 'left'; count: number }
  /** Never came and nobody has marked them: «не был» is written. */
  | { kind: 'neverJoined'; names: string[] }
  | { kind: 'checking'; count: number }
  | { kind: 'call' }
  /** «До конца по расписанию 56 мин», and that a mark can still be corrected. */
  | { kind: 'after'; minutesLeft: number | null };

/** The server closes no solution that a teacher has to look at (`needsTeacherVerdict`): not checked, or not read because of a note to the checker. */
function staysOpen(submission: NonNullable<LessonBoardItem['submission']>): boolean {
  return submission.checkSkipped || (submission.status === 'DONE' && submission.verdict === 'UNCERTAIN' && submission.injectionSuspected);
}

/**
 * What finishing will write, and about whom. Two teachers did not press the button: the one figure of the old dialog counted what
 * waits for a mark together with what nobody has handed in, and nothing was said of who had not come. What waits is one line with the
 * figure of the page: of its three the dialog named one and spoke of the two others four lines lower, without a name.
 */
export function finishDialogLines(
  participants: readonly Pick<LessonBoardParticipant, 'studentName' | 'joinedAt' | 'attendance' | 'items'>[],
  { clockLeft, hasCall }: { clockLeft: number | null; hasCall: boolean },
): FinishLine[] {
  let closes = 0;
  let stays = 0;
  let left = 0;
  let checking = 0;
  let handedIn = 0;
  const waitFor: string[] = [];
  const neverJoined: string[] = [];
  for (const participant of participants) {
    let waits = false;
    for (const item of participant.items) {
      if (item.submission) handedIn += 1;
      const segment = overviewSegment(item);
      if (segment === 'checking') checking += 1;
      else if (segment === 'empty') left += 1;
      else if (segment === 'awaiting' && item.submission) {
        if (staysOpen(item.submission)) stays += 1;
        else closes += 1;
        waits = true;
      }
    }
    if (waits) waitFor.push(participant.studentName);
    if (participant.attendance === 'UNKNOWN' && participant.joinedAt === null && participant.items.every((item) => item.submission === null)) {
      neverJoined.push(participant.studentName);
    }
  }
  const lines: FinishLine[] = [];
  if (closes + stays > 0) lines.push({ kind: 'awaiting', count: closes + stays, closes, stays, names: waitFor });
  else if (handedIn > 0 && checking === 0) lines.push({ kind: 'allMarked' });
  if (left > 0) lines.push({ kind: 'left', count: left });
  if (neverJoined.length > 0) lines.push({ kind: 'neverJoined', names: neverJoined });
  if (checking > 0) lines.push({ kind: 'checking', count: checking });
  if (hasCall) lines.push({ kind: 'call' });
  lines.push({ kind: 'after', minutesLeft: clockLeft !== null && clockLeft > 0 ? clockLeft : null });
  return lines;
}

// Of the domain: the lesson in the student card has the same button.
export { homeworkTooEarly } from '@/domain/lesson-status';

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

/** When the whiteboard opens, on the day of the lesson and before that minute: the grey «Доска с 17:10». Null — no such word now. */
export function whiteboardOpensAt(lesson: Pick<LessonBoardModel, 'startsAt' | 'durationMinutes' | 'status'>, now: number, zone: DisplayZone = DEVICE_ZONE): string | null {
  const opensAt = lesson.status === 'PLANNED' ? whiteboardWindow(lesson)?.opensAt : undefined;
  if (!opensAt || now >= opensAt.getTime() || zonedDayKey(opensAt, zone) !== zonedDayKey(now, zone)) return null;
  return opensAt.toISOString();
}

/** A fact of the line over the class of a coming lesson: what opens, and when; `otherDay` — not on the day the header names. */
export type OpensFact = { kind: 'boardAndCall' | 'board' | 'numbersOne' | 'numbersMany'; at: string; otherDay: boolean };

/**
 * The day before a lesson its page has neither «Доска» nor «Видеозвонок», and three teachers did not know whether they would come, nor when
 * the student sees the numbers they had just given him. Said in the order it happens; what the grey buttons of the day itself say already
 * («Доска с 18:30») is left out, and so are the numbers while nobody has any.
 */
export function opensFacts(
  lesson: Pick<LessonBoardModel, 'status' | 'startsAt' | 'durationMinutes' | 'call'> & { participants: readonly Pick<LessonBoardParticipant, 'items'>[] },
  now: number,
  zone: DisplayZone = DEVICE_ZONE,
): OpensFact[] {
  const { startsAt } = lesson;
  if (lesson.status !== 'PLANNED' || startsAt === null) return [];
  const facts: OpensFact[] = [];
  const add = (kind: OpensFact['kind'], at: Date) => facts.push({ kind, at: at.toISOString(), otherDay: zonedDayKey(at, zone) !== zonedDayKey(startsAt, zone) });
  const board = whiteboardWindow(lesson)?.opensAt;
  if (board && now < board.getTime() && whiteboardOpensAt(lesson, now, zone) === null) {
    // One window for both by the rules of today; a call with another hour is not named by this one.
    const callOpensAt = lesson.call?.opensAt ? Date.parse(lesson.call.opensAt) : null;
    add(callOpensAt === board.getTime() ? 'boardAndCall' : 'board', board);
  }
  const numbers = lessonOpensAt(startsAt);
  if (now < numbers.getTime() && lesson.participants.some((participant) => participant.items.length > 0)) {
    add(lesson.participants.length > 1 ? 'numbersMany' : 'numbersOne', numbers);
  }
  return facts;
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

/** The participants made by `withAttendance`: one object for one participant of the cache and one mark. */
const marked = new WeakMap<LessonBoardParticipant, LessonBoardParticipant>();

/**
 * The participant with the mark the teacher has just made on top of what a read brought. The same two give the same object: made
 * anew in every render, he looked like another student to whatever compares by identity, and the board rendered itself without end
 * until its error page (a read that left before the save, while his sheet was open).
 */
export function withAttendance(participant: LessonBoardParticipant, attendance: AttendanceStatus): LessonBoardParticipant {
  if (attendance === participant.attendance) return participant;
  const made = marked.get(participant);
  if (made?.attendance === attendance) return made;
  const next = { ...participant, attendance };
  marked.set(participant, next);
  return next;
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

/** The rows of «Просятся на занятие», the oldest first: the requests, and the ones that have just been answered in their own place. */
export function joinRequestRows(requests: readonly LessonJoinRequestRow[], answers: JoinAnswers): LessonJoinRequestRow[] {
  const known = new Set(requests.map((request) => request.id));
  const answered = Object.values(answers).flatMap((answer) => (answer.phase === 'done' && !known.has(answer.request.id) ? [answer.request] : []));
  return [...requests, ...answered].sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
}

/** The answered rows go: the page is left, or a sheet lies over it. */
export function withoutAnsweredJoins(answers: JoinAnswers): JoinAnswers {
  const left = Object.entries(answers).filter(([, answer]) => answer.phase !== 'done');
  return left.length === Object.keys(answers).length ? answers : Object.fromEntries(left);
}

/**
 * Who has come since the page was opened stands last: put in by name he pushed the others down under the finger. `shown` — the class
 * as it stands; the order by name is back once nobody is looking.
 */
export function withArrivals(shown: readonly string[], ids: readonly string[]): string[] {
  const now = new Set(ids);
  const before = new Set(shown);
  return [...shown.filter((id) => now.has(id)), ...ids.filter((id) => !before.has(id))];
}

/** Join requests are decided only while the lesson runs (the site shows the block on ACTIVE only). */
export function showsJoinRequests(lesson: Pick<LessonBoardModel, 'status'>, rows: readonly unknown[]): boolean {
  return lesson.status === 'ACTIVE' && rows.length > 0;
}

/**
 * How long the answer to a late student waits before it is sent: «Пустить» let in the wrong one, and the server cannot take a participant
 * out again. Who listens to the screen hears of «Отменить» before he can find it, so for him it stands twice as long.
 */
export const JOIN_UNDO_MS = 5_000;
export const JOIN_UNDO_HEARD_MS = 10_000;

/**
 * What became of the teacher's answer to one request. `waiting` — nothing has been sent, it can be taken back; `sending` — on its way, or
 * accepted while the board is read again; `refused` — it did not come of it: the buttons are back, and why stands in the row.
 */
export type JoinAnswer =
  | { phase: 'waiting' | 'sending'; decision: JoinDecision }
  | { phase: 'refused'; error: string }
  /** The server has it. The request has left the board and keeps its place on the page: the class under it came up, and where a student had
   * been stood «Завершить занятие». */
  | { phase: 'done'; decision: JoinDecision; request: LessonJoinRequestRow };

/** The answers of one lesson by the id of their request; a request nobody has answered is not there. */
export type JoinAnswers = Readonly<Record<string, JoinAnswer>>;

export type JoinEvent =
  | { type: 'answer'; decision: JoinDecision }
  | { type: 'undo' }
  | { type: 'send' }
  /** `request` — its row stays on the page; null — the page is not in front, and it goes. */
  | { type: 'done'; request: LessonJoinRequestRow | null }
  | { type: 'refused'; error: string };

/**
 * The next state of the answers after something has happened to one request. What cannot happen in the state it is in changes nothing: a
 * second press while the first one waits, «Отменить» in the very moment the answer left.
 */
export function joinStep(answers: JoinAnswers, requestId: string, event: JoinEvent): JoinAnswers {
  const current = answers[requestId];
  const put = (next: JoinAnswer): JoinAnswers => ({ ...answers, [requestId]: next });
  const forget = (): JoinAnswers => {
    if (!current) return answers;
    const { [requestId]: _gone, ...others } = answers;
    return others;
  };
  switch (event.type) {
    case 'answer':
      return current === undefined || current.phase === 'refused' ? put({ phase: 'waiting', decision: event.decision }) : answers;
    case 'undo':
      return current?.phase === 'waiting' ? forget() : answers;
    case 'send':
      return current?.phase === 'waiting' ? put({ phase: 'sending', decision: current.decision }) : answers;
    case 'done':
      return current?.phase === 'sending' && event.request ? put({ phase: 'done', decision: current.decision, request: event.request }) : forget();
    case 'refused':
      return put({ phase: 'refused', error: event.error });
  }
}

/** The requests whose answer has not been sent yet. */
export function joinWaiting(answers: JoinAnswers): string[] {
  return Object.entries(answers).flatMap(([requestId, answer]) => (answer.phase === 'waiting' ? [requestId] : []));
}

/** The developer's leaders list after adding a teacher: at the end, once (the first one is the primary). */
export function withLeader(ids: readonly string[], teacherId: string): string[] {
  return ids.includes(teacherId) ? [...ids] : [...ids, teacherId];
}

/** …and after removing one: the next in the list becomes the primary, as on the site. */
export function withoutLeader(ids: readonly string[], teacherId: string): string[] {
  return ids.filter((id) => id !== teacherId);
}
