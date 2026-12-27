// What the pupils of the fourth walk of the test people stumbled over in «Занятие» and in a homework, driven through the UI against
// the in-process mock server: a request that was nowhere to be seen while a lesson of one's own was on, «В 16:55» of tomorrow read as
// in twenty-five minutes, a page of a homework that named another place than the one it led back to.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, keyOf, root, tap, visibleText, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const labelOf = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const now = async <T,>(app: AppHandle, pending: Promise<T>): Promise<T> => {
  await app.advance(1_500);
  return pending;
};
/** The place of a node among all of the screen, top to bottom. */
const placeOf = (app: AppHandle, testID: string) =>
  all(app.screen.container as unknown as HostNode, () => true).findIndex((node) => node.props.testID === testID);

describe('a request to join another lesson while his own is on (Даша)', () => {
  it('stands over the numbers, is taken back right there, and the picked number stays', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    expect(hasTestId(app, 'lesson-live')).toBe(true);
    // Nothing is asked for — no card.
    expect(hasTestId(app, 'lesson-requests')).toBe(false);
    const own = await now(app, app.mock.studentWork.getLiveLesson());
    const picked = own.active!.items[2]!.number;
    await tap(app, `#lesson-tile-${picked}`);
    const card = `lesson-item-${picked}`;
    expect(hasTestId(app, card)).toBe(true);

    const { lessons } = await now(app, app.mock.studentStudy.getSchedule());
    const other = lessons.find((lesson) => lesson.signup === 'request')!;
    await tap(app, '#dock-deadlines');
    await tap(app, `#schedule-lesson-${other.id}`);
    await tap(app, '#schedule-sheet-request');
    await wait(app, 2_000, 'the request is sent');
    await tap(app, 'button:Закрыть');
    await tap(app, '#dock-lesson');
    await app.settle();

    const row = `lesson-request-${other.id}`;
    expect(hasTestId(app, 'lesson-live')).toBe(true);
    // Its time is spoken, and seen in its window: under it stands the time of his own (Даша, round 8).
    expect(textIn(app, row)).toMatch(/^Ждём ответа учителя/);
    expect(textIn(app, row)).not.toMatch(/\d\d:\d\d/);
    expect(labelOf(app, row)).toMatch(/^Ждём ответа учителя, .*, Сегодня, \d\d:\d\d–\d\d:\d\d$/);
    // First of all, and without the promise that this page becomes the other lesson: his own one is on.
    expect(placeOf(app, 'lesson-requests')).toBeLessThan(placeOf(app, `lesson-tile-${picked}`));
    expect(visibleText(app)).not.toContain('Как только пустят');
    expect(hasTestId(app, card)).toBe(true);

    await tap(app, `#${row}`);
    await tap(app, '#schedule-sheet-withdraw');
    await wait(app, 2_000, 'the request is taken back');
    // The window has stayed to say so, the row behind it has gone.
    expect(visibleText(app)).toContain('Просьба отозвана');
    expect(hasTestId(app, 'lesson-requests')).toBe(false);
    expect(app.path()).toBe('/student/lesson');
    expect(hasTestId(app, card)).toBe(true);
  });
});

describe('«Занятие» that waits', () => {
  it('says the day of the entry when it is not today (Вера, Мария)', async () => {
    const ilya = await visit({ as: 'ilya@example.com', url: '/student/lesson' });
    expect(textIn(ilya, 'lesson-waiting-text')).toMatch(/^Следующее занятие\nЗавтра, /);
    expect(textIn(ilya, 'lesson-entry-line')).toMatch(/^Завтра в \d\d:\d\d здесь сами откроются задачи/);
    const english = await visit({ as: 'ilya@example.com', url: '/student/lesson', locale: 'en' });
    expect(textIn(english, 'lesson-entry-line')).toMatch(/^Tomorrow at \d\d:\d\d the problems .*will open here automatically$/);
    const dasha = await visit({ as: 'dasha@example.com', url: '/student/lesson' });
    expect(textIn(dasha, 'lesson-entry-line')).toMatch(/^(Доска уже открыта\. )?В \d\d:\d\d здесь сами откроются задачи/);
  });

  it('says that the lesson was moved, and from when (Саша)', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/lesson' });
    expect(hasTestId(app, 'lesson-upcoming-moved')).toBe(false);
    const { upcoming } = await now(app, app.mock.studentWork.getLiveLesson());
    const from = Date.parse(upcoming!.startsAt);
    const clock = (ms: number) => new Date(ms).toTimeString().slice(0, 5);
    app.mock.backend.store.lessons.update(upcoming!.lessonId, { startsAt: new Date(from + 60 * 60_000).toISOString() });
    await app.rntl.act(async () => {
      void app.queryClient.invalidateQueries({ queryKey: ['studentStudy', 'getSchedule'] });
      void app.queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLesson'] });
    });
    await app.settle();
    expect(textIn(app, 'lesson-waiting-text')).toBe(`Следующее занятие\nЗавтра, ${clock(from + 60 * 60_000)}`);
    const moved = `Перенесено: было завтра, ${clock(from)}`;
    expect(textIn(app, 'lesson-upcoming-moved')).toBe(moved);
    expect(labelOf(app, 'lesson-upcoming')).toContain(moved);
  });

  it('a newcomer without lessons: what there is of his own, and what to do about it (Тимур, and round 6)', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/lesson', hints: false });
    expect(textIn(app, 'lesson-waiting')).toBe('Твоих занятий впереди нетЗаписаться');
    const hinted = await visit({ as: 'timur@example.com', url: '/student/lesson', hints: true });
    expect(textIn(hinted, 'lesson-waiting')).toBe('Твоих занятий впереди нетЗапишись в расписании, и занятие откроется здесьЗаписаться');
    await tap(hinted, '#lesson-open-schedule');
    expect(hinted.path().split('?')[0]).toBe('/student/deadlines');
    // Nothing to sign up for: the schedule alone, and who will name a lesson.
    const closed = await visit({
      as: 'timur@example.com',
      url: '/student/lesson',
      hints: true,
      arrange: ({ mock }) => {
        for (const lesson of mock.backend.store.lessons.filter((row) => row.isOpen)) mock.backend.store.lessons.update(lesson.id, { isOpen: false });
      },
    });
    expect(textIn(closed, 'lesson-waiting')).toBe('Твоих занятий впереди нетЗанятие назначит учитель, оно откроется здесьРасписание');
  });

  it('the only sign-up cancelled here: the window stays and says so, and a hurried second press signs up for nothing', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/lesson' });
    const { lessons } = await now(app, app.mock.studentStudy.getSchedule());
    const free = lessons.find((lesson) => lesson.signup === 'available' && lesson.capacity !== null)!;
    const signedUp = () => app.mock.backend.store.participants.filter((row) => row.lessonId === free.id && row.studentId === 'usr_timur').length;
    await now(app, app.mock.studentStudy.signUpForLesson(free.id));
    await app.rntl.act(async () => void app.queryClient.invalidateQueries());
    await app.settle();
    expect(signedUp()).toBe(1);
    await tap(app, '#lesson-upcoming');
    await wait(app, 1_000, 'the window');
    await tap(app, '#schedule-sheet-cancel');
    await wait(app, 1_000, 'the question');
    const yes = pressables(root(app)).filter((node) => keyOf(node) === 'button:Отменить запись' && !isHidden(node));
    await app.rntl.fireEvent.press(yes.at(-1) as never);
    // Step by step: the page behind the window turns into «Твоих занятий впереди нет» on the way.
    for (let i = 0; i < 40 && !hasTestId(app, 'schedule-sheet-note'); i += 1) await app.advance(100);
    expect(signedUp()).toBe(0);
    expect(textIn(app, 'schedule-sheet-note')).toBe('Запись отменена');
    await app.rntl.fireEvent.press(byTestId(app, 'schedule-sheet-signup') as never);
    await app.advance(400);
    expect(signedUp()).toBe(0);
    await wait(app, 3_000, 'read again');
    expect(textIn(app, 'lesson-waiting')).toContain('Твоих занятий впереди нет');
    expect(textIn(app, 'schedule-sheet-note')).toBe('Запись отменена');
    // … and a press of one who means it does.
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 2_000, 'signed up again');
    expect(signedUp()).toBe(1);
  });
});

describe('the link over a homework names the page it leads to (Полина, Даша)', () => {
  const link = (app: AppHandle) => textIn(app, 'detail-app-bar-back');
  it.each<[string, string, string, string]>([
    ['the list', '/student/homeworks', '#homework-card-hw_ilya_today', 'Домашние задания'],
    ['«Расписание»', '/student/deadlines', '#schedule-deadline-hw_ilya_today', 'Расписание'],
    ['«Обзор»', '/student', '#home-upcoming-card-hw_ilya_today', 'Обзор'],
  ])('from %s', async (_, url, row, title) => {
    const app = await visit({ as: 'ilya@example.com', url });
    await tap(app, row);
    await app.settle();
    expect(app.path()).toBe('/student/homeworks/hw_ilya_today');
    expect(link(app)).toBe(title);
    await tap(app, '#detail-app-bar-back');
    expect(app.path()).toBe(url);
  });

  it('over the page of a number it is «Назад»', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student' });
    const { assignments } = await now(app, app.mock.studentWork.listHomeworks());
    const number = assignments.find((homework) => homework.id === 'hw_ilya_today')!.numbers[0]!.number;
    await app.open(`/student/numbers/${number}`);
    await tap(app, '#number-homework');
    await app.settle();
    expect(app.path()).toContain('/student/homeworks/');
    expect(link(app)).toBe('Назад');
    await tap(app, '#detail-app-bar-back');
    expect(app.path()).toBe(`/student/numbers/${number}`);
  });

  it('on a tablet the section opens on the homework picked over «Обзор», not on the first of the list', async () => {
    const asTablet = () => {
      const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
      const window = { width: 820, height: 1180, scale: 2, fontScale: 1 };
      Dimensions.set({ window, screen: window });
    };
    const detail = (app: AppHandle) => textIn(app, 'homeworks-detail');
    const app = await visit({ as: 'sasha@example.com', url: '/student', arrange: asTablet });
    const { assignments } = await now(app, app.mock.studentWork.listHomeworks());
    const [first, second] = [...assignments].sort((a, b) => b.orderInTopic - a.orderInTopic);
    await tap(app, `#home-upcoming-card-${first!.id}`);
    expect(detail(app)).toContain('ДЗ 2');
    await tap(app, `#homework-card-${second!.id}`);
    expect(detail(app)).toContain('ДЗ 1');
    await tap(app, '#dock-homeworks');
    expect(app.path()).toBe('/student/homeworks');
    expect(detail(app)).toContain('ДЗ 1');
  });
});
