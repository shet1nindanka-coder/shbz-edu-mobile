// What the pupils of the fifth walk of the test people stumbled over with a connection that came and went, driven through the UI against
// the in-process mock server: photos nobody could tell had gone, a big button that asked for a new photo or handed in half of them, a
// solution of a lesson thrown away by its own button, a question about a removal that span for ever.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, root, tap, visibleText, visit, wait } from './support/drive';
import { device } from './support/fakes';
import { currentApp, launch, type AppHandle } from './support/launch';
import { keepPickedPhotosWhole, openQuestion, showHomeworkNumber, submittableLessonNumbers } from './support/student';
import { isHidden, pressables, textOf, type HostNode } from './support/tree';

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

const DASHA = 'dasha@example.com';
const FIRST = '/student/homeworks/hw_dasha_first';
const photo = (index: number) => ({ uri: `file:///data/user/0/cache/ImagePicker/solution-${index}.jpg`, name: `solution-${index}.jpg`, mimeType: 'image/jpeg' as const, size: 240_000 });

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const named = (app: AppHandle, name: RegExp) => pressables(root(app)).filter((node) => name.test(String(node.props.accessibilityLabel ?? '')) && !isHidden(node));
const isBusy = (app: AppHandle, testID: string) => (byTestId(app, testID)?.props.accessibilityState as { busy?: boolean } | undefined)?.busy === true;
const press = async (app: AppHandle, node: HostNode | null | undefined, ms = 700) => {
  expect(node).toBeTruthy();
  await app.rntl.fireEvent.press(node as never);
  await app.advance(ms);
};
const go = async (app: AppHandle, url: string) => {
  await app.rntl.act(async () => app.router.navigate(url as never));
  await app.settle();
};
const net = async (app: AppHandle, on: boolean) => {
  const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
  await app.rntl.act(async () => setSimulatedOffline(!on));
  await app.settle();
};
/** Photos from the gallery through the sheet that is open, kept whole. */
const pick = async (app: AppHandle, ...indexes: number[]) => {
  device().picker.nextAssets = indexes.map(photo);
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photos have been taken');
};
const server = async (app: AppHandle, id = 'hw_dasha_first') => {
  const pending = app.mock.studentWork.getHomework(id);
  await app.advance(1_500);
  return (await pending).assignment;
};

afterEach(async () => {
  const app = currentApp();
  if (app) await net(app, true);
});

describe('photos of a homework without a connection (Илья, Артём, Вера, Саша)', () => {
  it('stay on the page, are sent by a press alone, and the big button hands in all of them or nothing', async () => {
    const app = await visit({ as: DASHA, url: FIRST });
    await tap(app, '#homework-hand-in');
    await pick(app, 1);
    expect(hasTestId(app, 'homework-photos-waiting')).toBe(false);
    await net(app, false);
    await tap(app, '#homework-photos-grid-add');
    await pick(app, 2, 3);
    // A quiet line, nothing to press, nothing red; the button knows of them.
    expect(textIn(app, 'homework-photos-waiting')).toBe('2 фото не загружены');
    expect(hasTestId(app, 'homework-photos-unsent')).toBe(false);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 3 фото');
    expect(named(app, /^Открыть фото 2 из 3, .*, не загружено$/)).toHaveLength(1);
    await press(app, named(app, /^Открыть фото 2 из 3/)[0]);
    expect(textIn(app, 'homework-photo-viewer')).toContain('2 из 3');
    await press(app, byTestId(app, 'homework-photo-viewer-close'));

    await press(app, byTestId(app, 'homework-check-start'), 2_000);
    expect(textIn(app, 'homework-check-start-error')).toBe('ДЗ не сдано, фото на месте');
    expect(hasTestId(app, 'homework-hand-in')).toBe(false);

    await net(app, true);
    await app.advance(5_000);
    // Back again it is still true, and nothing has gone by itself.
    expect(hasTestId(app, 'homework-photos-upload')).toBe(true);
    expect(hasTestId(app, 'homework-check-start-error')).toBe(true);
    expect((await server(app)).photos).toHaveLength(1);

    await press(app, byTestId(app, 'homework-check-start'), 100);
    // Not «Проверяется…» until it is with them, and nothing is taken off meanwhile.
    expect(textIn(app, 'homework-check-start')).toMatch(/^(Загружаем… \d+%|Отправляем…)$/);
    expect(isBusy(app, 'homework-check-start')).toBe(true);
    expect(named(app, /^Удалить фото/)).toHaveLength(0);
    await app.advance(4_000);
    expect(textIn(app, 'homework-check-start')).toBe('Проверяется…');
    expect(hasTestId(app, 'homework-check-start-error')).toBe(false);
    const { latestCheck, photos } = await server(app);
    expect(latestCheck).not.toBeNull();
    expect(photos.filter((entry) => Date.parse(entry.createdAt) <= Date.parse(latestCheck!.createdAt))).toHaveLength(3);
  });

  it('«Загрузить» sends them; a page that was left and opened again has them too', async () => {
    const app = await visit({ as: DASHA, url: FIRST });
    await net(app, false);
    await tap(app, '#homework-hand-in');
    await pick(app, 1);
    await go(app, '/student/homeworks');
    expect(textIn(app, 'homework-card-hw_dasha_first')).toContain('фото не сдано');
    await tap(app, '#homework-card-hw_dasha_first');
    expect(textIn(app, 'homework-photos-waiting')).toBe('1 фото не загружено');
    await net(app, true);
    await press(app, byTestId(app, 'homework-photos-upload'), 3_000);
    expect(hasTestId(app, 'homework-photos-waiting')).toBe(false);
    expect((await server(app)).photos).toHaveLength(1);
  });

  it('with a photo the server will not take nothing is handed in: which one is said first, and the next press is his own', async () => {
    const app = await visit({ as: DASHA, url: FIRST });
    await tap(app, '#homework-hand-in');
    await pick(app, 1);
    await net(app, false);
    await tap(app, '#homework-photos-grid-add');
    await pick(app, 2);
    await net(app, true);
    const { studentWork } = app.runtime.api;
    jest.spyOn(studentWork, 'uploadHomeworkPhotos').mockImplementationOnce(async () => ({ photos: [], photosCount: 1, rejected: ['Не удалось открыть: solution-2.jpg.'] }));
    const start = jest.spyOn(studentWork, 'startHomeworkCheck');
    await press(app, byTestId(app, 'homework-check-start'), 4_000);
    expect(start).not.toHaveBeenCalled();
    expect(textIn(app, 'homework-check-start-error')).toBe('ДЗ не сдано: подошли не все фото');
    expect(textIn(app, 'homework-photos-rejected')).toContain('solution-2.jpg');
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');
    await press(app, byTestId(app, 'homework-check-start'), 4_000);
    expect(start).toHaveBeenCalledTimes(1);
    expect(textIn(app, 'homework-check-start')).toBe('Проверяется…');
  });

  it('a wait the server has named is counted down once, in every homework, and says why the button is off', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/homeworks' });
    const { ApiError } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    const upload = jest
      .spyOn(app.runtime.api.studentWork, 'uploadHomeworkPhotos')
      .mockImplementation(async () => Promise.reject(new ApiError({ code: 'rateLimited', status: 429, message: 'Слишком много загрузок.', retryAfterSeconds: 60 })));
    // Not `go`: a countdown never settles.
    const open = async (id: string) => {
      for (const url of ['/student/homeworks', `/student/homeworks/${id}`]) {
        await app.rntl.act(async () => app.router.navigate(url as never));
        await app.advance(1_500);
      }
    };
    const secondsLeft = () => Number(/(\d+) секунд/.exec(plain(visibleText(app)))?.[1] ?? 0);
    await open('hw_ilya_open');
    await tap(app, hasTestId(app, 'homework-hand-in') ? '#homework-hand-in' : '#homework-photos-grid-add');
    device().picker.nextAssets = [photo(1)];
    await press(app, byTestId(app, 'photo-source-library'), 1_500);
    await keepPickedPhotosWhole(app);
    await app.advance(3_000);
    expect(textIn(app, 'homework-photos-unsent')).toContain('Слишком много загрузок.');
    await app.advance(20_000);
    await open('hw_ilya_open');
    expect(secondsLeft()).toBeGreaterThan(0);
    expect(secondsLeft()).toBeLessThan(45);
    // Over: the refusal is there, the lock is not.
    await app.advance(60_000);
    await open('hw_ilya_open');
    expect(secondsLeft()).toBe(0);
    upload.mockRestore();
    await press(app, byTestId(app, 'homework-photos-retry'), 4_000);
    expect(hasTestId(app, 'homework-photos-unsent')).toBe(false);
  });

  it('a hand-in that has failed behind his back is told when he is back; handed in after all, it is not', async () => {
    const app = await visit({ as: DASHA, url: FIRST });
    await tap(app, '#homework-hand-in');
    await pick(app, 1);
    app.mock.controls.set('forceNextError', { method: 'studentWork.startHomeworkCheck', error: 'network', times: 1 });
    await press(app, byTestId(app, 'homework-check-start'), 0);
    await go(app, '/student');
    await app.advance(5_000);
    await go(app, FIRST);
    expect(textIn(app, 'homework-check-start-error')).toBe('ДЗ не сдано, фото на месте');
    // Only the answer was lost: a check newer than the press is there.
    const pending = app.mock.studentWork.startHomeworkCheck('hw_dasha_first');
    await app.advance(1_500);
    await pending;
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['studentWork', 'getHomework'] }));
    await app.advance(1_500);
    expect(hasTestId(app, 'homework-check-start-error')).toBe(false);
    expect(textIn(app, 'homework-check-start')).toBe('Проверяется…');
  });
});

describe('what has been handed in and what has not (Вера, Даша, Илья)', () => {
  it('stands under two captions while a check runs, and a handed-in photo says why it has no bin', async () => {
    const app = await visit({ as: DASHA, url: FIRST });
    await tap(app, '#homework-hand-in');
    await pick(app, 1);
    await press(app, byTestId(app, 'homework-check-start'), 1_500);
    expect(textIn(app, 'homework-photos-sent-at')).toMatch(/^Сдано в \d\d:\d\d$/);
    expect(hasTestId(app, 'homework-photos-not-sent')).toBe(false);
    expect(textIn(app, 'homework-check-leave')).toBe('Можно уйти: результат придёт в уведомления');

    await tap(app, '#homework-photos-grid-add');
    await pick(app, 2);
    if (textIn(app, 'homework-check-start') === 'Проверяется…') {
      expect(textIn(app, 'homework-photos-not-sent')).toBe('Ещё не сдано');
      expect(textIn(app, 'homework-check-leave')).toBe('Остальные фото сдашь, когда закончится проверка');
      // The ✕ is of the new one alone.
      expect(named(app, /^Удалить фото/)).toHaveLength(1);
      // What waits for him comes first; what is handed in stands together under it, the fold of the earlier batches too.
      const order = plain(visibleText(app));
      expect(order.indexOf('Ещё не сдано')).toBeLessThan(order.indexOf('Сдано в '));
      const [taken] = pressables(byTestId(app, 'homework-photos-sent') as HostNode);
      await press(app, taken);
      expect(textIn(app, 'homework-running-viewer')).toMatch(/Сдано \d+ [а-я]+, \d\d:\d\d/);
      expect(textIn(app, 'homework-running-viewer')).toContain('Сданное не убрать. Если фото не то, сдай нужное следом');
      expect(hasTestId(app, 'homework-running-viewer-remove')).toBe(false);
    }
  });
});

describe('the crop window (Вера)', () => {
  it('says what the photo is for: a homework by its name, a lesson by the number', async () => {
    const app = await visit({ as: DASHA, url: FIRST });
    await tap(app, '#homework-hand-in');
    device().picker.nextAssets = [photo(1), photo(2)];
    await tap(app, '#photo-source-library');
    await app.advance(2_500);
    const title = textIn(app, 'photo-crop-title');
    expect(title).toMatch(/^Фото: ДЗ 1 · /);
    expect(textIn(app, 'photo-crop-counter')).toBe('1 из 2');
    expect(plain(String(byTestId(app, 'photo-crop-title')?.props.accessibilityLabel))).toBe(`${title}. Фото 1 из 2`);

    const lesson = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    const [number] = await submittableLessonNumbers(lesson);
    await tap(lesson, `#lesson-tile-${number}`);
    await tap(lesson, `#lesson-submit-${number}`);
    device().picker.nextAssets = [photo(1)];
    await tap(lesson, '#photo-source-library');
    await lesson.advance(2_500);
    expect(textIn(lesson, 'photo-crop-title')).toBe(`Фото к № ${number}`);
    expect(hasTestId(lesson, 'photo-crop-counter')).toBe(false);
  });
});

describe('a solution of a lesson that has not arrived (Полина, Софья, Вера)', () => {
  it('opens on its number after a restart, whatever number comes first', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/deadlines' });
    const lesson = app.mock.studentWork.getLiveLesson();
    await app.advance(1_500);
    const { lessonId, items } = (await lesson).active!;
    const first = items.find((item) => item.canSubmit)!;
    const later = items.filter((item) => item.canSubmit).at(-1)!;
    const { unsentPhotos } = require('@/providers') as typeof import('@/providers'); // eslint-disable-line @typescript-eslint/no-require-imports
    await app.rntl.act(async () => {
      const keys = unsentPhotos.add({ kind: 'lesson', id: later.id, lessonId }, [photo(1)]);
      unsentPhotos.markTried(keys, later.submission?.id ?? null);
    });
    await go(app, '/student/lesson');
    expect(textIn(app, `lesson-submit-${later.number}`)).toBe('Отправить ещё раз · 1 фото');
    // His own press is his own.
    await tap(app, `#lesson-tile-${first.number}`);
    expect(hasTestId(app, `lesson-submit-${first.number}`)).toBe(true);
    expect(hasTestId(app, `lesson-submit-${later.number}`)).toBe(false);
  });

  it('waits for its button, also behind another number and another tab; the camera of another number is free meanwhile', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    const [number, other] = await submittableLessonNumbers(app);
    const hand = async (label: string) => {
      await tap(app, `#lesson-tile-${label}`);
      await tap(app, `#lesson-submit-${label}`);
      device().picker.nextAssets = [photo(1)];
      await tap(app, '#photo-source-library');
      await keepPickedPhotosWhole(app);
      await app.settle();
    };
    await hand(number);
    await net(app, false);
    await press(app, byTestId(app, 'lesson-preview-send'), 2_000);
    expect(textIn(app, `lesson-submit-error-${number}`)).toBe('Решение не отправленоОткрыть фото');
    expect(textIn(app, `lesson-submit-${number}`)).toBe('Отправить ещё раз · 1 фото');
    await tap(app, `#lesson-tile-${other}`);
    expect(textIn(app, 'lesson-summary-progress')).toContain('не отправлено: 1');
    // Which one: its tile says so.
    const labels = [number, other].map((label) => plain(String(byTestId(app, `lesson-tile-${label}`)?.props.accessibilityLabel)));
    expect(labels.map((label) => label.endsWith('не отправлено'))).toEqual([true, false]);
    await tap(app, '#dock-theory');
    await tap(app, '#dock-lesson');
    await tap(app, `#lesson-tile-${number}`);
    expect(textIn(app, `lesson-submit-${number}`)).toBe('Отправить ещё раз · 1 фото');
    // To look at, not to lose: the window with the same shot.
    await tap(app, `#lesson-photos-${number}`);
    expect(pressables(byTestId(app, 'lesson-preview-grid') as HostNode).length).toBeGreaterThan(0);
    await press(app, named(app, /^Закрыть$/).at(-1));

    await net(app, true);
    await app.advance(5_000);
    const count = () => app.mock.backend.store.submissions.count();
    const before = count();
    app.mock.controls.set('latency', { minMs: 8_000, maxMs: 8_000 });
    await press(app, byTestId(app, `lesson-submit-${number}`), 100);
    // On its way: another number has its camera, and only its «Сдать на проверку» waits. Pressed by hand: nothing is settled meanwhile.
    await press(app, byTestId(app, `lesson-tile-${other}`), 100);
    await press(app, byTestId(app, `lesson-submit-${other}`), 100);
    device().picker.nextAssets = [photo(2)];
    await press(app, byTestId(app, 'photo-source-library'), 2_000);
    // «Готово» waits until the photo has its place, and nothing reports a layout but `settle`.
    await app.rntl.fireEvent(byTestId(app, 'photo-crop-stage') as never, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 480 } } });
    await app.advance(100);
    await press(app, byTestId(app, 'photo-crop-done'), 3_000);
    expect(textIn(app, 'lesson-preview-send')).toBe(`Отправляем № ${number}…`);
    expect(isBusy(app, 'lesson-preview-send')).toBe(true);
    await app.advance(20_000);
    expect(count()).toBe(before + 1);
    expect(textIn(app, 'lesson-preview-send')).toBe('Сдать на проверку · 1 фото');
    expect(textIn(app, 'lesson-summary-progress')).not.toContain('не отправлено');
    app.mock.controls.set('latency', { minMs: 0, maxMs: 0 });
  });
});

describe('a question that has not gone yet (Полина, Саша)', () => {
  it('opens its homework at its number after a restart, and the usual first one once it has gone', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/homeworks/hw_ilya_open' });
    /** Another start of the app: the number he had stopped at was in its memory alone (`useOpenHomework`, round 7). */
    const again = async () => {
      await go(app, '/student');
      await app.rntl.act(async () => app.queryClient.removeQueries({ queryKey: ['openHomework'] }));
      await go(app, '/student/homeworks/hw_ilya_open');
    };
    await showHomeworkNumber(app, '305');
    await net(app, false);
    await openQuestion(app, '305');
    await fill(app, '#number-note-305', 'откуда здесь минус');
    await app.advance(1_000);
    expect(visibleText(app)).toContain('Сохраним при подключении');
    await again();
    expect(hasTestId(app, 'number-card-305')).toBe(true);
    expect(visibleText(app)).toContain('Сохраним при подключении');
    await net(app, true);
    await app.advance(3_000);
    await again();
    expect(hasTestId(app, 'number-card-305')).toBe(false);
  });
});

describe('«Удалить из звонка»', () => {
  const leader = async () => {
    const app = await launch({ as: 'teacher@example.com', url: '/call/les_live', device: (state) => void (state.picker.cameraPermission = true) });
    await app.advance(2_500);
    await press(app, byTestId(app, 'call-join'), 6_000);
    await press(app, named(app, /^Действия: /)[0], 1_000);
    await press(app, pressables(root(app)).find((node) => textOf(node) === 'Удалить из звонка' && !isHidden(node)), 1_000);
    expect(hasTestId(app, 'call-remove-dialog')).toBe(true);
    return app;
  };
  const confirm = (app: AppHandle) => pressables(byTestId(app, 'call-remove-dialog') as HostNode).find((node) => textOf(node) === 'Удалить');

  it('is over when the server has answered, though the page of the call cannot be read again', async () => {
    const app = await leader();
    const { getCall } = app.mock.lessonCalls;
    app.mock.lessonCalls.getCall = () => new Promise(() => undefined);
    await press(app, confirm(app), 3_000);
    expect(hasTestId(app, 'call-remove-dialog')).toBe(false);
    app.mock.lessonCalls.getCall = getCall;
  });

  it('stays with the reason when it has not worked', async () => {
    const app = await leader();
    app.mock.controls.set('forceNextError', { method: 'lessonCalls.moderateCall', error: 'network', times: 1 });
    await press(app, confirm(app), 2_000);
    expect(textIn(app, 'call-remove-failed')).toBe('Не получилось. Можно повторить.');
    await press(app, confirm(app), 3_000);
    expect(hasTestId(app, 'call-remove-dialog')).toBe(false);
  });
});

