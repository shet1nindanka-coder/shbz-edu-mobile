// Pure rules of the "Homework review" segment of the student card (docs/spec/04-teacher-students.md S4,
// §2.3 "Derived on the client", §4.3). No React, no RN imports — unit-tested in
// tests/teacher-card.test.ts.
import type {
  HomeworkMarkSeen,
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

/** What goes with a mark made on this card: the homework and the time of the newest photo shown there (99 §5.2). */
export function markSeenOf(assignment: { id: string; photoGallery: Pick<HomeworkPhotoGallery, 'newestAt'> }): HomeworkMarkSeen {
  return { assignmentId: assignment.id, photosSeenAt: assignment.photoGallery.newestAt };
}

/** Attached photos nobody has looked at yet: «Ждут проверки» stands over them, so «Проверять нечего» must not stand beside. */
export function photosWait(gallery: Pick<HomeworkPhotoGallery, 'pending' | 'reviewedAt'>): boolean {
  return gallery.pending.length > 0 && gallery.reviewedAt === null;
}

/**
 * What of a homework really waits for the teacher: the numbers the AI could not judge and nobody has marked, and attached
 * photos nobody has looked at. A red number alone is no reason — the student is at work on it. The overview counts the same.
 */
export function homeworkWaits(assignment: Pick<TeacherHomeworkAssignment, 'numbers' | 'checks'> & { photoGallery: Pick<HomeworkPhotoGallery, 'pending' | 'reviewedAt'> }): {
  numbers: number;
  photos: boolean;
} {
  const verdicts = freshestVerdicts(assignment.checks);
  return {
    numbers: assignment.numbers.filter((number) => number.status === null && verdicts.get(number.number)?.verdict === 'UNCERTAIN').length,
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

/** Time of a check in the history: when it finished, else when it was started. */
export function checkMoment(check: Pick<TeacherHomeworkCheck, 'checkedAt' | 'createdAt'>): string {
  return check.checkedAt ?? check.createdAt;
}

// ───────────────────────────── the photo gallery ─────────────────────────────

type GalleryDict = Dictionary['student']['photos']['gallery'];

export type PhotoGalleryGroup = {
  key: string;
  /** «Ждут проверки» / «Проверены учителем · 16 дек., 17:30» / «Проверены · отправлены 3 дек., 18:40 · после срока». */
  label: string;
  photos: HomeworkPhotoRef[];
  /** Index of the group's first photo in `galleryPhotos(gallery)` (the viewer's order). */
  start: number;
};

/**
 * The batches of the teacher's gallery (the site's `HomeworkPhotoGallery`, variant teacher): the photos
 * attached now — they wait, or a teacher's mark came after the last of them (`reviewedAt`, 99 §7.4) — then every checked
 * batch with when it was sent; a batch sent after the deadline says so (93 §2.8.4, `isSentLate`). `formatDate` renders the
 * moment in the device zone.
 */
export function photoGalleryGroups(
  gallery: HomeworkPhotoGallery,
  deadlineAt: string | null,
  t: GalleryDict,
  formatDate: (iso: string) => string,
): PhotoGalleryGroup[] {
  const groups: Omit<PhotoGalleryGroup, 'start'>[] = [
    ...(gallery.pending.length > 0
      ? [
          {
            key: 'pending',
            label: gallery.reviewedAt ? format(t.reviewed, { date: formatDate(gallery.reviewedAt) }) : t.pending,
            photos: gallery.pending,
          },
        ]
      : []),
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
