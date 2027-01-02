// What the pupils of the sixth walk of the test people stumbled over with a tablet that is turned and shared with another app: the homework
// that gave way to the list, a photo that went whole out of the middle of its crop, a window of a lesson that was gone. And what a check
// says while the next one runs, driven through the UI against the in-process mock server.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, root, tap, visit, wait } from './support/drive';
import { device } from './support/fakes';
import type { AppHandle } from './support/launch';
import { keepPickedPhotosWhole, openQuestion, showHomeworkNumber } from './support/student';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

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
// A phone, not a simulator: that one has no camera at all.
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

const ILYA = 'ilya@example.com';
const DASHA = 'dasha@example.com';
const [UPRIGHT, HALF, PHONE] = [
  { width: 820, height: 1180 },
  { width: 405, height: 1180 },
  { width: 390, height: 844 },
];
const photo = (index: number) => ({ uri: `file:///data/user/0/cache/ImagePicker/solution-${index}.jpg`, name: `solution-${index}.jpg`, mimeType: 'image/jpeg' as const, size: 240_000 });

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const named = (app: AppHandle, name: RegExp) => pressables(root(app)).filter((node) => name.test(String(node.props.accessibilityLabel ?? '')) && !isHidden(node));
const now = async <T,>(app: AppHandle, pending: Promise<T>): Promise<T> => {
  await app.advance(1_500);
  return pending;
};
const setWindow = (size: { width: number; height: number }) => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { ...size, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
/** The tablet is turned, or another app stands beside this one: the app lives on in the new window. */
const resize = async (app: AppHandle, size: { width: number; height: number }) => {
  await app.rntl.act(async () => setWindow(size));
  await app.advance(1_000);
  await app.settle();
};
const onTablet = () => setWindow(UPRIGHT);
const noteOf = (app: AppHandle, number: string) => String(byTestId(app, `number-note-${number}`)?.props.value);

afterEach(() => setWindow(PHONE));

describe('a homework on half of the screen (Илья, Полина, Даша, Софья, Вера, Саша, Мария)', () => {
  it('stays open with the number and the question he was writing; «‹ Домашние задания» leads to the half it lies in', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks', arrange: onTablet });
    const { assignments } = await now(app, app.mock.studentWork.listHomeworks());
    const today = assignments.find((homework) => homework.id === 'hw_ilya_today')!;
    const second = today.numbers[1]!.number;
    await tap(app, '#homework-card-hw_ilya_today');
    await showHomeworkNumber(app, second);
    await openQuestion(app, second);
    await fill(app, `#number-note-${second}`, 'не понял, откуда корень');

    await resize(app, HALF);
    // Not the list: its page, and it says where back leads.
    expect(hasTestId(app, 'homeworks-list')).toBe(false);
    expect(hasTestId(app, 'student-homework-screen')).toBe(true);
    expect(textIn(app, 'detail-app-bar-back')).toBe('Домашние задания');
    expect(noteOf(app, second)).toBe('не понял, откуда корень');
    await resize(app, UPRIGHT);
    expect(hasTestId(app, 'homeworks-list')).toBe(true);
    expect(noteOf(app, second)).toBe('не понял, откуда корень');

    await resize(app, HALF);
    await tap(app, '#detail-app-bar-back');
    expect(hasTestId(app, 'homeworks-list')).toBe(true);
    expect(hasTestId(app, 'homework-card-hw_ilya_today')).toBe(true);
    expect(app.path()).toBe('/student/homeworks');
  });

  it('a done one leads back to «Выполненные», «дз» once more to the list, and what was closed stays closed', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks', arrange: onTablet });
    const { assignments } = await now(app, app.mock.studentWork.listHomeworks());
    const done = assignments.find((homework) => homework.solvedCount === homework.totalNumbers)!;
    await tap(app, `#homework-card-${done.id}`);
    await resize(app, HALF);
    expect(hasTestId(app, 'student-homework-screen')).toBe(true);
    await tap(app, '#detail-app-bar-back');
    expect(hasTestId(app, `homework-card-${done.id}`)).toBe(true);
    expect(hasTestId(app, 'homework-card-hw_ilya_today')).toBe(false);

    // Closed for good: the next change of the window does not open it again.
    await resize(app, UPRIGHT);
    await resize(app, HALF);
    expect(hasTestId(app, 'homeworks-list')).toBe(true);

    await resize(app, UPRIGHT);
    await tap(app, `#homework-card-${done.id}`);
    await resize(app, HALF);
    expect(hasTestId(app, 'student-homework-screen')).toBe(true);
    await tap(app, '#dock-homeworks');
    expect(hasTestId(app, 'homeworks-list')).toBe(true);
    // Another section, and back: the list, not the page of an hour ago.
    await resize(app, UPRIGHT);
    await tap(app, `#homework-card-${done.id}`);
    await resize(app, HALF);
    await tap(app, '#dock-lesson');
    await tap(app, '#dock-homeworks');
    expect(hasTestId(app, 'homeworks-list')).toBe(true);
  });

  it('the first row, opened by the page itself, pops nothing up — until he has begun something in it', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks', arrange: onTablet });
    expect(hasTestId(app, 'homeworks-detail')).toBe(true);
    await resize(app, HALF);
    expect(hasTestId(app, 'homeworks-list')).toBe(true);
    expect(hasTestId(app, 'student-homework-screen')).toBe(false);
    await resize(app, UPRIGHT);
    const [tile] = all(root(app), (node) => /^homework-overview-tile-/.test(String(node.props.testID)) && !isHidden(node)).slice(-1);
    await tap(app, `#${String(tile!.props.testID)}`);
    await resize(app, HALF);
    expect(hasTestId(app, 'student-homework-screen')).toBe(true);
  });

  it('its page of a narrow list is closed by leaving it, whichever way: a wide window shows it, the next narrow one the list', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks', arrange: () => setWindow(HALF) });
    await tap(app, '#homework-card-hw_ilya_today');
    expect(app.path()).toBe('/student/homeworks/hw_ilya_today');
    await tap(app, '#detail-app-bar-back');
    await resize(app, UPRIGHT);
    expect(hasTestId(app, 'homeworks-detail')).toBe(true);
    // The first of the list: the overdue one (102 · 1.8).
    expect(textIn(app, 'homeworks-detail')).toContain('Линейные уравнения');
    await resize(app, HALF);
    expect(hasTestId(app, 'homeworks-list')).toBe(true);
    expect(hasTestId(app, 'student-homework-screen')).toBe(false);
    // Widened while he is in it, it is still his: the panel shows it, and the next half goes on with it.
    await tap(app, '#homework-card-hw_ilya_today');
    await resize(app, UPRIGHT);
    await tap(app, '#detail-app-bar-back');
    await resize(app, HALF);
    expect(hasTestId(app, 'student-homework-screen')).toBe(true);
    // The button of Android leads where the arrow does.
    const { BackHandler } = require('react-native') as { BackHandler: { mockPressBack?: () => void } }; // eslint-disable-line @typescript-eslint/no-require-imports
    if (BackHandler.mockPressBack) {
      await app.rntl.act(async () => BackHandler.mockPressBack!());
      await app.settle();
      expect(hasTestId(app, 'homeworks-list')).toBe(true);
    }
  });

  it('the only one there is has no list on a tablet, and half of the screen goes on with it (Софья)', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student/homeworks', arrange: onTablet });
    expect(hasTestId(app, 'homeworks-detail')).toBe(true);
    expect(hasTestId(app, 'homeworks-list')).toBe(false);
    await resize(app, HALF);
    expect(hasTestId(app, 'student-homework-screen')).toBe(true);
    await tap(app, '#detail-app-bar-back');
    expect(hasTestId(app, 'homeworks-list')).toBe(true);
    await resize(app, UPRIGHT);
    await resize(app, HALF);
    expect(hasTestId(app, 'homeworks-list')).toBe(true);
  });

  it('opened by a link it is the one PICKED on the tablet, and both windows lead back to where he came from', async () => {
    const app = await visit({ as: ILYA, url: '/student', arrange: onTablet });
    await tap(app, '#home-upcoming-card-hw_ilya_today');
    expect(textIn(app, 'detail-app-bar-back')).toBe('Обзор');
    const { assignments } = await now(app, app.mock.studentWork.listHomeworks());
    const other = assignments.find((homework) => homework.id !== 'hw_ilya_today' && homework.solvedCount < homework.totalNumbers)!;
    await tap(app, `#homework-card-${other.id}`);
    await resize(app, HALF);
    expect(hasTestId(app, `homework-overview-tile-${other.numbers[0]!.number}`)).toBe(true);
    expect(textIn(app, 'detail-app-bar-back')).toBe('Обзор');
    await tap(app, '#detail-app-bar-back');
    expect(app.path()).toBe('/student');
  });

  it('the crop of a photo waits through it: nothing is attached until «Готово», and then it is attached once', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first', arrange: onTablet });
    await tap(app, '#homework-hand-in');
    device().picker.nextAssets = [photo(1)];
    await tap(app, '#photo-source-library');
    for (let step = 0; step < 12 && !hasTestId(app, 'photo-crop-stage'); step += 1) await app.advance(250);
    const upload = jest.spyOn(app.runtime.api.studentWork, 'uploadHomeworkPhotos');
    for (const size of [HALF, UPRIGHT, HALF]) {
      await resize(app, size);
      expect(hasTestId(app, 'photo-crop-stage')).toBe(true);
    }
    await wait(app, 3_000, 'nobody has pressed «Готово»');
    expect(upload).not.toHaveBeenCalled();
    await keepPickedPhotosWhole(app);
    await wait(app, 3_000, 'the photo has arrived');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');

    // An open photo with its question, too.
    await app.rntl.fireEvent.press(named(app, /^Открыть фото 1 из 1/)[0] as never);
    await app.advance(500);
    await resize(app, UPRIGHT);
    expect(hasTestId(app, 'homework-photo-viewer')).toBe(true);
  });
});

describe('a lesson on half of the screen (Даша, Артём, Полина)', () => {
  it('has the same number and the same window with its shot', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/lesson', arrange: onTablet });
    const open = async () => all(root(app), (node) => /^lesson-submit-\d+$/.test(String(node.props.testID)) && !isHidden(node))[0];
    const button = await open();
    expect(button).toBeDefined();
    const id = String(button!.props.testID);
    await tap(app, `#${id}`);
    device().picker.nextAssets = [photo(1)];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await wait(app, 1_500, 'the window has opened');
    expect(hasTestId(app, 'lesson-preview-send')).toBe(true);
    for (const size of [HALF, UPRIGHT]) {
      await resize(app, size);
      expect(hasTestId(app, 'lesson-preview-send')).toBe(true);
      expect(named(app, /^Удалить фото 1 из 1/)).toHaveLength(1);
      expect(hasTestId(app, id)).toBe(true);
    }
  });
});

describe('while the next photo is checked (Даша, Кирилл)', () => {
  it('the old word is of the earlier check, and the deadline gives way to «Проверяется…»', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first' });
    await showHomeworkNumber(app, '113');
    expect(textIn(app, 'check-result-113')).toMatch(/^Автопроверка: перерешай/);
    await tap(app, '#homework-hand-in');
    device().picker.nextAssets = [photo(1)];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await wait(app, 3_000, 'the photo has arrived');
    await tap(app, '#homework-check-start');
    await app.advance(1_500);
    expect(textIn(app, 'check-result-113')).toMatch(/^Прошлая проверка: перерешай/);
    expect(textIn(app, 'homework-overview')).toContain('Проверяется…');
    expect(textIn(app, 'homework-overview')).not.toMatch(/до |просрочено/);
  });

  it('ten photos that have just been handed in are not to be handed in once more (Полина)', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/homeworks/hw_polina_limit' });
    expect(textIn(app, 'homework-photos-limit')).toMatch(/^За один раз — до 10 фото/);
    await tap(app, '#homework-check-start');
    await app.advance(1_500);
    expect(textIn(app, 'homework-photos-sent-at')).toMatch(/^Сдано в /);
    expect(hasTestId(app, 'homework-photos-limit')).toBe(false);
    expect(hasTestId(app, 'homework-photos-grid-add')).toBe(false);
  });

  it('a check that has found nothing says so in words of this page (Илья)', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first', arrange: ({ mock }) => mock.controls.set('nextCheckOutcome', { kind: 'doneEmpty' }) });
    await tap(app, '#homework-hand-in');
    device().picker.nextAssets = [photo(1)];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await wait(app, 3_000, 'the photo has arrived');
    await tap(app, '#homework-check-start');
    await wait(app, 60_000, 'the check has ended');
    expect(textIn(app, 'homework-check-result')).toBe('На фото не нашли ни одного номера из ДЗ. Сдай другое фото');
  });
});
