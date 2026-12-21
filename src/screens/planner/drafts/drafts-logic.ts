// Pure rules of the homework-draft screens (docs/spec/05-teacher-lessons-plans.md §1.5–§1.7, §3.13, §3.15,
// §4.10): the list card, the create form's request body, set editing and what an issue answer means.
// No React, no RN imports — unit-tested in tests/planner-drafts.test.ts.
import type {
  CreateHomeworkPlanInput,
  HomeworkPlanBoardModel,
  HomeworkPlanItem,
  HomeworkPlanListItem,
  HomeworkPlanNewModel,
  HomeworkPlanParticipant,
  HomeworkPlanStatus,
  IssueResult,
  LessonBoardItem,
} from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { formatInZone } from '@/domain/dates';
import { deadlineCaption, type DeadlineCaption, type DeadlineCaptionCopy } from '@/domain/deadline-caption';
import { daysUntil } from '@/domain/homework-plan';
import { toEpochMs } from '@/domain/moscow-time';
import { DEVICE_ZONE, parseLocalDateTimeInput, type DisplayZone } from '@/domain/time-zone';
import { format, type Locale } from '@/lib/i18n';

// ───────────────────────────── list ─────────────────────────────

/** Newest first, as the site orders the list (`createdAt desc`); the id breaks ties so the order is stable. */
export function sortDrafts<T extends Pick<HomeworkPlanListItem, 'id' | 'createdAt'>>(plans: readonly T[]): T[] {
  return [...plans].sort((left, right) => toEpochMs(right.createdAt) - toEpochMs(left.createdAt) || left.id.localeCompare(right.id));
}

/**
 * The one caption of a draft — its deadline, worded like the caption of a homework row («до пятницы»,
 * «завтра, 20:00», «просрочено 2 дня»). A passed deadline asks for attention only while somebody has not
 * got the homework (such a set cannot be issued any more); a draft issued to everyone just names the day.
 */
export function draftDeadlineCaption(
  draft: { deadlineAt: string | null; issuedCount: number; participantsCount: number },
  now: number,
  locale: Locale,
  copy: DeadlineCaptionCopy,
  zone: DisplayZone = DEVICE_ZONE,
): DeadlineCaption {
  const caption = deadlineCaption(draft.deadlineAt, false, now, locale, copy, zone);
  const everybodyHasIt = draft.participantsCount > 0 && draft.issuedCount >= draft.participantsCount;
  if (!caption.attention || !everybodyHasIt) return caption;
  return { text: format(copy.date, { date: formatInZone(draft.deadlineAt, 'dayMonth', locale, zone) ?? '' }), attention: false, urgent: false };
}

// ───────────────────────────── new draft ─────────────────────────────

export type DraftSource = { lessonId: string; studentId?: string } | { studentId: string };

/**
 * Which route parameter decides the form (§1.6 "Resolution rules"): a lesson first (with `studentId` it
 * narrows the homework to that participant), then a single student. None of them → `null`: the site
 * answers 404.
 */
export function draftSourceOf(params: { lessonId?: string; studentId?: string }): DraftSource | null {
  const lessonId = params.lessonId?.trim();
  const studentId = params.studentId?.trim();
  if (lessonId) return studentId ? { lessonId, studentId } : { lessonId };
  if (studentId) return { studentId };
  return null;
}

/** A stable key of the source: a different source is a different form. */
export function draftSourceKey(source: DraftSource): string {
  if ('lessonId' in source) return `lesson-${source.lessonId}-${source.studentId ?? 'all'}`;
  return `student-${source.studentId}`;
}

export type DraftFormState = {
  /** Device wall clock `YYYY-MM-DDTHH:mm`, or "" when not picked. */
  deadlineAt: string;
  dailyMinutes: number;
  /** «Тема и пожелания для ИИ»: the topic is named in words (no topic picker, owner 01.12.2026). */
  teacherNote: string;
  studentIds: string[];
};

export type DraftFormProblem = 'pickDeadline';

/** The client check of the site's form; `null` = the request may be sent. */
export function validateDraftForm(state: Pick<DraftFormState, 'deadlineAt'>): DraftFormProblem | null {
  if (!state.deadlineAt) return 'pickDeadline';
  return null;
}

const DAILY = META_LIMITS.homeworkDailyMinutes;

export function clampDailyMinutes(value: number): number {
  if (!Number.isFinite(value)) return DAILY.default;
  return Math.min(DAILY.max, Math.max(DAILY.min, Math.round(value)));
}

/**
 * Body of `POST /teacher/homework-plans`. No title and no topic: the server names the draft «ДЗ · Тема» once
 * the pick finds the topic in the comment (or in the source lesson).
 */
export function buildDraftInput(
  state: DraftFormState,
  form: Pick<HomeworkPlanNewModel, 'sourceLessonId'>,
  zone: DisplayZone = DEVICE_ZONE,
): CreateHomeworkPlanInput {
  const instant = parseLocalDateTimeInput(state.deadlineAt, zone);
  return {
    // A malformed picker value still goes out as typed: the server answers `400 topicAndDeadlineRequired`.
    deadlineAt: instant ? instant.toISOString() : state.deadlineAt,
    teacherNote: state.teacherNote.trim(),
    dailyMinutes: clampDailyMinutes(state.dailyMinutes),
    ...(form.sourceLessonId ? { sourceLessonId: form.sourceLessonId } : {}),
    studentIds: state.studentIds,
  };
}

export type DraftBudget = { days: number; minutes: number; total: number };

/**
 * The volume the AI is given: minutes per day × days until the deadline (days clamped to 1..60, §4.10).
 * `null` while no deadline is picked or it is not in the future (the server refuses such a draft).
 */
export function draftBudget(dailyMinutes: number, deadlineAt: string, now: number, zone: DisplayZone = DEVICE_ZONE): DraftBudget | null {
  const instant = deadlineAt ? parseLocalDateTimeInput(deadlineAt, zone) : null;
  if (!instant || instant.getTime() <= now) return null;
  const minutes = clampDailyMinutes(dailyMinutes);
  const days = daysUntil(instant, new Date(now));
  return { days, minutes, total: minutes * days };
}

// ───────────────────────────── board ─────────────────────────────

export function isIssued(participant: Pick<HomeworkPlanParticipant, 'issuedAssignmentId'>): boolean {
  return Boolean(participant.issuedAssignmentId);
}

/** Participants «Выдать всем (n)» counts: not issued and with at least one problem. */
export function countIssuable(participants: readonly Pick<HomeworkPlanParticipant, 'issuedAssignmentId' | 'items'>[]): number {
  return participants.filter((participant) => !isIssued(participant) && participant.items.length > 0).length;
}

export function countIssued(participants: readonly Pick<HomeworkPlanParticipant, 'issuedAssignmentId'>[]): number {
  return participants.filter(isIssued).length;
}

/** Minutes the AI planned for a set: the sum over its numbers (a manually added number has none). */
export function setMinutes(items: readonly Pick<HomeworkPlanItem, 'minutes'>[]): number {
  return items.reduce((sum, item) => sum + (item.minutes !== null && item.minutes > 0 ? item.minutes : 0), 0);
}

/** A draft has only the main part: the rows of a set-save answer as draft items. */
export function toDraftItems(items: readonly LessonBoardItem[]): HomeworkPlanItem[] {
  return items
    .filter((item) => !item.isExtra)
    .map((item) => ({
      id: item.id,
      homeworkNumberId: item.homeworkNumberId,
      number: item.number,
      conditionLatex: item.conditionLatex,
      reason: item.reason,
      minutes: item.minutes,
      comment: item.comment,
      studentStatus: item.studentStatus,
    }));
}

/** The set without one item, as the id list `saveLessonItems` takes. */
export function idsWithout(items: readonly Pick<HomeworkPlanItem, 'id' | 'homeworkNumberId'>[], itemId: string): string[] {
  return items.filter((item) => item.id !== itemId).map((item) => item.homeworkNumberId);
}

/** The set with one more number at the end (a manually added number is always last). */
export function idsWith(items: readonly Pick<HomeworkPlanItem, 'homeworkNumberId'>[], homeworkNumberId: string): string[] {
  const ids = items.map((item) => item.homeworkNumberId);
  return ids.includes(homeworkNumberId) ? ids : [...ids, homeworkNumberId];
}

/** Numbers of the draft's topic that are not in the participant's set yet (manual add offers only these). */
export function freeTopicNumbers<T extends { id: string }>(topicNumbers: readonly T[], existingIds: readonly string[]): T[] {
  const taken = new Set(existingIds);
  return topicNumbers.filter((number) => !taken.has(number.id));
}

/**
 * Columns of the "add a problem" number grid: as many tiles of at least `minTile` as fit `width` with
 * `gap` between them, never fewer than one (a not yet measured width of 0 included).
 */
export function numberGridColumns(width: number, minTile: number, gap: number): number {
  if (!(width > 0) || !(minTile > 0)) return 1;
  return Math.max(1, Math.floor((width + gap) / (minTile + gap)));
}

/** Replaces one participant's set in a cached board (the answer of a set save). */
export function replaceDraftItems(board: HomeworkPlanBoardModel, participantId: string, items: HomeworkPlanItem[]): HomeworkPlanBoardModel {
  return {
    ...board,
    participants: board.participants.map((participant) => (participant.id === participantId ? { ...participant, items } : participant)),
  };
}

/** A regenerate was accepted: pending again; the set and the summary stay until the new plan arrives. */
export function markDraftParticipantPending(board: HomeworkPlanBoardModel, participantId: string): HomeworkPlanBoardModel {
  return {
    ...board,
    participants: board.participants.map((participant) =>
      participant.id === participantId ? { ...participant, planGeneratedAt: null, planError: null } : participant,
    ),
  };
}

/**
 * The Moscow day in the answer sheet's file name is the day the draft was created. The board payload has
 * no `createdAt` of the draft itself; its participants are created together with it.
 */
export function draftCreatedAt(board: Pick<HomeworkPlanBoardModel, 'participants' | 'serverNow'>): string {
  let earliest: string | null = null;
  for (const participant of board.participants) {
    if (earliest === null || toEpochMs(participant.createdAt) < toEpochMs(earliest)) earliest = participant.createdAt;
  }
  return earliest ?? board.serverNow;
}

// ───────────────────────────── generation poll ─────────────────────────────

type StatusRow = HomeworkPlanStatus['participants'][number];

/**
 * The issue stamps as the status endpoint reports them — the STORED values. The board hides the stamp of
 * a homework that was cancelled, so stamps are compared poll to poll, never with the board.
 */
export function issueStampSignature(rows: readonly Pick<StatusRow, 'participantId' | 'issuedAssignmentId'>[]): string {
  return [...rows]
    .sort((left, right) => left.participantId.localeCompare(right.participantId))
    .map((row) => `${row.participantId}:${row.issuedAssignmentId ?? ''}`)
    .join('|');
}

// ───────────────────────────── issue ─────────────────────────────

export type IssueOutcome = {
  /** How many students got the homework by this request. */
  issuedCount: number;
  /**
   * `issuedTo` — «ДЗ выдано: {n}.»; `alreadyIssued` — nobody new and nobody failed: every selected student
   * already had it; `null` — only failures, which the red block lists.
   */
  notice: 'issuedTo' | 'alreadyIssued' | null;
  failures: { participantId: string; name: string; message: string }[];
};

export function issueOutcomeOf(result: Pick<IssueResult, 'issued' | 'failed'>): IssueOutcome {
  const issuedCount = result.issued.length;
  const failures = result.failed.map((entry) => ({ participantId: entry.participantId, name: entry.name, message: entry.message }));
  const notice = issuedCount > 0 ? 'issuedTo' : failures.length === 0 ? 'alreadyIssued' : null;
  return { issuedCount, notice, failures };
}
