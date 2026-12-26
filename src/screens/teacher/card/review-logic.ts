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
import { isSentLate } from '@/domain/homework-photos';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { format, type Dictionary } from '@/lib/i18n';

export type StatusChangeEntry = { homeworkNumberId: string; status: HomeworkNumberStatus | null };

/** What goes with a mark made on this card: the homework and the time of the newest photo shown there (99 §5.2). */
export function markSeenOf(assignment: { id: string; photoGallery: Pick<HomeworkPhotoGallery, 'newestAt'> }): HomeworkMarkSeen {
  return { assignmentId: assignment.id, photosSeenAt: assignment.photoGallery.newestAt };
}

/** Attached photos nobody has looked at yet: «Ждут проверки» stands over them. */
export function photosWait(gallery: Pick<HomeworkPhotoGallery, 'pending' | 'reviewedAt'>): boolean {
  return gallery.pending.length > 0 && gallery.reviewedAt === null;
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

/** A marked number the last finished check could not judge: whether the mark came after that check only the history says. */
export type DoubtCandidate = { assignmentId: string; homeworkNumberId: string; checkId: string; checkedAt: string };

/**
 * The numbers whose history has to be asked for. An answer of a teacher closes a doubt, and so does a repeated mark of the same
 * colour; a red mark that was there before the check does not, or the overview says «на проверку» of a homework in which nothing
 * waits. A finished homework is not asked about, as on the overview. There are one or two such numbers in a class.
 */
export function doubtCandidates(assignments: readonly (Checked & Counted & Pick<TeacherHomeworkAssignment, 'id'>)[]): DoubtCandidate[] {
  return assignments.flatMap((assignment) => {
    const check = isAssignmentCompleted(assignment) ? null : latestDoneCheck(assignment.checks);
    if (!check?.checkedAt) return [];
    const { id: checkId, checkedAt } = check;
    const doubted = new Set(check.results.filter((result) => result.verdict === 'UNCERTAIN').map((result) => result.number));
    return assignment.numbers
      .filter((number) => number.status !== null && doubted.has(number.number))
      .map((number) => ({ assignmentId: assignment.id, homeworkNumberId: number.homeworkNumberId, checkId, checkedAt }));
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
 * What of a homework really waits for the teacher: the numbers the AI could not judge, and attached photos nobody has looked
 * at. A red number alone is no reason — the student is at work on it. The overview counts the same.
 */
export function homeworkWaits(
  assignment: Checked & { photoGallery: Pick<HomeworkPhotoGallery, 'pending' | 'reviewedAt'> },
  doubts: OpenDoubts = NO_DOUBTS,
): { numbers: number; photos: boolean } {
  const verdicts = freshestVerdicts(assignment.checks);
  return {
    numbers: assignment.numbers.filter((number) => numberWaits(number, verdicts.get(number.number)?.verdict, doubts)).length,
    photos: photosWait(assignment.photoGallery),
  };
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

/**
 * The verdict of every number from the FRESHEST finished check that judged it (the site's `aiByNumber`).
 * Photos are sent in batches and one check covers only part of a homework: taking the latest check alone
 * would drop the verdicts, comments and flags of the numbers of an earlier batch. Checks come newest first.
 */
export function freshestVerdicts(checks: readonly TeacherHomeworkCheck[]): Map<string, TeacherHomeworkCheckResult> {
  const byNumber = new Map<string, TeacherHomeworkCheckResult>();
  for (const check of checks) {
    if (check.status !== 'DONE') continue;
    for (const result of check.results) if (!byNumber.has(result.number)) byNumber.set(result.number, result);
  }
  return byNumber;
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
 * is nothing to do while a number of it has no mark. A doubt of the AI and a question about an unsolved number are rows at any time.
 */
export function rowNumberIds(assignment: Checked & { photoGallery: Pick<HomeworkPhotoGallery, 'total'> }, doubts: OpenDoubts = NO_DOUBTS): string[] {
  const verdicts = freshestVerdicts(assignment.checks);
  const photos = assignment.photoGallery.total > 0;
  return assignment.numbers
    .filter((number) => numberWaits(number, verdicts.get(number.number)?.verdict, doubts) || asksUnsolved(number) || (photos && !isCountedAsSolved(number.status)))
    .map((number) => number.homeworkNumberId);
}

/** The numbers a homework had when its last check was first seen to have ended. */
export type CheckedNumbers = { checkId: string; numbers: readonly string[] };

/**
 * The numbers the last finished check could have found, from what is kept of them (the same object while the check is the same).
 * A check that is seen for the first time after «Изменить с ИИ» has added something: which numbers are new is not known, so only
 * those a check has judged count. Null — no check has ended.
 */
export function checkedNumbers(kept: CheckedNumbers | undefined, assignment: Checked & Pick<TeacherHomeworkAssignment, 'aiEdit'>): CheckedNumbers | null {
  const check = latestDoneCheck(assignment.checks);
  if (!check) return null;
  if (kept?.checkId === check.id) return kept;
  const { aiEdit } = assignment;
  const grown = aiEdit?.status === 'done' && aiEdit.added > 0 && Date.parse(aiEdit.requestedAt) > Date.parse(check.createdAt);
  const verdicts = freshestVerdicts(assignment.checks);
  return { checkId: check.id, numbers: assignment.numbers.filter((number) => !grown || verdicts.has(number.number)).map((number) => number.number) };
}

/** «На фото не нашли»: the unsolved numbers no finished check has said a word about, of those it could have found (`checkedNumbers`). */
export function missingNumbers(assignment: Checked, checked: CheckedNumbers | null): string[] {
  if (!checked) return [];
  const verdicts = freshestVerdicts(assignment.checks);
  return assignment.numbers
    .filter((number) => !isCountedAsSolved(number.status) && !verdicts.has(number.number) && checked.numbers.includes(number.number))
    .map((number) => number.number);
}

/**
 * «Дальше»: the next number, in the order of the homework and round its end, that has no mark or whose doubt is open. There is
 * no way on where there are no photos: marks are not made of nothing.
 */
export function nextToMark(
  assignment: Checked & { photoGallery: Pick<HomeworkPhotoGallery, 'total'> },
  currentId: string,
  doubts: OpenDoubts = NO_DOUBTS,
): TeacherHomeworkNumber | null {
  if (assignment.photoGallery.total === 0) return null;
  const at = assignment.numbers.findIndex((number) => number.homeworkNumberId === currentId);
  const after = [...assignment.numbers.slice(at + 1), ...assignment.numbers.slice(0, Math.max(0, at))];
  return after.find((number) => number.status === null || doubts.has(number.homeworkNumberId)) ?? null;
}

/**
 * Which write a number's in-flight colour and lock belong to. A number can be written by several requests
 * in a row (two quick taps): only the LAST one that took the number may release it, so an earlier request that settles later does not unlock the number or bring back its colour
 * while the newer write is still on its way.
 */
export type WriteOwners = Map<string, number>;

/** The write `token` takes these numbers over. */
export function claimWrites(owners: WriteOwners, ids: readonly string[], token: number): void {
  for (const id of ids) owners.set(id, token);
}

/** The write `token` has settled: returns the numbers it still owned (now released); the others were taken over. */
export function releaseWrites(owners: WriteOwners, ids: readonly string[], token: number): string[] {
  const released: string[] = [];
  for (const id of ids) {
    if (owners.get(id) !== token) continue;
    owners.delete(id);
    released.push(id);
  }
  return released;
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
 * its own place there, although the server now sends it last, until the teacher leaves the screen.
 */
export function reviewOrder(groups: ReadonlyMap<ReviewGroup, readonly Pick<TeacherHomeworkAssignment, 'id'>[]>): ReviewOrder {
  const idsOf = (group: ReviewGroup) => (groups.get(group) ?? []).map((assignment) => assignment.id);
  return { active: idsOf('active'), done: idsOf('done') };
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
  | { kind: 'completedToggle'; key: string; count: number; open: boolean };

/**
 * Rows of the list (04 §4.4) in the order they were first seen in: active homework, then the "Completed (n)" disclosure
 * and, when it is open, its cards. `assignments` carry the colours of writes still in flight; the places come from `order`.
 */
export function buildReviewRows(assignments: readonly TeacherHomeworkAssignment[], order: ReviewOrder, completedOpen: boolean): ReviewRow[] {
  const byId = new Map(assignments.map((assignment) => [assignment.id, assignment] as const));
  const rowsOf = (ids: readonly string[], folded: boolean): ReviewRow[] =>
    ids.flatMap((id) => {
      const assignment = byId.get(id);
      return assignment ? [{ kind: 'assignment' as const, key: id, assignment, folded }] : [];
    });
  const active = rowsOf(order.active, false);
  const completed = rowsOf(order.done, true);
  if (completed.length === 0) return active;
  return [
    ...active,
    { kind: 'completedToggle', key: 'completed-toggle', count: completed.length, open: completedOpen },
    ...(completedOpen ? completed : []),
  ];
}

export function reviewRowIndex(rows: readonly ReviewRow[], assignmentId: string): number {
  return rows.findIndex((row) => row.kind === 'assignment' && row.assignment.id === assignmentId);
}

/** Every photo of a homework in the order the gallery shows them: attached now, then the checked batches (newest first). */
export function galleryPhotos(gallery: Pick<HomeworkPhotoGallery, 'pending' | 'checked'>): HomeworkPhotoRef[] {
  return [...gallery.pending, ...gallery.checked.flatMap((batch) => batch.photos)];
}

/**
 * The photos to judge ONE number by: those attached now — it may have been solved again on them — and then those of the check
 * that read it last. No check has found it and nothing is attached — every photo of the homework.
 */
export function numberPhotos(assignment: Pick<TeacherHomeworkAssignment, 'checks'> & { photoGallery: Pick<HomeworkPhotoGallery, 'pending' | 'checked'> }, number: string): HomeworkPhotoRef[] {
  const judged = assignment.checks.find((check) => check.status === 'DONE' && check.results.some((result) => result.number === number));
  const own = [...assignment.photoGallery.pending, ...(judged?.photos ?? []).map(({ fileId, originalName }) => ({ fileId, originalName }))];
  const photos = own.length > 0 ? own : galleryPhotos(assignment.photoGallery);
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
};

export type PhotoGalleryGroup = {
  key: string;
  /** «Ждут проверки» / «Проверены учителем · 16 дек., 17:30 · отмечено 1 из 2» / «Проверил ИИ · отправлены 3 дек., 18:40 · после срока». */
  label: string;
  photos: HomeworkPhotoRef[];
  /** Index of the group's first photo in `galleryPhotos(gallery)` (the viewer's order). */
  start: number;
};

/**
 * The batches of the teacher's gallery (the site's `HomeworkPhotoGallery`, variant teacher): the photos
 * attached now — they wait, or a teacher's mark came after the last of them (`reviewedAt`, 99 §7.4) — then every checked
 * batch with when it was sent; a batch sent after the deadline says so (93 §2.8.4, `isSentLate`). `formatDate` renders the
 * moment in the device zone. `marked` («отмечено 1 из 2») — while some numbers are still without a mark: one mark makes the
 * photos «Проверены учителем».
 */
export function photoGalleryGroups(
  gallery: HomeworkPhotoGallery,
  deadlineAt: string | null,
  t: GalleryTexts,
  formatDate: (iso: string) => string,
  marked: string | null = null,
): PhotoGalleryGroup[] {
  const groups: Omit<PhotoGalleryGroup, 'start'>[] = [
    ...(gallery.pending.length > 0
      ? [
          {
            key: 'pending',
            label: gallery.reviewedAt ? [format(t.reviewed, { date: formatDate(gallery.reviewedAt) }), marked].filter(Boolean).join(' · ') : t.pending,
            photos: gallery.pending,
          },
        ]
      : []),
    ...gallery.checked.map((batch) => {
      const date = formatDate(batch.sentAt);
      const label =
        batch.status === 'DONE' ? format(t.checkedByAi, { date }) : batch.status === 'FAILED' ? format(t.failed, { date }) : format(t.running, { date });
      return { key: batch.checkId, label: isSentLate(batch.sentAt, deadlineAt) ? `${label} · ${t.late}` : label, photos: batch.photos };
    }),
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
