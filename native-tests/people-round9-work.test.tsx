// What the pupils of the ninth walk of the test people stumbled over in their homeworks after a year of school (docs/qa/round-09.md): what the page says of
// work that is with the teacher, a bell that went out by itself on a tablet, forty numbers on one page, forty done homeworks with the same names. The
// hand-in without the AI is in `work-without-ai.test.tsx`. Driven through the UI against the in-process mock server.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, tap, visibleText, visit, wait } from './support/drive';
import { device } from './support/fakes';
import { T0, type AppHandle, type LaunchOptions } from './support/launch';
import { keepPickedPhotosWhole, showHomeworkNumber } from './support/student';
import { all, textOf, type HostNode } from './support/tree';

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: {
    manipulate: (uri: string) => ({
      crop: () => undefined,
      rotate: () => undefined,
      resize: () => undefined,
      release: () => undefined,
      renderAsync: async () => ({ saveAsync: async () => ({ uri, width: 1200, height: 1600 }), release: () => undefined }),
    }),
  },
}));
jest.mock('../src/services/photos/file-size', () => ({ getLocalFileSize: async () => 240_000 }));
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

const ILYA = 'ilya@example.com';
const DAY = 24 * 60 * 60_000;
type Arrange = NonNullable<LaunchOptions['arrange']>;

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const labelOf = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const idsLike = (app: AppHandle, pattern: RegExp) => all(root(app), (node) => pattern.test(String(node.props.testID ?? ''))).map((node) => String(node.props.testID));
const shot = (index: number) => ({ uri: `file:///data/user/0/cache/ImagePicker/solution-${index}.jpg`, name: `solution-${index}.jpg`, mimeType: 'image/jpeg' as const, size: 240_000 });
const setWindow = (size: { width: number; height: number }) => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { ...size, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
const onTablet = () => setWindow({ width: 820, height: 1180 });
afterEach(() => setWindow({ width: 390, height: 844 }));

/** One photo through the sheet that opens, and «Сдать на проверку»; the check has ended after it. */
const handIn = async (app: AppHandle) => {
  await tap(app, '#homework-hand-in');
  device().picker.nextAssets = [shot(1)];
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photo has arrived');
  await tap(app, '#homework-check-start');
  await wait(app, 60_000, 'the check has ended');
};

/** «Большое повторение»: forty numbers of one topic in a homework that had twelve. */
const fortyNumbers: Arrange = ({ mock }) => {
  const { store } = mock.backend;
  const given = new Set(store.homeworkNumbers.by('assignmentId', 'hw_ilya_far').map((link) => link.homeworkNumberId));
  const { topicId } = store.homeworks.get('hw_ilya_far')!;
  const more = store.numbers.all().filter((number) => number.topicId === topicId && !given.has(number.id));
  const others = store.numbers.all().filter((number) => number.topicId !== topicId && !given.has(number.id));
  [...more, ...others].slice(0, 40 - given.size).forEach((number, index) => {
    store.homeworkNumbers.insert({ id: `far_${index}`, assignmentId: 'hw_ilya_far', homeworkNumberId: number.id });
  });
};

describe('a year of done homeworks (Саша, Илья, Софья)', () => {
  /** One done homework, forty times, a week between them: the same name, other days. */
  const aYear: Arrange = ({ mock }) => {
    const { store, q } = mock.backend;
    const now = Date.parse(T0);
    const own = store.homeworks.by('studentId', 'usr_ilya').find((row) => q.isHomeworkCompleted(row.id))!;
    const links = store.homeworkNumbers.by('assignmentId', own.id);
    for (let week = 1; week <= 40; week += 1) {
      const id = `hw_year_${week}`;
      const deadlineAt = week === 40 ? null : new Date(now - week * 7 * DAY - 30 * DAY).toISOString();
      store.homeworks.insert({ ...own, id, title: 'Домашняя работа по итогам двух занятий', deadlineAt, createdAt: new Date(now - week * 7 * DAY - 37 * DAY).toISOString() });
      links.forEach((link, index) => store.homeworkNumbers.insert({ ...link, id: `${id}_${index}`, assignmentId: id }));
    }
  };

  it('the row has its day in place of «2/2», the year where it is far; thirty come at a time', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks', arrange: aYear });
    await tap(app, 'radio:Выполненные');
    const rows = () => idsLike(app, /^homework-card-/).length;
    const first = rows();
    expect(first).toBe(30);
    expect(textIn(app, 'homework-card-hw_year_1')).toMatch(/\d{1,2} [а-я]{3,5}\.?$/);
    expect(textIn(app, 'homework-card-hw_year_1')).not.toMatch(/\d\/\d/);
    // To the ear both: when it was due, and how much of it is solved.
    expect(labelOf(app, 'homework-card-hw_year_1')).toMatch(/Срок: \d{1,2} [а-я]+\. Решено (\d+)\/\1/);
    await tap(app, '#homeworks-done-more');
    expect(rows()).toBeGreaterThan(40);
    expect(hasTestId(app, 'homeworks-done-more')).toBe(false);
    expect(textIn(app, 'homework-card-hw_year_39')).toMatch(/ 202\d$/);
    // Without a deadline — the day it was given, and the page says so.
    expect(labelOf(app, 'homework-card-hw_year_40')).toContain('Выдано ');
    await tap(app, '#homework-card-hw_year_40');
    expect(textIn(app, 'homework-overview')).toMatch(/^Все номера (решены|засчитаны)выдано \d/);
  });

  it('on the page of one its deadline stands beside «Все номера решены»', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_year_2', arrange: aYear });
    expect(textIn(app, 'homework-overview')).toMatch(/^Все номера (решены|засчитаны)до \d{1,2} [а-я]+/);
    // Nobody had sent a photo for it: a lone plus looked as if they had been lost.
    expect(textIn(app, 'homework-photos-none')).toBe('Фото к этому ДЗ нет');
  });
});

describe('a tablet (Даша, Саша)', () => {
  it('the bell goes on calling to the homework the page has opened by itself, until he presses it', async () => {
    const first = 'hw_ilya_today';
    const app = await visit({
      as: ILYA,
      url: '/student/homeworks',
      arrange: ({ mock }) => {
        onTablet();
        const { store } = mock.backend;
        const rows = store.notifications.by('userId', 'usr_ilya');
        for (const row of rows) store.notifications.update(row.id, { readAt: row.readAt ?? row.createdAt });
        // «Новое: ДЗ …» about the one that is due today, and nothing else.
        const given = rows.find((row) => row.type === 'homework-assigned')!;
        store.notifications.insert({ ...given, id: 'ntf_first', href: `/student/homeworks/${first}`, readAt: null });
      },
    });
    const unread = () => app.mock.backend.store.notifications.by('userId', 'usr_ilya').filter((row) => row.readAt === null).length;
    const before = unread();
    await wait(app, 5_000, 'it stands beside the list');
    expect(textIn(app, 'homeworks-detail')).toContain('Осталось');
    expect([before, unread()]).toEqual([1, 1]);
    await tap(app, `#homework-card-${first}`);
    await wait(app, 2_000, 'read');
    expect(unread()).toBe(0);
  });

  it('forty numbers are one row and «Все номера», up to twenty the whole map', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_far', arrange: (kit) => (onTablet(), fortyNumbers(kit)) });
    expect(hasTestId(app, 'homework-overview-all')).toBe(true);
    await tap(app, '#homework-card-hw_ilya_multi');
    expect(hasTestId(app, 'homework-overview-all')).toBe(false);
  });
});

describe('the result of a check (Артём, Илья)', () => {
  it('a number nobody had pressed is not «на фото не нашли»; one he had chosen is', async () => {
    const correct: Arrange = (kit) => {
      fortyNumbers(kit);
      kit.mock.controls.set('nextCheckOutcome', { kind: 'verdicts', verdicts: ['CORRECT'] });
    };
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_far', arrange: correct });
    await handIn(app);
    expect(textIn(app, 'homework-check-result')).toMatch(/^Верно: \d+$/);
    // It has just ended: no day over it.
    expect(hasTestId(app, 'homework-check-result-when')).toBe(false);
    expect(plain(visibleText(app))).not.toContain('на фото не нашли');

    const chosen = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_far', arrange: correct });
    await showHomeworkNumber(chosen, '507');
    await handIn(chosen);
    expect(textIn(chosen, 'homework-check-result')).toContain('На фото не нашли: 507');
  });

  it('with the mistake in its statement alone left, nothing calls to him: a quiet button, no «ещё сдать», no yellow deadline', async () => {
    const app = await visit({
      as: ILYA,
      url: '/student/homeworks/hw_ilya_today',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        for (const photo of store.homeworkPhotos.by('assignmentId', 'hw_ilya_today')) store.homeworkPhotos.delete(photo.id);
        mock.controls.set('nextCheckOutcome', { kind: 'verdicts', verdicts: ['CORRECT'] });
      },
    });
    await showHomeworkNumber(app, '218');
    await handIn(app);
    expect(textIn(app, 'homework-check-result')).toMatch(/^Верно: 218Ошибка в условии: 220$/);
    expect(textIn(app, 'homework-hand-in')).toBe('Сдать фото');
    await showHomeworkNumber(app, '220');
    expect([hasTestId(app, 'number-left-220'), hasTestId(app, 'number-not-found-220')]).toEqual([false, false]);
    // … and the list says the same: «сегодня до 23:59» stood first in it, in yellow.
    await app.open('/student/homeworks');
    expect(textIn(app, 'homework-card-hw_ilya_today')).toMatch(/ошибка в условии.*сегодня до/);
    const cards = idsLike(app, /^homework-card-/);
    expect(cards.indexOf('homework-card-hw_ilya_today')).toBeGreaterThan(cards.indexOf('homework-card-hw_ilya_overdue'));
  });

  it('a result of an earlier day says which', async () => {
    // Checked yesterday evening; the line stands until she closes it.
    const app = await visit({ as: 'dasha@example.com', url: '/student/homeworks/hw_dasha_first' });
    expect(textIn(app, 'homework-check-result-when')).toMatch(/^Проверено \d{1,2} [а-я]+$/);
    expect(textIn(app, 'homework-check-result')).toContain('Перерешать: 113');
  });
});
