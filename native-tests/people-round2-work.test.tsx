// What the pupils of the second walk of the test people stumbled over in a homework and on a lesson, driven through the UI against
// the in-process mock server: the result of a check that was gone for one who came back, a homework that is done and still called
// to be handed in, a photo that vanished or could not be taken off where it was looked at, a turn that was lost.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, tap, visit, wait } from './support/drive';
import { device } from './support/fakes';
import type { AppHandle, PersonaLogin } from './support/launch';
import { keepPickedPhotosWhole, showHomeworkNumber } from './support/student';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

/** What the crop window has asked of the device: the turns, in degrees. */
const mockTurns: number[] = [];
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: {
    manipulate: (uri: string) => ({
      crop: () => undefined,
      rotate: (degrees: number) => mockTurns.push(degrees),
      resize: () => undefined,
      release: () => undefined,
      renderAsync: async () => ({ saveAsync: async () => ({ uri, width: 1200, height: 1600 }), release: () => undefined }),
    }),
  },
}));
jest.mock('../src/services/photos/file-size', () => ({ getLocalFileSize: async () => 240_000 }));

beforeEach(() => {
  mockTurns.length = 0;
});

const DASHA = 'dasha@example.com';
const ILYA = 'ilya@example.com';
const photo = (index: number) => ({ uri: `file:///data/user/0/cache/ImagePicker/solution-${index}.jpg`, name: `solution-${index}.jpg`, mimeType: 'image/jpeg' as const, size: 240_000 });

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
/** The line of a check, its parts joined as in the bell: on the page each has a line of its own. */
const resultIn = (app: AppHandle) =>
  all(byTestId(app, 'homework-check-result') as HostNode, (node) => node.type === 'Text' && typeof node.children[0] === 'string')
    .map((node) => plain(textOf(node)))
    .join(' · ');
const named = (app: AppHandle, name: RegExp) => pressables(root(app)).filter((node) => name.test(String(node.props.accessibilityLabel ?? '')) && !isHidden(node));
const press = async (app: AppHandle, node: HostNode | undefined) => {
  expect(node).toBeDefined();
  await app.rntl.fireEvent.press(node as never);
  await wait(app, 700, 'the press is answered');
};
const go = async (app: AppHandle, url: string) => {
  await app.rntl.act(async () => app.router.navigate(url as never));
  await app.settle();
};

/** Photos from the gallery through the sheet that is open, kept whole and uploaded. */
async function pick(app: AppHandle, ...indexes: number[]): Promise<void> {
  device().picker.nextAssets = indexes.map(photo);
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photos have arrived');
}

const oneOf = (verdict: 'CORRECT' | 'INCORRECT') => ({
  arrange: ({ mock }: Pick<AppHandle, 'mock'>) => mock.controls.set('nextCheckOutcome', { kind: 'verdicts', verdicts: [verdict] }),
});

describe('the result of a check (Кирилл, Вера, Саша, Мария)', () => {
  it('stands at every visit until it is closed, and the bell brings it back', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks' });
    await tap(app, '#homework-card-hw_dasha_first');
    // The check ended before this phone was switched on.
    // … yesterday: it says so (round 9).
    expect(resultIn(app)).toMatch(/^Проверено \d{1,2} [а-я]+ · Перерешать: 113 · Ещё сдать: 112$/);
    await showHomeworkNumber(app, '112');
    expect(textIn(app, 'number-left-112')).toBe('Ещё не сдан');

    await tap(app, '#detail-app-bar-back');
    await tap(app, '#homework-card-hw_dasha_first');
    expect(hasTestId(app, 'homework-check-result')).toBe(true);
    await press(app, named(app, /^Закрыть$/)[0]);
    expect(hasTestId(app, 'homework-check-result')).toBe(false);
    await tap(app, '#detail-app-bar-back');
    await tap(app, '#homework-card-hw_dasha_first');
    expect(hasTestId(app, 'homework-check-result')).toBe(false);

    await go(app, '/student/homeworks/hw_dasha_first?checked=1');
    expect(hasTestId(app, 'homework-check-result')).toBe(true);
    // The number to be solved again is open, and the link has been followed.
    expect(hasTestId(app, 'number-card-113')).toBe(true);
    expect(app.path()).not.toContain('checked=1');
  });

  it('is told at the end, and never «Проверяется…» of the visit before', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first', ...oneOf('CORRECT') });
    await tap(app, '#homework-hand-in');
    await pick(app, 1);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');
    await tap(app, '#homework-check-start');
    // The list says it at once.
    const list = app.queryClient.getQueryData<{ assignments: { id: string; latestCheckStatus: string }[] }>(['studentWork', 'listHomeworks']);
    if (list) expect(list.assignments.find((entry) => entry.id === 'hw_dasha_first')?.latestCheckStatus).toMatch(/PENDING|CHECKING/);
    await wait(app, 60_000, 'the check has ended');
    const result = resultIn(app);
    // 113 came back from the check before: it is to be solved again, not handed in for the first time (round 10).
    expect(result).toMatch(/^(Верно|Засчитано не с первого раза): \d+ · Перерешать: 113$/);
    // Whoever is named has said the same on his card.
    const counted = /Засчитано не с первого раза: (\d+)/.exec(result)?.[1];
    if (counted) {
      await showHomeworkNumber(app, counted);
      expect(textIn(app, `check-result-${counted}`)).toContain('верно, но не с первого раза');
      expect(hasTestId(app, `number-status-${counted}`)).toBe(false);
    }
  });

  // Даша and Саша once more: the row of the bell became another text after the next hand-in, «перерешай» of yesterday stood under
  // the new photo, and in a homework that was done the line went by itself.
  it('is told by the bell in the same words, today and after the next one', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first', ...oneOf('CORRECT') });
    const rowsOf = async () => {
      await app.open('/student');
      await tap(app, '#app-bar-bell');
      const rows = pressables(root(app)).filter((node) => /^notification-/.test(String(node.props.testID)) && !isHidden(node));
      const said = rows.map((node) => plain(String(node.props.accessibilityLabel))).filter((label) => /Верно|Засчитано|Проверено/.test(label));
      await press(app, named(app, /^Закрыть$/)[0]);
      return said;
    };
    const handIn = async (index: number) => {
      await go(app, '/student/homeworks/hw_dasha_first');
      await tap(app, '#homework-hand-in');
      await pick(app, index);
      await tap(app, '#homework-check-start');
      await wait(app, 60_000, 'the check has ended');
      return resultIn(app);
    };
    const first = await handIn(1);
    expect(first).toMatch(/ · Перерешать: 113$/);
    await showHomeworkNumber(app, '113');
    // «Перерешать» on top, and what was wrong: «ещё не сдан» over it would be one word too many (round 8).
    expect(hasTestId(app, 'number-left-113')).toBe(false);
    expect(textIn(app, 'check-result-113')).toMatch(/^Прошлая проверка: перерешай/);
    const before = await rowsOf();
    expect(before[0]).toContain(first);

    const second = await handIn(2);
    expect(second).toBe('Засчитано не с первого раза: 113 · ДЗ выполнено');
    // It is said over the numbers: the figure under the bar does not repeat it in other words.
    expect(textIn(app, 'homework-numbers')).not.toContain('с ошибками');
    const after = await rowsOf();
    expect(after[0]).toContain(second);
    expect(after[1]).toBe(before[0]);

    // The homework is done, and «Все номера засчитаны» is its result: at the next visit the line is gone (Вера, round 8).
    await app.open('/student');
    await go(app, '/student/homeworks/hw_dasha_first');
    expect(hasTestId(app, 'homework-check-result')).toBe(false);
  });
});

describe('a homework that is done (Илья, Мария, Софья)', () => {
  it('calls to nothing: the photo in it may be handed in by a quiet button', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/student/homeworks' });
    await tap(app, 'radio:Выполненные');
    expect(String(byTestId(app, 'homework-card-hw_maria_legacy')?.props.accessibilityLabel)).not.toContain('фото не сдано');
    await tap(app, '#homework-card-hw_maria_legacy');
    // «Сдавать ничего не нужно» over a button that hands them in argued with it (Полина, round 6).
    expect(textIn(app, 'homework-overview-left')).toBe('Все номера решены');
    expect(hasTestId(app, 'homework-overview-caption')).toBe(false);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 2 фото');
    expect(textIn(app, 'homework-check-optional')).toBe('По желанию: отметки хуже не станут');
    // Nothing is pinned under the page.
    expect(hasTestId(app, 'homework-hand-in')).toBe(false);
    await tap(app, '#homework-check-start');
    await app.advance(1_500);
    expect(textIn(app, 'homework-check-leave')).toBe('Можно уйти: результат придёт в уведомления');
    // Its result waits for the cross, as in any other homework.
    await wait(app, 60_000, 'the check has ended');
    expect(hasTestId(app, 'homework-check-result')).toBe(true);
    await go(app, '/student');
    await go(app, '/student/homeworks/hw_maria_legacy');
    // «Все номера …» is the result of a homework that is done: the last of its checks does not stand over it at the next visit (round 8).
    expect(hasTestId(app, 'homework-check-result')).toBe(false);
    expect(hasTestId(app, 'homework-overview')).toBe(true);
  });
});

describe('photos of a homework (Илья, Полина, Кирилл, Мария)', () => {
  it('one is taken off where it is looked at; the question calls it by its place', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first' });
    await tap(app, '#homework-hand-in');
    await pick(app, 1, 2, 3);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 3 фото');
    await press(app, named(app, /^Открыть фото 3 из 3/)[0]);
    await press(app, named(app, /^Удалить фото 3 из 3$/)[0]);
    expect(textIn(app, 'homework-photo-delete')).toContain('Убрать фото 3 из 3?');
    expect(textIn(app, 'homework-photo-delete')).not.toMatch(/\.jpe?g/);
    await press(app, pressables(root(app)).find((node) => textOf(node) === 'Убрать' && !isHidden(node)));
    await wait(app, 2_000, 'the photo is gone');
    // The viewer goes on with the ones that are left; a refusal closes it, for it is said on the page.
    expect(named(app, /^Удалить фото 2 из 2$/)).toHaveLength(1);
    app.mock.controls.set('forceNextError', { method: 'studentWork.deleteHomeworkPhoto', error: 'serviceUnavailable', times: 1 });
    await press(app, named(app, /^Удалить фото 2 из 2$/)[0]);
    await press(app, pressables(root(app)).find((node) => textOf(node) === 'Убрать' && !isHidden(node)));
    await wait(app, 2_000, 'the refusal');
    expect(hasTestId(app, 'homework-photos-error')).toBe(true);
    expect(hasTestId(app, 'homework-photo-viewer')).toBe(false);
    // … and does not stand in the way of the next look.
    await press(app, named(app, /^Открыть фото 1 из 2/)[0]);
    expect(hasTestId(app, 'homework-photo-viewer')).toBe(true);
    await press(app, byTestId(app, 'homework-photo-viewer-close') ?? undefined);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 2 фото');
  });

  it('the same shot once more is told of, and a new one is not', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first' });
    // The server knows a file by its bytes; the same file is passed over.
    const upload = app.runtime.api.studentWork.uploadHomeworkPhotos;
    jest.spyOn(app.runtime.api.studentWork, 'uploadHomeworkPhotos').mockImplementation(async (id, files, options) => {
      const answer = await upload.call(app.runtime.api.studentWork, id, files, options);
      return files[0]?.uri.includes('solution-2') ? { ...answer, photos: [], photosCount: answer.photosCount - 1 } : answer;
    });
    await tap(app, '#homework-hand-in');
    await pick(app, 1);
    expect(hasTestId(app, 'homework-photos-rejected')).toBe(false);
    await tap(app, '#homework-photos-grid-add');
    await pick(app, 2);
    expect(textIn(app, 'homework-photos-rejected')).toBe('Такое фото уже есть в этом ДЗ');
  });

  it('the batch a running check has taken is not in the fold of the earlier ones yet', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first' });
    const before = /\((\d+)\)/.exec(textIn(app, 'homework-sent-fold'))?.[1];
    await tap(app, '#homework-hand-in');
    await pick(app, 1);
    await tap(app, '#homework-check-start');
    await app.advance(1_500);
    expect(textIn(app, 'homework-photos-sent-at')).toMatch(/^Сдано в /);
    // Everything over the fold is handed in as well now (Даша, round 5).
    expect(textIn(app, 'homework-sent-fold')).toBe(`Сдано раньше (${before})`);
    await wait(app, 60_000, 'the check has ended');
    // The fold keeps its name: while the homework is open, what goes next is newer (Софья, round 9).
    expect(textIn(app, 'homework-sent-fold')).toBe(`Сдано раньше (${Number(before) + 1})`);
  });

  it('a turned photo stays turned without the frame', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first' });
    await tap(app, '#homework-hand-in');
    device().picker.nextAssets = [photo(1)];
    await tap(app, '#photo-source-library');
    for (let step = 0; step < 12 && byTestId(app, 'photo-crop-rotate') === null; step += 1) await app.advance(250);
    await app.settle();
    expect(textIn(app, 'photo-crop-reset')).toBe('Сбросить');
    await tap(app, '#photo-crop-rotate');
    await tap(app, '#photo-crop-done');
    await wait(app, 3_000, 'the photo has arrived');
    expect(mockTurns).toEqual([90]);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');
  });
});

describe('the list of homeworks (Кирилл, Илья, Даша)', () => {
  it('«Этого ДЗ больше нет» goes with the next step, and comes with the next press on the old news', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_nobody', expectPath: '/student/homeworks' });
    expect(hasTestId(app, 'homeworks-gone')).toBe(true);
    await tap(app, '#homework-card-hw_ilya_today');
    await tap(app, '#detail-app-bar-back');
    expect(hasTestId(app, 'homeworks-gone')).toBe(false);
    expect(app.path()).not.toContain('gone=1');

    await go(app, '/student/homeworks/hw_ilya_nobody');
    await wait(app, 2_000, 'back in the list');
    expect(hasTestId(app, 'homeworks-gone')).toBe(true);
    await tap(app, 'radio:Выполненные');
    expect(hasTestId(app, 'homeworks-gone')).toBe(false);
  });

  // 102 · 1.8: it stood at the end of the list, and a red line over the list counted it and led down to it.
  it('the overdue homework is the first row, and nothing over the list counts it', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks' });
    expect(hasTestId(app, 'homeworks-overdue')).toBe(false);
    const rows = pressables(root(app)).filter((node) => /^homework-card-/.test(String(node.props.testID)) && !isHidden(node));
    expect(rows.map((node) => textOf(node).includes('просрочено'))).toEqual(rows.map((_, index) => index === 0));
    await tap(app, `#${String(rows[0]?.props.testID)}`);
    expect(app.path()).toMatch(/^\/student\/homeworks\/hw_ilya_/);
    expect(textIn(app, 'homework-numbers')).toContain('просрочено');
  });

  it('a change is named in the list and on the page the bell leads to, for as long as nothing is handed in', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks' });
    const row = all(root(app), (node) => /^homework-card-/.test(String(node.props.testID)) && textOf(node).includes('изменено'))[0];
    await tap(app, `#${String(row?.props.testID)}`);
    expect(textIn(app, 'homework-overview-caption')).toBe('Учитель изменил ДЗ: добавлены № 308, 310; убран № 211');
    // Red and yellow before anything was handed in: one line says where the marks are from.
    expect(textIn(app, 'homework-hint')).toBe('Отметки — с прошлых работ');
    await tap(app, '#detail-app-bar-back');
    expect(textIn(app, String(row?.props.testID))).not.toContain('изменено');
    await tap(app, `#${String(row?.props.testID)}`);
    expect(textIn(app, 'homework-overview-caption')).toContain('Учитель изменил ДЗ');
  });
});

describe('a tablet (Саша)', () => {
  const detail = (app: AppHandle) => plain(textOf(byTestId(app, 'homeworks-detail') as HostNode));
  const asTablet = () => {
    const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
    const window = { width: 820, height: 1180, scale: 2, fontScale: 1 };
    Dimensions.set({ window, screen: window });
  };

  it('comes back to the homework that was open last, whichever copy of the page it was opened on', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student/homeworks', arrange: asTablet });
    const rows = pressables(root(app)).filter((node) => /^homework-card-/.test(String(node.props.testID)));
    expect(rows).toHaveLength(2);
    const [first, second] = rows.map((node) => String(node.props.testID));
    expect(detail(app)).toContain('ДЗ 2');
    await tap(app, `#${second}`);
    expect(detail(app)).toMatch(/^ДЗ · /);
    await go(app, '/student');
    await go(app, '/student/homeworks');
    expect(detail(app)).toMatch(/^ДЗ · /);
    // A link counts for more, and what it opened is what the section shows next.
    await go(app, `/student/homeworks/${String(first).slice('homework-card-'.length)}`);
    expect(detail(app)).toContain('ДЗ 2');
    await go(app, '/student/homeworks');
    expect(detail(app)).toContain('ДЗ 2');
  });

  it('says «Проверяется…» in the list the moment the photos are handed in', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student/homeworks', arrange: asTablet });
    const row = String(pressables(root(app)).find((node) => /^homework-card-/.test(String(node.props.testID)))?.props.testID);
    await tap(app, '#homework-hand-in');
    await pick(app, 1);
    expect(textIn(app, row)).toContain('фото не сдано');
    // The list is not answered any more: what it says is what the hand-in itself has told it.
    jest.spyOn(app.runtime.api.studentWork, 'listHomeworks').mockImplementation(() => new Promise(() => undefined));
    await app.rntl.fireEvent.press(byTestId(app, 'homework-check-start') as never);
    await app.advance(1_500);
    expect(textIn(app, row)).toContain('Проверяется…');
  });
});

describe('a lesson (Полина, Артём, Софья)', () => {
  it('a photo nobody could read is told of once', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student/lesson' });
    const card = all(root(app), (node) => /^lesson-item-\d+$/.test(String(node.props.testID)) && !isHidden(node))[0];
    const number = String(card?.props.testID).slice('lesson-item-'.length);
    expect(textIn(app, `lesson-outcome-${number}`)).toBe('Решение не разобрали, проверит учитель');
    expect(plain(textOf(card as HostNode)).match(/проверит/g)).toHaveLength(1);
    expect(hasTestId(app, `lesson-comment-${number}`)).toBe(false);
  });

  it('a number his homework has solved says so over the button, and the shot is taken off in the viewer', async () => {
    const login: PersonaLogin = 'polina@example.com';
    const app = await visit({
      as: login,
      url: '/student/lesson',
      arrange: async ({ runtime }) => {
        const { studentWork } = runtime.api;
        const read = studentWork.listHomeworks.bind(studentWork);
        const lesson = studentWork.getLiveLesson.bind(studentWork);
        jest.spyOn(studentWork, 'listHomeworks').mockImplementation(async (options) => {
          const [list, live] = [await read(options), await lesson(options)];
          const numbers = (live.active?.items ?? []).filter((item) => item.number === '010205').map((item) => ({ homeworkNumberId: item.homeworkNumberId, number: item.number, status: 'GREEN' as const }));
          return { ...list, assignments: list.assignments.map((homework, index) => (index === 0 ? { ...homework, numbers } : homework)) };
        });
      },
    });
    await tap(app, '#lesson-tile-010205');
    expect(textIn(app, 'lesson-solved-in-homework-010205')).toBe('В ДЗ уже засчитан. На занятии отметка отдельная');
    await tap(app, '#lesson-tile-010207');
    expect(hasTestId(app, 'lesson-solved-in-homework-010207')).toBe(false);

    await tap(app, '#lesson-submit-010207');
    device().picker.nextAssets = [photo(1), photo(2)];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await press(app, named(app, /^Открыть фото 2 из 2/)[0]);
    const remove = async (question: string) => {
      await press(app, byTestId(app, 'lesson-preview-viewer-remove') ?? undefined);
      // The same question as in a homework (round 10).
      expect(textIn(app, 'lesson-preview-delete')).toContain(question);
      await press(app, pressables(root(app)).find((node) => textOf(node) === 'Убрать' && !isHidden(node)));
      await wait(app, 1_000, 'the shot has gone');
    };
    await remove('Убрать фото 2 из 2?');
    expect(named(app, /^Удалить фото 1 из 1$/)).toHaveLength(1);
    await remove('Убрать это фото?');
    expect(hasTestId(app, 'lesson-preview-viewer')).toBe(false);
    expect(hasTestId(app, 'lesson-preview-send')).toBe(true);
  });
});
