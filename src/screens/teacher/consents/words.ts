// How the state of a student's consent reads on the staff's side (100 §6). The words are legal texts of the site (`dict.consent.teacher`, put
// together by `@/domain/consent-text`); here is only which of them and with what weight. No React — unit-tested in tests/teacher-consents.test.ts.
import type { ParentState, StudentConsentRow } from '@/api/types';
import { consentFromRow, consentStateText } from '@/domain/consent-text';
import { shortDay } from '@/domain/dates';
import { keepWhen } from '@/domain/keep-together';
import { guessNameGender } from '@/domain/person-name';
import { zonedDayNumber, type DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import type { Dictionary, Locale } from '@/lib/i18n';

import { keepTail } from '../facts-line';

type Texts = Dictionary['consent']['teacher'];
type OwnTexts = MobileDictionary['teacher']['consents'];

/**
 * «11» at the end of a line and «дек.» on the next read as two things; so do «с» of «с устройства ученика»; and «можно» of «Нейросеть: можно» or
 * «писали» of «ещё не писали» stood alone on the last line. The words are the site's.
 */
const keepShort = (text: string) => keepTail(keepWhen(text).replace(/(?<=^|\s)(\p{L}) (?=\p{L})/gu, '$1\u00a0'), 2);

export type ConsentContext = {
  texts: Texts;
  /** The app's own words of the state (`m.teacher.consents`): never of the window, the message or a document. */
  own: OwnTexts;
  /** «сегодня», «вчера». */
  days: Dictionary['planner']['common']['days'];
  /** The name of the one who reads: a message he has prepared himself is «подготовили вы», an AI he has turned off «выключили вы». */
  viewer: string;
  locale: Locale;
  zone: DisplayZone;
  now: number;
};

const answerOf = (row: StudentConsentRow, givenBy: 'student' | 'parent' | 'school') => row.answers.find((answer) => answer.givenBy === givenBy);

/**
 * «Согласие: Ольга Смирнова, 17 сент. Нейросеть: можно» — the sentences of the site, put together by `consentStateText`; five of them are told
 * more exactly here (test people, rounds 9 and 10): nobody has written to this parent yet; the message was prepared by the one who reads, and so the
 * school's «no» was said by him; a reminder says when the message itself went; and the school's «no» does not hide that the parent had allowed it.
 * `list` — a row of «Согласия родителей», where «с нейросетью» stands beside the name already: the line says it again only when it is the parent who is
 * against, it begins with «Разрешила сама» when it is the student alone who has allowed, and with «Про нейросеть ещё не решила» of one who has no such
 * word at the name (100 R19): beside the others nothing was said of her.
 */
export function consentLine(row: StudentConsentRow, { texts, own, days, viewer, locale, zone, now }: ConsentContext, { list = false }: { list?: boolean } = {}): string {
  const parent = answerOf(row, 'parent');
  const { sentAt = null, sentByName = null } = row.link ?? {};
  const states = {
    ...texts.states,
    ...(sentAt === null && !row.answeredBefore ? { notSent: own.notWritten } : null),
    ...(sentAt !== null ? { reminded: own.reminded.replace('{sent}', dayOf(sentAt, { days, locale, zone, now })) } : null),
    ...(sentByName !== null && sentByName === viewer ? { sentFemale: own.sentByYou, sentMale: own.sentByYou, sentUnknown: own.sentByYou } : null),
    ...offBy(row, { own, viewer }),
  };
  const parentRefuses = parent !== undefined && !parent.aiAllowed && !parent.withdrawal;
  const state = consentStateText(consentFromRow(row), row.name, { texts: { ...texts, states }, locale, zone, now: new Date(now), chip: list && !parentRefuses });
  const alone = !list || parent !== undefined ? null : row.ai === 'on' ? own.allowedAlone : row.ai === 'ask' ? own.undecided : null;
  const overruled = !list && parent?.aiAllowed === true && answerOf(row, 'school') !== undefined;
  return keepShort(
    [alone ? alone[guessNameGender(row.name) === 'female' ? 'female' : 'male'] : null, overruled ? ended(state) : state, overruled ? own.parentAllowed : null].filter(Boolean).join(' '),
  );
}

/** «Нейросеть выключили вы»: his own name read as of somebody else beside «подготовили вы» (Игорь, round 10). */
function offBy(row: StudentConsentRow, { own, viewer }: Pick<ConsentContext, 'own' | 'viewer'>): Partial<Texts['states']> | null {
  return answerOf(row, 'school')?.signerName === viewer ? { schoolMale: own.offByYou, schoolFemale: own.offByYou, schoolUnknown: own.offByYou } : null;
}

/** «Нейросеть выключили вы, сегодня. Ученику нет 14 лет.» — the school's «no» alone, where the message to the parent stands right under it. */
export function schoolOffLine(row: StudentConsentRow, { texts, own, viewer, locale, zone, now }: Omit<ConsentContext, 'days'>): string {
  const alone = { ...row, parent: 'not-sent' as const, link: null, answers: row.answers.filter((answer) => answer.givenBy === 'school') };
  return keepShort(consentStateText(consentFromRow(alone), row.name, { texts: { ...texts, states: { ...texts.states, ...offBy(row, { own, viewer }), notSent: '', notSentByLink: '' } }, locale, zone, now: new Date(now) }));
}

const ended = (text: string) => (text.endsWith('.') ? text : `${text}.`);

/** «сегодня», «вчера», «16 дек.», as the sentences of the site have it. */
function dayOf(at: string, { days, locale, zone, now }: Pick<ConsentContext, 'days' | 'locale' | 'zone' | 'now'>): string {
  const ago = zonedDayNumber(now, zone) - zonedDayNumber(at, zone);
  return ago === 0 ? days.today : ago === 1 ? days.yesterday : shortDay(at, locale, zone, now);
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
