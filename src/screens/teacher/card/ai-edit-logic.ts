// Pure rules of «Изменить с ИИ» of an issued homework: the numbers a press writes into the wish, and why the AI has changed
// nothing — in the teacher's own numbers, for the server answers one sentence for every reason. No React, no RN imports —
// unit-tested in tests/teacher-ai-edit.test.ts.
import type { AssignBoardResponse, TeacherHomeworkAssignment } from '@/api/types';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { format } from '@/lib/i18n';

type Edited = Pick<TeacherHomeworkAssignment, 'numbers' | 'checks'>;

const CODE = '№?\\s*\\d{3,6}(?!\\d)';
/** The phrase a press writes («убери 010205, 010206»), wherever it stands in the wish and whoever has typed it. */
const REMOVE_PHRASE = new RegExp(`(?:убери|remove)\\s+(${CODE}(?:\\s*,\\s*${CODE})*)`, 'iu');

const codesOf = (text: string): string[] => text.match(/\d{3,6}/g) ?? [];

/** The numbers the wish asks to take away in the words a press writes: their tiles are lit. */
export function wishedRemovals(wish: string): string[] {
  return codesOf(REMOVE_PHRASE.exec(wish)?.[1] ?? '');
}

/** Presses a number of the homework: it is written into the wish, pressed again it is taken out. `phrase` — «убери {numbers}». */
export function toggleRemoval(wish: string, code: string, phrase: string): string {
  const match = REMOVE_PHRASE.exec(wish);
  if (!match) {
    const before = wish.trim().replace(/[,.;]$/, '');
    return `${before}${before ? ', ' : ''}${format(phrase, { numbers: code })}`;
  }
  const codes = codesOf(match[1]);
  const next = codes.includes(code) ? codes.filter((entry) => entry !== code) : [...codes, code];
  const before = wish.slice(0, match.index);
  const after = wish.slice(match.index + match[0].length);
  if (next.length > 0) return `${before}${format(phrase, { numbers: next.join(', ') })}${after}`;
  // The phrase goes with the comma that tied it to the rest of the wish.
  return after.trim() === '' ? before.replace(/[\s,;]+$/, '') : `${before}${after.replace(/^[\s,;]+/, '')}`;
}

/** The student has worked on the number — it has a mark or a verdict of a check: the edit leaves it in the homework (`planHomeworkEdit`). */
export function isLockedNumber(assignment: Edited, number: Edited['numbers'][number]): boolean {
  return number.status !== null || assignment.checks.some((check) => check.results.some((result) => result.number === number.number));
}

/** The numbers of the homework as its tiles stand: those that can be taken out first, each part in its order. Of forty the first twenty-seven were pale. */
export function removableFirst(assignment: Edited): { number: Edited['numbers'][number]; locked: boolean }[] {
  const tiles = assignment.numbers.map((number) => ({ number, locked: isLockedNumber(assignment, number) }));
  return [...tiles.filter((tile) => !tile.locked), ...tiles.filter((tile) => tile.locked)];
}

export type EditRefusalReason =
  | { kind: 'counted' | 'locked' | 'present' | 'absent' | 'unknown'; n: string }
  | { kind: 'absentHint'; n: string; found: string }
  | { kind: 'all' | 'deadline' | 'numbers' };

/** What the AI is asked to do with a code: the last verb before it. «Замени 121 на 127» takes one away and adds the other. */
const WISH_PART = /(убер|убра|удал|замен|поменя|remove|delete|drop|replace|swap)|(добав|add)|((?<!\p{L})(?:на|with|by|for)(?!\p{L}))|(\d{3,6})(?!\d)/giu;

/** The deadline is not in the hands of the AI: only the numbers are. */
export function asksForDeadline(wish: string): boolean {
  return /срок|дедлайн|перенес|продли|(?<!\p{L})дат[ауы](?!\p{L})|deadline|due date|postpone|extend/iu.test(wish);
}

/** The codes of the wish that are to be added: whether they are free only the bank of this student knows. */
function wishedCodes(wish: string): { code: string; add: boolean }[] {
  let add = true;
  const codes: { code: string; add: boolean }[] = [];
  for (const [, removes, adds, instead, code] of wish.matchAll(WISH_PART)) {
    if (removes) add = false;
    else if (adds || instead) add = true;
    else if (code && !codes.some((entry) => entry.code === code)) codes.push({ code, add });
  }
  return codes;
}

/** The refusal cannot be explained without the marks of the bank: a number to be added is not one of this homework. */
export function refusalNeedsBoard(wish: string, assignment: Edited): boolean {
  return wishedCodes(wish).some(({ code, add }) => add && !assignment.numbers.some((number) => number.number === code));
}

/** More lines than these are not read. */
const REASONS_MAX = 3;

/**
 * Why the wish has changed nothing, number by number, in the order of the wish: «№ 118 уже засчитан ученику», «№ 113 ученик уже
 * решал — он остаётся», «№ 112 уже в этом ДЗ», «В ДЗ нет № 205, есть № 010205», «Срок ИИ не меняет»; no number in it — write
 * them. Empty — every number of the wish was good, and the server knows better. `board` — the numbers of all topics with this
 * student's marks; null — it could not be read, and then nothing is said of a number it alone knows.
 */
export function editRefusalReasons(wish: string, assignment: Edited, board: Pick<AssignBoardResponse, 'topics'> | null): EditRefusalReason[] {
  const codes = wishedCodes(wish);
  const inHomework = new Map(assignment.numbers.map((number) => [number.number, number]));
  const bank = board ? new Map(board.topics.flatMap((topic) => topic.numbers).map((number) => [number.number, number])) : null;
  const removable = codes.filter(({ code, add }) => {
    const number = inHomework.get(code);
    return !add && number !== undefined && !isLockedNumber(assignment, number);
  });
  const reasons = codes.flatMap(({ code, add }): EditRefusalReason[] => {
    const number = inHomework.get(code);
    if (add) {
      if (number) return [{ kind: 'present', n: code }];
      const known = bank?.get(code);
      if (known) return isCountedAsSolved(known.status) ? [{ kind: 'counted', n: code }] : [];
      return bank ? [{ kind: 'unknown', n: code }] : [];
    }
    if (number) return isLockedNumber(assignment, number) ? [{ kind: 'locked', n: code }] : [];
    const longer = assignment.numbers.find((entry) => entry.number.endsWith(code));
    return [longer ? { kind: 'absentHint', n: code, found: longer.number } : { kind: 'absent', n: code }];
  });
  // Nothing would be left: a homework without numbers is a cancelled one.
  if (removable.length > 0 && removable.length === assignment.numbers.length) reasons.push({ kind: 'all' });
  // The deadline is said always: a part of the wish that is passed over in silence is the one that is asked about.
  const deadline = asksForDeadline(wish);
  const shown = reasons.slice(0, deadline ? REASONS_MAX - 1 : REASONS_MAX);
  if (deadline) return [...shown, { kind: 'deadline' }];
  return codes.length === 0 ? [{ kind: 'numbers' }] : shown;
}

