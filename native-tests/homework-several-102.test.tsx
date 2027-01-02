// One homework for several students (docs/spec/102-owner-list.md 2.1, with 10.6): the whole way of a teacher, driven through the UI on the mock server — one tap
// for one student as before, two more added inside the form, by the AI and by hand, a number one of them has counted, the begun form after a restart, the
// draft, «Выдать всем», the list. It is Monday, 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, flattenStyle, isHidden, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ANNA = 'teacher@example.com';
const OLGA = 'teacher3@example.com';
const DEVELOPER = 'dev@example.com';
const NEW_FOR_TIMUR = '/teacher/homework-plans/new?studentId=usr_timur';

const PHONE = { width: 402, height: 874 };
const UPRIGHT = { width: 820, height: 1180 };
const LYING = { width: 1180, height: 820 };

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const stateOf = (app: AppHandle, id: string) => (byTestId(app, id)?.props.accessibilityState ?? {}) as { checked?: boolean; disabled?: boolean };
/** Of the page in front: the one it was opened from stays mounted under it. */
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID) && !isHidden(node)).map((node) => String(node.props.testID));
/** Where a cell of a FlashList stands: recycled ones are not in the order of the tree. */
const topOf = (node: HostNode): number => {
  for (let current: HostNode | null = node; current; current = current.parent) {
    const { position, top } = flattenStyle(current.props.style);
    if (position === 'absolute' && typeof top === 'number') return top;
  }
  return 0;
};
/** The drawn rows of the sheet «Кому ДЗ» from the top, by the key of the student. */
const sheetRows = (app: AppHandle): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => /^draft-students-usr_/.test(String(node.props.testID ?? '')) && !isHidden(node))
    .sort((left, right) => topOf(left) - topOf(right))
    .map((node) => String(node.props.testID).replace('draft-students-usr_', ''));
const tickedIn = (app: AppHandle, prefix: string): string[] =>
  idsOf(app, new RegExp(`^${prefix}-usr_`))
    .filter((id) => stateOf(app, id).checked === true)
    .map((id) => id.replace(`${prefix}-usr_`, ''));
const inForm = (app: AppHandle): string[] => idsOf(app, /^draft-new-student-usr_/).map((id) => id.replace('draft-new-student-usr_', ''));

function setWindow(size: { width: number; height: number }): void {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { ...size, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

async function pass(app: AppHandle, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1000) await app.advance(Math.min(left, 1000));
  await app.settle();
}

/** The student's mark of a number, as the server has it. */
function mark({ mock }: Pick<AppHandle, 'mock'>, studentId: string, label: string, status: 'GREEN' | 'YELLOW' | null): void {
  const { statuses } = mock.backend.store;
  const homeworkNumberId = `num_${label}`;
  const at = '2026-11-10T09:00:00.000Z';
  const row = statuses.by('studentId', studentId).find((entry) => entry.homeworkNumberId === homeworkNumberId);
  if (row) statuses.update(row.id, { status, statusChangedAt: at });
  else statuses.insert({ id: `st_${studentId}_${label}`, studentId, homeworkNumberId, status, note: null, deadlineAt: null, createdAt: at, statusChangedAt: at, updatedAt: at });
}

/** 112 is counted for Даша alone, 113 for all three; the rest of the topic is free for everybody. */
const marked: NonNullable<LaunchOptions['arrange']> = (handle) => {
  for (const studentId of ['usr_timur', 'usr_dasha', 'usr_polina']) {
    for (const { id } of handle.mock.backend.store.numbers.by('topicId', 'top_linear')) mark(handle, studentId, id.replace('num_', ''), null);
    mark(handle, studentId, '113', 'GREEN');
  }
  mark(handle, 'usr_dasha', '112', 'YELLOW');
};

const inWindow =
  (size: { width: number; height: number }, arrange?: LaunchOptions['arrange']): NonNullable<LaunchOptions['arrange']> =>
  async (handle) => {
    setWindow(size);
    await arrange?.(handle);
  };

/** «Ещё ученику» → ticks → «Готово». */
async function add(app: AppHandle, ...students: string[]): Promise<void> {
  await tap(app, '#draft-new-one-more');
  await slide(app);
  for (const key of students) await tap(app, `#draft-students-usr_${key}`);
  await tap(app, '#draft-students-done');
  await slide(app);
  expect(hasTestId(app, 'draft-students-sheet')).toBe(false);
}

async function setDeadlineToday(app: AppHandle): Promise<void> {
  await tap(app, '#draft-new-set-deadline');
  await tap(app, 'button:Сегодня');
  await tap(app, 'button:Готово');
  await slide(app);
}

/** Everything the app has on the disk, as the next start finds it. */
async function disk(): Promise<Record<string, string>> {
  const storage = require('@react-native-async-storage/async-storage') as { default?: typeof import('@react-native-async-storage/async-storage').default };
  const AsyncStorage = storage.default ?? (storage as unknown as NonNullable<typeof storage.default>);
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith('shbz-query-cache'));
  const entries = await Promise.all(keys.map(async (key) => [key, (await AsyncStorage.getItem(key)) ?? ''] as const));
  return Object.fromEntries(entries);
}

afterEach(() => {
  setWindow(PHONE);
  jest.restoreAllMocks();
});

describe('one homework for three, by hand, on a phone (102 · 2.1)', () => {
  it('chooser → one more student, twice → numbers → «Выдать всем» → the list: everybody gets it, whoever has counted a number too', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans', arrange: marked });
    await tap(app, '#drafts-new');
    await app.settle();
    // One tap is one student, as it was.
    await tap(app, '#draft-targets-student-usr_timur');
    await app.settle();
    expect(textAt(app, 'draft-new-student')).toBe('ТНТимур Новиков');
    expect(textAt(app, 'draft-new-one-more')).toBe('Ещё ученику');
    expect(hasTestId(app, 'draft-new-students')).toBe(false);

    await tap(app, '#draft-new-one-more');
    await slide(app);
    expect(textAt(app, 'draft-students-sheet')).toContain('Кому ДЗ');
    expect(String(byTestId(app, 'draft-students-search')?.props.placeholder)).toBe('Имя или логин');
    // He is ticked and stands first, over the teacher's own students in the order of their names.
    const before = sheetRows(app);
    expect(before[0]).toBe('timur');
    expect([...before].sort()).toEqual(['artem', 'dasha', 'ilya', 'kirill', 'maria', 'polina', 'timur']);
    expect(tickedIn(app, 'draft-students')).toEqual(['timur']);
    expect(textAt(app, 'draft-students-count')).toBe('1 ученик');
    await tap(app, '#draft-students-usr_polina');
    await tap(app, '#draft-students-usr_dasha');
    // A tick works at once, and no row moves under the finger.
    expect(sheetRows(app)).toEqual(before);
    expect(textAt(app, 'draft-students-count')).toBe('3 ученика');
    await tap(app, '#draft-students-done');
    await slide(app);

    // As after a lesson: rows with a tick, in the order they were added, and the button is the last of them.
    expect(hasTestId(app, 'draft-new-student')).toBe(false);
    expect(inForm(app)).toEqual(['timur', 'polina', 'dasha']);
    expect(tickedIn(app, 'draft-new-student')).toEqual(['timur', 'polina', 'dasha']);
    expect(labelOf(app, 'draft-new-students')).toBe('Ученики');
    expect(textAt(app, 'draft-new-students')).toMatch(/Ещё ученику$/);

    await setDeadlineToday(app);
    await tap(app, 'radio:Выбрать вручную');
    await app.settle();
    // On the topic of the first. Nobody's mark is said, but whom a number does not fit is.
    expect(textAt(app, 'draft-new-numbers-topic')).toContain('Линейные уравнения');
    expect(labelOf(app, 'draft-new-numbers-number-112')).toContain('Даша не получит: уже засчитан');
    expect(textAt(app, 'draft-new-numbers-number-112')).toContain('Даша не получит: уже засчитан');
    expect(stateOf(app, 'draft-new-numbers-number-112').disabled).not.toBe(true);
    expect(plain(visibleText(app))).not.toMatch(/Не отмечено/i);
    // What all three have counted lies in the fold, locked.
    expect(hasTestId(app, 'draft-new-numbers-number-113')).toBe(false);
    expect(textAt(app, 'draft-new-numbers-counted-toggle')).toBe('Уже засчитаны (1)');
    await tap(app, '#draft-new-numbers-counted-toggle');
    expect(stateOf(app, 'draft-new-numbers-number-113').disabled).toBe(true);
    expect(labelOf(app, 'draft-new-numbers-number-113')).toContain('Уже засчитан всем');

    expect(textAt(app, 'draft-new-submit')).toBe('Выбрать номера');
    await tap(app, '#draft-new-numbers-number-112');
    await tap(app, '#draft-new-numbers-number-118');
    expect(textAt(app, 'draft-new-submit')).toBe('Собрать черновик');
    const { planner } = app.runtime.api;
    const create = jest.spyOn(planner, 'createHomeworkPlan');
    const save = jest.spyOn(planner, 'saveLessonItems');
    await tap(app, '#draft-new-submit');
    await app.settle();
    // One draft for three, with the minutes for an AI pick that may come later (10.6).
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ deadlineAt: expect.any(String), studentIds: ['usr_timur', 'usr_polina', 'usr_dasha'], dailyMinutes: 30, numberIds: ['num_112', 'num_118'] });
    // The number she has counted has left Даша's set before the page opened, and nobody else's.
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expect.any(String), expect.any(String), ['num_118'], [], ['num_112', 'num_118']);

    expect(app.path()).toMatch(/^\/teacher\/homework-plans\/hp_/);
    const planId = app.path().split('/').at(-1)!;
    expect(textAt(app, 'draft-board-app-bar')).toContain('ДЗ · Линейные уравнения');
    const rows = idsOf(app, /^draft-participant-toggle-/).map((id) => textAt(app, id));
    expect(rows).toEqual(['ДБДаша Белова1 номер', 'ПМПолина Морозова2 номера', 'ТНТимур Новиков2 номера']);
    expect(textAt(app, 'draft-issue-all')).toBe('Выдать всем (3)');

    await tap(app, '#draft-issue-all');
    await app.settle();
    expect(textAt(app, 'draft-notice')).toMatch(/^ДЗ выдано: Даша, Полина, Тимур, до \S+, \d+ \S+, \d\d:\d\d/);
    expect(hasTestId(app, 'draft-issue-failures')).toBe(false);
    expect(hasTestId(app, 'draft-notice-undo')).toBe(true);
    const { store } = app.mock.backend;
    expect(store.participants.by('lessonId', planId).every((row) => row.issuedAssignmentId !== null)).toBe(true);

    // The list calls it by its students.
    await app.open('/teacher/homework-plans');
    await tap(app, '#drafts-issued-toggle');
    await app.settle();
    expect(textAt(app, `draft-card-${planId}`)).toMatch(/^Даша, Полина, ТимурЛинейные уравнения/);
    expect(labelOf(app, `draft-card-${planId}`)).toMatch(/^Открыть черновик «ДЗ · Линейные уравнения», Даша Белова, Полина Морозова, Тимур Новиков, /);
  });

  it('one unticked again: his numbers decide no more; exactly one left — the grid of one student; the sheet brings his own row back', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR, arrange: marked });
    await tap(app, 'radio:Выбрать вручную');
    await app.settle();
    // One student: 113 is his own counted one.
    await tap(app, '#draft-new-numbers-counted-toggle');
    expect(labelOf(app, 'draft-new-numbers-number-113')).toContain('Уже засчитан ученику');
    await tap(app, '#draft-new-numbers-counted-toggle');

    await add(app, 'dasha');
    await tap(app, '#draft-new-numbers-number-112');
    expect(idsOf(app, /^draft-new-selected-/)).toEqual(['draft-new-selected-112']);
    // Only Даша stays: what she has counted is locked and drops out of what was picked.
    await tap(app, '#draft-new-student-usr_timur');
    await app.settle();
    expect(tickedIn(app, 'draft-new-student')).toEqual(['dasha']);
    expect(idsOf(app, /^draft-new-selected-/)).toEqual([]);
    expect(hasTestId(app, 'draft-new-numbers-number-112')).toBe(false);
    await tap(app, '#draft-new-numbers-counted-toggle');
    expect(labelOf(app, 'draft-new-numbers-number-112')).toContain('Уже засчитан ученику');
    // Ticked again: nothing that was picked is lost.
    await tap(app, '#draft-new-student-usr_timur');
    await app.settle();
    expect(idsOf(app, /^draft-new-selected-/)).toEqual(['draft-new-selected-112']);

    // Taken away in the sheet, she is gone from the form, and it is the form of one student.
    await add(app, 'dasha');
    expect(hasTestId(app, 'draft-new-students')).toBe(false);
    expect(textAt(app, 'draft-new-student')).toBe('ТНТимур Новиков');
    expect(idsOf(app, /^draft-new-selected-/)).toEqual(['draft-new-selected-112']);
  });

  it('the main button names the first missing step: a student, the deadline, the numbers; it is never grey without a word', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR, arrange: marked });
    await add(app, 'dasha');
    await tap(app, '#draft-new-student-usr_timur');
    await tap(app, '#draft-new-student-usr_dasha');
    expect(tickedIn(app, 'draft-new-student')).toEqual([]);
    expect(textAt(app, 'draft-new-pick-student')).toBe('Выбрать ученика');
    expect(stateOf(app, 'draft-new-pick-student').disabled).not.toBe(true);
    expect([hasTestId(app, 'draft-new-set-deadline'), hasTestId(app, 'draft-new-submit')]).toEqual([false, false]);
    // It opens the sheet; there one student is changed for another.
    await tap(app, '#draft-new-pick-student');
    await slide(app);
    expect(textAt(app, 'draft-students-count')).toBe('');
    await tap(app, '#draft-students-usr_polina');
    await tap(app, '#draft-students-done');
    await slide(app);
    // The first one stays as a row, the address names him; the other one unticked here has left.
    expect(inForm(app)).toEqual(['timur', 'polina']);
    expect(tickedIn(app, 'draft-new-student')).toEqual(['polina']);
    expect(textAt(app, 'draft-new-set-deadline')).toBe('Поставить срок');
    await setDeadlineToday(app);
    expect(textAt(app, 'draft-new-submit')).toBe('Подобрать ДЗ');
    const create = jest.spyOn(app.runtime.api.planner, 'createHomeworkPlan');
    await tap(app, '#draft-new-submit');
    await slide(app);
    expect(create.mock.calls[0]?.[0].studentIds).toEqual(['usr_polina']);
  });

  it('closed with nobody ticked the sheet leaves the first student ticked, as before it was opened', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR });
    await add(app, 'timur');
    expect(textAt(app, 'draft-new-student')).toBe('ТНТимур Новиков');
    expect(hasTestId(app, 'draft-new-pick-student')).toBe(false);
    // Nothing of it is a begun form.
    await app.open('/teacher/homework-plans/new');
    expect(hasTestId(app, 'draft-new-begun')).toBe(false);
  });
});

describe('one homework for three by the AI', () => {
  it('a set for each; whoever the AI may not read about is named, and the empty wish is asked for', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/new?studentId=usr_polina', consents: 'fixtures' });
    // Half an hour a day is what the form offers (102 · 10.6).
    expect(textAt(app, 'draft-new-daily-minutes-value')).toBe('30 мин');
    expect(hasTestId(app, 'draft-new-by-note')).toBe(false);
    await setDeadlineToday(app);
    await add(app, 'kirill', 'dasha');
    expect(textAt(app, 'draft-new-by-note')).toContain('Кирилл Зайцев');
    expect(textAt(app, 'draft-new-by-note')).not.toMatch(/Полина|Даша/);
    expect(textAt(app, 'draft-new-submit')).toBe('Написать просьбу');
    // Not of one who is unticked.
    await tap(app, '#draft-new-student-usr_kirill');
    expect(hasTestId(app, 'draft-new-by-note')).toBe(false);
    expect(textAt(app, 'draft-new-submit')).toBe('Подобрать ДЗ');
    await tap(app, '#draft-new-student-usr_kirill');
    await fill(app, '#draft-new-note', 'линейные уравнения, 2 номера');
    const create = jest.spyOn(app.runtime.api.planner, 'createHomeworkPlan');
    const save = jest.spyOn(app.runtime.api.planner, 'saveLessonItems');
    await tap(app, '#draft-new-submit');
    await app.settle();
    expect(create).toHaveBeenCalledWith({ deadlineAt: expect.any(String), studentIds: ['usr_polina', 'usr_kirill', 'usr_dasha'], dailyMinutes: 30, teacherNote: 'линейные уравнения, 2 номера' });
    // The sets of the AI are its own: nothing is taken out of them.
    expect(save).not.toHaveBeenCalled();
    await pass(app, 25_000);
    const rows = idsOf(app, /^draft-participant-toggle-/);
    expect(rows).toHaveLength(3);
    for (const id of rows) expect(textAt(app, id)).toMatch(/\d номер(а|ов)?$/);
    expect(textAt(app, 'draft-issue-all')).toBe('Выдать всем (3)');
  });
});

describe('what may fail on the way', () => {
  /** The form of Даша, asked for by itself, as `answer` does; the other students as always. */
  const withDasha = (app: AppHandle, answer: (real: () => Promise<unknown>) => Promise<unknown>) => {
    const { planner } = app.runtime.api;
    const real = planner.getHomeworkPlanNewForm.bind(planner);
    jest.spyOn(planner, 'getHomeworkPlanNewForm').mockImplementation(((source: { studentId?: string }) =>
      source.studentId === 'usr_dasha' ? answer(() => real({ studentId: 'usr_dasha' })) : real(source as never)) as never);
  };
  const byHand = async (app: AppHandle) => {
    await setDeadlineToday(app);
    await tap(app, 'radio:Выбрать вручную');
    await add(app, 'dasha');
  };

  it('her marks could not be read: nothing is said about her, and the number leaves her set all the same', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR, arrange: marked });
    withDasha(app, () => Promise.reject(Object.assign(new Error('read'), { code: 'internalError', status: 500 })));
    await byHand(app);
    expect(labelOf(app, 'draft-new-numbers-number-112')).not.toContain('не получит');
    await tap(app, '#draft-new-numbers-number-112');
    await tap(app, '#draft-new-numbers-number-118');
    await tap(app, '#draft-new-submit');
    await app.settle();
    expect(idsOf(app, /^draft-participant-toggle-/).map((id) => textAt(app, id))).toEqual(['ДБДаша Белова1 номер', 'ТНТимур Новиков2 номера']);
    expect(textAt(app, 'draft-issue-all')).toBe('Выдать всем (2)');
  });

  it('a read that is slow holds the cards for a second and a half; what comes later changes no card under the finger', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR, arrange: marked });
    withDasha(app, (real) => new Promise((resolve, reject) => setTimeout(() => void real().then(resolve, reject), 6_000)));
    await setDeadlineToday(app);
    await tap(app, 'radio:Выбрать вручную');
    await tap(app, '#draft-new-one-more');
    await app.advance(600);
    await app.rntl.fireEvent.press(byTestId(app, 'draft-students-usr_dasha') as never);
    await app.advance(700);
    expect(hasTestId(app, 'draft-new-numbers-loading')).toBe(true);
    await app.advance(900);
    expect(hasTestId(app, 'draft-new-numbers-loading')).toBe(false);
    expect(labelOf(app, 'draft-new-numbers-number-112')).not.toContain('не получит');
    await pass(app, 6_000);
    expect(labelOf(app, 'draft-new-numbers-number-112')).not.toContain('не получит');
    await tap(app, '#draft-students-done');
    await slide(app);
    // It is said as soon as who gets the homework is another question.
    await tap(app, '#draft-new-one-more');
    await slide(app);
    await tap(app, '#draft-students-usr_polina');
    await tap(app, '#draft-students-done');
    await slide(app);
    expect(labelOf(app, 'draft-new-numbers-number-112')).toContain('Даша не получит: уже засчитан');
  });

  it('the counted number could not be taken out: the draft opens, and «Выдать всем» says it at her name, as ever', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR, arrange: marked });
    await byHand(app);
    await tap(app, '#draft-new-numbers-number-112');
    app.mock.controls.set('forceNextError', { method: 'planner.saveLessonItems', error: 'network', times: 1 });
    await tap(app, '#draft-new-submit');
    await app.settle();
    expect(app.path()).toMatch(/^\/teacher\/homework-plans\/hp_/);
    expect(hasTestId(app, 'draft-notice')).toBe(false);
    await tap(app, '#draft-issue-all');
    await app.settle();
    expect(textAt(app, 'draft-notice')).toMatch(/^ДЗ выдано: Тимур Новиков, 1 номер/);
    expect(plain(visibleText(app))).toMatch(/Даша Белова.*112/);
  });
});

describe('the begun form of several (round 5: what a person has made is not lost)', () => {
  it('waits on «Черновики ДЗ» under the names of all, also after a restart, and opens with all of them', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR });
    await add(app, 'dasha', 'polina');
    await fill(app, '#draft-new-note', 'десятичные дроби');
    await app.open('/teacher/homework-plans');
    expect(labelOf(app, 'drafts-begun')).toBe('Продолжить: Тимур, Даша, Полина, десятичные дроби');
    // A circle of people, not the face of one.
    expect(textAt(app, 'drafts-begun')).toBe('Продолжить: Тимур, Даша, Полинадесятичные дроби');
    expect(labelOf(app, 'drafts-begun-discard')).toBe('Убрать начатое ДЗ, Тимур, Даша, Полина');
    await pass(app, 3_000);
    const kept = await disk();
    expect(Object.keys(kept).length).toBeGreaterThan(0);

    const again = await visit({ as: ANNA, url: '/teacher/homework-plans', storage: kept });
    expect(labelOf(again, 'drafts-begun')).toBe('Продолжить: Тимур, Даша, Полина, десятичные дроби');
    await tap(again, '#drafts-begun');
    await again.settle();
    expect(again.path()).toContain('studentId=usr_timur');
    expect(inForm(again)).toEqual(['timur', 'dasha', 'polina']);
    expect(byTestId(again, 'draft-new-note')?.props.value).toBe('десятичные дроби');

    // The form of Даша alone is another one.
    await again.open('/teacher/homework-plans/new?studentId=usr_dasha');
    expect(textAt(again, 'draft-new-student')).toBe('ДБДаша Белова');
    expect(byTestId(again, 'draft-new-note')?.props.value).toBe('');
  });

  it('students alone are a begun form; «Такое же ещё ученику» begins without them, and takes more students itself', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR });
    await add(app, 'dasha');
    await app.open('/teacher/homework-plans/new');
    expect(labelOf(app, 'draft-new-begun')).toBe('Продолжить: Тимур, Даша');

    await app.open('/teacher/homework-plans/hp_solo');
    await tap(app, '#draft-board-menu');
    await tap(app, '#draft-board-actions-same');
    await slide(app);
    await tap(app, '#draft-targets-student-usr_timur');
    await app.settle();
    expect(hasTestId(app, 'draft-new-students')).toBe(false);
    expect(idsOf(app, /^draft-new-selected-/).length).toBeGreaterThan(0);
    await add(app, 'polina');
    expect(inForm(app)).toEqual(['timur', 'polina']);
  });

  it('one who was deleted meanwhile leaves the form by himself', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR });
    await add(app, 'dasha', 'polina');
    await app.open('/teacher/homework-plans');
    app.mock.backend.store.users.delete('usr_dasha');
    await tap(app, '#drafts-begun');
    await app.settle();
    expect(inForm(app)).toEqual(['timur', 'polina']);
    await app.open('/teacher/homework-plans');
    expect(labelOf(app, 'drafts-begun')).toBe('Продолжить: Тимур, Полина');
  });
});

describe('the sheet «Кому ДЗ»', () => {
  it('«Все ученики» and the search: whoever is ticked comes first with every new list; Enter ticks the only one found', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR });
    await tap(app, '#draft-new-one-more');
    await slide(app);
    expect(sheetRows(app)).not.toContain('sofia');
    await tap(app, 'radio:Все ученики');
    await app.settle();
    const everybody = sheetRows(app);
    expect(everybody[0]).toBe('timur');
    expect(everybody).toContain('sofia');
    // Two of one full name are told apart by the login.
    expect(labelOf(app, 'draft-students-usr_egor2')).toMatch(/^Егор Лебедев, .*egor2/);
    await tap(app, '#draft-students-usr_sofia');
    expect(sheetRows(app)).toEqual(everybody);
    await tap(app, 'radio:Избранные');
    await app.settle();
    // She is none of the favourites, and she is not out of sight.
    expect(sheetRows(app).slice(0, 2)).toEqual(['timur', 'sofia']);

    await fill(app, '#draft-students-search', 'Никита');
    await slide(app);
    expect(sheetRows(app)).toEqual(['nikita']);
    expect(hasTestId(app, 'draft-students-scope')).toBe(false);
    await app.rntl.fireEvent(byTestId(app, 'draft-students-search') as never, 'submitEditing', { nativeEvent: {} });
    await slide(app);
    expect(byTestId(app, 'draft-students-search')?.props.value).toBe('');
    expect(textAt(app, 'draft-students-count')).toBe('3 ученика');
    expect(sheetRows(app).slice(0, 3)).toEqual(['timur', 'sofia', 'nikita']);
    await fill(app, '#draft-students-search', 'Никто такой');
    await slide(app);
    expect(textAt(app, 'draft-students-empty')).toBe('Никого не нашли');
    // Closed in any way, it keeps the ticks.
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(inForm(app)).toEqual(['timur', 'sofia', 'nikita']);
  });

  it('a school of more than thirty: «Показать ещё» by thirty, and the thirty-first cannot be ticked — the footer says why', async () => {
    const school: NonNullable<LaunchOptions['arrange']> = ({ mock }) => {
      const { users } = mock.backend.store;
      const like = users.get('usr_timur')!;
      for (let index = 0; index < 40; index += 1) {
        const n = String(index).padStart(2, '0');
        users.insert({ ...like, id: `usr_a${n}`, name: `Аня ${n}`, email: `anya${n}@example.com` });
      }
    };
    const app = await visit({ as: OLGA, url: '/teacher/homework-plans/new', arrange: school });
    // Twenty-eight were added before: a list draws only what is near the eye.
    const others = Array.from({ length: 28 }, (_, index) => ({ id: `usr_a${String(index).padStart(2, '0')}`, name: `Аня ${String(index).padStart(2, '0')}`, login: null }));
    const form = { studentName: 'Тимур Новиков', others, choices: {}, deadlineAt: '', mode: null, dailyMinutes: 30, teacherNote: '', numberIds: [] };
    await app.rntl.act(async () => void app.queryClient.setQueryData(['planner', 'keptForm.homework', 'student-usr_timur'], form));
    await app.open(NEW_FOR_TIMUR);
    await tap(app, '#draft-new-one-more');
    await slide(app);
    // No favourites: no tabs, everybody.
    expect(hasTestId(app, 'draft-students-scope')).toBe(false);
    expect(textAt(app, 'draft-students-count')).toBe('29 учеников');
    expect(hasTestId(app, 'draft-students-more')).toBe(true);
    const first = sheetRows(app);
    expect(first.slice(0, 3)).toEqual(['timur', 'a00', 'a01']);
    await tap(app, '#draft-students-more');
    await app.settle();
    expect(sheetRows(app).slice(0, 3)).toEqual(['timur', 'a00', 'a01']);

    await fill(app, '#draft-students-search', 'Софья');
    await slide(app);
    await tap(app, '#draft-students-usr_sofia');
    expect(textAt(app, 'draft-students-count')).toBe('Не больше 30 учеников за раз.');
    expect(stateOf(app, 'draft-students-usr_sofia')).toMatchObject({ checked: true, disabled: false });
    await fill(app, '#draft-students-search', 'Никита');
    await slide(app);
    expect(stateOf(app, 'draft-students-usr_nikita')).toMatchObject({ checked: false, disabled: true });
    // One fewer, and there is room for him.
    await fill(app, '#draft-students-search', 'Тимур');
    await slide(app);
    await tap(app, '#draft-students-usr_timur');
    expect(textAt(app, 'draft-students-count')).toBe('29 учеников');
    await fill(app, '#draft-students-search', 'Никита');
    await slide(app);
    await tap(app, '#draft-students-usr_nikita');
    expect(textAt(app, 'draft-students-count')).toBe('Не больше 30 учеников за раз.');
    await tap(app, '#draft-students-done');
    await slide(app);
    // The student of the address stands over them unticked; as the thirty-first he is not ticked in the form either, and the press says why.
    expect([inForm(app).length, inForm(app)[0]]).toEqual([31, 'timur']);
    await tap(app, '#draft-new-student-usr_timur');
    expect(textAt(app, 'draft-new-ask')).toBe('Не больше 30 учеников за раз.');
    expect(tickedIn(app, 'draft-new-student')).toHaveLength(30);
  });

  it('the developer has the same form; without the AI too', async () => {
    const app = await visit({ as: DEVELOPER, url: '/developer/homework-plans/new?studentId=usr_timur', arrange: ({ mock }) => void mock.backend.store.patchSettings({ aiEnabled: false }) });
    await add(app, 'dasha');
    expect(inForm(app)).toEqual(['timur', 'dasha']);
    expect(hasTestId(app, 'draft-new-daily-minutes')).toBe(false);
  });
});

describe('on a tablet', () => {
  it('turned while the sheet is open: the sheet and the ticks stay; the students stand at the top of the left panel; the draft and the list', async () => {
    const app = await visit({ as: ANNA, url: NEW_FOR_TIMUR, arrange: inWindow(UPRIGHT, marked) });
    await tap(app, '#draft-new-one-more');
    await slide(app);
    await fill(app, '#draft-students-search', 'Даша');
    await slide(app);
    await tap(app, '#draft-students-usr_dasha');
    for (const window of [LYING, PHONE, UPRIGHT]) {
      await app.rntl.act(async () => setWindow(window));
      await slide(app);
      expect(hasTestId(app, 'draft-students-sheet')).toBe(true);
      expect(byTestId(app, 'draft-students-search')?.props.value).toBe('Даша');
      expect(tickedIn(app, 'draft-students')).toEqual(['dasha']);
    }
    await tap(app, '#draft-students-done');
    await slide(app);
    expect(inForm(app)).toEqual(['timur', 'dasha']);
    await setDeadlineToday(app);
    await tap(app, 'radio:Выбрать вручную');
    await app.settle();
    expect(labelOf(app, 'draft-new-numbers-number-112')).toContain('Даша не получит: уже засчитан');
    await tap(app, '#draft-new-numbers-number-112');
    await tap(app, '#draft-new-submit');
    await app.settle();
    // All that was picked is counted for her: her set is empty, and the button counts the others.
    expect(textAt(app, 'draft-issue-all')).toBe('Выдать всем (1)');
    expect(idsOf(app, /^draft-participant-toggle-/).map((id) => textAt(app, id))).toEqual(['ДБДаша Белованомеров пока нет', 'ТНТимур Новиков1 номер']);
    const planId = app.path().split('/').at(-1)!;

    await app.open('/teacher/homework-plans');
    await slide(app);
    // The newest one stands in the panel by itself.
    expect(textAt(app, `draft-card-${planId}`)).toMatch(/^Даша, ТимурЛинейные уравнения/);
    // The head of the panel is the draft, the rows right under it are its students.
    expect(textAt(app, `draft-summary-${planId}`)).toMatch(/^ДЗ · Линейные уравнения(сегодня|до|завтра)/);
    expect(textAt(app, 'draft-preview-class')).toContain('Даша Белова');
  });
});

describe('after a lesson', () => {
  const LESSON = '/teacher/homework-plans/new?lessonId=les_g4';

  it('its participants are the choice: nobody is added; with nobody ticked the press says what to do', async () => {
    const app = await visit({ as: ANNA, url: LESSON });
    expect(hasTestId(app, 'draft-new-one-more')).toBe(false);
    for (const id of idsOf(app, /^draft-new-student-usr_/)) await tap(app, `#${id}`);
    expect(textAt(app, 'draft-new-pick-student')).toBe('Выбрать ученика');
    await tap(app, '#draft-new-pick-student');
    expect(textAt(app, 'draft-new-ask')).toBe('Отметьте учеников галочкой');
    await tap(app, '#draft-new-student-usr_polina');
    expect(hasTestId(app, 'draft-new-ask')).toBe(false);
    expect(hasTestId(app, 'draft-new-pick-student')).toBe(false);
  });

  it('by hand the cards say whom a number does not fit, and the marks are asked for only then', async () => {
    const app = await visit({
      as: ANNA,
      url: LESSON,
      arrange: (handle) => {
        for (const studentId of ['usr_artem', 'usr_kirill', 'usr_polina']) for (const { id } of handle.mock.backend.store.numbers.by('topicId', 'top_linear')) mark(handle, studentId, id.replace('num_', ''), null);
        mark(handle, 'usr_kirill', '112', 'GREEN');
      },
    });
    const read = jest.spyOn(app.runtime.api.planner, 'getHomeworkPlanNewForm');
    await setDeadlineToday(app);
    expect(read).not.toHaveBeenCalled();
    await tap(app, 'radio:Выбрать вручную');
    await app.settle();
    expect(read.mock.calls.map(([source]) => source)).toEqual([{ studentId: 'usr_artem' }, { studentId: 'usr_kirill' }, { studentId: 'usr_polina' }]);
    await tap(app, '#draft-new-numbers-topic');
    await tap(app, 'Линейные уравнения');
    await slide(app);
    expect(labelOf(app, 'draft-new-numbers-number-112')).toContain('Кирилл не получит: уже засчитан');
    await tap(app, '#draft-new-numbers-number-112');
    await tap(app, '#draft-new-numbers-number-113');
    await tap(app, '#draft-new-submit');
    await app.settle();
    expect(textAt(app, 'draft-issue-all')).toBe('Выдать всем (3)');
    await tap(app, '#draft-issue-all');
    await app.settle();
    expect(textAt(app, 'draft-notice')).toMatch(/^ДЗ выдано: Артём, Кирилл, Полина, до /);
  });
});
