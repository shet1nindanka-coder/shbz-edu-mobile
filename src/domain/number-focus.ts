/**
 * How a set of numbers is shown without growing the screen (docs/design/glass-over-paper.md §7, principle
 * 5): the counts for the status bar, the strip of numbers that still need work, the number to focus on,
 * and the groups of the «Все номера» sheet. Pure; the numbers stay strings (leading zeros are part of
 * the recorded spelling).
 */
import type { HomeworkNumberStatus } from "@/domain/enums";

export type FocusNumber = { id: string; number: string; status: HomeworkNumberStatus | null };

export type StatusKey = HomeworkNumberStatus | "none";

/** Order of the groups in «Все номера» and of the strip: what needs attention first. */
export const STATUS_GROUP_ORDER: readonly StatusKey[] = ["RED", "none", "YELLOW", "GREEN"];

export function statusKeyOf(status: HomeworkNumberStatus | null | undefined): StatusKey {
  return status ?? "none";
}

export type NumberCounts = { green: number; yellow: number; red: number; none: number };

export function countByStatus(numbers: readonly { status: HomeworkNumberStatus | null }[]): NumberCounts {
  const counts: NumberCounts = { green: 0, yellow: 0, red: 0, none: 0 };
  for (const entry of numbers) {
    if (entry.status === "GREEN") counts.green += 1;
    else if (entry.status === "YELLOW") counts.yellow += 1;
    else if (entry.status === "RED") counts.red += 1;
    else counts.none += 1;
  }
  return counts;
}

/** Numbers that are not closed yet: «не решено» and not marked. */
export function leftCount(counts: NumberCounts): number {
  return counts.red + counts.none;
}

/**
 * A set of up to this many numbers is a row of all of them, in the order of the homework: they fit a phone, nobody has to look
 * for a number that has left the row, and the row is the same one tomorrow.
 */
export const STRIP_HOLDS_ALL = 6;

/**
 * The strip under the summary. A small set (`STRIP_HOLDS_ALL`) — every number, as given. A larger one — the numbers that still
 * need work: «не решено» first, then the ones without a mark, each group in the given order; when everything is closed, all.
 */
export function stripNumbers<T extends FocusNumber>(numbers: readonly T[]): T[] {
  if (numbers.length <= STRIP_HOLDS_ALL) return [...numbers];
  const red = numbers.filter((entry) => entry.status === "RED");
  const none = numbers.filter((entry) => entry.status === null);
  const remaining = [...red, ...none];
  return remaining.length > 0 ? remaining : [...numbers];
}

/**
 * The strip of an open page. The numbers it began with (`shownIds`) stay in their places, with their new colour: a number that
 * left the row the moment it was solved took its tile away from under the eye while its card was still open. What needs work
 * again joins at the end, and so do the selected number, whichever it is — the card below always has its tile — and those the
 * page speaks of (`namedIds`: «Верно: 204» of a check that ended while the student was away). Nothing shown yet, or another
 * homework in the same place: `stripNumbers`. A small set is always all there, in its own order.
 */
export function keepStrip<T extends FocusNumber>(
  shownIds: readonly string[],
  numbers: readonly T[],
  selectedId: string | null,
  namedIds: readonly string[] = [],
): T[] {
  if (numbers.length <= STRIP_HOLDS_ALL) return [...numbers];
  const byId = new Map(numbers.map((entry) => [entry.id, entry]));
  const kept = shownIds.flatMap((id) => byId.get(id) ?? []);
  const row = kept.length > 0 ? kept : stripNumbers(numbers);
  const inRow = new Set(row.map((entry) => entry.id));
  const joins = (entry: T) => entry.status === "RED" || entry.status === null || entry.id === selectedId || namedIds.includes(entry.id);
  const joining = numbers.filter((entry) => !inRow.has(entry.id) && joins(entry));
  return [...row, ...joining];
}

/**
 * The number whose card is shown: the picked one while it still exists, else the first «не решено»,
 * else the first without a mark, else the first.
 */
export function pickFocusNumberId(numbers: readonly FocusNumber[], pickedId?: string | null): string | null {
  if (pickedId && numbers.some((entry) => entry.id === pickedId)) return pickedId;
  return (
    numbers.find((entry) => entry.status === "RED")?.id ??
    numbers.find((entry) => entry.status === null)?.id ??
    numbers[0]?.id ??
    null
  );
}

/** Groups of «Все номера»: by status in `STATUS_GROUP_ORDER`, empty groups dropped, the order inside kept. */
export function groupByStatus<T extends FocusNumber>(numbers: readonly T[]): { status: StatusKey; numbers: T[] }[] {
  return STATUS_GROUP_ORDER.map((status) => ({
    status,
    numbers: numbers.filter((entry) => statusKeyOf(entry.status) === status),
  })).filter((group) => group.numbers.length > 0);
}

/**
 * A long set of tiles shows the last three digits when every number shares the rest («051004» → «004»). Returns the length of
 * the common prefix to cut, or 0 to show the numbers whole. The tiles of a homework ask `tilePrefixLength`.
 */
export function commonPrefixLength(numbers: readonly { number: string }[]): number {
  const first = numbers[0]?.number ?? "";
  if (numbers.length < 2 || first.length <= 3) return 0;
  const prefix = first.slice(0, -3);
  return numbers.every((entry) => entry.number.length === first.length && entry.number.startsWith(prefix)) ? prefix.length : 0;
}

/** Up to here every number is written whole: a dozen tiles have the room, and «204» in place of «010204» is another real number. */
const WHOLE_NUMBERS_MAX = 12;

/** What the tiles of a homework cut off: nothing of a set of up to twelve numbers, of a larger one `commonPrefixLength`. */
export function tilePrefixLength(numbers: readonly { number: string }[]): number {
  return numbers.length <= WHOLE_NUMBERS_MAX ? 0 : commonPrefixLength(numbers);
}

/** Where the row of tiles is scrolled to with this tile in its middle; the ends of the row stay at the edges. */
export function centredOffset(tile: { x: number; width: number }, rowWidth: number, contentWidth: number): number {
  const wanted = tile.x + tile.width / 2 - rowWidth / 2;
  return Math.max(0, Math.min(wanted, contentWidth - rowWidth));
}

/** The tile label of a number in «Все номера»: its tail after the common prefix, or the whole number. */
export function shortNumber(number: string, prefixLength: number): string {
  return prefixLength > 0 ? number.slice(prefixLength) : number;
}
