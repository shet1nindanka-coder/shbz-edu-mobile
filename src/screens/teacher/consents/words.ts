// How the state of a student's consent reads on the staff's side (100 §6). The words are legal texts of the site (`dict.consent.teacher`, put
// together by `@/domain/consent-text`); here is only which of them and with what weight. No React — unit-tested in tests/teacher-consents.test.ts.
import type { ParentState, StudentConsentRow } from '@/api/types';
import { consentFromRow, consentStateText } from '@/domain/consent-text';
import { keepWhen } from '@/domain/keep-together';
import type { DisplayZone } from '@/domain/time-zone';
import type { Dictionary, Locale } from '@/lib/i18n';

type Texts = Dictionary['consent']['teacher'];

/**
 * «11» at the end of a line and «дек.» on the next read as two things; so do «с» of «с устройства ученика» and «можно» of «Нейросеть: можно», alone on
 * the last line. The words are the site's.
 */
const keepShort = (text: string) =>
  keepWhen(text)
    .replace(/(?<=^|\s)(\p{L}) (?=\p{L})/gu, '$1\u00a0')
    .replace(/: (?=\S+$)/u, ':\u00a0');

/** «Согласие: Ольга Смирнова, 17 сент. Нейросеть: можно». `chip` — «с нейросетью» stands beside the name already, and the line does not repeat it. */
export function consentLine(row: StudentConsentRow, { texts, locale, zone, now, chip = false }: { texts: Texts; locale: Locale; zone: DisplayZone; now: number; chip?: boolean }): string {
  return keepShort(consentStateText(consentFromRow(row), row.name, { texts, locale, zone, now: new Date(now), chip }));
}

/** The parent has not been written to, or three days have passed: it is the teacher's move. */
export function waitsForTeacher(parent: ParentState): boolean {
  return parent === 'remind' || parent === 'not-sent';
}

/** What the button sends now: the message with the link, or the reminder. */
export function messageKind(parent: ParentState): 'link' | 'reminder' {
  return parent === 'remind' ? 'reminder' : 'link';
}

/** «с нейросетью» / «без нейросети»; null — nobody has answered for him yet. */
export function aiChip(ai: StudentConsentRow['ai'], chips: Texts['chips']): string | null {
  return ai === 'on' ? chips.ai : ai === 'off' ? chips.noAi : null;
}
