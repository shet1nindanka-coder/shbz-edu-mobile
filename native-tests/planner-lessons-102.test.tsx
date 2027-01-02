// The owner's list of 02.01.2027 in the staff's lessons (docs/spec/102-owner-list.md §3.5): «Перенести» in the one menu of a lesson and over every
// list (3.1), what is over today behind the one fold of «Занятия» (4.5), one figure of a class before and after the end (3.2), the end of a lesson in
// the place of its length (3.3), «Перейти к занятию» (1.11). Driven through the UI on the mock server; it is Monday, 16 November 2026, noon in
// Moscow (09:00 UTC); the hours are read in the zone of whoever runs the tests.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visit } from './support/drive';
import { setAppState } from './support/fakes';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, walk, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const DEV = 'dev@example.com';
const LESSONS = '/teacher/lessons';
const SCHEDULE = '/teacher/schedule';
const HOUR = 60 * 60_000;

const plain = (text: string): string => text.replace(/[\u00a0\u2060]/g, (space) => (space === '\u00a0' ? ' ' : ''));
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const isDisabled = (app: AppHandle, id: string): boolean => Boolean((byTestId(app, id)?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled);
const isOpen = (app: AppHandle, id: string): boolean | undefined => (byTestId(app, id)?.props.accessibilityState as { expanded?: boolean } | undefined)?.expanded;
const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const storeOf = (app: Pick<AppHandle, 'mock'>) => app.mock.backend.store;
const saidIn = (app: AppHandle, id: string): string =>
  plain(all(byTestId(app, id)!, (node) => typeof node.props.accessibilityLabel === 'string').map((node) => String(node.props.accessibilityLabel)).join(' | '));
/** The lessons of «Занятия» as they stand, from the top. */
const rows = (app: AppHandle): string[] => {
  const seen: string[] = [];
  walk(rootOf(app), (node) => {
    const id = /^lesson-open-(.+)$/.exec(String(node.props.testID ?? ''))?.[1];
    if (id && !seen.includes(id)) seen.push(id);
  });
  return seen;
};
/** An hour of 16 November as it is drawn here. */
const here = (utc: string): string => {
  const at = new Date(`2026-11-16T${utc}:00.000Z`);
  return [at.getHours(), at.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':');
};

const PHONE = [402, 874] as const;
const LYING = [1194, 834] as const;
const UPRIGHT = [820, 1180] as const;
const HALF = [590, 834] as const;
const setWindow = ([width, height]: readonly [number, number]) => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
const inWindow =
  (size: readonly [number, number], more?: (app: Pick<AppHandle, 'mock'>) => void): NonNullable<LaunchOptions['arrange']> =>
  (app) => {
    setWindow(size);
    more?.(app);
  };
async function become(app: AppHandle, size: readonly [number, number]): Promise<void> {
  await app.rntl.act(async () => setWindow(size));
  await slide(app);
}
async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}
/** The server answers and the page is read again. */
async function answer(app: AppHandle): Promise<void> {
  await app.advance(1000);
  await slide(app);
}

const apiError = (code: string, message: string, status: number) => {
  const { ApiError } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
  return new ApiError({ code, message, status } as ConstructorParameters<typeof ApiError>[0]);
};

/** «⋯» of a row of the schedule, and «Перенести» in it. */
async function moveFromSchedule(app: AppHandle, lessonId: string): Promise<void> {
  expect(await tap(app, `#staff-schedule-lesson-${lessonId}`)).toBe(true);
  await app.settle();
  await tap(app, '#schedule-lesson-actions-move');
  await slide(app);
}
/** The same of the panel beside «Занятия». */
async function moveFromPanel(app: AppHandle, lessonId: string): Promise<void> {
  await tap(app, `#lesson-open-${lessonId}`);
  await app.settle();
  await tap(app, '#lesson-detail-menu');
  await slide(app);
  await tap(app, '#lesson-detail-actions-move');
  await slide(app);
}
/** The field opens on the time as it is: another day keeps the hour. */
async function pickToday(app: AppHandle): Promise<void> {
  await tap(app, '#lesson-move-value');
  await tap(app, 'button:Сегодня');
  await tap(app, 'button:Готово');
  await slide(app);
}

afterEach(() => {
  setWindow(PHONE);
  jest.restoreAllMocks();
});

describe('«Перенести» over a list (3.1)', () => {
  it('opens over the schedule: which lesson, when it is, who hears of it; saved, the card over the dock says where it stands now', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    const before = storeOf(app).lessons.get('les_anna_sofia')!.startsAt!;
    await moveFromSchedule(app, 'les_anna_sofia');
    expect(app.path()).toBe(SCHEDULE);
    expect(hasTestId(app, 'schedule-lesson-actions')).toBe(false);
    expect(saidIn(app, 'lesson-move-sheet')).toMatch(new RegExp(`Перенести, .+, завтра, ${here('12:00')}`));
    expect(textAt(app, 'lesson-move-told')).toBe('Софья Орлова получит уведомление');
    // The time as it is cannot be sent.
    expect(isDisabled(app, 'lesson-move-submit')).toBe(true);
    await pickToday(app);
    await tap(app, '#lesson-move-submit');
    await answer(app);
    expect(Date.parse(storeOf(app).lessons.get('les_anna_sofia')!.startsAt!)).toBe(Date.parse(before) - 24 * HOUR);
    expect(hasTestId(app, 'lesson-move-sheet')).toBe(false);
    expect(app.path()).toBe(SCHEDULE);
    expect(textAt(app, 'lesson-moved')).toBe(`Занятие перенесено: Софья Орлова, сегодня, ${here('12:00')}`);
    for (let second = 0; second < 9; second += 1) await app.advance(1000);
    expect(hasTestId(app, 'lesson-moved')).toBe(false);
  });

  it('asks the page of the lesson who its only student is, and says that he is busy with a colleague then', async () => {
    const app = await visit({
      as: ANNA,
      url: SCHEDULE,
      // Софья is with Игорь at that very hour today.
      arrange: ({ mock }) => void mock.backend.store.lessons.update('les_igor_day_1', { startsAt: '2026-11-16T12:00:00.000Z' }),
    });
    const read = jest.spyOn(app.runtime.api.planner, 'getLessonBoard');
    await moveFromSchedule(app, 'les_anna_sofia');
    expect(read).toHaveBeenCalledWith('les_anna_sofia');
    expect(hasTestId(app, 'lesson-move-busy')).toBe(false);
    await pickToday(app);
    expect(textAt(app, 'lesson-move-busy')).toBe(`У ученика в это время уже занятие: ${here('12:00')}`);
    // A warning forbids nothing.
    expect(isDisabled(app, 'lesson-move-submit')).toBe(false);
  });

  it('on a tablet it outlives a turn of the window, and the moved lesson takes its place among those of today', async () => {
    const app = await visit({ as: ANNA, url: LESSONS, arrange: inWindow(LYING) });
    await moveFromPanel(app, 'les_ilya_tomorrow');
    await pickToday(app);
    const value = textAt(app, 'lesson-move-value');
    for (const size of [UPRIGHT, HALF, LYING]) {
      await become(app, size);
      expect(textAt(app, 'lesson-move-value')).toBe(value);
      expect(isDisabled(app, 'lesson-move-submit')).toBe(false);
    }
    await tap(app, '#lesson-move-submit');
    await answer(app);
    expect(app.path()).toBe(LESSONS);
    expect(hasTestId(app, 'lesson-move-sheet')).toBe(false);
    expect(textAt(app, 'lesson-moved')).toContain('Илья Смирнов, сегодня');
    expect(rows(app).slice(2, 6)).toEqual(['les_live', 'les_dasha_soon', 'les_ilya_tomorrow', 'les_anna_sofia']);
    // … and the panel beside the list still shows it, at its new time.
    expect(saidIn(app, 'lesson-detail-les_ilya_tomorrow')).toContain(`сегодня, ${here('13:00')}–${here('14:00')}`);

    // Another one goes to an earlier hour than this: by time, not at the end of those that stood there.
    await moveFromPanel(app, 'les_anna_sofia');
    await pickToday(app);
    await tap(app, '#lesson-move-submit');
    await answer(app);
    expect(rows(app).slice(2, 6)).toEqual(['les_live', 'les_dasha_soon', 'les_anna_sofia', 'les_ilya_tomorrow']);
  });

  it('without an answer the sheet stays with the picked time and says where the lesson stands; when only the answer was lost, it closes by itself', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    await moveFromSchedule(app, 'les_anna_sofia');
    await pickToday(app);
    const value = textAt(app, 'lesson-move-value');
    app.mock.controls.set('forceNextError', { method: 'planner.scheduleLesson', error: 'network', times: 1 });
    await tap(app, '#lesson-move-submit');
    await answer(app);
    expect(textAt(app, 'lesson-move-error')).toBe(`Не перенесено: занятие по-прежнему завтра, ${here('12:00')}`);
    expect(textAt(app, 'lesson-move-value')).toBe(value);
    expect(hasTestId(app, 'lesson-moved')).toBe(false);

    const { planner } = app.runtime.api;
    const schedule = planner.scheduleLesson.bind(planner);
    jest.spyOn(planner, 'scheduleLesson').mockImplementationOnce(async (...input) => {
      await schedule(...input);
      throw apiError('network', '…', 0);
    });
    await tap(app, '#lesson-move-submit');
    await answer(app);
    expect(hasTestId(app, 'lesson-move-sheet')).toBe(false);
    expect(textAt(app, 'lesson-moved')).toContain('Софья Орлова, сегодня');
  });

  it('a lesson that has begun while the time was picked: the sheet closes, and the page says why', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    await moveFromSchedule(app, 'les_anna_sofia');
    const move = jest.spyOn(app.runtime.api.planner, 'scheduleLesson').mockRejectedValueOnce(apiError('alreadyStarted', 'Занятие уже началось.', 409));
    await pickToday(app);
    await tap(app, '#lesson-move-submit');
    await answer(app);
    expect(move).toHaveBeenCalledTimes(1);
    expect(hasTestId(app, 'lesson-move-sheet')).toBe(false);
    expect(textAt(app, 'schedule-notice')).toBe('Занятие уже началось.');
  });

  it('too many requests: the wait is in the sheet, and then in the row of the menu', async () => {
    const app = await visit({ as: ANNA, url: LESSONS, arrange: inWindow(LYING) });
    await moveFromPanel(app, 'les_ilya_tomorrow');
    await pickToday(app);
    app.mock.controls.set('forceNextError', { method: 'planner.scheduleLesson', error: 'rateLimited', times: 1 });
    await tap(app, '#lesson-move-submit');
    await answer(app);
    expect(textAt(app, 'lesson-move-wait')).toMatch(/^Повторить можно через \d+ секунд/);
    expect(isDisabled(app, 'lesson-move-submit')).toBe(true);
    await tap(app, 'button:Закрыть');
    await slide(app);
    await tap(app, '#lesson-detail-menu');
    await slide(app);
    expect(isDisabled(app, 'lesson-detail-actions-move')).toBe(true);
    expect(textAt(app, 'lesson-detail-actions-move')).toMatch(/^ПеренестиПовторить можно через \d+ секунд/);
  });

  it('of several students the list knows only how many they are; an open lesson nobody is in tells nobody', async () => {
    const app = await visit({ as: ANNA, url: LESSONS, arrange: inWindow(LYING) });
    await moveFromPanel(app, 'les_tomorrow_group');
    expect(textAt(app, 'lesson-move-told')).toBe('3 ученика получат уведомление');
    await tap(app, 'button:Закрыть');
    await slide(app);
    await moveFromPanel(app, 'les_open_nobody');
    expect(hasTestId(app, 'lesson-move-told')).toBe(false);
    await tap(app, 'button:Закрыть');
    await slide(app);
  });

  it('the developer moves the lesson of any teacher, and is told of no clash', async () => {
    const app = await visit({ as: DEV, url: '/developer/schedule' });
    const read = jest.spyOn(app.runtime.api.planner, 'getLessonBoard');
    await moveFromSchedule(app, 'les_anna_sofia');
    await pickToday(app);
    expect(read).not.toHaveBeenCalled();
    expect(hasTestId(app, 'lesson-move-busy')).toBe(false);
    await tap(app, '#lesson-move-submit');
    await answer(app);
    expect(textAt(app, 'lesson-moved')).toBe(`Занятие перенесено: Софья Орлова, сегодня, ${here('12:00')}`);
    expect(app.path()).toBe('/developer/schedule');
  });

  it("on the page of the lesson the header says which it is and when: the sheet doesn't repeat it, and there is one sheet", async () => {
    const app = await visit({ as: ANNA, url: `${LESSONS}/les_anna_sofia` });
    await tap(app, '#lesson-board-menu');
    await slide(app);
    await tap(app, '#lesson-board-actions-move');
    await slide(app);
    expect(all(rootOf(app), (node) => node.props.testID === 'lesson-move-sheet')).toHaveLength(1);
    expect(saidIn(app, 'lesson-move-sheet')).not.toContain('завтра');
    await pickToday(app);
    await tap(app, '#lesson-move-submit');
    await answer(app);
    expect(textAt(app, 'lesson-board-app-bar')).toContain(`сегодня, ${here('12:00')}–${here('13:00')}`);
    expect(hasTestId(app, 'lesson-moved')).toBe(false);
  });
});

describe('«Занятия»: what is over has one place (4.5)', () => {
  const OVER = ['les_held_anna', 'les_held_coled', 'les_held_open'];

  it('the lessons of today that are over are counted by the fold, and stand first in it, the last one on top, without a word', async () => {
    const app = await visit({ as: ANNA, url: LESSONS });
    expect(rows(app).filter((id) => OVER.includes(id))).toEqual([]);
    const counted = Number(/^Прошедшие занятия \((\d+)\)$/.exec(textAt(app, 'lessons-past-toggle'))?.[1]);
    expect(isOpen(app, 'lessons-past-toggle')).toBe(false);
    const before = rows(app).length;
    await tap(app, '#lessons-past-toggle');
    await app.settle();
    expect(rows(app).slice(before, before + 3)).toEqual(OVER);
    // Every lesson is here once, and as many of them as the fold says.
    expect(counted).toBeGreaterThan(3);
    expect(rows(app)).toHaveLength(before + counted);
    for (const id of OVER) {
      expect(textAt(app, `lesson-open-${id}`)).not.toContain('Завершено');
      expect(labelOf(app, `lesson-open-${id}`)).toContain('Завершено');
      expect(textAt(app, `lesson-open-${id}`)).toContain('сегодня');
    }
  });

  it('one that has just ended stays at hand while its whiteboard is open, and goes into the fold on a later visit', async () => {
    const app = await visit({
      as: ANNA,
      url: LESSONS,
      // 11:00–11:30: its board is open until 12:30.
      arrange: ({ mock }) => void mock.backend.store.lessons.update('les_held_anna', { startsAt: '2026-11-16T08:00:00.000Z', finishedAt: '2026-11-16T08:30:00.000Z' }),
    });
    const place = () => rows(app).indexOf('les_held_anna');
    expect(place()).toBe(rows(app).indexOf('les_dasha_soon') + 1);
    expect(textAt(app, 'lesson-open-les_held_anna')).toContain('Завершено');
    const folded = textAt(app, 'lessons-past-toggle');
    // Its board closes while he looks at the page: the row stays.
    for (let minute = 0; minute < 40; minute += 1) await app.advance(60_000);
    await app.settle();
    expect(place()).toBeGreaterThan(-1);
    expect(textAt(app, 'lessons-past-toggle')).toBe(folded);
    await tap(app, '#dock-schedule');
    await app.settle();
    await tap(app, '#dock-lessons');
    await app.settle();
    expect(place()).toBe(-1);
    expect(textAt(app, 'lessons-past-toggle')).not.toBe(folded);
  });

  /** Of her lessons nothing is ahead: an evening after the last one. */
  const nothingAhead = (keep: (startsAt: string) => boolean) => ({ mock }: Pick<AppHandle, 'mock'>) => {
    const { lessons } = mock.backend.store;
    for (const lesson of lessons.all()) if (lesson.kind === 'LESSON' && (lesson.startsAt === null || !keep(lesson.startsAt))) lessons.delete(lesson.id);
  };
  const beforeNoon = (startsAt: string) => startsAt < '2026-11-16T08:00:00.000Z';
  const beforeToday = (startsAt: string) => startsAt < '2026-11-15T21:00:00.000Z';

  it('a phone in the evening: nothing else is left, and the fold is open by itself; what he folds stays folded', async () => {
    const app = await visit({ as: ANNA, url: LESSONS, arrange: nothingAhead(beforeNoon) });
    expect(isOpen(app, 'lessons-past-toggle')).toBe(true);
    expect(rows(app).slice(0, 3)).toEqual(OVER);
    expect(rows(app).length).toBeGreaterThan(3);
    await tap(app, '#lessons-past-toggle');
    await app.settle();
    expect(rows(app)).toEqual([]);
    await tap(app, '#dock-schedule');
    await app.settle();
    await tap(app, '#dock-lessons');
    await app.settle();
    expect(isOpen(app, 'lessons-past-toggle')).toBe(false);
  });

  it('with nothing of today in it the fold of a phone stays one row, and a tablet opens it as before', async () => {
    const app = await visit({ as: ANNA, url: LESSONS, arrange: nothingAhead(beforeToday) });
    expect(isOpen(app, 'lessons-past-toggle')).toBe(false);
    const tablet = await visit({ as: ANNA, url: LESSONS, arrange: inWindow(LYING, nothingAhead(beforeToday)) });
    expect(isOpen(tablet, 'lessons-past-toggle')).toBe(true);
    expect(rows(tablet).length).toBeGreaterThan(0);
  });

  it('the next morning the phone begins with the day again: what opened by itself is folded', async () => {
    const app = await visit({ as: ANNA, url: LESSONS, arrange: nothingAhead((startsAt) => beforeNoon(startsAt)) });
    expect(isOpen(app, 'lessons-past-toggle')).toBe(true);
    await app.rntl.act(async () => setAppState('background'));
    await app.advance(21 * HOUR);
    await app.rntl.act(async () => setAppState('active'));
    await app.advance(3000);
    await app.settle();
    expect(isOpen(app, 'lessons-past-toggle')).toBe(false);
  });
});

describe('one figure of a class before and after the end (3.2)', () => {
  it('counts what is «решил» and «с ошибками»; a red number is marked and does not count', async () => {
    const artem = 'lp_les_live_artem';
    const app = await visit({
      as: ANNA,
      url: `${LESSONS}/les_live`,
      arrange: ({ mock }) => {
        const { lessonItems, submissions } = mock.backend.store;
        for (const participant of mock.backend.store.participants.by('lessonId', 'les_live')) {
          const items = lessonItems.by('participantId', participant.id);
          for (const item of items) for (const submission of submissions.by('itemId', item.id)) submissions.delete(submission.id);
          for (const item of items) lessonItems.update(item.id, { result: null });
        }
        const [first, second, third] = lessonItems.by('participantId', artem);
        lessonItems.update(first!.id, { result: 'SOLVED' });
        lessonItems.update(second!.id, { result: 'PARTIAL' });
        lessonItems.update(third!.id, { result: 'NOT_SOLVED' });
      },
    });
    const row = `lesson-participant-toggle-${artem}`;
    const total = /2\/(\d)/.exec(textAt(app, row))?.[1];
    expect(Number(total)).toBeGreaterThan(2);
    expect(labelOf(app, row)).toContain(`засчитано 2 из ${total}`);
    expect(labelOf(app, row)).not.toContain('отмечено 3');
    expect(hasTestId(app, `lesson-participant-solved-${artem}`)).toBe(true);
    const figure = textAt(app, 'lesson-board-figure');
    expect(figure).toMatch(/^засчитано 2 из \d+$/);
    // Nobody else has anything that counts: a zero has no check.
    expect(all(rootOf(app), (node) => /^lesson-participant-solved-/.test(String(node.props.testID ?? '')))).toHaveLength(1);

    void app.runtime.api.planner.finishLesson('les_live');
    await app.advance(3000);
    await app.settle();
    expect(textAt(app, 'lesson-board-kicker')).toBe('Завершено');
    expect(textAt(app, 'lesson-board-figure')).toBe(figure);
    expect(textAt(app, row)).toContain(`2/${total}`);
  });
});

describe('until when a lesson is (3.3), and the way to its page (1.11)', () => {
  it('the header of a lesson finished before its time has its start alone while the end by the timetable is ahead', async () => {
    const app = await visit({ as: ANNA, url: `${LESSONS}/les_live` });
    expect(textAt(app, 'lesson-board-app-bar')).toContain(`сегодня, ${here('08:35')}–${here('10:05')}`);
    void app.runtime.api.planner.finishLesson('les_live');
    await app.advance(3000);
    await app.settle();
    expect(textAt(app, 'lesson-board-kicker')).toBe('Завершено');
    expect(textAt(app, 'lesson-board-app-bar')).toContain(`сегодня, ${here('08:35')}`);
    expect(textAt(app, 'lesson-board-app-bar')).not.toContain(here('10:05'));
  });

  it('the panel of «Занятия» says both times; its button has an arrow only where there is room for it', async () => {
    const app = await visit({ as: ANNA, url: LESSONS, arrange: inWindow(LYING) });
    await tap(app, '#lesson-open-les_ilya_tomorrow');
    await app.settle();
    expect(saidIn(app, 'lesson-detail-les_ilya_tomorrow')).toContain(`завтра, ${here('13:00')}–${here('14:00')}`);
    expect(textAt(app, 'lesson-detail-open')).toBe('Перейти к занятию');
    const drawn = () => all(byTestId(app, 'lesson-detail-open')!, (node) => /^RNSVGSvgView/.test(node.type)).length;
    expect(drawn()).toBe(1);
    await become(app, UPRIGHT);
    expect(textAt(app, 'lesson-detail-open')).toBe('Перейти к занятию');
    expect(drawn()).toBe(0);
  });

  it("somebody else's lesson in the schedule: both times in its window", async () => {
    const app = await visit({ as: IGOR, url: SCHEDULE });
    await tap(app, '#staff-schedule-lesson-les_open_free');
    await app.settle();
    expect(textAt(app, 'schedule-lead-when')).toMatch(/, \d\d:00–\d\d:00$/);
  });
});
