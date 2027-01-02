// Pure part of the one number picker of the platform (the site's `components/lesson-number-picker.tsx`,
// owner 17.12.2026: «выбор номеров — сеткой карточек с условиями везде, где выбираются номера»; 94 R18).
// No React — unit-tested in tests/lesson-number-picker-logic.test.ts.
import type { HomeworkNumberStatus, IsoDateTime, LessonNumberMark } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { nextFoldedShow } from '@/domain/folded-list';
import { keepTogether } from '@/domain/keep-together';
import { capitalized, uncapitalized } from '@/domain/text';
import { DEVICE_ZONE, type DisplayZone } from '@/domain/time-zone';
import { topicConditionsFrom } from '@/domain/topic-conditions';
import { format, plural } from '@/lib/i18n/format';
import type { Locale } from '@/lib/i18n/locale';

/**
 * A number of the grid. Fits `ComposeBoardTopic` (the lesson composer), `AssignBoardTopic` (the card's
 * assign tab) and the bank topics of the board's add sheet, which know no student statuses.
 */
export type PickerNumber = {
  id: string;
  number: string;
  /** The student's status; `null` = «Не отмечено»; absent = unknown (the bank): the card has no badge. */
  status?: HomeworkNumberStatus | null;
  /** «Уже был на занятии» / «Есть в запланированном занятии». */
  lessonMark?: LessonNumberMark | null;
  /** Deadline of an active homework of the student with this number — «уже в ДЗ до …». */
  inHomeworkUntil?: IsoDateTime | null;
  /**
   * What else is known of the number for this student, a line that begins with a capital: «На занятии сегодня, ещё без отметки», «Уже в
   * ДЗ до 25 дек., просрочено» (`useStudentNumberFacts`). It marks a card, never locks it. When it speaks of a homework itself,
   * `inHomeworkUntil` is null.
   */
  note?: string | null;
  /**
   * He has it to solve already, as far as the caller knows («Уже заданы (7)»): the card can be picked and stands after the others, in a fold of its own.
   * `inHomeworkUntil` and a planned `lessonMark` say it by themselves, whatever stands here: the caller may not have read it yet.
   */
  given?: boolean;
  /**
   * The number counts as done already, and can be picked all the same (a lesson may repeat it): the card is as bright as the others,
   * but stands after them, in the fold of the picker («Уже засчитаны (5)»). One that cannot be picked has a `blockedReason`.
   */
  counted?: boolean;
  /**
   * Why the number cannot be picked — «уже засчитан»: a homework takes no counted number (98 O4). The card is folded after the
   * others, dimmed, and says the reason in place of its footnote, to the eye and to the screen reader. Absent / null = it can.
   */
  blockedReason?: string | null;
  /** The statement; only trusted when the topic's `conditionsLoaded`. */
  conditionLatex?: string | null;
};

export type PickerTopic = {
  id: string;
  title: string;
  totalNumbers: number;
  /** The statements came with the topic; otherwise they are read when the topic is chosen. */
  conditionsLoaded?: boolean;
  numbers: readonly PickerNumber[];
};

/** `dict.planner.lessonCompose` texts of a footnote. */
export type NumberFootnoteTexts = { alreadyInLesson: string; plannedInLesson: string; inHomeworkUntil: string };

/** `dict.planner.lessonCompose` texts of the topic select. */
export type TopicOptionTexts = { topicOptionForms: readonly string[]; topicOptionSelected: string };

/** How many topics have at least one selected number — «Выбрано: 5 · тем: 2». */
export function countSelectedTopics(topics: readonly PickerTopic[], selectedIds: ReadonlySet<string> | readonly string[]): number {
  const selected: ReadonlySet<string> = selectedIds instanceof Set ? selectedIds : new Set(selectedIds as readonly string[]);
  return topics.filter((topic) => topic.numbers.some((number) => selected.has(number.id))).length;
}

/** How many numbers of one topic are selected (the count in its select option). */
export function countSelectedInTopic(topic: PickerTopic, selectedIds: ReadonlySet<string> | readonly string[]): number {
  const selected: ReadonlySet<string> = selectedIds instanceof Set ? selectedIds : new Set(selectedIds as readonly string[]);
  return topic.numbers.filter((number) => selected.has(number.id)).length;
}

/**
 * The line over a card's statement: «Уже был на занятии» (past) or «Есть в запланированном занятии»
 * (planned), the caller's `note`, and «уже в ДЗ до 5 нояб.» (the day and short month in the viewer's zone), joined with « · »;
 * null when there is nothing to say. Marks never disable a card; a blocked one says its reason instead of them.
 * It is a line of its own under one card after another, so each begins with a capital: «Уже в ДЗ до 5 нояб.» (98 §3.6).
 */
export function numberFootnote(
  number: Pick<PickerNumber, 'lessonMark' | 'note' | 'inHomeworkUntil' | 'blockedReason'>,
  texts: NumberFootnoteTexts,
  locale: Locale,
  zone: DisplayZone = DEVICE_ZONE,
): string | null {
  if (number.blockedReason) return number.blockedReason;
  const mark = number.lessonMark === 'past' ? texts.alreadyInLesson : number.lessonMark === 'planned' ? texts.plannedInLesson : null;
  const until = number.inHomeworkUntil ? formatInZone(number.inHomeworkUntil, 'dayMonthShort', locale, zone) : null;
  const homework = until ? format(texts.inHomeworkUntil, { date: until }) : null;
  // After the mark of a lesson the note is a fact in the middle of the line.
  const note = number.note ? (mark ? uncapitalized(number.note) : number.note) : null;
  return capitalized([mark, note, homework].filter((part): part is string => part !== null).join(' · ')) || null;
}

/** « · 6 номеров»: the figure stays with its word and the dot with what stands before it; the line breaks after the dot. */
function heldFacts(tail: string): string {
  return tail.split(' · ').map(keepTogether).join('\u00a0· ');
}

/**
 * «Логарифмы · 12 номеров», and with picked numbers «Логарифмы · 12 номеров · выбрано 3». The title breaks like any text, the
 * counts do not: a long title left «6» at the end of one line and «номеров» at the start of the next.
 */
export function topicOptionLabel(
  topic: Pick<PickerTopic, 'title' | 'totalNumbers'>,
  pickedInTopic: number,
  texts: TopicOptionTexts,
  locale: Locale,
): string {
  const count = format(plural(locale, topic.totalNumbers, texts.topicOptionForms), { title: '' });
  const picked = pickedInTopic > 0 ? format(texts.topicOptionSelected, { label: '', n: pickedInTopic }) : '';
  return `${topic.title}${heldFacts(count)}${heldFacts(picked)}`;
}

/**
 * The statement a card shows (the site's `useTopicConditions`): the topic's own when its statements came
 * with it; otherwise the fetched record — `undefined` while it loads (the card shows a skeleton), `null`
 * when the number has none or the read failed (`{}`).
 */
export function pickerStatement(
  topic: Pick<PickerTopic, 'conditionsLoaded'>,
  number: Pick<PickerNumber, 'id' | 'conditionLatex'>,
  fetched: Readonly<Record<string, string | null>> | undefined,
): string | null | undefined {
  if (topic.conditionsLoaded) return number.conditionLatex ?? null;
  if (fetched === undefined) return undefined;
  return fetched[number.id] ?? null;
}

/** The statements of a topic as the grid needs them. */
export type TopicStatements = {
  /** Nothing readable came: the grid says so above the cards. */
  failed: boolean;
  /** `undefined` while they load (skeletons); `{}` after a failure (cards without statements). */
  fetched: Readonly<Record<string, string | null>> | undefined;
};

/**
 * What a read of `content.getTopicConditions` amounts to. An empty answer for a topic that has numbers is a
 * failure of the server too (`topicConditionsFrom`). Statements read earlier stay when a later read fails.
 */
export function topicStatementsOf(read: { isError: boolean; data: Record<string, string | null> | undefined }, numbersCount: number): TopicStatements {
  if (read.data !== undefined) {
    const conditions = topicConditionsFrom({ conditions: read.data }, numbersCount);
    return conditions === null ? { failed: true, fetched: {} } : { failed: false, fetched: conditions };
  }
  return read.isError ? { failed: true, fetched: {} } : { failed: false, fetched: undefined };
}

/**
 * Whether a card cannot be toggled: everything while a request is in flight (`disabled`); once no more numbers
 * fit into the set (`remaining` ≤ 0) or when the number is blocked, only the cards that are not picked — a picked one can
 * always be taken out.
 */
export function isNumberLocked(input: { selected: boolean; disabled: boolean; remaining: number | undefined; blocked?: boolean }): boolean {
  return input.disabled || (!input.selected && (input.blocked === true || (input.remaining !== undefined && input.remaining <= 0)));
}

/** The parts of a topic, in their order: what there is to pick, what the student has already been given, what counts as done. */
export type PickerPart = 'free' | 'given' | 'counted';

/** A line of the grid: a card, or what stands between the parts. */
export type PickerRow =
  | { kind: 'number'; key: string; number: PickerNumber }
  /** «Все номера темы уже засчитаны»: there is nothing to pick. */
  | { kind: 'allCounted'; key: string }
  /** «Уже заданы (7)»: the fold over the numbers the student has at a lesson or at home and has not solved. */
  | { kind: 'givenToggle'; key: string; count: number; open: boolean }
  /** «Уже засчитаны (5)»: the fold over the numbers that count as done. */
  | { kind: 'countedToggle'; key: string; count: number; open: boolean }
  /** «Показать ещё» under the cards of one part: `next` — how many of them it shows. */
  | { kind: 'more'; key: string; part: PickerPart; next: number };

/** Which folds are open, and how many cards a part draws (absent — all of them: a recycled list needs no portions). */
export type PickerView = { open: Readonly<Record<'given' | 'counted', boolean>>; show?: Readonly<Record<PickerPart, number>> };

/**
 * The student has it to solve already: in a homework whose deadline is ahead, in a lesson that is ahead or on — `lessonMark`, or the caller, who knows
 * of a homework that is over and not done, too (`StudentNumberFacts.isGiven`). «Уже был на занятии» of the past is no reason: that is how a number of a
 * lesson gets home.
 */
const isGivenAlready = ({ given, inHomeworkUntil, lessonMark }: PickerNumber) => given === true || Boolean(inHomeworkUntil) || lessonMark === 'planned';

/**
 * The cards of a topic: first the numbers to pick, then — folded — the ones the student has been given already, then the ones that count as done, whether
 * a press takes them (`counted`) or not (`blockedReason`). Mixed in the order of the bank they hid the first number to pick under five others, and with
 * the given ones among the free a teacher gave the same number twice (round 9). The order of the bank is kept in every part. A picked number is never
 * out of sight: a blocked one stands in the first part, where it can be taken out, a given or a counted one stays under the finger while its fold is
 * open and goes up when it is closed.
 */
export function pickerRows(numbers: readonly PickerNumber[], selected: ReadonlySet<string>, { open, show }: PickerView): PickerRow[] {
  const partOf = (number: PickerNumber): PickerPart => {
    const picked = selected.has(number.id);
    if (number.blockedReason) return picked ? 'free' : 'counted';
    const part = number.counted ? 'counted' : isGivenAlready(number) ? 'given' : null;
    return part === null || (picked && !open[part]) ? 'free' : part;
  };
  const parts: Record<PickerPart, PickerNumber[]> = { free: [], given: [], counted: [] };
  for (const number of numbers) parts[partOf(number)].push(number);

  const cardsOf = (part: PickerPart): PickerRow[] => {
    const all = parts[part];
    const shown = show?.[part] ?? all.length;
    const next = nextFoldedShow(shown, all.length);
    return [
      ...all.slice(0, shown).map((number): PickerRow => ({ kind: 'number', key: number.id, number })),
      ...(next === null ? [] : [{ kind: 'more' as const, key: `more-${part}`, part, next }]),
    ];
  };
  const { free, given, counted } = parts;
  return [
    ...(free.length === 0 && given.length === 0 && counted.length > 0 ? [{ kind: 'allCounted' as const, key: 'all-counted' }] : cardsOf('free')),
    ...(given.length > 0 ? [{ kind: 'givenToggle' as const, key: 'given-toggle', count: given.length, open: open.given }] : []),
    ...(given.length > 0 && open.given ? cardsOf('given') : []),
    ...(counted.length > 0 ? [{ kind: 'countedToggle' as const, key: 'counted-toggle', count: counted.length, open: open.counted }] : []),
    ...(counted.length > 0 && open.counted ? cardsOf('counted') : []),
  ];
}

/**
 * Nothing of a topic is left to pick and something of it he has already: the sheet was two grey folds and silence, and a teacher looked for the
 * numbers in the wrong topic (Анна, round 10). Asked of the numbers as they are — not of what is picked, or the line would come and go under the
 * finger. Where everything is counted «Все номера темы уже засчитаны» says it.
 */
export function hasNoneFree(numbers: readonly PickerNumber[]): boolean {
  return pickerRows(numbers, NOTHING_PICKED, ALL_FOLDED)[0]?.kind === 'givenToggle';
}
const NOTHING_PICKED: ReadonlySet<string> = new Set();
const ALL_FOLDED: PickerView = { open: { given: false, counted: false } };

/**
 * What is picked without the numbers that have reached the set meanwhile — from another device, by an AI pick. They are not picked any more, also when they
 * are taken out of it again: the number came back into the grid ticked, and nobody had pressed it (the site's `useNumberSelection`, 672dc2b3). The same array
 * while nothing has to go. Not asked while they are being added: what has just been taken stays named while the sheet slides away.
 */
export function stillPicked(picked: readonly string[], existingIds: readonly string[]): readonly string[] {
  return picked.some((id) => existingIds.includes(id)) ? picked.filter((id) => !existingIds.includes(id)) : picked;
}

/** Toggles an id; the selection keeps the order of the presses (the lesson's order of numbers). */
export function togglePickedId(current: readonly string[], id: string): string[] {
  return current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
}
