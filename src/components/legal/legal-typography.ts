// How a legal text breaks into lines (test people, round 9: «г.» ended a line and «Москва» began the next, a phone number stood in two). Only while it is
// drawn: what is stored, versioned and compared with the site's stays as it is, and not a word of it changes. Pure — tests/legal-typography.test.ts.
import { keepDashes, keepTogether } from '@/domain/keep-together';
import { OPERATOR } from '@/lib/legal/operator';

/** «г. Москва», «ул. Ленина», «д. 5», «ч. 1 ст. 6», «п. 5»: an abbreviation stays with what it is of. */
const ABBREVIATIONS = /(?<![\p{L}\d])(г|ул|д|стр|кв|п|ч|ст)\. (?=\S)/giu;
/** «27 декабря», «90 дней», «2026 г.»: a figure stays with its word. */
const FIGURES = /(\d) (?=\p{L})/gu;
/** «152-ФЗ», «252-47-60»: no line ends at such a hyphen. U+2060 — a word joiner, nothing to see and nothing to read. */
const HYPHENS = /(\d)-(?=[\d\p{Lu}])/gu;

/** The number of the operator is one piece; its characters stay, its spaces do not break. */
const wholePhone = (text: string) => (OPERATOR.phone ? text.replaceAll(OPERATOR.phone, keepTogether(OPERATOR.phone)) : text);

export function legalTypography(text: string): string {
  return keepDashes(wholePhone(text))
    .replace(ABBREVIATIONS, '$1.\u00a0')
    .replace(/№ (?=\S)/g, '№\u00a0')
    .replace(FIGURES, '$1\u00a0')
    .replace(HYPHENS, '$1-\u2060');
}
