// Pure part of the one number picker of the platform (the site's `components/lesson-number-picker.tsx`,
// owner 17.12.2026: «выбор номеров — сеткой карточек с условиями везде, где выбираются номера»; 94 R18).
// No React — unit-tested in tests/lesson-number-picker-logic.test.ts.
import type { HomeworkNumberStatus, IsoDateTime, LessonNumberMark } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { DEVICE_ZONE, type DisplayZone } from '@/domain/time-zone';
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
 * (planned), and «уже в ДЗ до 5 нояб.» (the day and short month in the viewer's zone), joined with « · »;
 * null when there is nothing to say. Marks never disable a card.
 */
export function numberFootnote(
  number: Pick<PickerNumber, 'lessonMark' | 'inHomeworkUntil'>,
  texts: NumberFootnoteTexts,
  locale: Locale,
  zone: DisplayZone = DEVICE_ZONE,
): string | null {
  const mark = number.lessonMark === 'past' ? texts.alreadyInLesson : number.lessonMark === 'planned' ? texts.plannedInLesson : null;
  const until = number.inHomeworkUntil ? formatInZone(number.inHomeworkUntil, 'dayMonthShort', locale, zone) : null;
  const homework = until ? format(texts.inHomeworkUntil, { date: until }) : null;
  return [mark, homework].filter((part): part is string => part !== null).join(' · ') || null;
}

/** «Логарифмы · 12 номеров», and with picked numbers «Логарифмы · 12 номеров · выбрано 3». */
export function topicOptionLabel(
  topic: Pick<PickerTopic, 'title' | 'totalNumbers'>,
  pickedInTopic: number,
  texts: TopicOptionTexts,
  locale: Locale,
): string {
  const label = format(plural(locale, topic.totalNumbers, texts.topicOptionForms), { title: topic.title });
  return pickedInTopic > 0 ? format(texts.topicOptionSelected, { label, n: pickedInTopic }) : label;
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

/** Toggles an id; the selection keeps the order of the presses (the lesson's order of numbers). */
export function togglePickedId(current: readonly string[], id: string): string[] {
  return current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
}
