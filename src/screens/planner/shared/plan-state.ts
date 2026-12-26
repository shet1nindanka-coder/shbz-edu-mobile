// Pure rules of the AI-plan state of a participant, shared by the lesson board and the homework-draft
// board (docs/spec/05-teacher-lessons-plans.md §4.2, §5.2, §5.3). No React, no RN imports — unit-tested
// in tests/planner-plan-state.test.ts.
import type { PlanParticipantLike, PlanState } from '@/components/lost-picks/plan-state';
import { planRetryHelps } from '@/domain/plan-error';

// Of the shared `lost-picks`: the lists and the student card ask the same.
export { planAnchorMs, planStateOf, type PlanParticipantLike, type PlanState } from '@/components/lost-picks/plan-state';

/** The pick has found no number left: `noCandidates` of a lesson, `homeworkNoCandidates` of a homework. */
export function isNoCandidates(code: string | null): boolean {
  return code === 'noCandidates' || code === 'homeworkNoCandidates';
}

// Of the domain: the student card asks the same (`src/screens/teacher/card/lesson-detail.tsx`).
export { planRetryHelps };

/**
 * The notice of an empty set offers «Повторить»: the pick was lost (always), or it failed and the same request may pass while the AI is
 * on. Then it is the one way on, and a second button that does nearly the same does not stand under it.
 */
export function planRetryOffered(state: Pick<PlanState, 'stale'>, planError: string | null, aiAvailable: boolean): boolean {
  return state.stale || (planError !== null && aiAvailable && planRetryHelps(planError));
}

/** What tells one answer of the AI from another. */
export type PlanAnswerOf = Pick<PlanParticipantLike, 'id' | 'planError'> & { planRequestedAt: string };

/** This very answer: whose, what, and when it came (the server's `planRequestedAt` moves with every request and every answer). */
export function answerKeyOf(participant: PlanAnswerOf): string {
  return `${participant.id}|${participant.planError ?? 'lost'}|${participant.planRequestedAt}`;
}

/** More answers than one class can give in an evening; the oldest leave first. */
const CLOSED_ANSWERS_KEPT = 60;

export function withClosedAnswer(closed: readonly string[], key: string): readonly string[] {
  return closed.includes(key) ? closed : [...closed, key].slice(-CLOSED_ANSWERS_KEPT);
}

/** How much of a wish is quoted back: enough to know it again. */
const WISH_LENGTH = 48;

/** «оставь 519 и 520…»: the teacher's words in one line, cut after a whole word. */
export function quotedWish(wish: string): string {
  const line = wish.trim().replace(/\s+/g, ' ');
  if (line.length <= WISH_LENGTH) return line;
  const cut = line.slice(0, WISH_LENGTH + 1);
  const end = cut.lastIndexOf(' ');
  return `${(end > WISH_LENGTH / 2 ? cut.slice(0, end) : cut.slice(0, WISH_LENGTH)).replace(/[\s.,;:—–-]+$/, '')}…`;
}

/** The numbers a better request could name («убери 112, 113»): the last two of the set, which the teacher sees under the notice. */
export function exampleNumbers(items: readonly { number: string }[]): string {
  return items
    .slice(-2)
    .map((item) => item.number)
    .join(', ');
}

/** Participants whose plan exists (`planGeneratedAt`) — the "ready" of «Готово {ready} из {total}…». */
export function countReady(participants: readonly Pick<PlanParticipantLike, 'planGeneratedAt'>[]): number {
  return participants.filter((participant) => participant.planGeneratedAt !== null).length;
}

/**
 * Signature of the generation progress: what the status poll compares to decide whether the board has
 * to be read again (05 §5.2). The draft board also includes the issue stamp.
 */
export function planSignature(
  rows: readonly { id: string; planGeneratedAt: string | null; planError: string | null; issuedAssignmentId?: string | null }[],
  withIssue = false,
): string {
  return [...rows]
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((row) => {
      const base = `${row.id}:${row.planGeneratedAt ?? ''}:${row.planError ?? ''}`;
      return withIssue ? `${base}:${row.issuedAssignmentId ?? ''}` : base;
    })
    .join('|');
}

/**
 * Whether the plan progress of a board has moved since the signature seen before: the moment the screens
 * that show it without polling (lessons and drafts lists, student card) must be refreshed.
 * The first signature (`previous === null`, the board just loaded) only initialises the comparison.
 */
export function planProgressMoved(previous: string | null, next: string | null): boolean {
  return previous !== null && next !== null && previous !== next;
}

/** Rows of a status payload (`participantId`) as signature rows. */
export function statusSignatureRows<T extends { participantId: string; planGeneratedAt: string | null; planError: string | null }>(
  rows: readonly T[],
): (T & { id: string })[] {
  return rows.map((row) => ({ ...row, id: row.participantId }));
}

/**
 * Status rows of the participants the board shows, as signature rows. The status endpoint also lists a
 * participant whose student moved to another teacher; the board hides it (05 §0.4), so it must not take
 * part in the comparison (it would look like a change on every tick).
 */
export function statusRowsOnBoard<T extends { participantId: string; planGeneratedAt: string | null; planError: string | null }>(
  rows: readonly T[],
  boardParticipantIds: readonly string[],
): (T & { id: string })[] {
  const shown = new Set(boardParticipantIds);
  return statusSignatureRows(rows.filter((row) => shown.has(row.participantId)));
}
