// What two teachers lost when the connection went, and what moved under their fingers on the lesson, on the fifth walk of the test people
// (docs/qa/round-05.md), driven through the UI on the mock server. It is Monday, 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import { setAppState } from './support/fakes';
import type { AppHandle, LaunchOptions } from './support/launch';
import { pickLessonStartToday } from './support/planner';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ANNA = 'teacher@example.com';
const LIVE = '/teacher/lessons/les_live';
const ARTEM = 'lp_les_live_artem';
const KIRILL = 'lp_les_live_kirill';
const POLINA = 'lp_les_live_polina';
const REQUEST = 'ljr_les_live_maria';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const stateOf = (app: AppHandle, id: string) => (byTestId(app, id)?.props.accessibilityState ?? {}) as { selected?: boolean; checked?: boolean; disabled?: boolean };
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));
const rowsOf = (app: AppHandle): string[] => idsOf(app, /^lesson-participant-toggle-/).map((id) => id.replace(/^lesson-participant-toggle-lp_les_live_/, ''));
const namesOf = (app: AppHandle): string[] => idsOf(app, /^lesson-participant-toggle-/).map((id) => labelOf(app, id).split(' ')[0]!);
const tileOf = (app: AppHandle, number: string): string => idsOf(app, /^lesson-tile-/).find((id) => textAt(app, id) === number)!;
const picked = (app: AppHandle): string[] => idsOf(app, /^lesson-tile-/).filter((id) => stateOf(app, id).selected).map((id) => textAt(app, id));

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

async function pass(app: AppHandle, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 500) await app.advance(Math.min(left, 500));
}

async function setOffline(app: AppHandle, offline: boolean): Promise<void> {
  const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network');
  await app.rntl.act(async () => setSimulatedOffline(offline));
  await app.settle();
}

/** Every call of this method is answered by nobody: the connection is gone in the middle of it. */
function unheard<K extends 'deleteLesson' | 'finishLesson' | 'scheduleLesson' | 'saveLessonItems' | 'setItemResult' | 'decideJoinRequest'>(app: AppHandle, method: K, times = 1): void {
  app.mock.controls.set('forceNextError', { method: `planner.${method}`, error: 'network', times });
}

const onTablet: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { width: 1024, height: 1366, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

async function openStudent(app: AppHandle, id: string): Promise<void> {
  await tap(app, `#lesson-participant-toggle-${id}`);
  await slide(app);
}

async function mark(app: AppHandle, result: 'SOLVED' | 'NOT_SOLVED'): Promise<void> {
  const group = idsOf(app, /^lesson-item-result-li_[^:]*$/).find((id) => !/-(SOLVED|PARTIAL|NOT_SOLVED|SKIPPED)$/.test(id))!;
  await tap(app, `#${group}-${result}`);
  await app.settle();
}

/** What the phone says aloud: iOS by one call, Android by another. */
function announcements() {
  const { AccessibilityInfo } = require('react-native') as typeof import('react-native');
  const spies = [
    jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined),
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined),
  ];
  return () => spies.flatMap((spy) => spy.mock.calls.map((call) => plain(String(call[0]))));
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('a mark that did not reach the server', () => {
  it('stands at the number, in the row of the student and on the card over the page; one press sends all of them', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, POLINA);
    await setOffline(app, true);
    const spoken = announcements();
    await tap(app, `#${tileOf(app, '010206')}`);
    await mark(app, 'SOLVED');
    const [error] = idsOf(app, /^lesson-item-error-/);
    expect(textAt(app, error!)).toBe('Отметка не сохранилась');
    expect(spoken()).toContain('Отметка не сохранилась');
    // Over the marks, not in the scrolled card.
    expect(hasTestId(app, error!.replace('error', 'retry'))).toBe(true);
    // The card over the page waits until the sheet is closed.
    expect(hasTestId(app, 'lesson-lost-marks')).toBe(false);
    await tap(app, `#${tileOf(app, '010207')}`);
    await mark(app, 'NOT_SOLVED');

    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(textAt(app, `lesson-participant-signal-${POLINA}`)).toBe('2 отметки не сохранились');
    expect(labelOf(app, `lesson-participant-toggle-${POLINA}`)).toMatch(/^Полина Морозова, 2 отметки не сохранились/);
    expect(textAt(app, 'lesson-lost-marks')).toContain('Не сохранилось: Полина — 010206, 010207');
    // His row leads to the first of them.
    await openStudent(app, POLINA);
    expect(picked(app)).toEqual(['010206']);
    await tap(app, 'button:Закрыть');
    await slide(app);

    await setOffline(app, false);
    await tap(app, '#lesson-lost-marks-undo');
    await pass(app, 3000);
    await app.settle();
    expect(hasTestId(app, 'lesson-lost-marks')).toBe(false);
    expect(visibleText(app)).not.toContain('не сохранил');
    const { store } = app.mock.backend;
    const resultOf = (homeworkNumberId: string) => store.lessonItems.by('participantId', POLINA).find((item) => item.homeworkNumberId === homeworkNumberId)?.result;
    expect([resultOf('num_010206'), resultOf('num_010207')]).toEqual(['SOLVED', 'NOT_SOLVED']);
  });

  it('«Отметка не снята» of one that was to be taken off, in the row and on the card too; another refusal has the words of the server', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, ARTEM);
    await tap(app, `#${tileOf(app, '010203')}`);
    unheard(app, 'setItemResult');
    await mark(app, 'SOLVED');
    expect(textAt(app, idsOf(app, /^lesson-item-error-/)[0]!)).toBe('Отметка не снята');
    expect(idsOf(app, /^lesson-item-cleared-/)).toEqual([]);
    app.mock.controls.set('forceNextError', { method: 'planner.setItemResult', error: 'serviceUnavailable', times: 1 });
    await tap(app, `#${idsOf(app, /^lesson-item-retry-/)[0]!}`);
    await app.settle();
    expect(textAt(app, idsOf(app, /^lesson-item-error-/)[0]!)).not.toMatch(/^Отметка не снята$/);
    // «1 отметка не сохранилась» of it was read as the mark itself, and «Повторить» took the mark away.
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(textAt(app, `lesson-participant-signal-${ARTEM}`)).toBe('1 отметка не снята');
    expect(textAt(app, 'lesson-lost-marks')).toContain('Не снято: Артём — 010203');
  });

  it('on a tablet it stands at the foot of the class at once: a card over the dock lay on the marks', async () => {
    const app = await visit({ as: ANNA, url: LIVE, arrange: onTablet });
    await tap(app, `#lesson-participant-toggle-${POLINA}`);
    await tap(app, `#${tileOf(app, '010206')}`);
    unheard(app, 'setItemResult');
    await mark(app, 'SOLVED');
    expect(textAt(app, 'lesson-lost-marks')).toContain('Не сохранилось: Полина — 010206');
    await tap(app, '#lesson-lost-marks-close');
    expect(hasTestId(app, 'lesson-lost-marks')).toBe(false);
    expect(hasTestId(app, `lesson-participant-signal-${POLINA}`) && textAt(app, `lesson-participant-signal-${POLINA}`).includes('не сохранил')).toBe(false);
  });
});

describe('the answer to a late student', () => {
  const decided = (app: AppHandle) => jest.spyOn(app.runtime.api.planner, 'decideJoinRequest');

  it('waits five seconds with «Отменить»: taken back, nothing was sent', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    const decide = decided(app);
    const spoken = announcements();
    await tap(app, `#lesson-join-approve-${REQUEST}`);
    expect(textAt(app, `lesson-join-answer-${REQUEST}`)).toBe('Пускаем на занятиеОтменить');
    expect(spoken()).toContain('Пускаем на занятие. Отменить');
    await tap(app, `#lesson-join-undo-${REQUEST}`);
    await pass(app, 8000);
    expect(decide).not.toHaveBeenCalled();
    expect(hasTestId(app, `lesson-join-approve-${REQUEST}`)).toBe(true);

    await tap(app, `#lesson-join-approve-${REQUEST}`);
    await pass(app, 8000);
    await app.settle();
    expect(decide).toHaveBeenCalledTimes(1);
    // The row of the request stays where it stood, and the newcomer comes in last: nobody has moved under the finger.
    expect(textAt(app, `lesson-join-answer-${REQUEST}`)).toBe('На занятии');
    expect(namesOf(app)).toEqual(['Артём', 'Кирилл', 'Полина', 'Мария']);
    expect(spoken()).toContain('Мария Волкова, На занятии');

    // Under the sheet of a student the page comes to rest: the request has gone, and the class stands by name.
    await openStudent(app, KIRILL);
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(hasTestId(app, 'lesson-join-requests')).toBe(false);
    expect(namesOf(app)).toEqual(['Артём', 'Кирилл', 'Мария', 'Полина']);
  });

  it('goes at once when the page is left, the phone is put away or the lesson is finished', async () => {
    const left = await visit({ as: ANNA, url: LIVE });
    const byLeaving = decided(left);
    await tap(left, `#lesson-join-approve-${REQUEST}`);
    await tap(left, '#dock-overview');
    expect(byLeaving).toHaveBeenCalledWith('les_live', REQUEST, 'approve');

    const pocket = await visit({ as: ANNA, url: LIVE });
    const byPocket = decided(pocket);
    await tap(pocket, `#lesson-join-decline-${REQUEST}`);
    expect(textAt(pocket, `lesson-join-answer-${REQUEST}`)).toBe('ОтказываемОтменить');
    await pocket.rntl.act(async () => setAppState('background'));
    expect(byPocket).toHaveBeenCalledWith('les_live', REQUEST, 'decline');
    await pocket.rntl.act(async () => setAppState('active'));

    const over = await visit({ as: ANNA, url: LIVE });
    const order: string[] = [];
    const { planner } = over.runtime.api;
    const [decide, finish] = [planner.decideJoinRequest.bind(planner), planner.finishLesson.bind(planner)];
    jest.spyOn(planner, 'decideJoinRequest').mockImplementation(async (...input) => decide(...input).then(() => void order.push('let in')));
    jest.spyOn(planner, 'finishLesson').mockImplementation(async (...input) => {
      order.push('finish');
      return finish(...input);
    });
    await tap(over, `#lesson-join-approve-${REQUEST}`);
    await over.rntl.fireEvent.press(byTestId(over, 'lesson-finish') as never);
    await over.advance(600);
    await tap(over, 'button:Завершить');
    await slide(over);
    expect(order).toEqual(['let in', 'finish']);
  });

  it('a refusal that came after the page was left stands in the row when the teacher is back', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    unheard(app, 'decideJoinRequest');
    await tap(app, `#lesson-join-approve-${REQUEST}`);
    await tap(app, '#dock-overview');
    await app.settle();
    await app.open(LIVE);
    expect(textAt(app, `lesson-join-error-${REQUEST}`)).toBe('Не получилось. Попробуйте ещё раз.');
    expect(hasTestId(app, `lesson-join-approve-${REQUEST}`)).toBe(true);
  });

  it('with a screen reader the way back stands twice as long', async () => {
    const app = await visit({
      as: ANNA,
      url: LIVE,
      arrange: () => {
        const { AccessibilityInfo } = require('react-native') as typeof import('react-native');
        jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
      },
    });
    const decide = decided(app);
    await tap(app, `#lesson-join-approve-${REQUEST}`);
    await pass(app, 4000);
    expect(decide).not.toHaveBeenCalled();
    await pass(app, 6000);
    expect(decide).toHaveBeenCalledTimes(1);
  });
});

describe('nothing leaves its place, nothing leaves by a clock', () => {
  it('the class stands in the order of the server, whoever waits for the teacher', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    const order = ['artem', 'kirill', 'polina'];
    expect(rowsOf(app)).toEqual(order);
    await openStudent(app, POLINA);
    await tap(app, `#${tileOf(app, '010206')}`);
    await mark(app, 'SOLVED');
    await tap(app, 'button:Закрыть');
    await pass(app, 6000);
    await app.settle();
    expect(rowsOf(app)).toEqual(order);
    await tap(app, '#dock-overview');
    await app.open(LIVE);
    expect(rowsOf(app)).toEqual(order);
  });

  it('«убран из набора» waits for the next step while the student is open, and eight seconds in front of the eyes once he is closed', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, KIRILL);
    const remove = () => tap(app, `#${idsOf(app, /^lesson-item-remove-/)[0]!}`);
    await remove();
    await app.rntl.act(async () => setAppState('background'));
    await pass(app, 30_000);
    await app.rntl.act(async () => setAppState('active'));
    expect(hasTestId(app, 'lesson-undo-toast')).toBe(true);
    await tap(app, `#${idsOf(app, /^lesson-tile-/).find((id) => !stateOf(app, id).selected)!}`);
    expect(hasTestId(app, 'lesson-undo-toast')).toBe(false);

    await remove();
    await tap(app, 'button:Закрыть');
    await app.advance(600);
    expect(hasTestId(app, 'lesson-undo-toast')).toBe(true);
    await pass(app, 9000);
    expect(hasTestId(app, 'lesson-undo-toast')).toBe(false);
  });
});

describe('a question closes only when it has worked', () => {
  it('«Завершить»: refused it stays with the reason, and its button is the retry', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    unheard(app, 'finishLesson');
    await tap(app, '#lesson-finish');
    await slide(app);
    await tap(app, 'button:Завершить');
    await slide(app);
    expect(textAt(app, 'lesson-finish-dialog-error')).toBe('Не удалось завершить занятие.');
    expect(hasTestId(app, 'lesson-notice')).toBe(false);
    await tap(app, 'button:Завершить');
    await slide(app);
    expect(hasTestId(app, 'lesson-finish-dialog')).toBe(false);
    expect(hasTestId(app, 'lesson-issue-homework')).toBe(true);
  });

  it('«Перенести»: the picked time stays, and where the lesson stands is said; when only the answer was lost, the window closes by itself', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_open_avail' });
    const before = app.mock.backend.store.lessons.get('les_open_avail')!.startsAt;
    const move = async () => {
      await tap(app, '#lesson-board-menu');
      await slide(app);
      await tap(app, '#lesson-board-actions-move');
      await slide(app);
      // The field opens on the time as it is: another day keeps the hour.
      await tap(app, '#lesson-move-value');
      await tap(app, 'button:Сегодня');
      await tap(app, 'button:Готово');
      await slide(app);
    };
    await move();
    const value = textAt(app, 'lesson-move-value');
    unheard(app, 'scheduleLesson');
    await tap(app, '#lesson-move-submit');
    await slide(app);
    expect(hasTestId(app, 'lesson-move-sheet')).toBe(true);
    expect(textAt(app, 'lesson-move-value')).toBe(value);
    expect(textAt(app, 'lesson-move-error')).toMatch(/^Не перенесено: занятие по-прежнему .+\d{2}:\d{2}$/);
    expect(app.mock.backend.store.lessons.get('les_open_avail')!.startsAt).toBe(before);

    const { planner } = app.runtime.api;
    const schedule = planner.scheduleLesson.bind(planner);
    const { ApiError } = require('@/api') as typeof import('@/api');
    jest.spyOn(planner, 'scheduleLesson').mockImplementationOnce(async (...input) => {
      await schedule(...input);
      throw new ApiError({ code: 'network', message: '…', status: 0 });
    });
    await tap(app, '#lesson-move-submit');
    await slide(app);
    expect(app.mock.backend.store.lessons.get('les_open_avail')!.startsAt).not.toBe(before);
    expect(hasTestId(app, 'lesson-move-sheet')).toBe(false);
  });

  it('a draft: «Срок» and «Удалить» the same', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_solo' });
    app.mock.controls.set('forceNextError', { method: 'planner.deleteHomeworkPlan', error: 'network', times: 1 });
    await tap(app, '#draft-board-menu');
    await slide(app);
    await tap(app, '#draft-board-actions-delete');
    await slide(app);
    await tap(app, 'button:Да, удалить');
    await slide(app);
    expect(textAt(app, 'draft-delete-error')).toBe('Не удалось удалить черновик.');
    expect(hasTestId(app, 'draft-notice')).toBe(false);
    await tap(app, 'button:Да, удалить');
    await slide(app);
    expect(app.path().split('?')[0]).toBe('/teacher/homework-plans');
  });
});

describe('what was picked or typed waits', () => {
  it('«Добавить номер»: refused, the sheet stays with the numbers; the same button puts them into the set', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, KIRILL);
    const before = idsOf(app, /^lesson-tile-/).length;
    await tap(app, `#lesson-participant-add-${KIRILL}`);
    await slide(app);
    const free = idsOf(app, /^lesson-add-number-/).slice(0, 2);
    for (const id of free) await tap(app, `#${id}`);
    unheard(app, 'saveLessonItems');
    await tap(app, '#lesson-add-to-main');
    await slide(app);
    expect(textAt(app, 'lesson-add-refusal-error')).toBe('Не удалось сохранить набор.');
    expect(idsOf(app, /^lesson-add-selected-/)).toEqual(free.map((id) => id.replace('number', 'selected')));
    expect(hasTestId(app, 'lesson-add-clear')).toBe(true);
    await tap(app, '#lesson-add-to-main');
    await slide(app);
    expect(hasTestId(app, 'lesson-add-sheet')).toBe(false);
    expect(idsOf(app, /^lesson-tile-/)).toHaveLength(before + 2);
  });

  it('… and when only the answer was lost, the sheet closes by itself: the numbers are in the set', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, KIRILL);
    const before = idsOf(app, /^lesson-tile-/).length;
    await tap(app, `#lesson-participant-add-${KIRILL}`);
    await slide(app);
    await tap(app, `#${idsOf(app, /^lesson-add-number-/)[0]!}`);
    const { planner } = app.runtime.api;
    const save = planner.saveLessonItems.bind(planner);
    const { ApiError } = require('@/api') as typeof import('@/api');
    jest.spyOn(planner, 'saveLessonItems').mockImplementationOnce(async (...input) => {
      await save(...input);
      throw new ApiError({ code: 'network', message: '…', status: 0 });
    });
    await tap(app, '#lesson-add-to-main');
    await slide(app);
    await slide(app);
    expect(hasTestId(app, 'lesson-add-sheet')).toBe(false);
    expect(idsOf(app, /^lesson-tile-/)).toHaveLength(before + 1);
  });

  it('a wish for the AI waits for its student until the page is left', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    const open = async (id: string) => {
      await openStudent(app, id);
      await tap(app, `#lesson-participant-ai-${id}`);
      await slide(app);
    };
    const close = async () => {
      for (let i = 0; i < 2; i += 1) {
        await tap(app, 'button:Закрыть');
        await slide(app);
      }
    };
    await open(KIRILL);
    await fill(app, '#lesson-ai-pick-note', 'полегче, без логарифмов');
    await close();
    await open(ARTEM);
    expect(byTestId(app, 'lesson-ai-pick-note')?.props.value).toBe('');
    await close();
    await open(KIRILL);
    expect(byTestId(app, 'lesson-ai-pick-note')?.props.value).toBe('полегче, без логарифмов');
    await tap(app, '#lesson-ai-pick-submit');
    await slide(app);
    await pass(app, 20_000);
    await app.settle();
    await tap(app, `#lesson-participant-ai-${KIRILL}`);
    await slide(app);
    expect(byTestId(app, 'lesson-ai-pick-note')?.props.value).toBe('');
  });

  it('a begun lesson: after a look at another page the chooser offers to go on, and the form is as it was left', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_timur' });
    await fill(app, '#lesson-new-title', 'Дроби с нуля');
    await fill(app, '#lesson-new-note', 'начать с долей');
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    unheardCreate(app);
    await tap(app, '#lesson-new-submit');
    await app.settle();
    expect(textAt(app, 'lesson-new-error')).toBe('Не удалось создать занятие. Попробуйте ещё раз.');
    await tap(app, '#dock-topics');
    await app.settle();
    await app.open('/teacher/lessons/new');
    expect(labelOf(app, 'lesson-new-begun')).toMatch(/^Продолжить: Тимур .+, пн, 16 нояб\., \d{2}:\d{2}, Дроби с нуля$/);
    // Somebody is searched for: the card is not an answer to that.
    await fill(app, '#lesson-targets-search', 'Илья');
    expect(hasTestId(app, 'lesson-new-begun')).toBe(false);
    await fill(app, '#lesson-targets-search', '');
    await tap(app, '#lesson-new-begun');
    await app.settle();
    expect(app.path()).toContain('studentId=usr_timur');
    expect(byTestId(app, 'lesson-new-title')?.props.value).toBe('Дроби с нуля');
    expect(byTestId(app, 'lesson-new-note')?.props.value).toBe('начать с долей');

    // Made, and nothing waits any more. The header has the name before the page is read.
    const { planner } = app.runtime.api;
    const getBoard = planner.getLessonBoard.bind(planner);
    const read = jest.spyOn(planner, 'getLessonBoard').mockImplementationOnce((id) => new Promise((resolve, reject) => setTimeout(() => void getBoard(id).then(resolve, reject), 5000)));
    await app.rntl.fireEvent.press(byTestId(app, 'lesson-new-submit') as never);
    for (let i = 0; i < 6; i += 1) await app.advance(500);
    expect(read).toHaveBeenCalled();
    expect(plain(visibleText(app))).toContain('Дроби с нуля');
    expect(plain(visibleText(app))).toMatch(/сегодня, \d{2}:\d{2}/);
    expect(hasTestId(app, 'lesson-board-loading')).toBe(true);
    await pass(app, 6000);
    await app.open('/teacher/lessons/new');
    expect(hasTestId(app, 'lesson-new-begun')).toBe(false);
  });

  it('an open lesson the same: its places and its name', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?kind=open' });
    const before = textAt(app, 'lesson-new-open');
    await fill(app, '#open-lesson-title', 'Разбор пробника');
    await tap(app, '#open-lesson-capacity-plus');
    await tap(app, '#dock-topics');
    await app.settle();
    // «Составить» opens on «Одному ученику»: the card there leads to it (Игорь, the check of round 5).
    await app.open('/teacher/lessons/new');
    expect(labelOf(app, 'lesson-new-begun-open')).toMatch(/^Продолжить: открытое занятие, .*Разбор пробника$/);
    await tap(app, '#lesson-new-begun-open');
    await app.settle();
    expect(byTestId(app, 'open-lesson-title')?.props.value).toBe('Разбор пробника');
    expect(textAt(app, 'lesson-new-open')).not.toBe(before);
  });

  it('✕ throws a begun one away; a homework waits for its student in the same way', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/new?studentId=usr_timur' });
    await fill(app, '#draft-new-note', 'десятичные дроби');
    await tap(app, '#dock-topics');
    await app.settle();
    await app.open('/teacher/homework-plans/new');
    expect(labelOf(app, 'draft-new-begun')).toMatch(/^Продолжить: Тимур .+, десятичные дроби$/);
    await tap(app, '#draft-targets-student-usr_timur');
    await app.settle();
    expect(byTestId(app, 'draft-new-note')?.props.value).toBe('десятичные дроби');
    await tap(app, '#draft-new-student');
    await app.settle();
    expect(labelOf(app, 'draft-new-begun-discard')).toMatch(/^Убрать начатое ДЗ, Тимур/);
    await tap(app, '#draft-new-begun-discard');
    expect(hasTestId(app, 'draft-new-begun')).toBe(false);
    await tap(app, '#draft-targets-student-usr_timur');
    await app.settle();
    expect(byTestId(app, 'draft-new-note')?.props.value).toBe('');
  });
});

describe('a handout that did not open', () => {
  it('is said on a card over the dock, with «Повторить»; the page stays where the row is', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    const { scrollTo } = (require('react-native') as unknown as { ScrollView: { prototype: { scrollTo: jest.Mock } } }).ScrollView.prototype;
    await setOffline(app, true);
    await tap(app, '#staff-schedule-lesson-les_dasha_soon');
    await slide(app);
    scrollTo.mockClear();
    await tap(app, '#schedule-lesson-actions-handout');
    await slide(app);
    expect(textAt(app, 'schedule-handout-error')).toContain('Не удалось подготовить PDF.');
    expect(hasTestId(app, 'schedule-handout-error-undo')).toBe(true);
    expect(scrollTo).not.toHaveBeenCalled();
    // Eight seconds in front of the eyes.
    await pass(app, 9000);
    expect(hasTestId(app, 'schedule-handout-error')).toBe(false);
  });
});

describe('what the row and the number say', () => {
  it('a lesson that is over: a photo the check could not read is «новое решение» until it has been looked at', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_g2', arrange: handedInAgain });
    const row = idsOf(app, /^lesson-participant-toggle-/).find((id) => hasTestId(app, id.replace('toggle', 'signal')))!;
    expect(textAt(app, row.replace('toggle', 'signal'))).toBe('1 новое решение');
    await tap(app, `#${row}`);
    await slide(app);
    const [tile] = idsOf(app, /^lesson-tile-/).filter((id) => stateOf(app, id).selected);
    expect(labelOf(app, tile!)).toMatch(/не решил[а]?, новое решение$/);
    expect(plain(visibleText(app))).toContain('не распознано — отметьте вручную');
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(hasTestId(app, row.replace('toggle', 'signal'))).toBe(false);
    await tap(app, `#${row}`);
    await slide(app);
    expect(labelOf(app, tile!)).not.toContain('новое решение');
  });

  it('«ИИ: Ошибка» at a red number the AI has set; «новый номер» is only spoken', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, POLINA);
    await tap(app, `#${tileOf(app, '010205')}`);
    const when = () => labelOf(app, idsOf(app, /^lesson-item-submission-.*-when$/)[0]!);
    expect(when()).toMatch(/^ИИ: Ошибка/);
    await mark(app, 'SOLVED');
    expect(when()).not.toContain('ИИ');
    await tap(app, `#${tileOf(app, '010206')}`);
    expect(plain(visibleText(app))).not.toContain('новый номер');
    const [card] = idsOf(app, /^lesson-item-li_/);
    expect(all(byTestId(app, card!)!, (node) => plain(String(node.props.accessibilityLabel ?? '')).includes('новый номер'))).not.toEqual([]);
  });
});

describe('the link to the work of one student', () => {
  it('opens his numbers once, on the one that waits; back and a new look at the page do not', async () => {
    const app = await visit({ as: ANNA, url: `${LIVE}?studentId=usr_polina`, expectPath: LIVE });
    await slide(app);
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(true);
    expect(hasTestId(app, `lesson-participant-${POLINA}`)).toBe(true);
    expect(picked(app)).toEqual(['010206']);
    expect(app.path()).not.toContain('usr_polina');
    await tap(app, 'button:Закрыть');
    await slide(app);
    await tap(app, '#dock-overview');
    await app.open(LIVE);
    await slide(app);
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(false);
  });

  it('somebody who is not at the lesson changes nothing; a tablet turns its panel', async () => {
    const app = await visit({ as: ANNA, url: `${LIVE}?studentId=usr_nobody`, expectPath: LIVE });
    await slide(app);
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(false);
    const tablet = await visit({ as: ANNA, url: `${LIVE}?studentId=usr_kirill`, expectPath: LIVE, arrange: onTablet });
    await slide(tablet);
    expect(hasTestId(tablet, `lesson-participant-${KIRILL}`)).toBe(true);
  });
});

function unheardCreate(app: AppHandle): void {
  app.mock.controls.set('forceNextError', { method: 'planner.createLesson', error: 'network', times: 1 });
}

/** One «не решил» of the lesson was handed in again just before the end, and the check could not read it. */
const handedInAgain: NonNullable<LaunchOptions['arrange']> = ({ mock }) => {
  const { store } = mock.backend;
  const red = store.participants
    .by('lessonId', 'les_g2')
    .flatMap((participant) => store.lessonItems.by('participantId', participant.id))
    .find((item) => item.result === 'NOT_SOLVED')!;
  const last = store.submissions.by('itemId', red.id).at(-1)!;
  store.submissions.update(last.id, { status: 'DONE', verdict: 'UNCERTAIN' });
};
