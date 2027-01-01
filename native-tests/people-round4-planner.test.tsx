// What two teachers stumbled over in the schedule, in «Занятия» and in the forms of a lesson on the fourth walk of the test people
// (docs/qa/round-04.md), driven through the UI on the mock server. It is Monday, 16 November 2026, noon in Moscow; the hours are read in
// the zone of whoever runs the tests.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import { setAppState } from './support/fakes';
import type { AppHandle, LaunchOptions } from './support/launch';
import { pickLessonStartToday } from './support/planner';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const DEV = 'dev@example.com';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ').replace(/\u2060/g, '');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const isDisabled = (app: AppHandle, id: string): boolean => Boolean((byTestId(app, id)?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled);
const idsIn = (node: HostNode, pattern: RegExp): string[] =>
  all(node, (entry) => typeof entry.props.testID === 'string' && pattern.test(entry.props.testID)).map((entry) => String(entry.props.testID));
const idsOf = (app: AppHandle, pattern: RegExp): string[] => idsIn(app.screen.container as unknown as HostNode, pattern);
const saidIn = (app: AppHandle, id: string): string =>
  plain(all(byTestId(app, id)!, (node) => typeof node.props.accessibilityLabel === 'string').map((node) => String(node.props.accessibilityLabel)).join(' | '));

/** The rows of the list under the calendar, in their order: lessons, and the day that is open beside it. */
const listRows = (app: AppHandle): string[] =>
  idsIn(byTestId(app, 'staff-schedule-upcoming')!, /^staff-schedule-(lesson|day-elsewhere)-/).map((id) => id.replace(/^staff-schedule-(lesson-|day-)/, ''));
const dayTitle = (app: AppHandle): string => textAt(app, 'staff-schedule-day-title');

const isIos = () => (require('react-native') as typeof import('react-native')).Platform.OS === 'ios'; // eslint-disable-line @typescript-eslint/no-require-imports

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

const onTablet: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 1024, height: 1366, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

/** A read that never comes: the connection was cut right after the answer. Nothing settles then, so the clock is moved by hand. */
const never = () => new Promise<never>(() => undefined);

async function pressAndRun(app: AppHandle, control: () => Parameters<AppHandle['rntl']['fireEvent']['press']>[0], halfSeconds: number): Promise<void> {
  await app.rntl.fireEvent.press(control());
  for (let i = 0; i < halfSeconds; i += 1) await app.advance(500);
}

describe('the picked day of the schedule', () => {
  it('a link opens its day; the param goes, so that it can be followed again', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule?day=2026-11-19' });
    expect(dayTitle(app)).toBe('19 ноября');
    expect(app.path()).not.toContain('2026-11-19');
    await tap(app, '#calendar-today');
    expect(dayTitle(app)).toMatch(/^16 ноября/);
    await app.open('/teacher/schedule?day=2026-11-19');
    await app.settle();
    expect(dayTitle(app)).toBe('19 ноября');
  });

  it('the day stays while the teacher is elsewhere; «расписание» pressed again brings today back', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#calendar-day-2026-11-19');
    await tap(app, '#dock-lessons');
    await app.settle();
    await tap(app, '#dock-schedule');
    await app.settle();
    expect(dayTitle(app)).toBe('19 ноября');
    await tap(app, '#dock-schedule');
    await app.settle();
    expect(dayTitle(app)).toMatch(/^16 ноября/);
  });

  it('under another month no day hangs, and its lessons are in the list; back in its month it is there again', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#calendar-day-2026-11-19');
    expect(listRows(app)).toContain('elsewhere-own');
    expect(listRows(app)).not.toContain('les_open_few');
    await tap(app, '#calendar-next');
    expect(hasTestId(app, 'staff-schedule-day-panel')).toBe(false);
    expect(listRows(app).filter((id) => id.startsWith('elsewhere'))).toEqual([]);
    expect(listRows(app)).toEqual(expect.arrayContaining(['les_open_few', 'les_stale']));
    await tap(app, '#calendar-prev');
    expect(dayTitle(app)).toBe('19 ноября');
    expect(listRows(app)).toContain('elsewhere-own');
  });

  it("the developer's: the server leaves the day out of the list, the page puts it back under another month", async () => {
    const app = await visit({ as: DEV, url: '/developer/schedule' });
    await tap(app, '#calendar-day-2026-11-19');
    await app.settle();
    const at = listRows(app).indexOf('elsewhere-all');
    expect(at).toBeGreaterThan(0);
    expect(textAt(app, 'staff-schedule-day-elsewhere-all')).toBe('Чт, 19 нояб. — под календарём5');
    await tap(app, '#calendar-next');
    await app.advance(1000);
    await app.settle();
    expect(hasTestId(app, 'staff-schedule-day-panel')).toBe(false);
    // In the very place where the one row stood.
    expect(app.mock.backend.store.lessons.get(listRows(app)[at]!)?.startsAt).toMatch(/^2026-11-19/);
  });

  it('a part of the list names the day it leaves out, where its first lesson would stand', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#calendar-day-2026-11-21');
    const rows = listRows(app);
    expect(rows.slice(rows.indexOf('elsewhere-own') - 1, rows.indexOf('elsewhere-own') + 2)).toEqual(['les_dasha_info', 'elsewhere-own', 'les_budget']);
    expect(textAt(app, 'staff-schedule-day-elsewhere-own')).toBe('Сб, 21 нояб. — под календарём1');
    expect(byTestId(app, 'staff-schedule-day-elsewhere-own')?.props.accessibilityLabel).toBe('Сб, 21 нояб. — под календарём, занятий: 1');

    const tablet = await visit({ as: ANNA, url: '/teacher/schedule', arrange: onTablet });
    await tap(tablet, '#calendar-day-2026-11-21');
    expect(textAt(tablet, 'staff-schedule-day-elsewhere-own')).toBe('Сб, 21 нояб. — слева1');
    expect(byTestId(tablet, 'staff-schedule-day-elsewhere-own')?.props.accessibilityRole).toBeUndefined();
  });

  it('an empty day leads to the nearest one from it, not from today', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/schedule' });
    await tap(app, '#calendar-day-2026-11-21');
    expect(textAt(app, 'staff-schedule-day-jump')).toBe('Ближайшее — 22 ноября');
    await tap(app, '#calendar-day-2026-11-25');
    expect(textAt(app, 'staff-schedule-day-jump')).toBe('Ближайшее — 22 ноября');
    await tap(app, '#calendar-day-2026-11-10');
    expect(textAt(app, 'staff-schedule-day-jump')).toBe('Ближайшее — сегодня');
    await tap(app, '#staff-schedule-day-jump');
    expect(dayTitle(app)).toMatch(/^16 ноября/);
  });

  it('says how much the teacher leads that day, from two own lessons on, that week and that month', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/schedule' });
    await tap(app, '#calendar-day-2026-11-19');
    // 12:00, 15:00, 16:00 and 18:00 are his.
    expect(labelOf(app, 'staff-schedule-day-hours')).toMatch(/^Вы ведёте 4 занятия, 4 ч, за неделю провели \d+ \(\d+ ч( \d+ мин)?\), впереди \d+, за ноябрь провели \d+ \(\d+ ч( \d+ мин)?\), впереди \d+$/);
    await tap(app, '#calendar-day-2026-11-18');
    expect(labelOf(app, 'staff-schedule-day-hours')).toMatch(/^За неделю /);
  });
});

describe('a row of the schedule', () => {
  it("somebody else's lesson always says whether it has a teacher; one's own says nothing in a day of one's own", async () => {
    const app = await visit({ as: IGOR, url: '/teacher/schedule' });
    await tap(app, '#calendar-day-2026-11-18');
    expect(textAt(app, 'staff-schedule-lesson-les_dev_lead')).toContain('Ведущий уже назначен');
    expect(labelOf(app, 'staff-schedule-lesson-les_dev_lead')).toContain('Ведущий уже назначен');
    await tap(app, '#staff-schedule-lesson-les_dev_lead');
    await slide(app);
    expect(labelOf(app, 'schedule-lead-meta')).toContain('Ведущий уже назначен');
  });

  it('two own lessons at one time say so, in the day and in the list, and whose the other one is', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    expect(textAt(app, 'staff-schedule-state-les_stale')).toBe('Накладка по времени');
    expect(labelOf(app, 'staff-schedule-lesson-les_open_few')).toMatch(/В это время у вас: Даша Белова, \d{2}:00–\d{2}:45/);
    // A day with others' lessons: «Вы ведёте» and the clash in one line.
    await tap(app, '#calendar-day-2026-11-19');
    expect(textAt(app, 'staff-schedule-state-les_stale')).toBe('Вы ведётенакладка');
    // Moved an hour later, neither of the two has it.
    app.mock.backend.store.lessons.update('les_stale', { startsAt: '2026-11-19T14:00:00.000Z' });
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['planner', 'getSchedule'] }));
    await app.advance(1000);
    await app.settle();
    expect(textAt(app, 'staff-schedule-state-les_stale')).toBe('Вы ведёте');
    expect(textAt(app, 'staff-schedule-state-les_open_few')).toBe('Вы ведёте');
  });
});

describe('«Удалить занятие?»', () => {
  it('names the day and who will be told — an open lesson too, once its page is read — and the row is gone with the question', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#staff-schedule-lesson-les_open_avail');
    await app.advance(1000);
    await slide(app);
    const names = app.mock.backend.store.participants.by('lessonId', 'les_open_avail').map((row) => app.mock.backend.store.users.get(row.studentId)!.name);
    expect(names).toHaveLength(3);
    for (const name of names) expect(saidIn(app, 'schedule-lesson-actions')).toContain(name);
    await tap(app, '#schedule-lesson-actions-delete');
    await slide(app);
    const question = textAt(app, 'lesson-delete-dialog');
    expect(question).toMatch(/«Математика», ср, 18 ноября, \d{2}:00\./);
    for (const name of names) expect(question).toContain(name);
    expect(question).toContain('получат уведомление. Вернуть нельзя.');
    expect(question).not.toContain('Набор номеров');
    // The list is never read again: the lesson has left it all the same.
    jest.spyOn(app.runtime.api.planner, 'getSchedule').mockImplementation(never);
    await pressAndRun(app, () => app.screen.getAllByText('Да, удалить').at(-1)!, 4);
    expect(hasTestId(app, 'lesson-delete-dialog')).toBe(false);
    expect(hasTestId(app, 'staff-schedule-lesson-les_open_avail')).toBe(false);
  });

  it('the board asks the same, and «Занятия» it leads to has no such row', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    await tap(app, '#lesson-open-les_ilya_tomorrow');
    await app.settle();
    // The AI is still picking this lesson's numbers (5 s of the demo clock): the question names a set only once there is one.
    await app.advance(8000);
    await app.settle();
    await tap(app, '#lesson-board-menu');
    await slide(app);
    await tap(app, '#lesson-board-actions-delete');
    await slide(app);
    expect(textAt(app, 'lesson-delete-dialog')).toMatch(
      /«Индивидуальное · Квадратные функции», завтра, \d{2}:00\. Илья Смирнов получит уведомление\. Набор номеров удалится\. Вернуть нельзя\./,
    );
    jest.spyOn(app.runtime.api.planner, 'listLessons').mockImplementation(never);
    await pressAndRun(app, () => app.screen.getAllByText('Да, удалить').at(-1)!, 4);
    expect(app.path()).toBe('/teacher/lessons');
    expect(hasTestId(app, 'lesson-open-les_ilya_tomorrow')).toBe(false);
    expect(hasTestId(app, 'lesson-open-les_anna_sofia')).toBe(true);
  });
});

describe('«Перенести»', () => {
  const openMove = async (url: string) => {
    const app = await visit({ as: ANNA, url, hints: false });
    await tap(app, '#lesson-board-menu');
    await slide(app);
    await tap(app, '#lesson-board-actions-move');
    await slide(app);
    return app;
  };

  it('says who will be told before anything is changed, the hints off or on', async () => {
    const app = await openMove('/teacher/lessons/les_ilya_tomorrow');
    expect(textAt(app, 'lesson-move-told')).toBe('Илья Смирнов получит уведомление');
    const several = await openMove('/teacher/lessons/les_tomorrow_group');
    expect(textAt(several, 'lesson-move-told')).toBe('3 ученика получат уведомление');
    const nobody = await openMove('/teacher/lessons/les_open_nobody');
    expect(hasTestId(nobody, 'lesson-move-told')).toBe(false);
  });

  it('waits for the board and leaves a header with the new day; without a connection no longer than four seconds', async () => {
    const app = await openMove('/teacher/lessons/les_ilya_tomorrow');
    expect(saidIn(app, 'lesson-board-app-bar')).toMatch(/завтра, \d{2}:00/);
    // Today at the same hour.
    await tap(app, '#lesson-move-value');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await slide(app);
    // The answer comes, the read after it does not.
    jest.spyOn(app.runtime.api.planner, 'getLessonBoard').mockImplementation(never);
    await pressAndRun(app, () => app.screen.getByTestId('lesson-move-submit'), 6);
    expect(hasTestId(app, 'lesson-move-sheet')).toBe(true);
    for (let i = 0; i < 6; i += 1) await app.advance(500);
    expect(hasTestId(app, 'lesson-move-sheet')).toBe(false);
    expect(saidIn(app, 'lesson-board-app-bar')).toMatch(/сегодня, \d{2}:\d{2}/);
  });
});

describe('the form of a new lesson', () => {
  it('until there is a time the button opens the date; the student hears of the lesson; the name is the real one', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_sofia' });
    expect(textAt(app, 'lesson-new-student')).toContain('получит уведомление');
    expect(labelOf(app, 'lesson-new-student')).toContain('Софья Орлова, получит уведомление');
    expect(byTestId(app, 'lesson-new-title')?.props.placeholder).toBe('Математика');
    expect(hasTestId(app, 'lesson-new-submit')).toBe(false);
    expect(textAt(app, 'lesson-new-set-time')).toBe('Поставить время');
    await tap(app, '#lesson-new-set-time');
    await slide(app);
    expect(plain(visibleText(app))).toContain('Готово');
    await tap(app, 'button:Готово');
    await slide(app);
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    await slide(app);
    expect(hasTestId(app, 'lesson-new-set-time')).toBe(false);
    expect(isDisabled(app, 'lesson-new-submit')).toBe(false);
    expect(byTestId(app, 'lesson-new-title')?.props.placeholder).toMatch(/^Математика, понедельник \d{2}:\d{2}$/);
  });

  it('by hand without a number the button says what is missing', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_timur' });
    const create = jest.spyOn(app.runtime.api.planner, 'createLesson');
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    await tap(app, 'radio:Выбрать вручную');
    await app.settle();
    expect(isDisabled(app, 'lesson-new-submit')).toBe(false);
    await tap(app, '#lesson-new-submit');
    expect(textAt(app, 'lesson-new-ask')).toBe('Отметьте номера галочкой');
    expect(create).not.toHaveBeenCalled();
  });

  it('warns that the student is with another teacher then, and calls the own lessons by the student', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_sofia' });
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    await app.advance(1000);
    await app.settle();
    // An hour from 12:05: her lesson with Игорь at 13:10 is after it.
    const busy = () => textAt(app, 'lesson-new-busy');
    expect(busy()).toMatch(/Даша Белова, \d{2}:10–\d{2}:40/);
    expect(busy()).not.toContain('У ученика');
    for (let i = 0; i < 3; i += 1) await tap(app, '#lesson-new-duration-plus');
    expect(busy()).toMatch(/У ученика в это время уже занятие: \d{2}:10/);
    // Free for the teacher after Даша, but not for Софья: the notice does not offer what it would refuse at once.
    expect(hasTestId(app, 'lesson-new-busy-free')).toBe(false);
  });
});

describe('«Вести занятие»', () => {
  it('warns about the hour, waits for the row to change and answers with the way to the lesson', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#staff-schedule-lesson-les_open_free');
    await app.settle();
    expect(textAt(app, 'schedule-lead-busy')).toMatch(/^В это время у вас: Даша Белова, \d{2}:00–\d{2}:00$/);
    expect(hasTestId(app, 'schedule-lead-busy-free')).toBe(false);
    await tap(app, '#schedule-lead-submit');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'schedule-lead-sheet')).toBe(false);
    expect(textAt(app, 'staff-schedule-lesson-les_open_free')).not.toContain('Ведущий пока не назначен');
    expect(textAt(app, 'schedule-lead-taken')).toMatch(/Теперь вы ведёте: Математика, пт, 20 ноября, \d{2}:00/);
    await tap(app, '#schedule-lead-taken-undo');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/les_open_free');
  });

  it('the answer leaves by itself', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#staff-schedule-lesson-les_open_free');
    await tap(app, '#schedule-lead-submit');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'schedule-lead-taken')).toBe(true);
    for (let i = 0; i < 9; i += 1) await app.advance(1000);
    expect(hasTestId(app, 'schedule-lead-taken')).toBe(false);
  });
});

describe('«Занятия» of today', () => {
  const rows = (app: AppHandle) => idsOf(app, /^lesson-open-/).map((id) => id.replace('lesson-open-', ''));
  const statusOf = (app: AppHandle, id: string) => (textAt(app, `lesson-open-${id}`).includes('Завершено') ? 'over' : 'ahead');

  it('the running lesson is right under the untimed ones, what is over comes last; one that ends keeps its row until she leaves', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    const before = rows(app);
    const live = before.indexOf('les_live');
    const { store } = app.mock.backend;
    expect(before.slice(0, live).every((id) => store.lessons.get(id)?.startsAt === null)).toBe(true);
    const today = before.slice(live).filter((id) => String(store.lessons.get(id)?.startsAt).startsWith('2026-11-16'));
    expect(today.map((id) => statusOf(app, id))).toEqual(['ahead', 'ahead', 'over', 'over', 'over']);

    // It is finished from another device; the page only reads the list again.
    void app.runtime.api.planner.finishLesson('les_live');
    await app.advance(3000);
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['planner', 'listLessons'] }));
    await app.advance(3000);
    await app.settle();
    expect(statusOf(app, 'les_live')).toBe('over');
    expect(rows(app)).toEqual(before);
    await tap(app, '#dock-schedule');
    await app.settle();
    await tap(app, '#dock-lessons');
    await app.settle();
    expect(rows(app).indexOf('les_live')).toBeGreaterThan(rows(app).indexOf('les_dasha_soon'));
  });

  it('a phone put away on the page and taken out hours later begins with what is on now', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/lessons' });
    const { store } = app.mock.backend;
    /** Today's lessons with a time, as they stand: `ahead`, `over`. */
    const today = () =>
      rows(app)
        .filter((id) => String(store.lessons.get(id)?.startsAt).startsWith('2026-11-16'))
        .map((id) => statusOf(app, id));
    expect(statusOf(app, 'les_live')).toBe('ahead');
    const away = async (ms: number) => {
      await app.rntl.act(async () => setAppState('background'));
      await app.advance(ms);
      await app.rntl.act(async () => setAppState('active'));
      await app.advance(3_000);
      await app.settle();
    };
    // A glance at a message is not leaving the page.
    const before = rows(app);
    await away(20_000);
    expect(rows(app)).toEqual(before);
    await away(3 * 60 * 60_000);
    expect(statusOf(app, 'les_live')).toBe('over');
    expect(today()).toContain('ahead');
    expect(today()).toEqual([...today()].sort());
  });

  it('a pick lost long ago is an error in the list too, not a spinner that turns for ever', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    await app.settle();
    expect(textAt(app, 'lesson-open-les_stale')).toContain('ИИ не подобрал номера');
    expect(labelOf(app, 'lesson-open-les_stale')).not.toContain('подбор идёт');
  });

  it('a tablet opens on the running lesson, not on an untimed one', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons', arrange: onTablet });
    expect(hasTestId(app, 'lesson-detail-les_live')).toBe(true);
  });
});

describe('the lesson board', () => {
  it('a lesson without a time: «Поставить время» opens the date, and then the button sends it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_unscheduled' });
    expect(hasTestId(app, 'lesson-schedule-submit')).toBe(false);
    expect(textAt(app, 'lesson-schedule-set-time')).toBe('Поставить время');
    await tap(app, '#lesson-schedule-set-time');
    await app.settle();
    expect(hasTestId(app, isIos() ? 'date-time-time-row' : 'date-time-date-row')).toBe(true);
    await tap(app, 'button:Закрыть');
    await app.settle();
    await pickLessonStartToday(app, '#lesson-schedule-value');
    expect(hasTestId(app, 'lesson-schedule-set-time')).toBe(false);
    expect(textAt(app, 'lesson-schedule-submit')).toBe('Назначить время');
  });

  it('an open lesson before its start says that students sign up by themselves, whether somebody has or not', async () => {
    const empty = await visit({ as: ANNA, url: '/teacher/lessons/les_open_nobody', hints: false });
    expect(textAt(empty, 'lesson-board-nobody')).toBe('Пока никто не записался. Ученики записываются сами из своего расписания.');
    const some = await visit({ as: ANNA, url: '/teacher/lessons/les_tomorrow_group', hints: false });
    expect(textAt(some, 'lesson-board-self-sign-up')).toBe('Записываются и отписываются сами, у себя в «Расписании»');
    const solo = await visit({ as: ANNA, url: '/teacher/lessons/les_ilya_tomorrow', hints: false });
    expect(hasTestId(solo, 'lesson-board-self-sign-up')).toBe(false);
    const live = await visit({ as: ANNA, url: '/teacher/lessons/les_live', hints: false });
    expect(hasTestId(live, 'lesson-board-self-sign-up')).toBe(false);
  });

  it('the class does not repeat the topic of the lesson, and before it a figure says what it counts', async () => {
    const live = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const polina = 'lesson-participant-toggle-lp_les_live_polina';
    expect(textAt(live, polina)).not.toContain('Логарифмические уравнения');
    expect(labelOf(live, polina)).toContain('Логарифмические уравнения');
    const ahead = await visit({ as: ANNA, url: '/teacher/lessons/les_tomorrow_group' });
    const row = idsOf(ahead, /^lesson-participant-toggle-/)[0]!;
    expect(textAt(ahead, row)).toMatch(/[а-яё]\d+ номеров$/);
    expect(textAt(ahead, row)).not.toContain('Системы уравнений');
  });

  it('a lost pick: one sentence and one «Повторить», nothing that repeats them', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_stale' });
    const [participant] = app.mock.backend.store.participants.by('lessonId', 'les_stale');
    const id = participant!.id;
    expect(textAt(app, `lesson-plan-${id}-stale`)).toBe('ИИ не подобрал номераПовторить');
    expect(hasTestId(app, `lesson-participant-ai-${id}`)).toBe(false);
    expect(hasTestId(app, `lesson-participant-empty-${id}`)).toBe(false);
    expect(hasTestId(app, `lesson-participant-add-${id}`)).toBe(true);
    await tap(app, `#lesson-plan-${id}-retry`);
    await app.settle();
    expect(hasTestId(app, `lesson-plan-${id}-stale`)).toBe(false);
  });
});
