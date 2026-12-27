// Pure part of the one number picker of the platform (the site's `components/lesson-number-picker.tsx`,
// owner 17.12.2026: «выбор номеров — сеткой карточек с условиями везде, где выбираются номера»; 94 R18).
// No React — unit-tested in tests/lesson-number-picker-logic.test.ts.
import type { HomeworkNumberStatus, IsoDateTime, LessonNumberMark } from '@/api/types';
import { formatInZone } from '@/domain/dates';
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
 * The line under a card's statement: «Уже был на занятии» (past) or «Есть в запланированном занятии»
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

/** A line of the grid: a card, or what stands between the numbers that can be picked and those that cannot. */
export type PickerRow =
  | { kind: 'number'; key: string; number: PickerNumber }
  /** «Все номера темы уже засчитаны»: there is nothing to pick. */
  | { kind: 'allCounted'; key: string }
  /** «Уже засчитаны (5)»: the fold over the numbers that count as done. */
  | { kind: 'countedToggle'; key: string; count: number; open: boolean };

/**
 * The cards of a topic: first the numbers to pick, then — folded — the ones that already count as done, whether a press takes them
 * (`counted`) or not (`blockedReason`). Mixed in the order of the bank they hid the first number to pick under five others. The order
 * of the bank is kept in both parts. A picked number is never out of sight: a blocked one stands in the first part, where it can be
 * taken out, a counted one stays under the finger while the fold is open and goes up when it is closed.
 */
export function pickerRows(numbers: readonly PickerNumber[], selected: ReadonlySet<string>, countedOpen: boolean): PickerRow[] {
  const rowsOf = (part: readonly PickerNumber[]): PickerRow[] => part.map((number) => ({ kind: 'number', key: number.id, number }));
  const isFolded = ({ id, blockedReason, counted }: PickerNumber) =>
    blockedReason ? !selected.has(id) : counted === true && (countedOpen || !selected.has(id));
  const free = numbers.filter((number) => !isFolded(number));
  const counted = numbers.filter(isFolded);
  if (counted.length === 0) return rowsOf(free);
  return [
    ...(free.length > 0 ? rowsOf(free) : [{ kind: 'allCounted' as const, key: 'all-counted' }]),
    { kind: 'countedToggle', key: 'counted-toggle', count: counted.length, open: countedOpen },
    ...(countedOpen ? rowsOf(counted) : []),
  ];
}

/** Toggles an id; the selection keeps the order of the presses (the lesson's order of numbers). */
export function togglePickedId(current: readonly string[], id: string): string[] {
  return current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
}
