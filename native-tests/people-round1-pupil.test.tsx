// What the pupils of the first walk of the test people stumbled over, driven through the UI against the in-process mock server:
// the one button of a homework and the result of its check, the bell that leads to it, the lesson's kept shots, a link to a
// lesson of the schedule, the way out of «Баллы — Профиль», the way back to the sheet of a topic.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, tap, visibleText, visit, wait } from './support/drive';
import { device } from './support/fakes';
import type { AppHandle } from './support/launch';
import { keepPickedPhotosWhole, showHomeworkNumber } from './support/student';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: {
    manipulate: (uri: string) => ({
      resize: () => undefined,
      release: () => undefined,
      renderAsync: async () => ({ saveAsync: async () => ({ uri, width: 1200, height: 1600 }), release: () => undefined }),
    }),
  },
}));
jest.mock('../src/services/photos/file-size', () => ({ getLocalFileSize: async () => 240_000 }));

const KIRILL = 'kirill@example.com';
const PHOTO = { uri: 'file:///data/user/0/cache/ImagePicker/solution.jpg', name: 'solution.jpg', mimeType: 'image/jpeg' as const, size: 240_000 };

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
/** The line of a check, its parts joined as in the bell: on the page each has a line of its own. */
const resultIn = (app: AppHandle) =>
  all(byTestId(app, 'homework-check-result') as HostNode, (node) => node.type === 'Text' && typeof node.children[0] === 'string')
    .map((node) => plain(textOf(node)))
    .join(' · ');
const named = (app: AppHandle, name: RegExp) => pressables(root(app)).filter((node) => name.test(String(node.props.accessibilityLabel ?? '')) && !isHidden(node));

/** One photo from the gallery through the sheet that is open, uploaded. */
async function pickOne(app: AppHandle): Promise<void> {
  device().picker.nextAssets = [PHOTO];
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photo has arrived');
}

describe('the one button of a homework (Артём, Кирилл, Вера)', () => {
  it('takes the photo, hands it in, says one may leave — and the result stands on top and at its number', async () => {
    const app = await visit({
      as: KIRILL,
      url: '/student/homeworks/hw_kirill_overdue1',
      arrange: ({ mock }) => mock.controls.set('nextCheckOutcome', { kind: 'verdicts', verdicts: ['CORRECT'] }),
    });
    // One line about the marks, and of an overdue homework it is that one (round 2, 20).
    expect(hasTestId(app, 'homework-overview-caption')).toBe(false);
    expect(textIn(app, 'homework-hint')).toBe('Ещё можно сдать, учитель увидит, что позжеОтметки — с прошлых работ');
    await showHomeworkNumber(app, '211');

    // «Сдать фото» is there from the first frame; there is no other button that waits for a photo.
    expect(hasTestId(app, 'homework-check-start')).toBe(false);
    await tap(app, '#homework-hand-in');
    await pickOne(app);
    expect(textIn(app, 'homework-photos')).toContain('Фото ко всему ДЗ');
    expect(named(app, /^Удалить фото/)).toHaveLength(1);

    await tap(app, '#homework-check-start');
    await app.advance(1500);
    await app.settle();
    // The check has the photo: it cannot be taken back, and the page says when it went and that one need not wait.
    expect(named(app, /^Удалить фото/)).toHaveLength(0);
    expect(named(app, /^Открыть фото/)).toHaveLength(1);
    expect(textIn(app, 'homework-photos-sent-at')).toMatch(/^Сдано в \d{1,2}:\d\d$/);
    expect(textIn(app, 'homework-check-leave')).toBe('Можно уйти: результат придёт в уведомления');

    await wait(app, 60_000, 'the check has ended');
    const result = resultIn(app);
    expect(result).toMatch(/^Верно: \d+/);
    // He stood on 211, and the photo had another number.
    if (!/Верно: [\d, ]*211/.test(result)) expect(result).toMatch(/Ещё сдать: [\d, ]*211/);
    // The page stays on his number; the old photos are folded under the new ones.
    expect(hasTestId(app, 'number-card-211')).toBe(true);
    expect(hasTestId(app, 'homework-sent-fold')).toBe(true);
    expect(all(root(app), (node) => /^homework-sent-batch-/.test(String(node.props.testID)) && !isHidden(node))).toHaveLength(0);
    const checked = /Верно: (\d+)/.exec(result)?.[1] ?? '';
    await showHomeworkNumber(app, checked);
    expect(textIn(app, `check-result-${checked}`)).toMatch(/^Автопроверка: верно/);

    // The bell does not call to a result he has just read.
    const news = app.mock.shell.listNotifications();
    await app.advance(1500);
    const rows = (await news).notifications.filter((row) => row.target?.screen === 'student.homework' && row.target.assignmentId === 'hw_kirill_overdue1');
    expect(rows.some((row) => row.type === 'homework-checked')).toBe(true);
    expect(rows.filter((row) => row.readAt === null)).toHaveLength(0);
  });

  it('the bell names the homework and leads to the result', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student' });
    await tap(app, '#app-bar-bell');
    await app.settle();
    const row = pressables(root(app)).find((node) => /^notification-/.test(String(node.props.testID)) && /Верно: \d.+ · Проверит учитель: \d+$/.test(plain(String(node.props.accessibilityLabel))));
    expect(row).toBeDefined();
    expect(String(row?.props.accessibilityLabel)).not.toMatch(/статус|— 0/);
    await tap(app, `#${String(row?.props.testID)}`);
    await wait(app, 2_000, 'the homework');
    expect(app.path()).toMatch(/^\/student\/homeworks\/hw_ilya_uncertain/);
    const result = resultIn(app);
    expect(result).toMatch(/^Верно: .+ · Проверит учитель: \d+$/);
    // Every number the line names can be pressed right under it, the solved ones too.
    for (const number of result.match(/\d+/g) ?? []) expect(hasTestId(app, `homework-overview-tile-${number}`)).toBe(true);
  });
});

describe('shots of a lesson (Даша, Полина)', () => {
  it('closing the window keeps them: the button says how many and opens them again', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    await tap(app, '#lesson-tile-010207');
    await tap(app, '#lesson-submit-010207');
    await pickOne(app);
    expect(hasTestId(app, 'lesson-preview-send')).toBe(true);
    // The first «Закрыть» is the backdrop of the window.
    await app.rntl.fireEvent.press(named(app, /^Закрыть$/)[0] as never);
    await wait(app, 1_000, 'the window has left');
    expect(hasTestId(app, 'lesson-preview-send')).toBe(false);
    expect(textIn(app, 'lesson-submit-010207')).toBe('Сдать фото · 1');
    // Another number has nothing of it.
    await tap(app, '#lesson-tile-010209');
    expect(textIn(app, 'lesson-submit-010209')).toBe('Сдать другое фото');
    await tap(app, '#lesson-tile-010207');
    await tap(app, '#lesson-submit-010207');
    await wait(app, 500, 'the window is back');
    expect(hasTestId(app, 'lesson-preview-send')).toBe(true);
    expect(named(app, /^Удалить фото/)).toHaveLength(1);
  });

  it('the time left is of the lesson, not on the card of a number; the lock says when it opens', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    expect(textIn(app, 'lesson-summary-time')).toMatch(/^Идёт до \d\d:\d\d · ещё \d+ мин$/);
    const card = all(root(app), (node) => /^lesson-item-\d+$/.test(String(node.props.testID)) && !isHidden(node))[0];
    expect(plain(textOf(card))).not.toMatch(/\d+ мин/);
    expect(hasTestId(app, 'lesson-extra-locked-line')).toBe(false);
    await tap(app, '#lesson-extra-locked');
    expect(textIn(app, 'lesson-extra-locked-line')).toMatch(/^\d номера? открое?ю?тся(, когда решишь ещё \d( из \d)?| после № \d+(, \d+)?)$/);
    await wait(app, 7_000, 'the line has gone');
    expect(hasTestId(app, 'lesson-extra-locked-line')).toBe(false);
  });
});

describe('ways through the app (Артём, Софья, Тимур, Саша)', () => {
  it('a link to a lesson picks its day and opens its window once; an unknown one is ignored', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines?lesson=les_open_mine', expectPath: null });
    await wait(app, 1_000, 'the window');
    expect(hasTestId(app, 'schedule-sheet-when')).toBe(true);
    expect(textIn(app, 'schedule-sheet-entry')).toMatch(/^Вход — во вкладке «Занятие», (завтра |\d+ [а-я]+ )?с \d\d:\d\d$/);
    // Its day is open under the month, and the list still has it (102 · 1.9).
    for (const place of ['schedule-day-panel', 'schedule-list']) {
      expect(all(byTestId(app, place) as HostNode, (node) => node.props.testID === 'schedule-lesson-les_open_mine')).toHaveLength(1);
    }
    // The bell's «Назначено занятие» leads to its day, in another month too.
    const day = await visit({ as: 'ilya@example.com', url: '/student/deadlines?day=2027-01-05', expectPath: null });
    await wait(day, 1_000, 'the day');
    expect(textIn(day, 'schedule-day-panel')).toContain('5 января');
    expect(hasTestId(day, 'schedule-sheet-when')).toBe(false);
    const unknown = await visit({ as: 'ilya@example.com', url: '/student/deadlines?lesson=les_nobody', expectPath: null });
    await wait(unknown, 1_000, 'no window');
    expect(hasTestId(unknown, 'schedule-sheet-when')).toBe(false);
  });

  it('«‹ Профиль» of the scores, then «‹ Назад» of the profile ends on the overview, not on the scores', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student' });
    await tap(app, '#app-bar-settings');
    await wait(app, 500, 'the profile');
    await tap(app, '#settings-student-info');
    await wait(app, 500, 'the scores');
    expect(app.path()).toMatch(/^\/student\/info/);
    await tap(app, '#detail-app-bar-back');
    await wait(app, 500, 'the profile again');
    expect(app.path()).toBe('/settings');
    await tap(app, '#detail-app-bar-back');
    await wait(app, 500, 'out');
    expect(app.path()).toBe('/student');
  });

  it('a number opened from «Мой прогресс» leads back to the sheet of its topic', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student' });
    const topic = pressables(root(app)).find((node) => /^home-progress-topic-/.test(String(node.props.testID)));
    await tap(app, `#${String(topic?.props.testID)}`);
    await wait(app, 500, 'the sheet');
    const tile = pressables(root(app)).find((node) => /^home-progress-sheet-\d+$/.test(String(node.props.testID)));
    await tap(app, `#${String(tile?.props.testID)}`);
    await wait(app, 1_000, 'the number');
    expect(app.path()).toMatch(/^\/student\/numbers\//);
    await tap(app, '#detail-app-bar-back');
    await wait(app, 1_000, 'the overview');
    expect(app.path()).toBe('/student');
    expect(hasTestId(app, String(tile?.props.testID))).toBe(true);
  });

  it('«Выполненные» is not kept for the next visit of the section', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student/homeworks' });
    await tap(app, 'radio:Выполненные');
    await app.settle();
    expect(visibleText(app)).toContain('18 нояб.');
    await app.rntl.act(async () => app.router.navigate('/student' as never));
    await app.settle();
    await app.rntl.act(async () => app.router.navigate('/student/homeworks' as never));
    await app.settle();
    expect(visibleText(app)).toContain('0/3');
  });
});
