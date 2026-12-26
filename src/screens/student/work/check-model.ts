/**
 * The hand-in of a homework and what the check has said about it: which photos a running check has already taken, which one
 * button the page offers, the line over the numbers when a check has ended, and the verdict that stands on the card of its
 * number. No React, no React Native — covered by `tests/student-check-model.test.ts`.
 */
import type { HomeworkNumberStatus, StudentCheckDto, StudentCheckResultDto } from '@/api/types';
import { keepTogether } from '@/domain/keep-together';
import { format } from '@/lib/i18n';

import { joinFacts } from '../study/schedule-model';
import { isCheckRunning } from './logic';

// ───────────────────────────── the batch ─────────────────────────────

/**
 * What a check has taken and what waits for the next hand-in. The server works on a snapshot of the photos made when
 * the check began: a photo of it cannot be taken back, and the ones added later are not in it. A check that is done has used
 * them up — they stand here only until the homework is read again; after a failed one the same photos can be changed and sent
 * once more.
 */
export function splitBatch<T extends { createdAt: string }>(
  photos: readonly T[],
  check: Pick<StudentCheckDto, 'status' | 'createdAt'> | null,
): { sent: T[]; waiting: T[] } {
  const startedAt = check && check.status !== 'FAILED' ? Date.parse(check.createdAt) : Number.NaN;
  const taken = (photo: T) => Date.parse(photo.createdAt) <= startedAt;
  return { sent: photos.filter(taken), waiting: photos.filter((photo) => !taken(photo)) };
}

/** «8 из 10» is said when the limit is near, like the counter of a text field. */
const COUNTER_FROM = 0.8;

export function photoCounterShown(count: number, max: number): boolean {
  return max > 0 && count >= max * COUNTER_FROM;
}

/**
 * The one button of the homework: a check runs → `checking`; photos are attached → `check`; else `photo`. Nothing to do in a
 * homework whose every number is solved — then there is no button (null).
 */
export type HandInStep = 'photo' | 'check' | 'checking' | null;

export function handInStep(state: { running: boolean; attached: number; completed: boolean }): HandInStep {
  if (state.running) return 'checking';
  if (state.attached > 0) return 'check';
  return state.completed ? null : 'photo';
}

// ───────────────────────────── the end of a check ─────────────────────────────

/**
 * The poll has said that the check is done, and the homework with its new marks is still on its way: the page goes on saying
 * «Проверяется…». Shown at once, «Верно: 211» stood for a second over a red 211, a photo with its ✕ and «Сдать на проверку»
 * under the thumb. `reading` — the homework is being read; when that read fails, the result is shown over what there is.
 */
export function isSettling(check: Pick<StudentCheckDto, 'status'> | null, sent: number, reading: boolean): boolean {
  return check?.status === 'DONE' && sent > 0 && reading;
}

/** More numbers than this do not make a line. */
const NUMBERS_SHOWN = 6;

export type CheckSummaryTexts = {
  correct: string;
  redo: string;
  teacher: string;
  more: string;
  notFound: string;
};

export type CheckSummary = { tone: 'success' | 'warning'; text: string };

/**
 * «Верно: 204 · Перерешать: 207 · Проверит учитель: 211», empty parts dropped. `asked` — the unsolved number that was open when
 * the photos were handed in: when the photos have nothing about it, that is said too, or the student waits for a verdict that
 * will not come. Null — the check found none of the numbers (the site's own sentence says it).
 */
export function checkSummary(results: readonly Pick<StudentCheckResultDto, 'number' | 'verdict'>[], asked: string | null, t: CheckSummaryTexts): CheckSummary | null {
  if (results.length === 0) return null;
  const part = (verdict: StudentCheckResultDto['verdict'], text: string): string | null => {
    const numbers = results.filter((result) => result.verdict === verdict).map((result) => result.number);
    if (numbers.length === 0) return null;
    const rest = numbers.length - NUMBERS_SHOWN;
    const shown = rest > 1 ? [...numbers.slice(0, NUMBERS_SHOWN), format(t.more, { n: rest })] : numbers;
    // «Верно:» does not stay behind without its first number.
    return format(text, { numbers: shown.map(keepTogether).join(', ') }).replace(/: /, ':\u00a0');
  };
  const parts = [
    part('CORRECT', t.correct),
    part('INCORRECT', t.redo),
    part('UNCERTAIN', t.teacher),
    asked !== null && !results.some((result) => result.number === asked) ? format(t.notFound, { number: asked }).replace(/ (?=\d)/, '\u00a0') : null,
  ];
  return { tone: parts.slice(1).every((text) => text === null) ? 'success' : 'warning', text: joinFacts(parts) };
}

/**
 * The end of a check is news on a page that was open before it. `seen` — the check the page showed last; the state a page
 * opens with is not news.
 */
export function endedCheckId(seen: string | null, check: Pick<StudentCheckDto, 'id' | 'status'> | null): string | null {
  if (!check || isCheckRunning(check.status) || seen === null) return null;
  return checkSignature(check) === seen ? null : check.id;
}

export function checkSignature(check: Pick<StudentCheckDto, 'id' | 'status'> | null): string {
  return check ? `${check.id}:${isCheckRunning(check.status) ? 'RUNNING' : check.status}` : 'none';
}

// ───────────────────────────── the verdict of a number ─────────────────────────────

export type NumberVerdict = 'correct' | 'correctLater' | 'redo' | 'teacher';

/**
 * What the card of a number says of its last check. The mark is newer than the verdict whenever the two disagree — the teacher
 * has corrected it, or a lesson has — and then nothing is said: «перерешай» under a solved number would send the student back
 * for nothing.
 */
export function numberVerdict(status: HomeworkNumberStatus | null, result: Pick<StudentCheckResultDto, 'verdict'> | undefined): NumberVerdict | null {
  if (!result) return null;
  switch (result.verdict) {
    case 'CORRECT':
      return status === 'GREEN' ? 'correct' : status === 'YELLOW' ? 'correctLater' : null;
    case 'INCORRECT':
      return status === 'RED' || status === null ? 'redo' : null;
    default:
      return status === null ? 'teacher' : null;
  }
}

/** The last verdict of every number of one homework, by number id, kept on the device. */
export type KeptVerdicts = Readonly<Record<string, { result: StudentCheckResultDto; at: string }>>;

/**
 * Adds the results of a finished check: the server sends the latest check alone, and handing in № 211 wiped what was said about
 * № 215, still unsolved. The newest per number wins. The same object when there is nothing new.
 */
export function keepVerdicts(kept: KeptVerdicts | undefined, check: StudentCheckDto | null | undefined): KeptVerdicts {
  const known = kept ?? {};
  if (!check || check.status !== 'DONE') return known;
  const fresh = check.results.filter((result) => {
    const before = known[result.homeworkNumberId];
    return !before || Date.parse(before.at) < Date.parse(check.createdAt);
  });
  if (fresh.length === 0) return known;
  return { ...known, ...Object.fromEntries(fresh.map((result) => [result.homeworkNumberId, { result, at: check.createdAt }])) };
}
