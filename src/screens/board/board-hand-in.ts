// What a frame of «Сдать» means [MOBILE]: which number it is of, before anything is sent. The server takes the only open number whatever
// is in the frame, so the solution of a number that is already accepted went in as another one. The lesson under the board knows the
// numbers. Pure — `tests/board-hand-in.test.ts`.
import type { LessonItemDto } from '@/api/types';
import type { Box, TextData, WhiteboardItem } from '@/domain/whiteboard';

/** The size a card is drawn 1:1 at, its padding there, and an average letter of its first line, in font sizes. */
const CARD_BASE_SIZE = 16;
const CARD_PADDING = 12;
const GLYPH_WIDTH = 0.6;

/** The number of a condition card — its first line, «№ 010205» or «No. 010205»; null for anything else. */
export function cardNumber(item: Pick<WhiteboardItem, 'kind' | 'data'>): string | null {
  if (item.kind !== 'TEXT') return null;
  const { card, text } = item.data as TextData;
  return card ? (/^\s*(?:№|No\.)\s*(\S+)\s*(?:\n|$)/.exec(text)?.[1] ?? null) : null;
}

/** The numbers of the condition cards whose first line lies in the frame, the upper one first. */
export function framedNumbers(items: Iterable<WhiteboardItem>, area: { page: number; box: Box }): string[] {
  const { page, box } = area;
  const found: { number: string; y: number }[] = [];
  for (const item of items) {
    const number = item.page === page ? cardNumber(item) : null;
    if (number === null) continue;
    const { x, y, size, text } = item.data as TextData;
    const padding = CARD_PADDING * (size / CARD_BASE_SIZE);
    const line = text.trimStart().split('\n', 1)[0];
    const middle = { x: x + padding + (line.length * size * GLYPH_WIDTH) / 2, y: y + padding + size * 0.75 };
    if (middle.x >= box.minX && middle.x <= box.maxX && middle.y >= box.minY && middle.y <= box.maxY) found.push({ number, y });
  }
  return [...new Set(found.sort((a, b) => a.y - b.y).map((entry) => entry.number))];
}

export type LessonNumber = Pick<LessonItemDto, 'id' | 'number' | 'isExtra' | 'canSubmit' | 'closed' | 'passed' | 'result' | 'submission' | 'conditionLatex'>;

/** Why a number of the frame cannot be handed in: accepted, being checked, not one of his, an extra one that is still closed. */
export type NotNow = 'accepted' | 'checking' | 'foreign' | 'later';

export type HandInQuestion =
  /** As the server decides: it finds the number or asks. */
  | { kind: 'any' }
  | { kind: 'number'; itemId: string; number: string }
  | { kind: 'cannot'; number: string; why: NotNow }
  /** Every number has been accepted or is being checked. */
  | { kind: 'nothing' }
  /** The teacher has not given any yet: «все номера уже приняты» of the server was not true (Мария). */
  | { kind: 'empty' };

export function notNow(item: LessonNumber | undefined): NotNow | null {
  if (!item) return 'foreign';
  if (item.canSubmit) return null;
  if (item.submission?.status === 'PENDING' || item.submission?.status === 'CHECKING') return 'checking';
  return item.isExtra && !item.closed ? 'later' : 'accepted';
}

/** The checks that have ended and have not been told yet, all in one word of the toast: said one after another, only the last was read. */
export function outcomesToTell(ended: readonly { id: string; word: string }[], told: ReadonlySet<string>): { ids: string[]; text: string } | null {
  const fresh = ended.filter(({ id }) => !told.has(id));
  return fresh.length === 0 ? null : { ids: fresh.map(({ id }) => id), text: fresh.map(({ word }) => word).join('\n') };
}

/** `numbers` — the lesson of this board as the tab «Занятие» has it; null — not known, and nothing changes. */
export function handInQuestion(numbers: readonly LessonNumber[] | null, framed: readonly string[]): HandInQuestion {
  if (!numbers) return { kind: 'any' };
  if (numbers.length === 0) return { kind: 'empty' };
  const open = numbers.filter((item) => item.canSubmit);
  if (open.length === 0) return { kind: 'nothing' };
  const cards = framed.map((number) => ({ number, item: numbers.find((item) => item.number === number) }));
  const ready = cards.flatMap(({ item }) => (item?.canSubmit ? [item] : []));
  if (ready.length === 1) return { kind: 'number', itemId: ready[0].id, number: ready[0].number };
  if (ready.length > 1) return { kind: 'any' };
  if (cards.length > 0) {
    const [first] = cards;
    return { kind: 'cannot', number: first.number, why: notNow(first.item) ?? 'accepted' };
  }
  return open.length === 1 ? { kind: 'number', itemId: open[0].id, number: open[0].number } : { kind: 'any' };
}

/**
 * Without the AI nobody looks for the number of a frame: with several open ones the student is asked at once, not after a request that could only come
 * back with this question (100 §5.3). Null — the frame goes as it is: its number is known, there is one open number, or the lesson is not known here
 * and the server asks itself.
 */
export function openChoice(question: HandInQuestion, numbers: readonly LessonNumber[] | null, aiChecks: boolean): { id: string; number: string; isExtra: boolean }[] | null {
  if (aiChecks || question.kind !== 'any') return null;
  const open = openNumbers(numbers);
  return open.length > 1 ? open : null;
}

/** What «Выбрать номер» offers: every number that can be handed in now. */
export function openNumbers(numbers: readonly LessonNumber[] | null): { id: string; number: string; isExtra: boolean }[] {
  return (numbers ?? []).filter((item) => item.canSubmit).map(({ id, number, isExtra }) => ({ id, number, isExtra }));
}

/** A row of «К какому номеру это решение?». */
export type HandInRow = {
  /** Null — it stands there only to say why it is not one of them. */
  itemId: string | null;
  number: string;
  isExtra: boolean;
  condition: string | null;
  /** Of one that can be handed in: it has been handed in already and waits for the teacher, or has to be solved again. */
  note: 'teacher' | 'redo' | null;
  why: NotNow | null;
};

/**
 * The rows of the sheet: the framed number that cannot be handed in first, then those not handed in yet, those to be solved again, and
 * last those the teacher still has to look at. Without the lesson — the numbers alone, as the server gave them.
 */
export function handInRows(input: { choice: readonly { id: string; number: string; isExtra: boolean }[]; numbers: readonly LessonNumber[] | null; framed: readonly string[] }): HandInRow[] {
  const { choice, numbers, framed } = input;
  const known = (id: string) => numbers?.find((item) => item.id === id);
  const blocked = framed.flatMap((number): HandInRow[] => {
    if (!numbers || choice.some((item) => item.number === number)) return [];
    const item = numbers.find((candidate) => candidate.number === number);
    const why = notNow(item);
    return why ? [{ itemId: null, number, isExtra: item?.isExtra ?? false, condition: item?.conditionLatex ?? null, note: null, why }] : [];
  });
  const rows = choice.map((entry): HandInRow => {
    const item = known(entry.id);
    return { itemId: entry.id, number: entry.number, isExtra: entry.isExtra, condition: item?.conditionLatex ?? null, note: noteOf(item), why: null };
  });
  return [...blocked, ...openFirst(rows)];
}

function noteOf(item: LessonNumber | undefined): HandInRow['note'] {
  if (!item?.submission) return null;
  const redo = item.result === 'NOT_SOLVED' || (item.result === null && item.submission.verdict === 'INCORRECT');
  return redo ? 'redo' : item.submission.status === 'DONE' ? 'teacher' : null;
}

/** What waits for him, what he has to do again, what the teacher will look at, what is over; within each the order of the lesson. */
function openFirst(rows: readonly HandInRow[]): HandInRow[] {
  const rank = ({ note, why }: HandInRow) => (why !== null ? 3 : note === null ? 0 : note === 'redo' ? 1 : 2);
  return rows.map((row, index) => ({ row, index })).sort((a, b) => rank(a.row) - rank(b.row) || a.index - b.index).map(({ row }) => row);
}

/**
 * «Мои номера» of «⋯»: every number of the lesson with its statement, to be read while it is solved on the sheet — only the ones the
 * teacher had put there stood on it (Артём). The extra part is not named before it opens.
 */
export function ownNumberRows(numbers: readonly LessonNumber[] | null): HandInRow[] {
  const all = numbers ?? [];
  const extraOpen = all.every((item) => item.isExtra || item.passed);
  return openFirst(
    all
      .filter((item) => !item.isExtra || extraOpen)
      .map((item) => {
        const why = notNow(item);
        return { itemId: item.id, number: item.number, isExtra: item.isExtra, condition: item.conditionLatex, note: why === null ? noteOf(item) : null, why };
      }),
  );
}
