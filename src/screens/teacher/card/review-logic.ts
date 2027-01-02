// Pure rules of the "Homework review" segment of the student card (docs/spec/04-teacher-students.md S4,
// §2.3 "Derived on the client", §4.3). No React, no RN imports — unit-tested in
// tests/teacher-card.test.ts.
import type {
  HomeworkMarkSeen,
  HomeworkNumberStatus,
  HomeworkPhotoGallery,
  HomeworkPhotoRef,
  ProgressHistoryEntry,
  SolutionVerdict,
  TeacherHomeworkAssignment,
  TeacherHomeworkCheck,
  TeacherHomeworkCheckResult,
  TeacherHomeworkNumber,
  TeacherStudentHomeworks,
} from '@/api/types';
import { byNewestDone } from '@/domain/done-homeworks';
import { FOLDED_LIST_STEP, nextFoldedShow } from '@/domain/folded-list';
import { isSentLate } from '@/domain/homework-photos';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { groupByStatus, type FocusNumber, type StatusKey } from '@/domain/number-focus';
import { zonedDayNumber, type DisplayZone } from '@/domain/time-zone';
import { format, type Dictionary } from '@/lib/i18n';

const NONE: readonly string[] = [];

export type StatusChangeEntry = { homeworkNumberId: string; status: HomeworkNumberStatus | null };

/** What goes with a mark made on this card: the homework and the time of the newest photo shown there (99 §5.2). */
export function markSeenOf(assignment: { id: string; photoGallery: Pick<HomeworkPhotoGallery, 'newestAt'> }): HomeworkMarkSeen {
  return { assignmentId: assignment.id, photosSeenAt: assignment.photoGallery.newestAt };
}

/** Attached photos the teacher has not marked by yet. */
export function photosWait(gallery: Pick<HomeworkPhotoGallery, 'pending' | 'reviewedAt'>): boolean {
  return gallery.pending.length > 0 && gallery.reviewedAt === null;
}

/**
 * Whose turn it is with the attached photos: the AI is reading them (`running`, `at` — when they were sent to it), or nobody is — its
 * check broke off or was never asked for (`waits`, `at` — when the last of them came). The site calls both «Ждут проверки», and a
 * teacher sat down to photos the AI answered a minute later. Null — nothing is attached, or he has marked after them.
 */
export type AttachedPhotos = { state: 'running' | 'waits'; at: string | null };

export function attachedPhotos(assignment: {
  photoGallery: Pick<HomeworkPhotoGallery, 'pending' | 'reviewedAt' | 'newestAt'>;
  checks: readonly Pick<TeacherHomeworkCheck, 'status' | 'photos' | 'createdAt'>[];
}): AttachedPhotos | null {
  const { photoGallery: gallery, checks } = assignment;
  if (!photosWait(gallery)) return null;
  const attached = new Set(gallery.pending.map((photo) => photo.fileId));
  const run = checks.find((check) => (check.status === 'PENDING' || check.status === 'CHECKING') && check.photos.some((photo) => attached.has(photo.fileId)));
  return run ? { state: 'running', at: run.createdAt } : { state: 'waits', at: gallery.newestAt };
}

// ───────────────────────────── a mark that was not saved ─────────────────────────────

/** The key of a lost mark of a homework: its card says how many there are, and a retry says what was seen there. */
export function lostMarkKey(assignmentId: string, homeworkNumberId: string): string {
  return `${assignmentId}|${homeworkNumberId}`;
}

export function lostMarkOf({ key }: { key: string }): { assignmentId: string; homeworkNumberId: string } {
  const [assignmentId = '', homeworkNumberId = ''] = key.split('|');
  return { assignmentId, homeworkNumberId };
}

/** What of a homework was not saved, by number: `null` — the mark was to be taken off. */
export type LostHere = ReadonlyMap<string, string | null>;
export const NOTHING_LOST: LostHere = new Map();

export function lostHere(marks: readonly { key: string; value: string | null }[], assignmentId: string): LostHere {
  const here = marks.filter((mark) => lostMarkOf(mark).assignmentId === assignmentId);
  return here.length === 0 ? NOTHING_LOST : new Map(here.map((mark) => [lostMarkOf(mark).homeworkNumberId, mark.value]));
}

// ───────────────────────────── a doubt of the AI ─────────────────────────────

type Checked = Pick<TeacherHomeworkAssignment, 'numbers' | 'checks'>;

/** Ids of the numbers of ONE homework that carry a mark older than the AI's doubt about them (`doubtCandidates`, `isDoubtOpen`). */
export type OpenDoubts = ReadonlySet<string>;
export const NO_DOUBTS: OpenDoubts = new Set();

/** A marked number the freshest check that read it could not judge: whether the mark came after that check only the history says. */
export type DoubtCandidate = { assignmentId: string; homeworkNumberId: string; checkId: string; checkedAt: string };

/**
 * The numbers whose history has to be asked for. An answer of a teacher closes a doubt, and so does a repeated mark of the same
 * colour; a red mark that was there before the check does not, or the overview says «на проверку» of a homework in which nothing
 * waits. Each number is asked of the FRESHEST check that read it, as its verdict is (`freshestVerdicts`): photos come in batches, and the check
 * of the next page dropped the doubt about the page before (Игорь, round 9) — the overview looks at the last check alone and may say less
 * than the card. A finished homework is not asked about, as on the overview. There are one or two such numbers in a class.
 */
export function doubtCandidates(assignments: readonly (Checked & Counted & Pick<TeacherHomeworkAssignment, 'id'>)[]): DoubtCandidate[] {
  return assignments.flatMap((assignment) => {
    if (isAssignmentCompleted(assignment)) return [];
    const judged = freshestChecks(assignment.checks);
    return assignment.numbers.flatMap(({ homeworkNumberId, number, status }) => {
      const last = judged.get(number);
      if (status === null || last?.result.verdict !== 'UNCERTAIN' || !last.check.checkedAt) return [];
      return [{ assignmentId: assignment.id, homeworkNumberId, checkId: last.check.id, checkedAt: last.check.checkedAt }];
    });
  });
}

/** The doubts a mark of this number answers, in every homework it is in: `doubtKey` of the check that read it last there. */
export function doubtsAnswered(assignments: readonly Checked[], homeworkNumberId: string): string[] {
  return assignments.flatMap(({ numbers, checks }) => {
    const number = numbers.find((entry) => entry.homeworkNumberId === homeworkNumberId)?.number;
    const last = number === undefined ? undefined : freshestChecks(checks).get(number);
    return last ? [doubtKey({ checkId: last.check.id, homeworkNumberId })] : [];
  });
}

/** One doubt: a number may be in two homeworks, and a later check may doubt it again. */
export function doubtKey(doubt: Pick<DoubtCandidate, 'checkId' | 'homeworkNumberId'>): string {
  return `${doubt.checkId}|${doubt.homeworkNumberId}`;
}

/** No mark has been written since the check: the rule of the overview (`countHomeworkReview`, the time of the status). */
export function isDoubtOpen(checkedAt: string, history: readonly Pick<ProgressHistoryEntry, 'createdAt' | 'decision'>[]): boolean {
  const written = (entry: Pick<ProgressHistoryEntry, 'decision'>) => entry.decision === 'changed' || entry.decision === 'reaffirmed';
  return !history.some((entry) => written(entry) && Date.parse(entry.createdAt) > Date.parse(checkedAt));
}

/** The AI has given this number up to the teacher, and he has not answered yet. */
export function numberWaits(number: Pick<TeacherHomeworkNumber, 'homeworkNumberId' | 'status'>, verdict: SolutionVerdict | undefined, doubts: OpenDoubts): boolean {
  return number.status === null ? verdict === 'UNCERTAIN' : doubts.has(number.homeworkNumberId);
}

/**
 * It was sent in time, nobody has looked at it, and its deadline is over: it waits for the teacher as a whole (100 §3.1) — neither «просрочено»
 * nor «не начато», whether the AI may look at it or not. How many of its numbers — `homeworkWaits`.
 */
export function waitsWhole(assignment: Counted & Pick<TeacherHomeworkAssignment, 'deadlineAt' | 'handedIn'>, now: number): boolean {
  return assignment.handedIn && !isAssignmentCompleted(assignment) && assignment.deadlineAt !== null && Date.parse(assignment.deadlineAt) < now;
}

/**
 * What of a homework really waits for the teacher: the numbers the AI could not judge, and attached photos nobody has looked
 * at. A red number alone is no reason — the student is at work on it. One that was sent in time and not looked at waits as a whole once its
 * deadline is over: every number that is not solved (100 §3.1). The overview counts the same.
 */
export function homeworkWaits(
  assignment: Checked & Counted & Pick<TeacherHomeworkAssignment, 'deadlineAt' | 'handedIn'> & { photoGallery: Pick<HomeworkPhotoGallery, 'pending' | 'reviewedAt' | 'newestAt'> },
  doubts: OpenDoubts = NO_DOUBTS,
  now: number = Date.now(),
): { numbers: number; photos: AttachedPhotos | null } {
  if (waitsWhole(assignment, now)) {
    return { numbers: assignment.totalNumbers - assignment.solvedCount, photos: attachedPhotos(assignment) };
  }
  const verdicts = freshestVerdicts(assignment.checks);
  return {
    numbers: assignment.numbers.filter((number) => numberWaits(number, verdicts.get(number.number)?.verdict, doubts)).length,
    photos: attachedPhotos(assignment),
  };
}

/**
 * The homework a row of «Требует внимания» with «на проверку» is about: the first of the current ones with numbers that wait for a mark, else the
 * first whose photos nobody has looked at. Null — what waits is a number of a lesson: the page opens at its top, where the way to it stands.
 * `active` — their ids in the order of the page.
 */
export function waitingHomework(
  assignments: readonly (Parameters<typeof homeworkWaits>[0] & Pick<TeacherHomeworkAssignment, 'id'>)[],
  active: readonly string[],
  doubts: ReadonlyMap<string, OpenDoubts>,
  now: number,
): string | null {
  const waits = active.flatMap((id) => {
    const assignment = assignments.find((entry) => entry.id === id);
    return assignment ? [{ id, ...homeworkWaits(assignment, doubts.get(id) ?? NO_DOUBTS, now) }] : [];
  });
  return (waits.find((entry) => entry.numbers > 0) ?? waits.find((entry) => entry.photos?.state === 'waits'))?.id ?? null;
}

const VERDICT_STATUS: Record<SolutionVerdict, HomeworkNumberStatus | null> = { CORRECT: 'GREEN', INCORRECT: 'RED', UNCERTAIN: null };

/**
 * Whose word stands beside a number: the AI's while its verdict is all there is — a verdict sets the colour itself — and the
 * teacher's, the status, once the two differ. Null — nobody has said anything.
 */
export function numberWord(status: HomeworkNumberStatus | null, verdict: SolutionVerdict | null): 'ai' | 'teacher' | null {
  if (status === null || (verdict !== null && VERDICT_STATUS[verdict] === status)) return verdict === null ? null : 'ai';
  return 'teacher';
}

/** A mark the freshest check that judged its number may not have made: whose mark it is only the history says. */
export type Contested = { checkId: string; homeworkNumberId: string; status: HomeworkNumberStatus; checkedFrom: string };

/** So many histories are read for the captions of one homework: of forty numbers a check has left to the teacher every one may have a mark. */
const CONTESTED_ASKED = 6;

/**
 * The numbers whose history has to be asked for before «Проверили ИИ и учитель» is said over the photos: those the AI left to the teacher and
 * that have a mark now — he has decided, and «Проверил ИИ» over his own mark was not true (promised in round 6) — and those whose mark is not the
 * word of the AI. A check never lowers a mark and gives a number that was red before a yellow one (`getStatusForAiVerdict`), so «верно» beside yellow
 * may be its own, and «неверно» beside a solved number a mark it has only left alone. The surest go first, for not more than six are asked about.
 */
export function contestedMarks({ numbers, checks }: Checked): Contested[] {
  const marks = new Map(numbers.map((number) => [number.number, number] as const));
  const judged = new Set<string>();
  const found = checks.flatMap((check) => {
    if (check.status !== 'DONE') return [];
    return check.results.flatMap(({ number, verdict }) => {
      if (judged.has(number)) return [];
      judged.add(number);
      const mark = marks.get(number);
      if (!mark || mark.status === null) return [];
      if (VERDICT_STATUS[verdict] === mark.status) return [];
      const isSure = verdict === 'UNCERTAIN' || (verdict === 'CORRECT') === (mark.status === 'RED');
      return [{ isSure, contested: { checkId: check.id, homeworkNumberId: mark.homeworkNumberId, status: mark.status, checkedFrom: check.createdAt } }];
    });
  });
  return [...found.filter((mark) => mark.isSure), ...found.filter((mark) => !mark.isSure)].slice(0, CONTESTED_ASKED).map((mark) => mark.contested);
}

/** The mark that stands was written by a teacher, in the homework or on a lesson, after the check had begun. `history` — the newest first. */
export function isCorrection({ status, checkedFrom }: Contested, history: readonly Pick<ProgressHistoryEntry, 'createdAt' | 'decision' | 'source' | 'status'>[]): boolean {
  const last = history.find((entry) => entry.decision === 'changed' || entry.decision === 'reaffirmed');
  return last !== undefined && (last.source === 'teacher' || last.source === 'lesson_teacher') && last.status === status && Date.parse(last.createdAt) > Date.parse(checkedFrom);
}

type Counted = Pick<TeacherHomeworkAssignment, 'totalNumbers' | 'solvedCount'>;

/** Completed ⇔ the homework has numbers and every one of them is green or yellow. */
export function isAssignmentCompleted(assignment: Counted): boolean {
  return assignment.totalNumbers > 0 && assignment.solvedCount === assignment.totalNumbers;
}

export function unmarkedCount(assignment: Pick<TeacherHomeworkAssignment, 'totalNumbers' | 'markedCount'>): number {
  return Math.max(0, assignment.totalNumbers - assignment.markedCount);
}

/** The newest finished check (the «Последняя автопроверка» line, the "current" check of the history). */
export function latestDoneCheck(checks: readonly TeacherHomeworkCheck[]): TeacherHomeworkCheck | null {
  return checks.find((check) => check.status === 'DONE') ?? null;
}

/** Of every number the FRESHEST finished check that judged it, and what it said. Checks come newest first. */
function freshestChecks(checks: readonly TeacherHomeworkCheck[]): Map<string, { check: TeacherHomeworkCheck; result: TeacherHomeworkCheckResult }> {
  const byNumber = new Map<string, { check: TeacherHomeworkCheck; result: TeacherHomeworkCheckResult }>();
  for (const check of checks) {
    if (check.status !== 'DONE') continue;
    for (const result of check.results) if (!byNumber.has(result.number)) byNumber.set(result.number, { check, result });
  }
  return byNumber;
}

/**
 * The verdict of every number from the FRESHEST finished check that judged it (the site's `aiByNumber`).
 * Photos are sent in batches and one check covers only part of a homework: taking the latest check alone
 * would drop the verdicts, comments and flags of the numbers of an earlier batch.
 */
export function freshestVerdicts(checks: readonly TeacherHomeworkCheck[]): Map<string, TeacherHomeworkCheckResult> {
  return new Map([...freshestChecks(checks)].map(([number, { result }]) => [number, result]));
}

/** Results of a check that carry the "instruction aimed at the AI" flag (the banner above the card). */
export function injectionResults(check: TeacherHomeworkCheck | null): TeacherHomeworkCheckResult[] {
  return check?.results.filter((result) => result.injectionSuspected) ?? [];
}

export function hasResultDiagnostics(result: Pick<TeacherHomeworkCheckResult, 'copySuspected' | 'injectionSuspected'>): boolean {
  return result.copySuspected || result.injectionSuspected;
}

/** The "lesson mode" switch is shown only when some check of some homework has staff-only diagnostics. */
export function hasDiagnostics(assignments: readonly Pick<TeacherHomeworkAssignment, 'checks'>[]): boolean {
  return assignments.some((assignment) => assignment.checks.some((check) => check.results.some(hasResultDiagnostics)));
}

export function countVerdicts(results: readonly Pick<TeacherHomeworkCheckResult, 'verdict'>[]): Record<SolutionVerdict, number> {
  const counts: Record<SolutionVerdict, number> = { CORRECT: 0, INCORRECT: 0, UNCERTAIN: 0 };
  for (const result of results) counts[result.verdict] += 1;
  return counts;
}

/** Ids of the numbers the teacher has marked while the page is open. */
export type MarkedHere = ReadonlySet<string>;
export const NOTHING_MARKED: MarkedHere = new Set();

/** The questions of a student the teacher has read, their texts by number id: one that was written anew is unread again. */
export type ReadQuestions = Readonly<Record<string, string>>;
export const NOTHING_READ: ReadQuestions = {};

/** Of an older homework only the questions about unsolved numbers are raised: its solved ones are history. */
const SOLVED_QUESTION_MS = 30 * 24 * 60 * 60_000;

/** What the teacher has done with the questions, and whether the homework is fresh enough to ask about its solved numbers. */
export type QuestionView = { marked?: MarkedHere; read?: ReadQuestions; fresh?: boolean };

export function isFreshHomework(assignment: Pick<TeacherHomeworkAssignment, 'createdAt'>, now: number): boolean {
  return now - Date.parse(assignment.createdAt) <= SOLVED_QUESTION_MS;
}

type Asked = Pick<TeacherHomeworkNumber, 'homeworkNumberId' | 'note' | 'status'>;

/**
 * The student has asked something the teacher has to know of: about a number that is still to be solved — always; about a solved one
 * until he has read it. The AI colours a number the moment it is handed in, so a question sent with a right solution was settled
 * before anybody had seen it. One he has marked just now keeps it until he leaves: the two lines that went out with the mark brought
 * the next number under his finger.
 */
export function hasQuestion(number: Asked, { marked = NOTHING_MARKED, read = NOTHING_READ, fresh = true }: QuestionView = {}): boolean {
  const text = number.note.trim();
  if (text === '') return false;
  if (!isCountedAsSolved(number.status) || marked.has(number.homeworkNumberId)) return true;
  return fresh && read[number.homeworkNumberId] !== text;
}

/** A question about a number that is not solved makes a row of it; a solved one stays a tile, and the link of the card leads to it. */
function asksUnsolved(number: Asked): boolean {
  return number.note.trim() !== '' && !isCountedAsSolved(number.status);
}

/**
 * The numbers of a homework that stand as rows with their marks, in its own order; the others are tiles. Once there is a photo
 * to mark by, that is every number that is not solved — also one the check has not found, or the homework would say that there
 * is nothing to do while a number of it has no mark. But not one that is not handed in yet (`unfoundNumbers`): of a homework of forty numbers
 * eleven were sent, and the other twenty-nine were as many rows with three buttons, six screens of them (Игорь, round 9). A red one is a row all the
 * same: it has a mark of an older work, and a red tile under «Ещё не сдано» was asked «сдал или решил неверно?» (Анна, round 9); the row says both — and
 * stands after the others, for a homework made of old mistakes has many of them, and only the first rows are shown. A doubt of the AI and a question about
 * an unsolved number are rows at any time.
 */
export function rowNumberIds(assignment: Checked & { photoGallery: Pick<HomeworkPhotoGallery, 'total'> }, doubts: OpenDoubts = NO_DOUBTS, notSent: readonly string[] = NONE): string[] {
  const verdicts = freshestVerdicts(assignment.checks);
  const photos = assignment.photoGallery.total > 0;
  const sent: string[] = [];
  const older: string[] = [];
  for (const number of assignment.numbers) {
    const missing = notSent.includes(number.number);
    if (numberWaits(number, verdicts.get(number.number)?.verdict, doubts) || asksUnsolved(number) || (photos && !isCountedAsSolved(number.status) && !missing)) {
      sent.push(number.homeworkNumberId);
    } else if (photos && missing && number.status === 'RED') older.push(number.homeworkNumberId);
  }
  return [...sent, ...older];
}

/** The numbers a homework had when its last check was first seen to have ended. */
export type CheckedNumbers = { checkId: string; numbers: readonly string[] };

/**
 * The numbers the last finished check could have found, from what is kept of them (the same object while the check is the same).
 * A check that is seen for the first time after «Изменить с ИИ» has added something: the line of that edit names what it has added — of the
 * numbers it names the removed ones are not here any more. Without it which numbers are new is not known, and only those a check has judged count.
 * Null — no check has ended.
 */
export function checkedNumbers(kept: CheckedNumbers | undefined, assignment: Checked & Pick<TeacherHomeworkAssignment, 'aiEdit'>): CheckedNumbers | null {
  const check = latestDoneCheck(assignment.checks);
  if (!check) return null;
  if (kept?.checkId === check.id) return kept;
  const { aiEdit } = assignment;
  const grown = aiEdit?.status === 'done' && aiEdit.added > 0 && Date.parse(aiEdit.requestedAt) > Date.parse(check.createdAt);
  const all = assignment.numbers.map((number) => number.number);
  if (!grown) return { checkId: check.id, numbers: all };
  const verdicts = freshestVerdicts(assignment.checks);
  const named: readonly string[] = aiEdit.summary?.match(/\d+/g) ?? NONE;
  const added = all.filter((number) => named.includes(number));
  return { checkId: check.id, numbers: all.filter((number) => verdicts.has(number) || (added.length === aiEdit.added && !added.includes(number))) };
}

/** The unsolved numbers no finished check has said a word about, by what stands at them. */
export type UnfoundNumbers = {
  /** «Ещё не сдано». */
  notSent: readonly string[];
  /** «На фото не нашли». */
  notOnPhoto: readonly string[];
  /** «На фото не нашли: …» in the row of the last check: said of that check, whatever has come since. */
  ofCheck: readonly string[];
};

export const NOTHING_UNFOUND: UnfoundNumbers = { notSent: NONE, notOnPhoto: NONE, ofCheck: NONE };

/**
 * «Ещё не сдано» — while there is time to send it, every one of them: the deadline is ahead, or there is none. One page of three was sent, and
 * his teacher read «на фото не нашли» at the other two as something gone wrong, and was led to mark them (Анна, round 8); a number added after the
 * check said nothing at all and was counted «без отметки» (Игорь, round 9). Once the deadline is over — only one that was added after the last
 * photos (`checked`), the others were looked for and «на фото не нашли». Neither while something newer is attached: it may hold them. Nor in
 * a homework no check has ended of: whether a number is on the photos nobody has said.
 */
export function unfoundNumbers(
  assignment: Checked & Pick<TeacherHomeworkAssignment, 'deadlineAt'> & { photoGallery: Pick<HomeworkPhotoGallery, 'pending'> },
  checked: CheckedNumbers | null,
  now: number,
): UnfoundNumbers {
  if (!checked) return NOTHING_UNFOUND;
  const { deadlineAt, photoGallery } = assignment;
  const verdicts = freshestVerdicts(assignment.checks);
  const unfound = assignment.numbers.filter((number) => !isCountedAsSolved(number.status) && !verdicts.has(number.number)).map((number) => number.number);
  const maySend = deadlineAt === null || Date.parse(deadlineAt) > now;
  const known = maySend ? NONE : unfound.filter((number) => checked.numbers.includes(number));
  if (photoGallery.pending.length > 0) return { notSent: NONE, notOnPhoto: NONE, ofCheck: known };
  return { notSent: unfound.filter((number) => !known.includes(number)), notOnPhoto: known, ofCheck: known };
}

/** What stands at a number no check has found: a key of `m.teacher.review`; null — nothing. */
export type MissingWord = 'notOnPhoto' | 'notSentYet' | null;

/**
 * At a number without a mark, and at a red one — the check could not colour it, so its red is of an older work, and beside «на фото не нашли»
 * of the numbers without a mark it read as a verdict (Анна). Not at one he has marked just now.
 */
export function missingWord(
  number: Pick<TeacherHomeworkNumber, 'homeworkNumberId' | 'number' | 'status'>,
  { notSent, notOnPhoto }: Pick<UnfoundNumbers, 'notSent' | 'notOnPhoto'>,
  marked: MarkedHere,
): MissingWord {
  if (number.status !== null && (number.status !== 'RED' || marked.has(number.homeworkNumberId))) return null;
  return notSent.includes(number.number) ? 'notSentYet' : notOnPhoto.includes(number.number) ? 'notOnPhoto' : null;
}

/** A group of «Все номера» of a homework: a status, or `notSent`. */
export type NumbersGroup<T> = { key: StatusKey | 'notSent'; numbers: T[] };

/**
 * «Все номера» in groups: by status, and after the numbers without a mark, which wait for the teacher, those that are not handed in yet — the same word
 * the page has over their tiles: one press on, the same numbers were «Не отмечено · 30», the one that waits for him among them (Игорь, round 9).
 */
export function numbersGroups<T extends FocusNumber & { notSent: boolean }>(numbers: readonly T[]): NumbersGroup<T>[] {
  return groupByStatus(numbers).flatMap(({ status, numbers: all }): NumbersGroup<T>[] => {
    if (status !== 'none') return [{ key: status, numbers: all }];
    return [
      { key: status, numbers: all.filter((number) => !number.notSent) },
      { key: 'notSent' as const, numbers: all.filter((number) => number.notSent) },
    ].filter((group) => group.numbers.length > 0);
  });
}

// ───────────────────────────── what a visit remembers of a homework ─────────────────────────────

/** What the page remembers of a homework from the moment it was opened until the teacher leaves the card (`useCardVisit`). */
export type SeenHomework = {
  /**
   * The numbers that stand as rows (`rowNumberIds`): a marked one stays, or the next one would come under the finger. Not in the
   * state of a panel: a turned tablet draws another one, and 207 stood in the place of the 204 just marked.
   */
  rows: readonly string[];
  /** «Отметки — с прошлых работ…» stands over them. It stays when the first mark is made: its going would move the rows. */
  oldMarks: boolean;
  /** Nobody had looked at its photos: its red numbers are gone through as well (`nextToMark`). */
  unseen: boolean;
};

export type SeenHomeworks = Readonly<Record<string, SeenHomework>>;
export const NOTHING_SEEN: SeenHomeworks = {};

/**
 * The homeworks that are open now, added to what is remembered; the same object while there is nothing new. A number that becomes a row
 * later (a check has ended) joins them, none leaves. `touched` — the homework has been marked on this very page.
 */
export function rememberHomeworks(
  known: SeenHomeworks,
  open: readonly { assignment: Checked & Pick<TeacherHomeworkAssignment, 'id' | 'markedCount' | 'photoGallery'>; doubts: OpenDoubts; notSent?: readonly string[]; touched: boolean }[],
): SeenHomeworks {
  let next = known;
  for (const { assignment, doubts, notSent, touched } of open) {
    const { id, photoGallery: gallery } = assignment;
    const seen = known[id];
    const rows = rowNumberIds(assignment, doubts, notSent);
    const added = seen ? rows.filter((number) => !seen.rows.includes(number)) : rows;
    const unseen = photosWait(gallery);
    if (seen && added.length === 0 && (seen.unseen || !unseen)) continue;
    next = {
      ...next,
      [id]: {
        rows: seen ? [...seen.rows, ...added] : added,
        oldMarks: seen ? seen.oldMarks : gallery.total === 0 && assignment.markedCount > 0 && !touched,
        unseen: unseen || seen?.unseen === true,
      },
    };
  }
  return next;
}

/** What is already done with on this visit, for «Дальше». */
export type MarkingRound = {
  /** `SeenHomework.unseen`. */
  unseen?: boolean;
  /** The numbers marked on this visit, and those «Дальше» has led to or from. */
  done?: ReadonlySet<string>;
  /** `UnfoundNumbers.notSent`: there is nothing to mark them by. */
  notSent?: readonly string[];
};

/**
 * «Дальше»: the next number, in the order of the homework and round its end, that has no mark or whose doubt is open. There is
 * no way on where there are no photos: marks are not made of nothing. Nor to a number the student may still send, unless a doubt of the
 * AI is open at it.
 *
 * After those come the red ones, when the photos had not been looked at yet: the student has solved them again there, one mark closes
 * all the photos, and nothing would call for the others any more. Each once.
 */
export function nextToMark(
  assignment: Checked & { photoGallery: Pick<HomeworkPhotoGallery, 'total'> },
  currentId: string,
  doubts: OpenDoubts = NO_DOUBTS,
  { unseen = false, done = NOTHING_MARKED, notSent = NONE }: MarkingRound = {},
): TeacherHomeworkNumber | null {
  if (assignment.photoGallery.total === 0) return null;
  const at = assignment.numbers.findIndex((number) => number.homeworkNumberId === currentId);
  const after = [...assignment.numbers.slice(at + 1), ...assignment.numbers.slice(0, Math.max(0, at))];
  const sent = after.filter((number) => !notSent.includes(number.number) || doubts.has(number.homeworkNumberId));
  const waits = sent.find((number) => number.status === null || doubts.has(number.homeworkNumberId));
  return waits ?? (unseen ? sent.find((number) => number.status === 'RED' && !done.has(number.homeworkNumberId)) : undefined) ?? null;
}

/**
 * Two presses that ask the server for the same: the second of them is not sent after the first (`@/domain/last-press`). The same colour pressed after a newer
 * photo has come, or in another homework, is another mark: it closes what the teacher has seen there (99 §5.2).
 */
export function sameMark(left: Pick<StatusChangeEntry, 'status'> & { seen: HomeworkMarkSeen }, right: Pick<StatusChangeEntry, 'status'> & { seen: HomeworkMarkSeen }): boolean {
  return left.status === right.status && left.seen.assignmentId === right.seen.assignmentId && left.seen.photosSeenAt === right.seen.photosSeenAt;
}

function percent(done: number, total: number): number {
  return total ? Math.round((done / total) * 100) : 0;
}

/** The homework with the given colours applied to its numbers and every counter recomputed. */
export function applyStatuses(
  assignment: TeacherHomeworkAssignment,
  statuses: Readonly<Record<string, HomeworkNumberStatus | null>>,
): TeacherHomeworkAssignment {
  if (!assignment.numbers.some((number) => number.homeworkNumberId in statuses)) return assignment;
  const numbers = assignment.numbers.map((number) =>
    number.homeworkNumberId in statuses ? { ...number, status: statuses[number.homeworkNumberId] ?? null } : number,
  );
  const greenCount = numbers.filter((number) => number.status === 'GREEN').length;
  const yellowCount = numbers.filter((number) => number.status === 'YELLOW').length;
  const redCount = numbers.filter((number) => number.status === 'RED').length;
  const markedCount = greenCount + yellowCount + redCount;
  const solvedCount = greenCount + yellowCount;
  return {
    ...assignment,
    numbers,
    greenCount,
    yellowCount,
    redCount,
    markedCount,
    solvedCount,
    progressPercent: percent(markedCount, numbers.length),
    solvedPercent: percent(solvedCount, numbers.length),
  };
}

/** The cached response after a status write: a number may sit in several homeworks at once. */
export function patchHomeworkStatuses(data: TeacherStudentHomeworks, changes: readonly StatusChangeEntry[]): TeacherStudentHomeworks {
  if (changes.length === 0) return data;
  const statuses: Record<string, HomeworkNumberStatus | null> = {};
  for (const change of changes) statuses[change.homeworkNumberId] = change.status;
  let touched = false;
  const assignments = data.assignments.map((assignment) => {
    const next = applyStatuses(assignment, statuses);
    if (next !== assignment) touched = true;
    return next;
  });
  return touched ? { ...data, assignments } : data;
}

// ───────────────────────────── placement of the cards ─────────────────────────────

export type ReviewGroup = 'done' | 'active';

/**
 * The natural group of a homework (the site's `assignmentGroup`). Taken from the server's answer (the query cache), not
 * from the colours of writes still in flight: a card stays where it is while its request is on the way.
 */
export function reviewAssignmentGroup(assignment: Counted): ReviewGroup {
  return isAssignmentCompleted(assignment) ? 'done' : 'active';
}

/** Ids of the homework in the order it stands on the screen: the current ones, then those under «Выполненные». */
export type ReviewOrder = { active: readonly string[]; done: readonly string[] };

/**
 * The order from the groups kept since the homework was first seen (`keepFirstSeenGroup`; 93 §2.8.3, 95 §2.7 item 1): a
 * homework that became done while the tab is open stays among the current ones — with the «Выполнено» badge — and in
 * its own place there, although the server now sends it last, until the teacher leaves the screen. [MOBILE] What is done goes back from the
 * newest (`byNewestDone`, one order with the student's): the server's, the nearest deadline first, began with the oldest of a year.
 */
export function reviewOrder(groups: ReadonlyMap<ReviewGroup, readonly Pick<TeacherHomeworkAssignment, 'id' | 'createdAt' | 'deadlineAt'>[]>): ReviewOrder {
  const idsOf = (of: readonly Pick<TeacherHomeworkAssignment, 'id'>[] = []) => of.map((assignment) => assignment.id);
  return { active: idsOf(groups.get('active')), done: idsOf([...(groups.get('done') ?? [])].sort(byNewestDone)) };
}

/**
 * A visit of the student card: the memory of the review groups lives until the teacher leaves (93 §3.7.1 —
 * focus lost, then regained, starts a new one). The file viewer is not leaving: the site opens a photo in a new
 * browser tab (`target="_blank"`) and gives a PDF as a download, so its review page stays. `toViewer` records
 * at the blur whether the card had just asked for the viewer.
 */
export type CardVisit = { focused: boolean; n: number; toViewer: boolean };

export function nextCardVisit(visit: CardVisit, focused: boolean, viewerRequested: boolean): CardVisit {
  if (visit.focused === focused) return visit;
  if (!focused) return { focused, n: visit.n, toViewer: viewerRequested };
  return { focused, n: visit.toViewer ? visit.n : visit.n + 1, toViewer: false };
}

export type ReviewRow =
  /** `folded`: it stands under «Выполненные ДЗ», which already says that it is done. */
  | { kind: 'assignment'; key: string; assignment: TeacherHomeworkAssignment; folded: boolean }
  | { kind: 'completedToggle'; key: string; count: number; open: boolean }
  /** «Показать ещё» under the open fold: the portion it asks for. */
  | { kind: 'completedMore'; key: string; next: number };

/**
 * Rows of the list (04 §4.4) in the order they were first seen in: active homework, then the "Completed (n)" disclosure
 * and, when it is open, its cards — `shown` of them, then the way to more. `assignments` carry the colours of writes still in flight; the places
 * come from `order`.
 */
export function buildReviewRows(assignments: readonly TeacherHomeworkAssignment[], order: ReviewOrder, completedOpen: boolean, shown: number = FOLDED_LIST_STEP): ReviewRow[] {
  const byId = new Map(assignments.map((assignment) => [assignment.id, assignment] as const));
  const rowsOf = (ids: readonly string[], folded: boolean): ReviewRow[] =>
    ids.flatMap((id) => {
      const assignment = byId.get(id);
      return assignment ? [{ kind: 'assignment' as const, key: id, assignment, folded }] : [];
    });
  const active = rowsOf(order.active, false);
  const completed = rowsOf(order.done, true);
  if (completed.length === 0) return active;
  const next = completedOpen ? nextFoldedShow(shown, completed.length) : null;
  return [
    ...active,
    { kind: 'completedToggle', key: 'completed-toggle', count: completed.length, open: completedOpen },
    ...(completedOpen ? completed.slice(0, shown) : []),
    ...(next === null ? [] : [{ kind: 'completedMore' as const, key: 'completed-more', next }]),
  ];
}

/** The portion of a folded part that holds what was led to or opened there: a link to a homework of June finds it under the first thirty. */
export function portionWith(ids: readonly string[], shown: number, held: readonly (string | null | undefined)[]): number {
  return Math.max(shown, ...held.map((id) => (id ? ids.indexOf(id) + 1 : 0)));
}

export function reviewRowIndex(rows: readonly ReviewRow[], assignmentId: string): number {
  return rows.findIndex((row) => row.kind === 'assignment' && row.assignment.id === assignmentId);
}

/**
 * «ДЗ N» is counted when it is shown: cancelled, a homework takes one off every later one of its topic (Игорь had written to a student about «ДЗ 3»,
 * and it became «ДЗ 2», round 9). The numbers that will change, in their order; not of those that have a name of their own.
 */
export function renumberedByCancel(
  assignments: readonly Pick<TeacherHomeworkAssignment, 'id' | 'topicId' | 'orderInTopic' | 'title'>[],
  cancelled: Pick<TeacherHomeworkAssignment, 'topicId' | 'orderInTopic'>,
): number[] {
  return assignments
    .filter((other) => other.topicId === cancelled.topicId && other.orderInTopic > cancelled.orderInTopic && !other.title?.trim())
    .map((other) => other.orderInTopic)
    .sort((left, right) => left - right);
}

/**
 * How the question before a cancel says it. The first homework of a topic has no number (102 · 1.10), so a «ДЗ 2» that becomes the first one loses
 * its own: «ДЗ 2 станет ДЗ 1» would name a homework that is nowhere called so. Null — nothing is renumbered.
 */
export function renumberWords(orders: readonly number[]): 'renumberOne' | 'renumberMany' | 'renumberFirst' | 'renumberFromFirst' | null {
  const [first] = orders;
  if (first === undefined) return null;
  const isMany = orders.length > 1;
  if (first === 2) return isMany ? 'renumberFromFirst' : 'renumberFirst';
  return isMany ? 'renumberMany' : 'renumberOne';
}

/** «3–5» of numbers in a row, else «3, 5». */
export function orderRange(orders: readonly number[]): string {
  const [first = 0] = orders;
  const last = orders.at(-1) ?? first;
  return orders.length > 2 && last - first === orders.length - 1 ? `${first}–${last}` : orders.join(', ');
}

/** Photos that came closer to each other than this were handed in together: the pages of one solution. */
const HAND_IN_GAP_MS = 15 * 60_000;

/**
 * The attached photos by the hand-ins they came with, the newest first and the pages of each in their order; null — of one the time is not known.
 * As they came, the sheet the student has just sent was the last of twenty-six (round 10).
 */
function attachedHandIns({ photos, photoGallery: { pending } }: Pick<TeacherHomeworkAssignment, 'photos' | 'photoGallery'>): { at: number; photos: HomeworkPhotoRef[] }[] | null {
  const moments = new Map(photos.map((photo) => [photo.fileId, Date.parse(photo.createdAt)] as const));
  const handIns: { at: number; photos: HomeworkPhotoRef[] }[] = [];
  const dated = pending.map((photo) => ({ photo, at: moments.get(photo.fileId) ?? Number.NaN }));
  if (dated.some(({ at }) => Number.isNaN(at))) return null;
  for (const { photo, at } of dated.sort((left, right) => left.at - right.at)) {
    const last = handIns.at(-1);
    if (last && at - last.at <= HAND_IN_GAP_MS) {
      last.photos.push(photo);
      last.at = at;
    } else handIns.push({ at, photos: [photo] });
  }
  return handIns.reverse();
}

/** The gallery of a homework with the newest hand-in first: the order of the page, of the viewer and of the window of a number. */
export function orderedGallery(assignment: Pick<TeacherHomeworkAssignment, 'photos' | 'photoGallery'>): HomeworkPhotoGallery {
  const handIns = attachedHandIns(assignment);
  return handIns === null ? assignment.photoGallery : { ...assignment.photoGallery, pending: handIns.flatMap((handIn) => handIn.photos) };
}

/**
 * How many of the attached photos, at the end of `orderedGallery`, came before the day of the newest one: they stand folded under «Сдано раньше
 * (25)», and what has to be looked at now stands alone. None while the teacher has marked after all of them.
 */
export function sentEarlierCount(assignment: Pick<TeacherHomeworkAssignment, 'photos' | 'photoGallery'>, zone: DisplayZone): number {
  const handIns = assignment.photoGallery.reviewedAt === null ? attachedHandIns(assignment) : null;
  const newest = handIns?.[0];
  if (!handIns || !newest) return 0;
  const day = zonedDayNumber(newest.at, zone);
  return handIns.filter((handIn) => zonedDayNumber(handIn.at, zone) < day).reduce((sum, handIn) => sum + handIn.photos.length, 0);
}

/** Every photo of a homework in the order the gallery shows them: attached now, then the checked batches (newest first). `gallery` — `orderedGallery`. */
export function galleryPhotos(gallery: Pick<HomeworkPhotoGallery, 'pending' | 'checked'>): HomeworkPhotoRef[] {
  return [...gallery.pending, ...gallery.checked.flatMap((batch) => batch.photos)];
}

/**
 * The photos to judge ONE number by: those attached now — it may have been solved again on them —, the newest hand-in first, and then those of the
 * check that read it last. No check has found it and nothing is attached — every photo of the homework.
 */
export function numberPhotos(assignment: Pick<TeacherHomeworkAssignment, 'checks' | 'photos' | 'photoGallery'>, number: string): HomeworkPhotoRef[] {
  const gallery = orderedGallery(assignment);
  const judged = assignment.checks.find((check) => check.status === 'DONE' && check.results.some((result) => result.number === number));
  const own = [...gallery.pending, ...(judged?.photos ?? []).map(({ fileId, originalName }) => ({ fileId, originalName }))];
  const photos = own.length > 0 ? own : galleryPhotos(gallery);
  return photos.filter((photo, index) => photos.findIndex((other) => other.fileId === photo.fileId) === index);
}

/** When the last photo of a homework came: attached now, or sent with a batch; null — there are none. */
export function lastPhotoAt(gallery: Pick<HomeworkPhotoGallery, 'pending' | 'newestAt' | 'checked'>): string | null {
  const moments = [...(gallery.pending.length > 0 && gallery.newestAt ? [gallery.newestAt] : []), ...gallery.checked.filter((batch) => batch.photos.length > 0).map((batch) => batch.sentAt)];
  return moments.reduce<string | null>((latest, moment) => (latest === null || Date.parse(moment) > Date.parse(latest) ? moment : latest), null);
}

/** The AI answers in a minute; from here on the time of the answer is worth a line of its own. */
const CHECKED_LATE_MS = 5 * 60_000;

/**
 * The moments of a run in the history. `sentAt` — when the student handed the photos in, the same time that stands over them: with the
 * time of the answer in the list one hand-in read as two, 17:02 and 17:32. `checkedAt` — when the AI answered, only if that was
 * long after.
 */
export function checkMoments(
  check: Pick<TeacherHomeworkCheck, 'id' | 'checkedAt' | 'createdAt'>,
  gallery: { checked: readonly Pick<HomeworkPhotoGallery['checked'][number], 'checkId' | 'sentAt'>[] },
): { sentAt: string; checkedAt: string | null } {
  const sentAt = gallery.checked.find((batch) => batch.checkId === check.id)?.sentAt ?? check.createdAt;
  const late = check.checkedAt !== null && Date.parse(check.checkedAt) - Date.parse(sentAt) > CHECKED_LATE_MS;
  return { sentAt, checkedAt: late ? check.checkedAt : null };
}

// ───────────────────────────── the photo gallery ─────────────────────────────

type GalleryTexts = Dictionary['student']['photos']['gallery'] & {
  /** «Проверил ИИ · отправлены 26 дек., 13:30»: the site's «Проверены» does not say who has checked. */
  checkedByAi: string;
  /** «Проверили ИИ и учитель · отправлены 26 дек., 13:30» (`useCorrectedChecks`). */
  checkedAndCorrected: string;
  /** «Сдано раньше (25)». */
  sentEarlier: string;
  /** «ИИ проверяет · отправлены 27 дек., 16:37». */
  aiCheckingSent: string;
  /** «ИИ не проверил · фото 22 дек., 13:01». */
  aiNotChecked: string;
};

export type PhotoGalleryFacts = {
  /** «отмечено 1 из 2» — while some numbers are still without a mark: one mark makes the photos «Проверены учителем». */
  marked?: string | null;
  /** Whose turn it is with the attached ones (`attachedPhotos`). */
  attached?: AttachedPhotos | null;
  /** The batches the teacher has decided on or changed a number of (`useCorrectedChecks`). */
  corrected?: ReadonlySet<string>;
  /** How many of the attached ones, at their end, came on an earlier day (`sentEarlierCount`). */
  earlier?: number;
};

export type PhotoGalleryGroup = {
  key: string;
  /**
   * «ИИ проверяет · отправлены 27 дек., 16:37» / «ИИ не проверил · фото 22 дек., 13:01» / «Проверены учителем · 16 дек., 17:30 · отмечено 1
   * из 2» / «Проверил ИИ · отправлены 3 дек., 18:40 · после срока».
   */
  label: string;
  /** A closed fold, called by its label. */
  folded: boolean;
  photos: HomeworkPhotoRef[];
  /** Index of the group's first photo in `galleryPhotos(gallery)` (the viewer's order). */
  start: number;
};

/**
 * The batches of the teacher's gallery (the site's `HomeworkPhotoGallery`, variant teacher): the photos
 * attached now — the AI reads them, nobody does, or a teacher's mark came after the last of them (`reviewedAt`, 99 §7.4) —, those of them that
 * came on an earlier day under a fold, then every checked batch with when it was sent; a batch sent after the deadline says so (93 §2.8.4, `isSentLate`). `formatDate` renders the
 * moment in the device zone.
 */
export function photoGalleryGroups(
  gallery: HomeworkPhotoGallery,
  deadlineAt: string | null,
  t: GalleryTexts,
  formatDate: (iso: string) => string,
  { marked = null, attached = null, corrected, earlier = 0 }: PhotoGalleryFacts = {},
): PhotoGalleryGroup[] {
  const attachedLabel = () => {
    if (gallery.reviewedAt) return [format(t.reviewed, { date: formatDate(gallery.reviewedAt) }), marked].filter(Boolean).join(' · ');
    if (!attached?.at) return t.pending;
    return attached.state === 'running' ? format(t.aiCheckingSent, { date: formatDate(attached.at) }) : format(t.aiNotChecked, { when: formatDate(attached.at) });
  };
  const checkedLabel = (batch: HomeworkPhotoGallery['checked'][number]) => {
    const date = formatDate(batch.sentAt);
    if (batch.status === 'DONE') return format(corrected?.has(batch.checkId) ? t.checkedAndCorrected : t.checkedByAi, { date });
    return format(batch.status === 'FAILED' ? t.failed : t.running, { date });
  };
  const groups: Omit<PhotoGalleryGroup, 'start'>[] = [
    { key: 'pending', label: attachedLabel(), folded: false, photos: gallery.pending.slice(0, gallery.pending.length - earlier) },
    { key: 'earlier', label: format(t.sentEarlier, { n: earlier }), folded: true, photos: gallery.pending.slice(gallery.pending.length - earlier) },
    ...gallery.checked.map((batch) => ({
      key: batch.checkId,
      folded: false,
      label: isSentLate(batch.sentAt, deadlineAt) ? `${checkedLabel(batch)} · ${t.late}` : checkedLabel(batch),
      photos: batch.photos,
    })),
  ];
  let start = 0;
  return groups
    .filter((group) => group.photos.length > 0)
    .map((group) => {
      const placed = { ...group, start };
      start += group.photos.length;
      return placed;
    });
}
