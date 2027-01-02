// The staff's «Расписание» after the owner's list of 02.01.2027 (docs/spec/102-owner-list.md): the days of the neighbour months, how many lessons a
// day has, what the marks mean, the day once and the end of a lesson in the rows, whose a lesson is, and «Составить» under an empty day. Driven through the
// UI on the mock server. It is Monday, 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { planner } from '../src/i18n/mobile/planner';
import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { pickLessonStartToday } from './support/planner';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const SVETLANA = 'teacher3@example.com';
const DEV = 'dev@example.com';
const SCHEDULE = '/teacher/schedule';

const plain = (text: string): string => text.replaceAll('\u00a0', ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const inside = (app: AppHandle, place: string, id: string): HostNode => all(byTestId(app, place)!, (node) => node.props.testID === id)[0]!;
const DAY = 'staff-schedule-day-panel';
const LIST = 'staff-schedule-upcoming';
const ROW = 'staff-schedule-lesson-';
const rowIds = (app: AppHandle, place: string): string[] => all(byTestId(app, place)!, (node) => String(node.props.testID ?? '').startsWith(ROW)).map((node) => String(node.props.testID).slice(ROW.length));
const rowText = (app: AppHandle, place: string, lesson: string): string => plain(textOf(inside(app, place, ROW + lesson)));
const rowSays = (app: AppHandle, place: string, lesson: string): string => plain(String(inside(app, place, ROW + lesson).props.accessibilityLabel ?? ''));
/** What stands at a day of the month besides its figure. */
const marksOf = (app: AppHandle, day: string): string[] => all(byTestId(app, `calendar-day-${day}`)!, (node) => String(node.props.testID ?? '').startsWith('calendar-mark-')).map((node) => `${String(node.props.testID).slice('calendar-mark-'.length)}${textOf(node)}`);

const WIDE = { width: 1180, height: 820, scale: 2, fontScale: 1 };
const onTablet: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  Dimensions.set({ window: WIDE, screen: WIDE });
};
/** An hour of Анна with Илья on 2 December: a day that stands pale in the grid of November. */
const inDecember: NonNullable<LaunchOptions['arrange']> = ({ mock }) => {
  const { lessons } = mock.backend.store;
  lessons.insert({ ...lessons.get('les_ilya_auto')!, id: 'les_december', startsAt: '2026-12-02T15:00:00.000Z' });
};

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('the month (4.9, 9.7, 1.13)', () => {
  it('a day of the neighbour month is pale with its mark; a tap picks it, opens its lessons and does not turn the month', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE, arrange: inDecember });
    const day = 'calendar-day-2026-12-02';
    expect(marksOf(app, '2026-12-02')).toEqual(['own']);
    expect(flattenStyle(byTestId(app, day)!.props.style).backgroundColor).toBeUndefined();
    expect(flattenStyle(byTestId(app, 'calendar-day-2026-11-21')!.props.style).backgroundColor).toBeDefined();
    await tap(app, `#${day}`);
    expect(textAt(app, 'calendar-month')).toContain('Ноябрь 2026');
    expect(textAt(app, 'staff-schedule-day-title')).toBe('2 декабря');
    expect(rowIds(app, DAY)).toEqual(['les_december']);
    // In its own month it is picked still, and the same panel hangs there.
    await tap(app, '#calendar-next');
    expect(textAt(app, 'calendar-month')).toContain('Декабрь 2026');
    expect(rowIds(app, DAY)).toEqual(['les_december']);
    // «Сегодня» is a day of November again.
    await tap(app, '#calendar-today');
    expect(textAt(app, 'calendar-month')).toContain('Ноябрь 2026');
  });

  it('the developer has the numbers of the whole grid', async () => {
    const app = await visit({ as: DEV, url: '/developer/schedule', arrange: inDecember });
    expect(labelOf(app, 'calendar-day-2026-12-02')).toBe('2 декабря, занятий: 1');
    await tap(app, '#calendar-day-2026-12-02');
    await app.settle();
    expect(textAt(app, 'calendar-month')).toContain('Ноябрь 2026');
    expect(rowIds(app, DAY)).toEqual(['les_december']);
  });

  it('beside the mark stands how many lessons it is for, from two on, and it is spoken', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    // Four of her own; one of her own alone; two of hers among four; nothing.
    expect(['2026-11-17', '2026-11-21', '2026-11-18', '2026-11-23'].map((day) => marksOf(app, day))).toEqual([['own', 'count4'], ['own'], ['own', 'count2'], []]);
    expect(labelOf(app, 'calendar-day-2026-11-17')).toBe('17 ноября, занятий: 4, вы ведёте: 4');
    expect(labelOf(app, 'calendar-day-2026-11-18')).toBe('18 ноября, занятий: 4, вы ведёте: 2');
    expect(labelOf(app, 'calendar-day-2026-11-21')).toBe('21 ноября, занятий: 1, Вы ведёте');
    const dev = await visit({ as: DEV, url: '/developer/schedule' });
    const count = Number(/занятий: (\d+)$/.exec(labelOf(dev, 'calendar-day-2026-11-18'))?.[1]);
    expect(marksOf(dev, '2026-11-18')).toEqual(['lesson', `count${count}`]);
    // The line under the date says the same number.
    await tap(dev, '#calendar-day-2026-11-18');
    await dev.settle();
    expect(textAt(dev, 'staff-schedule-day-count')).toBe(`Занятий: ${count}`);
  });

  it('one line names the marks there are, while the hints are on; the developer has one kind of mark and no line', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    expect([textAt(app, 'calendar-legend-own'), textAt(app, 'calendar-legend-other')]).toEqual(['вы ведёте', 'другие']);
    const without = await visit({ as: SVETLANA, url: SCHEDULE });
    expect([hasTestId(without, 'calendar-legend-own'), textAt(without, 'calendar-legend-other')]).toEqual([false, 'другие']);
    expect(hasTestId(await visit({ as: ANNA, url: SCHEDULE, hints: false }), 'calendar-legend')).toBe(false);
    expect(hasTestId(await visit({ as: DEV, url: '/developer/schedule' }), 'calendar-legend')).toBe(false);
  });
});

describe('the rows (6.1, 3.3, R20)', () => {
  it.each([['phone', undefined], ['tablet', onTablet]] as const)('a day is drawn at its first row in the part and spoken with every one (%s)', async (_name, arrange) => {
    const app = await visit({ as: ANNA, url: SCHEDULE, arrange });
    const tomorrow = ['les_anna_sofia', 'les_ilya_tomorrow', 'les_tomorrow_group', 'les_open_mine'];
    expect(tomorrow.map((id) => rowText(app, LIST, id).startsWith('Завтра'))).toEqual([true, false, false, false]);
    for (const id of tomorrow) expect(rowSays(app, LIST, id)).toMatch(/^Завтра, \d{2}:\d{2}, до \d{2}:\d{2}, /);
    // «Можно вести»: the one nobody leads comes first, and its later day is written again after the earlier ones.
    const others = rowIds(app, LIST).slice(rowIds(app, LIST).indexOf('les_open_free'));
    expect(others.slice(0, 2)).toEqual(['les_open_free', 'les_live_igor']);
    expect(rowText(app, LIST, 'les_open_free')).toMatch(/^Пт, 20 нояб\.\d{2}:\d{2}/);
    expect(rowText(app, LIST, 'les_live_igor')).toMatch(/^Сегодня\d{2}:\d{2}/);
    // In the panel of a day no row has it.
    expect(rowText(app, DAY, 'les_live_igor')).toMatch(/^\d{2}:\d{2}до \d{2}:\d{2}/);
  });

  it('a lesson that was finished before its time has no end to say until that end has come', async () => {
    const app = await visit({
      as: ANNA,
      url: SCHEDULE,
      // 11:35–13:05, and it is noon.
      arrange: ({ mock }) => void mock.backend.store.lessons.update('les_live', { status: 'FINISHED', finishedAt: '2026-11-16T08:50:00.000Z' }),
    });
    await tap(app, '#staff-schedule-day-past');
    expect(rowText(app, DAY, 'les_live')).not.toContain('до ');
    expect(rowSays(app, DAY, 'les_live')).not.toMatch(/до \d/);
    expect(rowText(app, DAY, 'les_held_anna')).toMatch(/^\d{2}:\d{2}до \d{2}:30/);
  });

  it('«Накладка по времени» has a place to break: glued, it was torn inside a word on an iPad held upright', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    expect(textOf(byTestId(app, 'staff-schedule-state-les_stale')!)).toBe('Накладка по\u00a0времени');
    expect(planner.ru.schedule.needsLeader).not.toContain('\u00a0');
  });
});

describe('whose a lesson is (4.4)', () => {
  it('the only lesson of a day says it; of several own ones the line under the date does', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    await tap(app, '#calendar-day-2026-11-21');
    expect(textAt(app, 'staff-schedule-state-les_ilya_auto')).toBe('Вы ведёте');
    await tap(app, '#calendar-day-2026-11-17');
    expect(labelOf(app, 'staff-schedule-day-hours')).toMatch(/^Вы ведёте 4 занятия, 4 ч, /);
    for (const id of rowIds(app, DAY)) {
      expect(rowText(app, DAY, id)).not.toMatch(/вы ведёте/i);
      expect(rowSays(app, DAY, id)).toContain('Вы ведёте');
    }
    // In the list its part says it.
    expect(rowText(app, LIST, 'les_ilya_auto')).not.toMatch(/вы ведёте/i);
  });

  it('a running lesson of hers among others: «Идёт сейчас · вы ведёте»; the same of his is his', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    const state = (lesson: string) => textAt(app, `staff-schedule-state-${lesson}`);
    expect([state('les_live'), state('les_live_igor')]).toEqual(['Идёт сейчасвы ведёте', 'Идёт сейчас']);
    expect(rowSays(app, DAY, 'les_live')).toMatch(/Идёт сейчас, Вы ведёте/);
    expect(rowSays(app, DAY, 'les_live_igor')).not.toContain('Вы ведёте');
    // What is over is spoken as hers too.
    await tap(app, '#staff-schedule-day-past');
    expect(rowSays(app, DAY, 'les_held_anna')).toMatch(/Прошло, Вы ведёте/);
    const dev = await visit({ as: DEV, url: '/developer/schedule' });
    expect(textAt(dev, 'staff-schedule-state-les_live')).toBe('Идёт сейчас');
    expect(labelOf(dev, 'staff-schedule-lesson-les_live')).not.toContain('Вы ведёте');
  });
});

describe('«Составить» under an empty day (4.3)', () => {
  const RED = 'Выберите время начала';
  const compose = '#staff-schedule-day-compose';

  it('one button and quiet words to the nearest lesson; a day with a lesson of anybody, and one that is over, have none', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    expect(hasTestId(app, 'staff-schedule-day-compose')).toBe(false);
    await tap(app, '#calendar-day-2026-11-23');
    expect(textAt(app, 'staff-schedule-day-empty')).toBe('В этот день занятий нет.СоставитьБлижайшее — 22 ноября');
    expect(labelOf(app, 'staff-schedule-day-compose')).toBe('Составить занятие: 23 ноября');
    await tap(app, '#calendar-day-2026-11-10');
    expect([hasTestId(app, 'staff-schedule-day-empty'), hasTestId(app, 'staff-schedule-day-compose')]).toEqual([true, false]);
    // Only Анна's: to Светлана the day is somebody else's, not empty.
    const other = await visit({ as: SVETLANA, url: SCHEDULE });
    await tap(other, '#calendar-day-2026-11-20');
    expect(hasTestId(other, 'staff-schedule-day-compose')).toBe(false);
  });

  it('nothing ahead at all: «Составить» alone', async () => {
    const app = await visit({
      as: ANNA,
      url: SCHEDULE,
      arrange: ({ mock }) => {
        const { lessons } = mock.backend.store;
        for (const lesson of lessons.all()) if (lesson.startsAt !== null && lesson.startsAt > '2026-11-16') lessons.delete(lesson.id);
      },
    });
    expect(textAt(app, 'staff-schedule-day-empty')).toBe('В этот день занятий нет.Составить');
  });

  it('the day goes along to the student, to the other kind and back; the button asks for the time, and nothing is begun', async () => {
    const app = await visit({ as: ANNA, url: SCHEDULE });
    await tap(app, '#calendar-day-2026-11-23');
    await tap(app, compose);
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/new?day=2026-11-23');
    await tap(app, '#lesson-targets-student-usr_ilya');
    await app.settle();
    expect(app.path()).toContain('studentId=usr_ilya');
    expect(app.path()).toContain('day=2026-11-23');
    expect(textAt(app, 'lesson-new-starts-at')).toMatch(/^пн, 23\.11\.2026, --:--$/);
    expect(textAt(app, 'lesson-new-set-time')).toBe('Поставить время');
    expect(visibleText(app)).not.toContain(RED);

    await tap(app, 'tab:Открытое, с записью');
    await app.settle();
    expect(textAt(app, 'open-lesson-starts-at')).toMatch(/^пн, 23\.11\.2026, --:--$/);
    expect(visibleText(app)).not.toContain(RED);
    await tap(app, 'tab:Одному ученику');
    await app.settle();
    expect(textAt(app, 'lesson-new-starts-at')).toMatch(/^пн, 23\.11\.2026, --:--$/);

    // Back to the chooser by the row of the student: the day stays, and nothing is offered to go on with.
    await tap(app, '#lesson-new-student');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/new?day=2026-11-23');
    expect([hasTestId(app, 'lesson-new-begun'), hasTestId(app, 'lesson-new-begun-open')]).toEqual([false, false]);

    await app.rntl.act(async () => app.router.back());
    await app.settle();
    expect(app.path()).toBe(SCHEDULE);
    expect(textAt(app, 'staff-schedule-day-title')).toBe('23 ноября');
  });

  it('touched and left without an hour, the field says in red what is missing', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya&day=2026-11-23' });
    expect(visibleText(app)).not.toContain(RED);
    await tap(app, '#lesson-new-set-time');
    await slide(app);
    await tap(app, 'button:Готово');
    await slide(app);
    expect(visibleText(app)).toContain(RED);
  });

  it('another day picked in the form is the day of the page: the other kind opens with it, and the form does not fall back', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya&day=2026-11-23' });
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    const picked = textAt(app, 'lesson-new-starts-at');
    if (!picked.includes('16.11.2026')) return; // The Android dialog of the test keeps the day it was opened with.
    expect(app.path()).toContain('day=2026-11-16');
    await tap(app, 'tab:Открытое, с записью');
    await app.settle();
    expect(textAt(app, 'open-lesson-starts-at')).toMatch(/16\.11\.2026, --:--$/);
    await tap(app, 'tab:Одному ученику');
    await app.settle();
    expect(textAt(app, 'lesson-new-starts-at')).toBe(picked);
  });

  it('a form begun for another day keeps its words and moves to this one; «Продолжить» keeps its own time', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya' });
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    await app.rntl.fireEvent.changeText(app.screen.getByTestId('lesson-new-note'), 'повторить производную');
    const before = textAt(app, 'lesson-new-starts-at');
    expect(before).toMatch(/16\.11\.2026, \d{2}:\d{2}$/);

    await app.open('/teacher/lessons/new?day=2026-11-23');
    await app.settle();
    // The card of the begun form names its own time, and goes on with it.
    expect(textAt(app, 'lesson-new-begun')).toMatch(/Илья Смирнов.*16 нояб\., \d{2}:\d{2}/);
    await tap(app, '#lesson-new-begun');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/new?studentId=usr_ilya');
    expect(textAt(app, 'lesson-new-starts-at')).toBe(before);

    await app.open('/teacher/lessons/new?day=2026-11-23');
    await app.settle();
    await tap(app, '#lesson-targets-student-usr_ilya');
    await app.settle();
    expect(textAt(app, 'lesson-new-starts-at')).toMatch(/^пн, 23\.11\.2026, --:--$/);
    expect(byTestId(app, 'lesson-new-note')?.props.value).toBe('повторить производную');
  });

  it('the developer composes from his calendar as well, on a tablet too', async () => {
    const app = await visit({ as: DEV, url: '/developer/schedule', arrange: onTablet });
    await tap(app, '#calendar-day-2026-11-29');
    await app.settle();
    expect(labelOf(app, 'staff-schedule-day-compose')).toBe('Составить занятие: 29 ноября');
    await tap(app, compose);
    await app.settle();
    expect(app.path()).toBe('/developer/lessons/new?day=2026-11-29');
    await tap(app, 'tab:Открытое, с записью');
    await app.settle();
    expect(textAt(app, 'open-lesson-starts-at')).toMatch(/29\.11\.2026, --:--$/);
    expect(hasTestId(app, 'open-lesson-teacher')).toBe(true);
  });
});
