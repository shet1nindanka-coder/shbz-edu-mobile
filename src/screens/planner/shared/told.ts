// «Кирилл Зайцев получит уведомление», «3 ученика получат уведомление»: whom the school writes to about what the teacher is about to do.
// It is said before he does it — under «Перенести», at the student of a new lesson, in the question of the deletion. Not a hint: a line
// that names a consequence never is one (98 O10). Pure — unit-tested in tests/planner-lesson-menu.test.ts.
import type { MobileDictionary } from '@/i18n';
import { format, plural } from '@/lib/i18n/format';
import type { Locale } from '@/lib/i18n/locale';

export type ToldTexts = MobileDictionary['planner']['told'];

/** So many students are named; from four on their names say less than how many they are. */
export const TOLD_NAMED = 3;

/** The names, when all of them are known and there are few of them; null — only a number can be said. */
export function namedStudents(names: readonly string[], count: number, most: number = TOLD_NAMED): readonly string[] | null {
  return count > 0 && names.length === count && count <= most ? names : null;
}

/** Without a full stop: a line of its own, or a sentence of a question. Null — nobody hears of it. `most` — so many are named. */
export function toldLine({ names, count }: { names: readonly string[]; count: number }, told: ToldTexts, locale: Locale, most: number = TOLD_NAMED): string | null {
  if (count === 0) return null;
  const known = namedStudents(names, count, most);
  if (known === null) return plural(locale, count, told.forms);
  return known.length === 1 ? format(told.one, { name: known[0]! }) : format(told.many, { names: known.join(', ') });
}
