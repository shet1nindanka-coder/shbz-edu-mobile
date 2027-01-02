/**
 * Pure decisions of the student's homework and live-lesson screens (docs/spec/03-student-homework-lesson.md,
 * 90-addendum-5 Part A): list grouping, check summaries, cache merges after a poll, the polling back-off
 * and the lesson clock. No React, no React Native — covered by `tests/student-work-logic.test.ts`.
 */
import type {
  ActiveLessonDto,
  GetHomeworkResponse,
  GetHomeworksResponse,
  GetLessonResponse,
  HomeworkNumberMark,
  HomeworkNumberStatus,
  LatestHomeworkCheckResponse,
  LessonItemDto,
  LessonStateResponse,
  LessonSubmissionDto,
  SolutionCheckStatus,
  StudentCheckDto,
  StudentCheckResultDto,
} from '@/api/types';
import { byNewestDone } from '@/domain/done-homeworks';
import { FOLDED_LIST_STEP } from '@/domain/folded-list';
import { sortHomeworksForStudent } from '@/domain/homework-attention';
import { openLessonWork } from '@/domain/lesson-live';
import { isHomeworkOverdue } from '@/domain/statuses';

// ───────────────────────────── homework list (H1) ─────────────────────────────

/** `completed = totalNumbers > 0 && solvedCount === totalNumbers` (03 §1 H1, state C). */
export function isHomeworkCompleted(homework: { totalNumbers: number; solvedCount: number }): boolean {
  return homework.totalNumbers > 0 && homework.solvedCount === homework.totalNumbers;
}

const NONE_WAITING: ReadonlySet<string> = new Set();

/**
 * What is still to do and what is closed. [MOBILE] 102 · 1.8 (owner 02.01.2027): the overdue ones that are his to do stand first, the freshest of them
 * on top — that one he can still save —, then the nearest deadline ahead, then without a deadline; of two with one deadline the newer, as on «Обзор»
 * (`toDeadlineItems`). The ported `sortHomeworksForStudent` has them last, and a red line over the list had to lead down to them. `waiting` — those that
 * are with the teacher (`useWaitingHomeworks`) — come after all that is his to do: nothing of them is to be handed in next. The closed ones by the day
 * their rows name, the newest first (`byNewestDone`): when one was finished the server does not say.
 */
export function splitHomeworks<T extends { id: string; createdAt: string; totalNumbers: number; solvedCount: number; deadlineAt: string | null }>(
  assignments: readonly T[],
  nowMs: number,
  waiting: ReadonlySet<string> = NONE_WAITING,
): { active: T[]; archived: T[] } {
  const active: T[] = [];
  const archived: T[] = [];
  for (const assignment of assignments) (isHomeworkCompleted(assignment) ? archived : active).push(assignment);
  const newestFirst = (left: T, right: T) => Date.parse(right.createdAt) - Date.parse(left.createdAt) || left.id.localeCompare(right.id);
  active.sort(newestFirst);
  archived.sort(byNewestDone);
  const inOrder = sortHomeworksForStudent(active, nowMs);
  const late = overdueHomeworks(inOrder, nowMs, waiting);
  const ahead = inOrder.filter((homework) => !waiting.has(homework.id) && !late.includes(homework));
  return { active: [...late, ...ahead, ...inOrder.filter((homework) => waiting.has(homework.id))], archived };
}

/** How many rows are shown: as many as were asked for, and whole portions up to the row `openId` when it lies further — it is open beside the list. */
export function portionWith(rows: readonly { id: string }[], asked: number, openId: string | null): number {
  const index = openId === null ? -1 : rows.findIndex((row) => row.id === openId);
  return Math.max(asked, Math.ceil((index + 1) / FOLDED_LIST_STEP) * FOLDED_LIST_STEP);
}

/** The overdue homeworks he has something to come for. `waiting` — those with nothing left of his own (`useWaitingHomeworks`). */
export function overdueHomeworks<T extends { id: string; deadlineAt: string | null }>(active: readonly T[], nowMs: number, waiting: ReadonlySet<string>): T[] {
  return active.filter((homework) => isHomeworkOverdue(homework.deadlineAt, false, nowMs) && !waiting.has(homework.id));
}

export type HomeworkRowState = 'running' | 'unsent' | 'unsentMore' | 'changed' | 'waits' | 'part' | 'broken' | 'redo' | 'checked' | 'new' | 'stillOpen' | 'stillOpenPart' | null;

/**
 * What a row of the list says before its deadline, one thing at a time: the check runs; photos were taken and forgotten — «0/2»
 * alone looked like nothing had been done —, on the server or on this phone alone (`onPhone`); the teacher has changed it; it was checked
 * and has a red number — for as long as it has: «0/2 · до вторника» was said of it and of one nobody had touched, and she opened the
 * wrong one three times (Даша, round 7); a check has ended and he has not seen what of it: «Проверяется…» just went out, and the row
 * looked as before the hand-in (Вера); the homework has not been opened yet. A photo in a homework that is done waits for nothing:
 * nobody has forgotten it. And one that has been checked is not new, whatever the bell still has unread. «Проверено» is said when
 * nothing in it is red: in bold it sounded as if all were well (Артём). Everything unsolved is with the teacher — that, and nothing of a
 * deadline (Вера, round 8). What is left has a mistake in its statement — that: a yellow «сегодня до 23:59» called him to a page that said there is nothing
 * to hand in (Илья, round 9). With no other word an overdue one says that it is still taken: red alone, it was given up for lost (Кирилл) — and one
 * that is half done, that it can be finished: a homework nobody had touched had the same words.
 *
 * «waits» — «сдано, ждёт проверки» (`homeworkWait`, 100 §3): what was sent in time or without the AI stands before the news of the homework, what the
 * AI itself has left to the teacher — after them. Without the AI attached photos are handed in, never forgotten. Nor are the ones a teacher has marked,
 * AI or not: «фото не сдано» stood over a homework of which the bell had just said «Учитель проверил ДЗ» (100 §3.1). And of one the teacher has already
 * a photo on the phone is one more: «не все фото сданы» (Тимур, round 10).
 *
 * «part» — «1 фото у учителя» (`isPartWithTeacher`, 102 · 9.13): a sheet of a homework of forty is with him, and the rest is still to be handed in. It
 * stands where «waits» would, before the news as well.
 * `news` — `useHomeworkNews().get(id)`.
 */
export function homeworkRowState(
  homework: {
    photosCount: number;
    latestCheckStatus: SolutionCheckStatus | null;
    totalNumbers: number;
    solvedCount: number;
    /** A red of before the homework is not shown in it (`shownMarks`, 102 · 2.9), and nothing is to be done «again» by it. */
    numbers: readonly ({ homeworkNumberId: string } & HomeworkNumberMark)[];
    /** A teacher has marked it with all its photos before him: a red number is his «перерешать». */
    photosReviewed?: boolean;
    /** Attached without the AI, they are with the teacher whatever is allowed now (`HomeworkSummaryDto.sentWithoutAi`). */
    sentWithoutAi?: boolean;
  },
  news?: { isNew: boolean; isChanged: boolean; isChecked?: boolean },
  known: {
    /** A photo of it is on this phone alone. */
    onPhone?: boolean;
    /** `aiMode !== "off"`; default — true: attached photos wait for him to start the check. */
    aiChecks?: boolean;
    /** What was sent waits for the teacher: `homeworkWait` without what the AI has left to him. */
    isSent?: boolean;
    /** Only a part of it was sent, and the teacher has that (`isPartWithTeacher`). */
    isPart?: boolean;
    /** Every unsolved number was left to the teacher by the AI (`leftToTeacher`). */
    allLeftToTeacher?: boolean;
    /** Nothing of it is his: a mistake in the statement of every unsolved number that is not with the teacher (`isNothingHis`). */
    nothingHis?: boolean;
    /**
     * There is nothing to do «again» by this red mark: it is of other work, and the number has not been handed in here yet (Даша), or the
     * teacher is still to look at it.
     */
    notRedo?: (homeworkNumberId: string) => boolean;
    /** The statement of the number has the mistake: nobody can solve it again, whoever has marked it red (Илья, round 10). */
    isBroken?: (homeworkNumberId: string) => boolean;
    isOverdue?: boolean;
  } = {},
): HomeworkRowState {
  if (isCheckRunning(homework.latestCheckStatus)) return 'running';
  const completed = isHomeworkCompleted(homework);
  if (known.onPhone && !completed) return homework.photosCount > 0 && !homework.photosReviewed && (known.aiChecks === false || homework.sentWithoutAi) ? 'unsentMore' : 'unsent';
  if (known.isSent && !completed) return 'waits';
  if (known.isPart && !completed) return 'part';
  if (homework.photosCount > 0 && known.aiChecks !== false && !homework.photosReviewed && !completed) return 'unsent';
  // Never opened, it is new in whatever set the teacher has left it.
  if (news?.isNew && homework.latestCheckStatus === null && !homework.photosReviewed) return 'new';
  if (news?.isChanged) return 'changed';
  if (known.allLeftToTeacher && !completed) return 'waits';
  if (known.nothingHis && !completed) return 'broken';
  const isRed = (number: { homeworkNumberId: string } & HomeworkNumberMark) => number.status === 'RED' && !number.markedBefore && !known.isBroken?.(number.homeworkNumberId);
  // The teacher has looked at everything that was sent: his red is of this work.
  if (homework.photosReviewed && homework.numbers.some(isRed)) return 'redo';
  // A check that broke off has checked nothing.
  if (homework.latestCheckStatus === 'DONE' && homework.numbers.some((number) => isRed(number) && !known.notRedo?.(number.homeworkNumberId))) return 'redo';
  if (news?.isChecked && (homework.latestCheckStatus === 'DONE' || homework.photosReviewed)) return 'checked';
  if (!known.isOverdue || completed) return null;
  return homework.solvedCount > 0 ? 'stillOpenPart' : 'stillOpen';
}

/** A hand-in was accepted: the row in the list says so at once, not after the list has been read again. */
export function applyCheckToList(list: GetHomeworksResponse, assignmentId: string, status: SolutionCheckStatus): GetHomeworksResponse {
  const known = list.assignments.find((homework) => homework.id === assignmentId);
  if (!known || known.latestCheckStatus === status) return list;
  return { ...list, assignments: list.assignments.map((homework) => (homework === known ? { ...homework, latestCheckStatus: status } : homework)) };
}

/** A photo has been taken off: the row knows it before the list has been read again, and without a connection too. */
export function applyPhotosCountToList(list: GetHomeworksResponse, assignmentId: string, photosCount: number): GetHomeworksResponse {
  const known = list.assignments.find((homework) => homework.id === assignmentId);
  if (!known || known.photosCount === photosCount) return list;
  return { ...list, assignments: list.assignments.map((homework) => (homework === known ? { ...homework, ...withPhotos(homework, photosCount) } : homework)) };
}

/** With its last photo a homework is not «сдано, ждёт проверки» any more. */
function withPhotos({ handedIn, photosReviewed, sentWithoutAi }: { handedIn: boolean; photosReviewed: boolean; sentWithoutAi: boolean }, photosCount: number) {
  const any = photosCount > 0;
  return { photosCount, handedIn: handedIn && any, photosReviewed: photosReviewed && any, sentWithoutAi: sentWithoutAi && any };
}

// ───────────────────────────── AI check (H2.b) ─────────────────────────────

/** `PENDING` / `CHECKING` — the check (or a lesson submission) is still in the queue or with the model. */
export function isCheckRunning(status: SolutionCheckStatus | null | undefined): boolean {
  return status === 'PENDING' || status === 'CHECKING';
}

/** The answer line of a result row, or null when there is nothing to show (UNCERTAIN, empty answer). */
export function recognizedAnswerOf(result: Pick<StudentCheckResultDto, 'verdict' | 'recognizedAnswer'>): string | null {
  if (result.verdict === 'UNCERTAIN') return null;
  const answer = result.recognizedAnswer?.trim();
  return answer ? answer : null;
}

// ───────────────────────────── polling (03 §5.2, A.6 rule 1) ─────────────────────────────

export type PollingRule = { baseMs: number; maxBackoffFactor: number; maxConsecutiveFailures: number };

/** Delay before the next poll: `base · min(2^failures, maxFactor)` — 4 s, then 8, 16, 32, 32 after failures. */
export function nextPollDelay(failures: number, rule: PollingRule): number {
  return rule.baseMs * Math.min(2 ** Math.max(0, failures), rule.maxBackoffFactor);
}

/** After this many consecutive failed polls the screen gives up and says so. */
export function isPollBroken(failures: number, rule: PollingRule): boolean {
  return failures >= rule.maxConsecutiveFailures;
}

// ───────────────────────────── homework detail cache (A.6 rule 3) ─────────────────────────────

/** A photo was deleted: drop it from the current batch. */
export function applyDeletedPhoto(detail: GetHomeworkResponse, photoId: string, photosCount: number): GetHomeworkResponse {
  const photos = detail.assignment.photos.filter((photo) => photo.id !== photoId);
  return { ...detail, assignment: { ...detail.assignment, photos, ...withPhotos(detail.assignment, photosCount) } };
}

/** A check was started: it becomes the latest one (status `PENDING`). */
export function applyStartedCheck(detail: GetHomeworkResponse, check: StudentCheckDto): GetHomeworkResponse {
  return { ...detail, assignment: { ...detail.assignment, latestCheck: check, latestCheckStatus: check.status } };
}

function isoMs(value: string | null | undefined): number {
  const ms = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(ms) ? ms : Number.NaN;
}

/**
 * A poll answered: only the check itself is taken from it (the site's poll keeps nothing else either,
 * `components/student-homework-check.tsx`). The batch, the number statuses and the counters stay as the
 * detail has them — the poll may have been read on the server before a photo was uploaded or deleted
 * here, and copying its batch would undo that. When the check ends the caller re-reads the detail, as the
 * site's `router.refresh()` does.
 *
 * An answer about an OLDER check than the cached one (another id, created earlier), or one that takes the
 * same check back from DONE / FAILED to running, left before what the screen already shows: it is ignored.
 */
export function applyLatestCheck(detail: GetHomeworkResponse, latest: LatestHomeworkCheckResponse): GetHomeworkResponse {
  const cached = detail.assignment.latestCheck;
  const fresh = latest.check;
  if (cached && fresh) {
    if (fresh.id !== cached.id && isoMs(fresh.createdAt) < isoMs(cached.createdAt)) return detail;
    if (fresh.id === cached.id && !isCheckRunning(cached.status) && isCheckRunning(fresh.status)) return detail;
    // Nothing new (a check's results are written once, together with `checkedAt`).
    if (fresh.id === cached.id && fresh.status === cached.status && fresh.checkedAt === cached.checkedAt) return detail;
  }
  if (!cached && !fresh) return detail;
  return {
    ...detail,
    assignment: { ...detail.assignment, latestCheck: fresh, latestCheckStatus: fresh?.status ?? null },
  };
}

// ───────────────────────────── live lesson (L2) ─────────────────────────────

export type LessonParts = {
  main: LessonItemDto[];
  extra: LessonItemDto[];
  /** Main items not passed yet; how the lock says it is `lockHolds`. */
  remainingMain: number;
  /**
   * `isExtraPartUnlocked`: every main item is passed (or there is none). Passed is closed, or handed in without an AI
   * check: the student did all that depended on him (95-sync-student §2.3). The server says it per item.
   */
  extraUnlocked: boolean;
};

export function lessonParts(items: readonly LessonItemDto[]): LessonParts {
  const sorted = [...items].sort((left, right) => left.order - right.order);
  const main = sorted.filter((item) => !item.isExtra);
  const extra = sorted.filter((item) => item.isExtra);
  const remainingMain = main.filter((item) => !item.passed).length;
  return { main, extra, remainingMain, extraUnlocked: remainingMain === 0 };
}

/** Up to so many numbers the lock of the extra part names. */
const LOCK_NAMES = 2;

/**
 * What still holds the extra part, as the lock says it. One or two numbers by name; more — how many, and `of` how many that are not counted
 * yet when the two are not the same: a solution accepted without a check waits for the teacher and holds nothing, so «ещё 4» stood over
 * «2/7» (Полина, round 8). Null — nothing holds it.
 */
export function lockHolds({ main }: Pick<LessonParts, 'main'>): { names: string[] } | { left: number; of: number | null } | null {
  const holding = main.filter((item) => !item.passed);
  if (holding.length === 0) return null;
  if (holding.length <= LOCK_NAMES) return { names: holding.map((item) => item.number) };
  const uncounted = main.filter((item) => !isCounted(item)).length;
  return { left: holding.length, of: uncounted === holding.length ? null : uncounted };
}

/**
 * Its result counts: solved, or solved with mistakes; without a result, a check that has said «верно». A number the teacher has marked «не
 * решено» stays closed for the site once a check had found it right, and «Все номера решены» stood over its red tile.
 */
function isCounted(item: Pick<LessonItemDto, 'closed' | 'result'>): boolean {
  return item.closed && item.result !== 'SKIPPED' && item.result !== 'NOT_SOLVED';
}

export type LessonProgress = {
  /** Counted numbers of the main part: the figure of the page. One he had no time for is closed, but not counted. */
  done: number;
  total: number;
  /** In place of the figure: every number of the lesson is counted — all green, or some with mistakes —, or the main ones are and extra ones are left. */
  said: 'solved' | 'done' | 'mainDone' | null;
};

export function lessonProgress({ main, extra }: Pick<LessonParts, 'main' | 'extra'>): LessonProgress {
  const part = main.length > 0 ? main : extra;
  const done = part.filter(isCounted).length;
  const all = [...main, ...extra];
  const said = part.length === 0 || done < part.length ? null : !all.every(isCounted) ? 'mainDone' : all.some((item) => item.result === 'PARTIAL') ? 'done' : 'solved';
  return { done, total: part.length, said };
}

export type LessonOutcomeTexts = {
  /** «Принято» */
  accepted: string;
  /** «Засчитано, но не с первого раза или с недочётами» */
  partial: string;
  /** «Перерешай» */
  redo: string;
  /** «Учитель не засчитал. Спроси его»: there is nothing to hand in again. */
  returned: string;
  /** «Не успел» */
  skipped: string;
  /** «Верно» of a check whose result the lesson has not taken yet. */
  correct: string;
  /** «Проверит учитель»: accepted without a check. */
  teacher: string;
  /** «Фото не разобрали, проверит учитель» */
  unclear: string;
};

export type LessonOutcome = {
  /** The status its tile has; `waiting` — the teacher will look; `failed` — its check broke off (`lessonWord`); `muted` — nothing to mark. */
  tone: HomeworkNumberStatus | 'waiting' | 'failed' | 'muted';
  text: string;
  /** What the check has to say beyond the outcome itself, when the two agree. */
  remark: string | null;
};

/** «Верно.» under a word that says so already. */
function saysOnlyCorrect(comment: string): boolean {
  return /^(верно|correct)[.!]?$/i.test(comment.trim());
}

/**
 * What has come of a number of the lesson — one line on its card, and at most one remark. The result (the teacher's, or the one
 * the check has set) is the last word: a remark that contradicts it is not said — «Верно.» stood under «С ошибками» and under
 * «Перерешай». A number a check has found right is closed for the site, whatever the teacher says of it after that (`isLessonItemClosed`): marked «не решил»
 * it takes no photo any more, and «Перерешай» without a button was a dead end in the middle of the lesson (round 10). Null — nothing has come of it yet: not handed in, being checked, or the check broke off (`lessonFailure`).
 */
export function lessonOutcome(item: Pick<LessonItemDto, 'result' | 'submission'> & Partial<Pick<LessonItemDto, 'closed'>>, t: LessonOutcomeTexts): LessonOutcome | null {
  const { result } = item;
  const submission = item.submission?.status === 'DONE' ? item.submission : null;
  const verdict = submission?.verdict ?? null;
  const comment = submission?.comment && !saysOnlyCorrect(submission.comment) ? submission.comment : null;
  switch (result) {
    case 'SOLVED':
      return { tone: 'GREEN', text: t.accepted, remark: verdict === 'CORRECT' ? comment : null };
    case 'PARTIAL':
      return { tone: 'YELLOW', text: t.partial, remark: verdict === 'UNCERTAIN' ? null : comment };
    case 'NOT_SOLVED':
      if (item.closed) return { tone: 'RED', text: t.returned, remark: null };
      return { tone: 'RED', text: t.redo, remark: verdict === 'INCORRECT' ? comment : null };
    case 'SKIPPED':
      return { tone: 'muted', text: t.skipped, remark: verdict === 'UNCERTAIN' ? null : comment };
  }
  if (!submission || verdict === null) return null;
  if (verdict === 'CORRECT') return { tone: 'muted', text: t.correct, remark: comment };
  if (verdict === 'INCORRECT') return { tone: 'RED', text: t.redo, remark: comment };
  // Accepted without a check «Проверит учитель» says it all: the reason may be any of three, the AI is off, he has not allowed it, its checks of the
  // day are over (100 §3.1). Of a photo nobody could read one line does, too, in place of the site's «Покажи его учителю»: that has been done already.
  return { tone: 'waiting', text: submission.checkSkipped ? t.teacher : t.unclear, remark: null };
}

/**
 * The numbers that are solved in a homework, by id. One of them stood on the lesson as if nothing had been done, or under
 * «Перерешай», a minute after the homework had counted it.
 */
export function solvedInHomeworks(homeworks: readonly { numbers: readonly { homeworkNumberId: string; status: HomeworkNumberStatus | null }[] }[]): ReadonlySet<string> {
  return new Set(
    homeworks.flatMap((homework) => homework.numbers.filter((number) => number.status === 'GREEN' || number.status === 'YELLOW').map((number) => number.homeworkNumberId)),
  );
}

/**
 * Why the check of the latest hand-in broke off — while nobody has judged the number: under the teacher's «Перерешай» the old
 * «проверка шла слишком долго, запусти её ещё раз» sent the student after a button that is not there.
 */
export function lessonFailure(item: Pick<LessonItemDto, 'result' | 'submission'>): LessonSubmissionDto | null {
  return item.result === null && item.submission?.status === 'FAILED' ? item.submission : null;
}

/** The hand-in is with the teacher: its tile is outlined, as in the scale of the class he sees. */
export function waitsForTeacher(item: Pick<LessonItemDto, 'result' | 'submission'>): boolean {
  return item.result === null && item.submission?.status === 'DONE' && item.submission.verdict === 'UNCERTAIN';
}

/**
 * Nothing is left for him to hand in: every number he sees is closed or waits for the teacher. Then the end of the lesson is no alarm — in yellow
 * «Доделать и сдать решения можно до 20:05» stood over a lesson where all had been handed in (Тимур, round 8), and over one whose only red number takes
 * no photo any more (`lessonOutcome`, `returned`). `notSent` — solutions that have not arrived.
 */
export function isAllHandedIn(items: readonly Pick<LessonItemDto, 'result' | 'submission' | 'closed'>[], notSent: number): boolean {
  return notSent === 0 && items.every((item) => item.closed || waitsForTeacher(item));
}

/**
 * Colour of an item's tile in the strip of the live lesson: the teacher's / the check's result as a number
 * status (solved → green, with mistakes → yellow, not solved → red), a wrong latest submission without a
 * result → red, everything else → no mark. A student never sets it.
 */
export function lessonTileStatus(item: Pick<LessonItemDto, 'result' | 'submission'>): HomeworkNumberStatus | null {
  if (item.result === 'SOLVED') return 'GREEN';
  if (item.result === 'PARTIAL') return 'YELLOW';
  if (item.result === 'NOT_SOLVED') return 'RED';
  if (item.result === 'SKIPPED') return null;
  const submission = item.submission;
  return submission && submission.status === 'DONE' && submission.verdict === 'INCORRECT' ? 'RED' : null;
}

/** Items shown in the strip: the main part, and the extra part once it is unlocked. */
export function visibleLessonItems(parts: LessonParts): LessonItemDto[] {
  return parts.extraUnlocked ? [...parts.main, ...parts.extra] : parts.main;
}

/** A number on the lesson that is on, for the pages that are not of the lesson: the extra part is not named before it opens. */
export function liveItemOf(lesson: Pick<ActiveLessonDto, 'items' | 'closesAt'> | null | undefined, homeworkNumberId: string | undefined, nowMs: number): LessonItemDto | null {
  if (!lesson || homeworkNumberId === undefined || isoMs(lesson.closesAt) <= nowMs) return null;
  return visibleLessonItems(lessonParts(lesson.items)).find((item) => item.homeworkNumberId === homeworkNumberId) ?? null;
}

/** An average letter of the 13-pt line over the numbers, in points. */
const BAR_LETTER = 6.6;
/** The two glyphs with their gaps, and the air between the parts of that line. */
const BAR_GLYPHS = 34;
const BAR_GAPS = 24;

/**
 * Whether the figures stand beside the time over the numbers of a lesson, on a phone. Asked of the longest they may get, not of what stands
 * there now: «In progress until 18:20 · 50 min left» left room for «0/3» alone, and the first number that waited for the teacher moved the
 * tiles down a line. Where they do not all fit they have a line of their own from the start. `room` — the width of the page's column.
 */
export function figuresBesideTime(texts: { time: string; waits: string; figure: string }, room: number, scale: number): boolean {
  const letters = texts.time.length + texts.waits.length + texts.figure.length;
  return letters * BAR_LETTER * scale + BAR_GLYPHS + BAR_GAPS <= room;
}

/** From this width a phone has four tiles in a row, on a narrower one three. */
const FOUR_TILES_WINDOW = 390;

/**
 * How the numbers of a lesson stand on a phone. All of them at once where they fit into two rows, the lock of the extra part included: the
 * last one and the lock lay past the edge of the strip, and nobody looked for them. More — the strip: many numbers never grow the
 * page. The number of columns depends on the window alone, so a mark moves nothing. Null — the strip.
 */
export function lessonGridColumns(tiles: number, windowWidth: number): 3 | 4 | null {
  const columns = windowWidth >= FOUR_TILES_WINDOW ? 4 : 3;
  return tiles <= 2 * columns ? columns : null;
}

/** So much of the next tile is seen at the edge of the strip: a sign that it goes on. */
const PEEK = 12;

/**
 * Where the strip of tiles comes to rest: `x`, or a little further when the edge of the screen falls between two tiles — the last one
 * then stood flush with it, as if there was nothing more. `tiles` — their widths, all of them.
 */
export function stripRest(x: number, strip: { width: number; edge: number; gap: number; tiles: readonly number[] }): number {
  const { width, edge, gap, tiles } = strip;
  let left = edge;
  for (const tile of tiles) {
    const seen = x + width - left;
    // The first tile the edge of the screen hides something of.
    if (left + tile > x + width) return seen < PEEK ? x + PEEK - seen : x;
    left += tile + gap;
  }
  return x;
}

export type LessonPlanGroup = {
  /** Null when the group goes on with the topic of the one before it (the extra part of the same topic). */
  topicTitle: string | null;
  items: [LessonItemDto, ...LessonItemDto[]];
};

/**
 * The plan of the lesson by topic: inside the main part, and apart from it inside the extra one, all the numbers of a topic stand under
 * its name, said once — of 204, 312, 207 it was said twice (Софья). The groups follow the first number of each, and the numbers keep
 * the order of the lesson.
 */
export function planGroups(items: readonly LessonItemDto[]): LessonPlanGroup[] {
  const groups = new Map<string, LessonPlanGroup>();
  let lastTopicId: string | null = null;
  for (const item of items) {
    const key = `${item.isExtra ? 'extra' : 'main'} ${item.topicId}`;
    const group = groups.get(key);
    if (group) {
      group.items.push(item);
      continue;
    }
    groups.set(key, { topicTitle: lastTopicId === item.topicId ? null : item.topicTitle, items: [item] });
    lastTopicId = item.topicId;
  }
  return [...groups.values()];
}

/** The items that wait for the STUDENT (site `openLessonWork`): not handed in, or «не решил» and not handed in again. */
function waitingForStudent(items: readonly LessonItemDto[]): LessonItemDto[] {
  const states = items.map((item) => ({
    item,
    isExtra: item.isExtra,
    result: item.result,
    latestVerdict: item.submission?.status === 'DONE' ? item.submission.verdict : null,
    checkSkipped: item.submission?.checkSkipped === true,
    // A failed check is the student's move again: nothing of it is with the teacher.
    submissionStatus: item.submission && item.submission.status !== 'FAILED' ? item.submission.status : null,
  }));
  return openLessonWork(states).map((state) => state.item);
}

/**
 * The item whose card is shown: the picked one while it is still visible, else the first that waits for the student —
 * a number handed in without a check may be handed in again, but there is nothing to do there — else the first that can
 * be submitted now, else the first that is not closed, else the first.
 */
export function pickLessonItemId(items: readonly LessonItemDto[], pickedId: string | null): string | null {
  if (pickedId && items.some((item) => item.id === pickedId)) return pickedId;
  const open = waitingForStudent(items).find((item) => item.canSubmit);
  return (open ?? items.find((item) => item.canSubmit) ?? items.find((item) => !item.closed) ?? items[0])?.id ?? null;
}

/** The hand-in made last in this lesson, wherever it was made (this tab, the whiteboard); null — none yet. */
export function latestHandIn(items: readonly Pick<LessonItemDto, 'id' | 'submission'>[]): { itemId: string; atMs: number } | null {
  let latest: { itemId: string; atMs: number } | null = null;
  for (const { id, submission } of items) {
    if (!submission) continue;
    const atMs = isoMs(submission.submittedAt);
    if (latest === null || atMs > latest.atMs) latest = { itemId: id, atMs };
  }
  return latest;
}

export function hasRunningSubmission(items: readonly Pick<LessonItemDto, 'submission'>[]): boolean {
  return items.some((item) => isCheckRunning(item.submission?.status));
}

function sameSubmission(left: LessonSubmissionDto | null, right: LessonSubmissionDto | null): boolean {
  if (left === null || right === null) return left === right;
  return (
    left.id === right.id &&
    left.status === right.status &&
    left.verdict === right.verdict &&
    left.comment === right.comment &&
    left.errorCode === right.errorCode &&
    left.checkSkipped === right.checkSkipped &&
    left.checkedAt === right.checkedAt
  );
}

/**
 * The fresh submission of an item was read on the server BEFORE the one the screen already shows: a /state
 * answer that left before this device sent a new photo (or before a newer read landed). Submissions of
 * one item only move forward — a later `submittedAt`, or the same submission from running to finished.
 */
export function isOlderSubmission(fresh: LessonSubmissionDto | null, cached: LessonSubmissionDto | null): boolean {
  if (!cached) return false;
  if (!fresh) return true;
  if (fresh.id !== cached.id) return isoMs(fresh.submittedAt) < isoMs(cached.submittedAt);
  return !isCheckRunning(cached.status) && isCheckRunning(fresh.status);
}

/**
 * Merges a `/state` poll into the lesson. `resultChanged` — an item result differs (lesson results are
 * mirrored into number statuses, so homework queries become stale); `changed` — anything differs at all.
 */
export function applyLessonState(
  lesson: GetLessonResponse,
  state: LessonStateResponse,
): { next: GetLessonResponse; changed: boolean; resultChanged: boolean } {
  if (!lesson.active) return { next: lesson, changed: false, resultChanged: false };
  const byId = new Map(state.items.map((item) => [item.id, item]));
  let changed = false;
  let resultChanged = false;
  const items = lesson.active.items.map((item) => {
    const found = byId.get(item.id);
    if (!found) return item;
    let fresh = found;
    if (isOlderSubmission(found.submission, item.submission)) {
      // A stale answer must not bring the previous submission back (and with it an enabled «Пересдать»):
      // the item keeps its submission and the flags that go with it, so the poll keeps following it.
      // A result the teacher set meanwhile still comes through, and closes the item with it.
      const resultMoved = found.result !== item.result;
      const closed = resultMoved ? found.closed : item.closed;
      const passed = resultMoved ? found.passed : item.passed;
      fresh = { ...found, submission: item.submission, closed, passed, canSubmit: closed ? false : item.canSubmit };
    }
    const same =
      fresh.result === item.result &&
      fresh.closed === item.closed &&
      fresh.canSubmit === item.canSubmit &&
      fresh.passed === item.passed &&
      sameSubmission(fresh.submission, item.submission);
    if (same) return item;
    changed = true;
    if (fresh.result !== item.result) resultChanged = true;
    return { ...item, result: fresh.result, submission: fresh.submission, closed: fresh.closed, canSubmit: fresh.canSubmit, passed: fresh.passed };
  });
  if (!changed) return { next: lesson, changed: false, resultChanged: false };
  return { next: { ...lesson, active: { ...lesson.active, items } }, changed, resultChanged };
}

/**
 * Which items' checks ended since the last call. `running` maps an item id to the submission seen
 * `PENDING` / `CHECKING` on this screen; an item whose submission is finished now (DONE / FAILED) and was
 * seen running is reported once. A submission that was already finished when the screen opened is not
 * reported — only a change the student is waiting for.
 */
export function trackLessonOutcomes(
  running: ReadonlyMap<string, string>,
  items: readonly Pick<LessonItemDto, 'id' | 'submission'>[],
): { running: Map<string, string>; finished: string[] } {
  const next = new Map<string, string>();
  const finished: string[] = [];
  for (const item of items) {
    const submission = item.submission;
    if (submission && isCheckRunning(submission.status)) next.set(item.id, submission.id);
    else if (submission && running.has(item.id)) finished.push(item.id);
  }
  return { running: next, finished };
}

/**
 * A submission was accepted: the item shows it and cannot be submitted again for now. One accepted without an AI check
 * is finished already — what follows from it (`canSubmit`, `passed`, the lock of the extra part) is the server's to say
 * (`getLiveLessonState`). «Не решил» is of the solution before it: the server takes it off with one that no check will answer, and until that was
 * read again «Перерешай» stood in red for three seconds over a photo that had just gone (Софья, round 10).
 */
export function applySubmission(lesson: GetLessonResponse, submission: LessonSubmissionDto): GetLessonResponse {
  if (!lesson.active) return lesson;
  const items = lesson.active.items.map((item) =>
    item.id === submission.itemId
      ? { ...item, submission, canSubmit: false, result: submission.checkSkipped && item.result === 'NOT_SOLVED' ? null : item.result }
      : item,
  );
  return { ...lesson, active: { ...lesson.active, items } };
}

// ───────────────────────────── lesson timers (03 §5.3) ─────────────────────────────
// The server clock itself (`serverClockOffset`) lives in `@/domain/server-clock`.

/** Grace added to the lesson's start and end moments before the screen re-reads the lesson (the site's 1000 ms). */
export const LESSON_EDGE_GRACE_MS = 1000;

/** `setTimeout` cannot wait longer than this. */
export const MAX_TIMER_DELAY_MS = 2 ** 31 - 1;

/**
 * Milliseconds until the screen must re-read the lesson because `moment` (its start or its scheduled end)
 * has passed on the server clock; 0 when it already has. null — the date is unusable or too far for a timer.
 */
export function delayUntilLessonEdge(moment: string, serverNowMs: number): number | null {
  const at = Date.parse(moment);
  if (!Number.isFinite(at) || !Number.isFinite(serverNowMs)) return null;
  const delay = Math.max(0, at + LESSON_EDGE_GRACE_MS - serverNowMs);
  return delay <= MAX_TIMER_DELAY_MS ? delay : null;
}

/** Whole seconds until `moment` on the server clock, never negative. */
export function secondsUntil(moment: string, serverNowMs: number): number {
  const at = Date.parse(moment);
  if (!Number.isFinite(at)) return 0;
  return Math.max(0, Math.ceil((at - serverNowMs) / 1000));
}

// ───────────────────────────── runtime switches ─────────────────────────────

/**
 * How often an open homework is read again while the AI is off for everybody (`aiMode` «off» with `aiOff` null): the switch may come back by itself,
 * an answer of a person does not (100 §5.5).
 * SPEC-GAP: the spec gives the flag but no refresh rule; the site re-reads its lesson page every 30 s
 * around the start (`LESSON_START_CHECK_INTERVAL_MS`), the same interval is used here.
 */
export const UNAVAILABLE_RECHECK_MS = 30_000;

/**
 * While the lesson's set is still empty, or a request to join waits for the teacher, the tab re-reads the
 * lesson this often (site `setInterval(router.refresh, 15_000)`; 91 §2.2 item 6): realtime may not reach a
 * phone, and the set or the approval must appear by itself.
 */
export const LESSON_WAIT_REFETCH_MS = 15_000;

// ───────────────────────────── what lies over a page ─────────────────────────────

/** How much of the page's lower end is covered for a part that stands there, all in points of the window. */
export type CoveredBy = (part: { top: number; bottom: number }, pageBottom: number) => number;

/** Under the dock, and under the floating window of a call when it lies on the part. */
export function coveredByWindow(dockInset: number, window: { top: number; bottom: number } | null): CoveredBy {
  return (part, pageBottom) => (window && part.top < window.bottom && part.bottom > window.top ? Math.max(dockInset, pageBottom - window.top) : dockInset);
}

// ───────────────────────────── photos ─────────────────────────────

/** Photos shown before «Показать все фото» (site `COLLAPSED_LIMIT`). */
export const GALLERY_COLLAPSED_LIMIT = 12;

/** The batches cut to the first `limit` photos, newest batch first as the server sends them. */
export function collapseGallery<T extends { photos: readonly unknown[] }>(batches: readonly T[], limit: number): T[] {
  const shown: T[] = [];
  let left = limit;
  for (const batch of batches) {
    if (left <= 0) break;
    shown.push(batch.photos.length <= left ? batch : { ...batch, photos: batch.photos.slice(0, left) });
    left -= batch.photos.length;
  }
  return shown;
}

/** Free slots of a batch: `max − attached − being uploaded or not sent`, never negative. */
export function freePhotoSlots(max: number, attached: number, pending = 0): number {
  return Math.max(0, max - attached - pending);
}
