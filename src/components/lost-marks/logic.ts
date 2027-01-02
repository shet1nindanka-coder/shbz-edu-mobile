// The words of the card about marks the server has not taken. No React; tests/lost-marks.test.ts.
import { errorText, isNetworkError } from '@/api/errors';
import { keepTogether } from '@/domain/keep-together';
import type { MobileDictionary } from '@/i18n/mobile';
import { format } from '@/lib/i18n/format';
import type { LostMark } from '@/services/lost-marks';

/** Numbers that are named; the rest is counted. */
const NAMED = 4;

/** The server's own words about a mark it refused; null — there was no answer: the mark says itself that it is not saved. */
export function refusalText({ refusal }: Pick<LostMark, 'refusal'>, fallback: string): string | null {
  return refusal === undefined || isNetworkError(refusal) ? null : errorText(refusal, fallback);
}

/**
 * «Отметки не сохранились: № 010206, 521», in a class «Не сохранилось: Полина — 010206; Захар — 521». A mark that was to be taken off is
 * «не снята»: «не сохранилась» was read as the mark itself, and «Повторить» took it away. By first names; two of the same
 * name are called in full. Beyond four numbers «и ещё 3». A number never stands apart from its «№» or from its pupil's dash.
 */
export function lostMarksText(marks: readonly LostMark[], t: MobileDictionary['common']['marks']): string {
  const more = marks.length > NAMED ? ` ${keepTogether(format(t.lostMore, { n: marks.length - NAMED }))}` : '';
  const named = marks.slice(0, NAMED);
  const everybody = new Map(marks.flatMap(({ who }) => (who ? [[who.id, firstName(who.name)] as const] : [])));
  const said = [named.filter(({ value }) => value !== null), named.filter(({ value }) => value === null)].flatMap((part, at) =>
    part.length === 0 ? [] : [part.every(({ who }) => who === null) ? numbersText(part, at === 1, t) : pupilsText(part, at === 1, everybody, t)],
  );
  // Each in a line of its own.
  return `${said.join('.\n')}${more}`;
}

function numbersText(marks: readonly LostMark[], removed: boolean, t: MobileDictionary['common']['marks']): string {
  const [one, many] = removed ? [t.lostRemovedOne, t.lostRemovedMany] : [t.lostOne, t.lostMany];
  return format(marks.length === 1 ? one : many, { numbers: marks.map(({ number }) => number).join(', ') }).replace(/(№|No\.) /, '$1\u00a0');
}

/** `everybody` — the first names of all of them, by id. */
function pupilsText(marks: readonly LostMark[], removed: boolean, everybody: ReadonlyMap<string, string>, t: MobileDictionary['common']['marks']): string {
  const pupils = new Map<string, { name: string; numbers: string[] }>();
  for (const { who, number } of marks) {
    const id = who?.id ?? '';
    const known = pupils.get(id) ?? { name: who?.name ?? '', numbers: [] };
    pupils.set(id, { ...known, numbers: [...known.numbers, number] });
  }
  const nameOf = (id: string, name: string) => ([...everybody.values()].filter((other) => other === firstName(name)).length > 1 ? name : (everybody.get(id) ?? name));
  const list = [...pupils].map(([id, { name, numbers }]) => format(t.lostOf, { name: nameOf(id, name), numbers: numbers.join(', ') }).replace(/ — /, '\u00a0—\u00a0'));
  return format(removed ? t.lostRemovedInClass : t.lostInClass, { list: list.join('; ') });
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
