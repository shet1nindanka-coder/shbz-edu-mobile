// What the pupils of the eighth walk of the test people stumbled over in a homework and in «Занятие»: three newcomers of three wrote their
// answers into the field of the question, «на фото не нашли» of numbers nobody had handed in, a homework that called for what the teacher
// has to do, a request that went on waiting after the lesson. Driven through the UI against the in-process mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit, wait } from './support/drive';
import { device } from './support/fakes';
import type { AppHandle, LaunchOptions } from './support/launch';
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
// A phone, not a simulator: that one has no camera at all.
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

const SOFIA = 'sofia@example.com';
const MINUTE = 60_000;
const shot = (index: number) => ({ uri: `file:///data/user/0/cache/ImagePicker/solution-${index}.jpg`, name: `solution-${index}.jpg`, mimeType: 'image/jpeg' as const, size: 240_000 });
const photo = shot(1);

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const labelOf = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const go = async (app: AppHandle, url: string) => {
  await app.rntl.act(async () => app.router.navigate(url as never));
  await app.settle();
};
const now = async <T,>(app: AppHandle, pending: Promise<T>): Promise<T> => {
  await app.advance(1_500);
  return pending;
};
/** A photo of every number through the sheet that is open, and the hand-in; the check has ended after it. */
const handIn = async (app: AppHandle, photos = 1) => {
  await tap(app, '#homework-hand-in');
  device().picker.nextAssets = Array.from({ length: photos }, (_, index) => shot(index + 1));
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photo has arrived');
  await tap(app, '#homework-check-start');
  await wait(app, 60_000, 'the check has ended');
};

type Arrange = NonNullable<LaunchOptions['arrange']>;
/** Nobody has checked anything of his yet. */
const neverHandedIn: Arrange = ({ mock }) => void mock.backend.store.homeworkChecks.deleteWhere(() => true);
const verdicts =
  (...of: ('CORRECT' | 'INCORRECT' | 'UNCERTAIN')[]): Arrange =>
  ({ mock }) =>
    mock.controls.set('nextCheckOutcome', { kind: 'verdicts', verdicts: of });

describe('where the answer goes (Глеб, Алиса, Вера)', () => {
  it('is said under the statement, and the question is a row until it is pressed', async () => {
    const app = await visit({ as: SOFIA, url: '/student/homeworks/hw_sofia_1', hints: false, arrange: neverHandedIn });
    await showHomeworkNumber(app, '308');
    expect(textIn(app, 'number-notebook-308')).toBe('Реши в тетради и сфотографируй, можно по одному номеру');
    expect(hasTestId(app, 'number-note-308')).toBe(false);
    expect(labelOf(app, 'number-ask-308')).toBe('Спросить учителя, № 308');
    await tap(app, '#number-ask-308');
    expect(byTestId(app, 'number-note-308')?.props.autoFocus).toBe(true);
    // Of this number it stays open; the next one has its row.
    await showHomeworkNumber(app, '310');
    expect(hasTestId(app, 'number-ask-310')).toBe(true);
    await showHomeworkNumber(app, '308');
    expect(hasTestId(app, 'number-note-308')).toBe(true);
    expect(byTestId(app, 'number-note-308')?.props.autoFocus).toBe(false);
    // Emptied, it is not folded under the finger.
    await fill(app, '#number-note-308', 'откуда минус');
    await fill(app, '#number-note-308', '');
    expect(hasTestId(app, 'number-note-308')).toBe(true);
    // What the photo is of, not «Добавить фото».
    await tap(app, '#homework-hand-in');
    expect(plain(visibleText(app))).toContain('Фото решения');
    // With the photo on the page «сфотографируй» would say that it has not come (Глеб, Полина).
    device().picker.nextAssets = [photo];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await wait(app, 3_000, 'the photo has arrived');
    expect(textIn(app, 'homework-check-start')).toContain('1 фото');
    expect(hasTestId(app, 'number-notebook-308')).toBe(false);
  });

  it('is a hint once anything has been handed in', async () => {
    const quiet = await visit({ as: SOFIA, url: '/student/homeworks/hw_sofia_1', hints: false, arrange: verdicts('CORRECT') });
    await showHomeworkNumber(quiet, '308');
    await handIn(quiet);
    await showHomeworkNumber(quiet, '310');
    expect(hasTestId(quiet, 'number-notebook-310')).toBe(false);
  });

  it('a question that is there is seen at once', async () => {
    const app = await visit({
      as: SOFIA,
      url: '/student/homeworks/hw_sofia_1',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const number = store.numbers.all().find((row) => row.number === '308')!;
        const at = new Date(Date.now() - 60 * MINUTE).toISOString();
        store.statuses.deleteWhere((row) => row.studentId === 'usr_sofia' && row.homeworkNumberId === number.id);
        store.statuses.insert({ id: 'st_sofia_308', studentId: 'usr_sofia', homeworkNumberId: number.id, status: null, note: 'откуда минус', deadlineAt: null, createdAt: at, statusChangedAt: at, updatedAt: at });
      },
    });
    await showHomeworkNumber(app, '308');
    expect(byTestId(app, 'number-note-308')?.props.value).toBe('откуда минус');
  });
});

describe('the crop (Вера)', () => {
  it('«Без обрезки» waits for a frame that was moved: before that «Готово» does the same', async () => {
    const app = await visit({ as: SOFIA, url: '/student/homeworks/hw_sofia_1' });
    await tap(app, '#homework-hand-in');
    device().picker.nextAssets = [photo];
    await tap(app, '#photo-source-library');
    for (let step = 0; step < 12 && !hasTestId(app, 'photo-crop-done'); step += 1) await app.advance(250);
    await app.settle();
    const isOff = (id: string) => (byTestId(app, id)?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true;
    expect([isOff('photo-crop-skip'), isOff('photo-crop-done')]).toEqual([true, false]);
    await tap(app, '#photo-crop-rotate');
    expect(isOff('photo-crop-skip')).toBe(true);
    await tap(app, '#photo-crop-cancel');
  });
});

describe('what the check has not seen (Алиса, Вера)', () => {
  it('is not handed in yet, and the line that says so opens it', async () => {
    const app = await visit({ as: SOFIA, url: '/student/homeworks/hw_sofia_1', arrange: verdicts('CORRECT') });
    await showHomeworkNumber(app, '308');
    await handIn(app);
    expect(textIn(app, 'homework-check-result')).toMatch(/Верно: 308.*Ещё сдать: 310/);
    expect(hasTestId(app, 'number-card-308')).toBe(true);
    // Under a line that is not pressed, it is as high as a finger.
    const { top, bottom } = byTestId(app, 'homework-check-result-left')?.props.hitSlop as { top: number; bottom: number };
    expect(top + 18 + bottom).toBeGreaterThanOrEqual(44);
    await tap(app, '#homework-check-result-left');
    expect(textIn(app, 'number-left-310')).toBe('Ещё не сдан');
    // A new photo is on the page: what the last one had is not said over it.
    await tap(app, '#homework-hand-in');
    device().picker.nextAssets = [photo];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await wait(app, 3_000, 'the photo has arrived');
    expect(hasTestId(app, 'number-left-310')).toBe(false);
  });
});

describe('a homework that waits for the teacher alone (Вера)', () => {
  it('has no deadline and no call of its own, on the page and in the lists', async () => {
    const app = await visit({ as: SOFIA, url: '/student/homeworks/hw_sofia_1', arrange: verdicts('CORRECT', 'UNCERTAIN') });
    await showHomeworkNumber(app, '308');
    await handIn(app, 2);
    expect(textIn(app, 'homework-overview')).toMatch(/^Осталось 1 из 2сдано, ждёт проверки/);
    expect(textIn(app, 'homework-hand-in')).toBe('Сдать другое фото');
    // Which one it is, the row of tiles says too: grey like an untouched one it was looked for number by number.
    expect(labelOf(app, 'homework-overview-tile-310')).toBe('310, проверит учитель');
    // The day of it calls to him no more than its row does.
    await go(app, '/student/deadlines');
    const days = all(app.screen.container as unknown as HostNode, (node) => /ДЗ: 1, /.test(plain(String(node.props.accessibilityLabel ?? '')))).map((node) => plain(String(node.props.accessibilityLabel)));
    expect(days).toEqual([expect.stringMatching(/, Сдано, ждёт проверки$/)]);
    expect(hasTestId(app, 'calendar-mark-late')).toBe(false);
    expect(textIn(app, 'schedule-next-deadline-due')).toBe('сдано, ждёт проверки');
    await go(app, '/student');
    const row = textIn(app, 'home-upcoming-card-hw_sofia_1');
    // The word of the site since the sync of 27.12.2026 (100 §3): of numbers it is still «у учителя».
    expect(row).toContain('сдано, ждёт проверки');
    expect(row).not.toMatch(/до |завтра|сегодня|проверено/);
  });

  it('an overdue one says in «Расписание» too that it is still taken (Кирилл)', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/student/deadlines' });
    expect(textIn(app, 'schedule-next-deadline-due')).toMatch(/^можно сдать ?·? ?просрочено \d+ /);
  });

  it('done, it ends with «ДЗ выполнено», and the next visit begins with the result (Вера)', async () => {
    const app = await visit({ as: SOFIA, url: '/student/homeworks/hw_sofia_1', arrange: verdicts('CORRECT', 'CORRECT') });
    await showHomeworkNumber(app, '308');
    await handIn(app, 2);
    expect(textIn(app, 'homework-check-result')).toMatch(/^Верно: 308, 310 · ДЗ выполнено/);
    await go(app, '/student/homeworks');
    // Everything is done: the list opens on what is done.
    expect(plain(visibleText(app))).not.toContain('Все ДЗ выполнены');
    await go(app, '/student');
    await go(app, '/student/homeworks/hw_sofia_1');
    expect(hasTestId(app, 'homework-check-result')).toBe(false);
    expect(textIn(app, 'homework-overview')).toMatch(/^Все номера решены/);
  });
});

describe('«Занятие» (Мария, Софья, Тимур, Глеб)', () => {
  const requestTo =
    (startedAgoMs: number): Arrange =>
    ({ mock }) => {
      const { store } = mock.backend;
      const lesson = store.lessons.all().find((row) => row.isOpen && row.id === 'les_live')!;
      const at = new Date(Date.now() - 40 * MINUTE).toISOString();
      store.lessons.update(lesson.id, { startsAt: new Date(Date.now() - startedAgoMs).toISOString() });
      store.joinRequests.insert({ id: 'jr_timur', lessonId: lesson.id, studentId: 'usr_timur', status: 'PENDING', createdAt: at, decidedAt: null, decidedById: null } as never);
    };

  it('a request nobody has answered by the end is over, and says what can be done', async () => {
    const waits = await visit({ as: 'timur@example.com', url: '/student/lesson', arrange: requestTo(30 * MINUTE) });
    expect(textIn(waits, 'lesson-join-pending')).toContain('Ждём ответа учителя');
    expect(hasTestId(waits, 'lesson-join-sign-up')).toBe(false);
    const app = await visit({ as: 'timur@example.com', url: '/student/lesson', arrange: requestTo(95 * MINUTE) });
    expect(textIn(app, 'lesson-join-pending-title')).toBe('Занятие закончилось');
    expect(textIn(app, 'lesson-join-pending-text')).toBe('Учитель не ответил на просьбу');
    expect(all(byTestId(app, 'lesson-join-pending') as HostNode, (node) => node.type === 'ActivityIndicator').length).toBe(0);
    await tap(app, '#lesson-join-sign-up');
    expect(app.path().split('?')[0]).toBe('/student/deadlines');
  });

  it('the whiteboard of a lesson that is over stands in a card that names it', async () => {
    const app = await visit({
      as: SOFIA,
      url: '/student/lesson',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const mine = new Set(store.participants.by('studentId', 'usr_sofia').map((row) => row.lessonId));
        const lesson = store.lessons.all().find((row) => mine.has(row.id) && row.startsAt !== null && Date.parse(row.startsAt) < Date.now() && Date.parse(row.startsAt) + row.durationMinutes * MINUTE > Date.now())!;
        store.lessons.update(lesson.id, { startsAt: new Date(Date.now() - (lesson.durationMinutes + 25) * MINUTE).toISOString() });
      },
    });
    expect(hasTestId(app, 'lesson-board')).toBe(false);
    expect(textIn(app, 'lesson-past-when')).toMatch(/^Прошло, \d\d:\d\d–\d\d:\d\d$/);
    expect(textIn(app, 'lesson-past-board')).toMatch(/^Доска · до \d\d:\d\d$/);
    // The lesson after the next one is there, too: it was gone from the tab, and he thought it was cancelled.
    expect(textIn(app, 'lesson-following')).toMatch(/^Потом: /);
    await tap(app, '#lesson-past-board');
    expect(app.path()).toMatch(/^\/board\//);
  });

  it('the lesson that is on: how it is done, whose photo it is, and when the solution was handed in', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/student/lesson', hints: false, arrange: neverHandedIn });
    const { active } = await now(app, app.mock.studentWork.getLiveLesson());
    const first = active!.items.find((item) => item.canSubmit && item.submission === null)!;
    await tap(app, `#lesson-tile-${first.number}`);
    expect(textIn(app, `lesson-notebook-${first.number}`)).toBe('Реши в тетради и сфотографируй');
    await tap(app, `#lesson-submit-${first.number}`);
    expect(plain(visibleText(app))).toContain(`Фото решения № ${first.number}`);
    const sofia = await visit({ as: SOFIA, url: '/student/lesson' });
    await tap(sofia, '#lesson-tile-204');
    expect(textIn(sofia, 'lesson-sent-at-204')).toMatch(/^сдано в \d\d:\d\d$/);
    expect(textIn(sofia, 'lesson-summary-progress')).toMatch(/у учителя\d\/\d$/);
  });
});
