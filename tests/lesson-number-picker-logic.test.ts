// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  countSelectedInTopic,
  countSelectedTopics,
  isNumberLocked,
  numberFootnote,
  pickerRows,
  pickerStatement,
  togglePickedId,
  topicOptionLabel,
  topicStatementsOf,
  type PickerNumber,
  type PickerTopic,
} from '../src/components/lesson-number-picker/logic';
import { fixedOffsetZone, SCHOOL_ZONE } from '../src/domain/time-zone';
import { getDictionary } from '../src/i18n/get-dictionary';

const ru = getDictionary('ru').planner.lessonCompose;
const en = getDictionary('en').planner.lessonCompose;

const spaces = (text: string) => text.replace(/\u00a0/g, ' ');
/** The option of the topic select, with ordinary spaces. */
const option = (topic: Pick<PickerTopic, 'title' | 'totalNumbers'>, picked: number, locale: 'ru' | 'en' = 'ru') =>
  spaces(topicOptionLabel(topic, picked, locale === 'ru' ? ru : en, locale));

const topics: PickerTopic[] = [
  {
    id: 't1',
    title: 'Логарифмы',
    totalNumbers: 3,
    conditionsLoaded: true,
    numbers: [
      { id: 'n1', number: '1', status: 'GREEN', lessonMark: null, inHomeworkUntil: null, conditionLatex: '$x$' },
      { id: 'n2', number: '2', status: null, lessonMark: 'past', inHomeworkUntil: null, conditionLatex: null },
      { id: 'n3', number: '3', status: 'RED', lessonMark: 'planned', inHomeworkUntil: '2026-12-25T20:59:00.000Z', conditionLatex: null },
    ],
  },
  {
    id: 't2',
    title: 'Тригонометрия',
    totalNumbers: 2,
    numbers: [
      { id: 'n4', number: '1', conditionLatex: null },
      { id: 'n5', number: '2', conditionLatex: null },
    ],
  },
];

describe('lesson number picker: counts (site countSelectedTopics)', () => {
  it('counts the topics that have a selected number, from a set or a list', () => {
    assert.equal(countSelectedTopics(topics, new Set<string>()), 0);
    assert.equal(countSelectedTopics(topics, new Set(['n1', 'n3'])), 1);
    assert.equal(countSelectedTopics(topics, ['n2', 'n5']), 2);
    assert.equal(countSelectedTopics(topics, ['ghost']), 0);
  });

  it('counts the selected numbers of one topic', () => {
    assert.equal(countSelectedInTopic(topics[0]!, ['n1', 'n3', 'n4']), 2);
    assert.equal(countSelectedInTopic(topics[1]!, new Set(['n1'])), 0);
  });
});

describe('lesson number picker: footnote', () => {
  it('says nothing for a number without marks', () => {
    assert.equal(numberFootnote({ lessonMark: null, inHomeworkUntil: null }, ru, 'ru', SCHOOL_ZONE), null);
    assert.equal(numberFootnote({}, ru, 'ru', SCHOOL_ZONE), null);
    // The reason a number is blocked stands instead of its marks (98 O4).
    assert.equal(numberFootnote({ lessonMark: 'past', inHomeworkUntil: null, blockedReason: 'уже засчитан' }, ru, 'ru', SCHOOL_ZONE), 'уже засчитан');
  });

  it('past and planned lessons', () => {
    assert.equal(numberFootnote({ lessonMark: 'past', inHomeworkUntil: null }, ru, 'ru', SCHOOL_ZONE), 'Уже был на занятии');
    assert.equal(numberFootnote({ lessonMark: 'planned', inHomeworkUntil: null }, ru, 'ru', SCHOOL_ZONE), 'Есть в запланированном занятии');
  });

  it('the homework deadline is the day and short month in the viewer zone, joined with « · »', () => {
    // 25.12 20:59 UTC = 25.12 23:59 in Moscow, 26.12 03:59 in Novosibirsk (UTC+7).
    const until = '2026-12-25T20:59:00.000Z';
    assert.equal(numberFootnote({ lessonMark: null, inHomeworkUntil: until }, ru, 'ru', SCHOOL_ZONE), 'Уже в ДЗ до 25 дек.');
    assert.equal(numberFootnote({ lessonMark: null, inHomeworkUntil: until }, ru, 'ru', fixedOffsetZone(420)), 'Уже в ДЗ до 26 дек.');
    assert.equal(
      numberFootnote({ lessonMark: 'past', inHomeworkUntil: until }, ru, 'ru', SCHOOL_ZONE),
      'Уже был на занятии · уже в ДЗ до 25 дек.',
    );
    assert.equal(
      numberFootnote({ lessonMark: 'planned', inHomeworkUntil: until }, en, 'en', SCHOOL_ZONE),
      'In a planned lesson · already in homework due 25 Dec',
    );
  });
});

describe('lesson number picker: what is known of the number for this student', () => {
  const note = 'На занятии сегодня, ещё без отметки';
  const until = '2026-12-25T20:59:00.000Z';

  it('stands between the mark of a lesson and the homework, with a capital only where it begins the line', () => {
    assert.equal(numberFootnote({ note }, ru, 'ru', SCHOOL_ZONE), note);
    assert.equal(numberFootnote({ note, inHomeworkUntil: until }, ru, 'ru', SCHOOL_ZONE), `${note} · уже в ДЗ до 25 дек.`);
    assert.equal(
      numberFootnote({ lessonMark: 'past', note, inHomeworkUntil: until }, ru, 'ru', SCHOOL_ZONE),
      'Уже был на занятии · на занятии сегодня, ещё без отметки · уже в ДЗ до 25 дек.',
    );
    assert.equal(numberFootnote({ note: '', lessonMark: null }, ru, 'ru', SCHOOL_ZONE), null);
  });

  it('gives way to the reason a number cannot be picked', () => {
    assert.equal(numberFootnote({ note, inHomeworkUntil: until, blockedReason: 'Уже засчитан' }, ru, 'ru', SCHOOL_ZONE), 'Уже засчитан');
  });
});

describe('lesson number picker: topic option', () => {
  it('the topic and how many numbers it has, in the right plural form', () => {
    assert.equal(option({ title: 'Логарифмы', totalNumbers: 1 }, 0), 'Логарифмы · 1 номер');
    assert.equal(option({ title: 'Логарифмы', totalNumbers: 3 }, 0), 'Логарифмы · 3 номера');
    assert.equal(option({ title: 'Логарифмы', totalNumbers: 12 }, 0), 'Логарифмы · 12 номеров');
    assert.equal(option({ title: 'Logs', totalNumbers: 1 }, 0, 'en'), 'Logs · 1 problem');
  });

  it('adds how many of its numbers are picked', () => {
    assert.equal(option({ title: 'Логарифмы', totalNumbers: 12 }, 3), 'Логарифмы · 12 номеров · выбрано 3');
    assert.equal(option({ title: 'Logs', totalNumbers: 5 }, 2, 'en'), 'Logs · 5 problems · 2 selected');
  });

  it('breaks inside the title or after a dot, never between a figure and its word', () => {
    const pieces = topicOptionLabel({ title: 'Производная и исследование функций', totalNumbers: 6 }, 2, ru, 'ru').split(' ');
    assert.deepEqual(pieces.map(spaces), ['Производная', 'и', 'исследование', 'функций ·', '6 номеров ·', 'выбрано 2']);
  });
});

describe('lesson number picker: statements (site useTopicConditions)', () => {
  it('a topic with its statements uses them; a missing one is null', () => {
    assert.equal(pickerStatement(topics[0]!, topics[0]!.numbers[0]!, undefined), '$x$');
    assert.equal(pickerStatement(topics[0]!, topics[0]!.numbers[1]!, undefined), null);
  });

  it('another topic: undefined while loading, then the fetched record; a failed read ({}) is null', () => {
    const number = topics[1]!.numbers[0]!;
    assert.equal(pickerStatement(topics[1]!, number, undefined), undefined);
    assert.equal(pickerStatement(topics[1]!, number, { n4: '$y$' }), '$y$');
    assert.equal(pickerStatement(topics[1]!, number, {}), null);
  });
});

describe('lesson number picker: selection', () => {
  it('toggles an id and keeps the order of the presses', () => {
    assert.deepEqual(togglePickedId([], 'n3'), ['n3']);
    assert.deepEqual(togglePickedId(['n3'], 'n1'), ['n3', 'n1']);
    assert.deepEqual(togglePickedId(['n3', 'n1'], 'n3'), ['n1']);
  });
});

describe('the limit of a set (`remaining`)', () => {
  it('locks the numbers that are not picked once nothing more fits; a picked one can be taken out', () => {
    assert.equal(isNumberLocked({ selected: false, disabled: false, remaining: 0 }), true);
    assert.equal(isNumberLocked({ selected: false, disabled: false, remaining: -2 }), true);
    assert.equal(isNumberLocked({ selected: true, disabled: false, remaining: 0 }), false);
    assert.equal(isNumberLocked({ selected: false, disabled: false, remaining: 1 }), false);
    assert.equal(isNumberLocked({ selected: false, disabled: false, remaining: undefined }), false);
  });

  it('a blocked number (already counted for the homework) cannot be picked, a picked one can be taken out (98 O4)', () => {
    assert.equal(isNumberLocked({ selected: false, disabled: false, remaining: 5, blocked: true }), true);
    assert.equal(isNumberLocked({ selected: true, disabled: false, remaining: 5, blocked: true }), false);
    assert.equal(isNumberLocked({ selected: false, disabled: false, remaining: undefined, blocked: false }), false);
  });

  it('a request in flight locks every card', () => {
    assert.equal(isNumberLocked({ selected: true, disabled: true, remaining: 5 }), true);
  });
});

describe('the statements of a topic', () => {
  it('load, arrive, fail', () => {
    assert.deepEqual(topicStatementsOf({ isError: false, data: undefined }, 3), { failed: false, fetched: undefined });
    assert.deepEqual(topicStatementsOf({ isError: false, data: { n1: '$x$', n2: null } }, 2), { failed: false, fetched: { n1: '$x$', n2: null } });
    assert.deepEqual(topicStatementsOf({ isError: true, data: undefined }, 3), { failed: true, fetched: {} });
  });

  it('an empty answer for a topic with numbers is a failure of the server, for an empty topic it is not', () => {
    assert.deepEqual(topicStatementsOf({ isError: false, data: {} }, 3), { failed: true, fetched: {} });
    assert.deepEqual(topicStatementsOf({ isError: false, data: {} }, 0), { failed: false, fetched: {} });
  });

  it('statements read earlier stay when a later read fails', () => {
    assert.deepEqual(topicStatementsOf({ isError: true, data: { n1: null } }, 1), { failed: false, fetched: { n1: null } });
  });
});

// Анна, 26.12.2026: in «Добавить номер» the first five cards of the topic were grey.
describe('numbers that already count as done', () => {
  const free = (id: string): PickerNumber => ({ id, number: id });
  const counted = (id: string): PickerNumber => ({ id, number: id, blockedReason: 'Уже засчитан' });
  const topic = [counted('1'), free('2'), counted('3'), free('4')];
  const view = (numbers: PickerNumber[], selected: string[], open: boolean) =>
    pickerRows(numbers, new Set(selected), open).map((row) => (row.kind === 'number' ? row.number.id : row.kind === 'countedToggle' ? `fold ${row.count}` : row.kind));

  it('stand folded after the ones that can be picked, both parts in the order of the bank', () => {
    assert.deepEqual(view(topic, [], false), ['2', '4', 'fold 2']);
    assert.deepEqual(view(topic, [], true), ['2', '4', 'fold 2', '1', '3']);
  });

  it('a picked one stays above: it can be taken out', () => {
    assert.deepEqual(view(topic, ['3'], false), ['2', '3', '4', 'fold 1']);
  });

  // Игорь, round 7: a lesson may repeat a solved number, but the first card to pick must not stand under five green ones.
  it('the ones a press still takes stand in the same fold; picked in it, a card stays under the finger', () => {
    const solved = (id: string): PickerNumber => ({ id, number: id, counted: true });
    const mixed = [solved('1'), free('2'), counted('3'), solved('4')];
    assert.deepEqual(view(mixed, [], false), ['2', 'fold 3']);
    assert.deepEqual(view(mixed, [], true), ['2', 'fold 3', '1', '3', '4']);
    assert.deepEqual(view(mixed, ['4'], true), ['2', 'fold 3', '1', '3', '4']);
    // Closed, the fold does not hide what is picked.
    assert.deepEqual(view(mixed, ['4'], false), ['2', '4', 'fold 2']);
    assert.deepEqual(view([solved('1')], [], false), ['allCounted', 'fold 1']);
    // They are cards like the others: nothing locks them.
    assert.equal(isNumberLocked({ selected: false, disabled: false, remaining: 5, blocked: Boolean(solved('1').blockedReason) }), false);
  });

  it('nothing to pick is said; without blocked numbers the grid is the topic as it is', () => {
    assert.deepEqual(view([counted('1')], [], false), ['allCounted', 'fold 1']);
    assert.deepEqual(view([free('2'), free('1')], ['1'], false), ['2', '1']);
    assert.deepEqual(view([], [], false), []);
  });
});
