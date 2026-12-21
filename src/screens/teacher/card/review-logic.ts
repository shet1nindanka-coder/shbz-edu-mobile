// Pure rules of the "Homework review" segment of the student card (docs/spec/04-teacher-students.md S4,
// §2.3 "Derived on the client", §4.3). No React, no RN imports — unit-tested in
// tests/teacher-card.test.ts.
import type {
  HomeworkNumberStatus,
  HomeworkPhotoGallery,
  HomeworkPhotoRef,
  SolutionVerdict,
  TeacherHomeworkAssignment,
  TeacherHomeworkCheck,
  TeacherHomeworkCheckResult,
  TeacherStudentHomeworks,
} from '@/api/types';
import { isSentLate } from '@/domain/homework-photos';
import { format, type Dictionary } from '@/lib/i18n';

export type StatusChangeEntry = { homeworkNumberId: string; status: HomeworkNumberStatus | null };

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

export function verdictsByNumber(check: TeacherHomeworkCheck | null): Map<string, TeacherHomeworkCheckResult> {
  return new Map(check?.results.map((result) => [result.number, result]) ?? []);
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

/**
 * Shortens a long recognised answer for the number card (`shortenRecognizedAnswer` of the site): a list of
 * five or more `;`-separated parts keeps the first two and the last, anything else is cut at 140 chars.
 */
export function shortenRecognizedAnswer(answer: string): string {
  const trimmed = answer.trim();
  const parts = trimmed
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 5 && trimmed.length > 80) return `${parts[0]}; ${parts[1]}; …; ${parts[parts.length - 1]}`;
  if (trimmed.length > 140) return `${trimmed.slice(0, 137).trimEnd()}…`;
  return trimmed;
}

/**
 * The numbers of a homework that wait for the teacher — the rows of the card (docs/design/glass-over-paper.md
 * §1 rule 5: many numbers never grow the screen, the rest is in «Все номера»):
 * - a number marked «не решено»;
 * - a number the AI could not judge («на проверке») and nobody has marked yet.
 * A definite verdict sets the colour itself (CORRECT → green, INCORRECT → red), so nothing else waits.
 * In the homework's own order.
 */
export function numbersToCheck(assignment: Pick<TeacherHomeworkAssignment, 'numbers' | 'checks'>): string[] {
  const verdicts = freshestVerdicts(assignment.checks);
  return assignment.numbers
    .filter((number) => number.status === 'RED' || (number.status === null && verdicts.get(number.number)?.verdict === 'UNCERTAIN'))
    .map((number) => number.homeworkNumberId);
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

/**
 * Ids of the homework that belongs under "Completed". Taken from the server's answer (the query cache),
 * not from the colours of writes still in flight: a card stays where it is while its request is on the
 * way and is regrouped once the write has settled or a refetch has arrived, as the site's refresh does.
 */
export function completedAssignmentIds(
  serverAssignments: readonly Pick<TeacherHomeworkAssignment, 'id' | 'totalNumbers' | 'solvedCount'>[],
): ReadonlySet<string> {
  return new Set(serverAssignments.filter(isAssignmentCompleted).map((assignment) => assignment.id));
}

export type ReviewGroup = 'done' | 'active';

/** The natural group of a homework in the server's answer (the site's `assignmentGroup`). */
export function reviewAssignmentGroup(assignment: Counted): ReviewGroup {
  return isAssignmentCompleted(assignment) ? 'done' : 'active';
}

/**
 * Ids under «Выполненные» from the groups kept since the homework was first seen (`keepFirstSeenGroup`, 93
 * §2.8.3): a homework that became done while the tab is open stays among the current ones — with the
 * «Выполнено» badge — until the teacher leaves the screen.
 */
export function stableCompletedIds(groups: ReadonlyMap<ReviewGroup, readonly Pick<TeacherHomeworkAssignment, 'id'>[]>): ReadonlySet<string> {
  return new Set((groups.get('done') ?? []).map((assignment) => assignment.id));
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
  | { kind: 'assignment'; key: string; assignment: TeacherHomeworkAssignment }
  | { kind: 'completedToggle'; key: string; count: number; open: boolean };

/**
 * Rows of the list in the server's attention order (04 §4.4): active homework, then the "Completed (n)"
 * disclosure and, when it is open, its cards.
 */
export function buildReviewRows(
  assignments: readonly TeacherHomeworkAssignment[],
  completedIds: ReadonlySet<string>,
  completedOpen: boolean,
): ReviewRow[] {
  const active: ReviewRow[] = [];
  const completed: ReviewRow[] = [];
  for (const assignment of assignments) {
    (completedIds.has(assignment.id) ? completed : active).push({ kind: 'assignment', key: assignment.id, assignment });
  }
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

/** Time of a check in the history: when it finished, else when it was started. */
export function checkMoment(check: Pick<TeacherHomeworkCheck, 'checkedAt' | 'createdAt'>): string {
  return check.checkedAt ?? check.createdAt;
}

// ───────────────────────────── the photo gallery ─────────────────────────────

type GalleryDict = Dictionary['student']['photos']['gallery'];

export type PhotoGalleryGroup = {
  key: string;
  /** «Ждут проверки» / «Проверены · отправлены 3 дек., 18:40 · после срока». */
  label: string;
  photos: HomeworkPhotoRef[];
  /** Index of the group's first photo in `galleryPhotos(gallery)` (the viewer's order). */
  start: number;
};

/**
 * The batches of the teacher's gallery (the site's `HomeworkPhotoGallery`, variant teacher): the photos
 * attached now, then every checked batch with when it was sent; a batch sent after the deadline says so
 * (93 §2.8.4, `isSentLate`). `formatDate` renders the moment in the device zone.
 */
export function photoGalleryGroups(
  gallery: HomeworkPhotoGallery,
  deadlineAt: string | null,
  t: GalleryDict,
  formatDate: (iso: string) => string,
): PhotoGalleryGroup[] {
  const groups: Omit<PhotoGalleryGroup, 'start'>[] = [
    ...(gallery.pending.length > 0 ? [{ key: 'pending', label: t.pending, photos: gallery.pending }] : []),
    ...gallery.checked.map((batch) => {
      const date = formatDate(batch.sentAt);
      const label =
        batch.status === 'DONE' ? format(t.checked, { date }) : batch.status === 'FAILED' ? format(t.failed, { date }) : format(t.running, { date });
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
