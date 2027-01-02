// Two lessons of one pupil at the same hour (102 · 4.14): the question of «Занятие», the rows of the other lessons, the choice and how long it lives, the
// ways that lead to one of the two. The rules — tests/student-lesson-choice.test.ts, the choice itself — tests/live-lesson.test.ts. And a number of a
// lesson without a statement (102 · 1.7).
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import type { GetLessonResponse } from '@/api/types';

import { byTestId, hasTestId, tap, typeTestId, visibleText, visit, wait, type VisitOptions } from './support/drive';
import { device } from './support/fakes';
import { T0, passwordFor, type AppHandle, type LaunchOptions } from './support/launch';
import { keepPickedPhotosWhole, submittableLessonNumbers } from './support/student';
import { all, isHidden, textOf, type HostNode } from './support/tree';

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

/* eslint-disable @typescript-eslint/no-require-imports */
const network = () => require('@/services/network') as typeof import('@/services/network');

type Size = [width: number, height: number];
function setWindow([width, height]: Size): void {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  Dimensions.set({ window: { width, height, scale: 2, fontScale: 1 }, screen: { width, height, scale: 2, fontScale: 1 } });
}
const onTablet = () => setWindow([1180, 820]);
afterEach(() => setWindow([402, 874]));

const ARTEM = 'artem@example.com';
const ME = 'usr_artem';
const A = 'les_live';
const B = 'les_beside';
const C = 'les_third';
const MINUTE = 60_000;

type Mock = AppHandle['mock'];
type Placed = { id: string; title?: string; from: number; minutes?: number; teacher?: string; joined?: boolean };

/** His lessons are these and no others; `from` — minutes from now (12:00 in Moscow). A has the numbers and the teacher of the lesson of the demo data. */
const lessonsOf =
  (...placed: Placed[]) =>
  ({ mock }: { mock: Mock }) => {
    const { store } = mock.backend;
    const live = store.lessons.get(A)!;
    const row = store.participants.by('lessonId', A).find(({ studentId }) => studentId === ME)!;
    store.participants.deleteWhere(({ studentId, lessonId }) => studentId === ME && lessonId !== A);
    for (const { id, title, from, minutes = 60, teacher, joined = false } of placed) {
      const startsAt = new Date(Date.parse(T0) + from * MINUTE).toISOString();
      const own = { startsAt, durationMinutes: minutes, finishedAt: null, ...(title ? { title, autoTitle: false } : {}), ...(teacher ? { teacherId: teacher } : {}) };
      if (id === A) store.lessons.update(A, own);
      else store.lessons.insert({ ...live, ...own, id });
      const mine = { joinedAt: joined ? T0 : null };
      if (id === A) store.participants.update(row.id, mine);
      else store.participants.insert({ ...row, ...mine, id: `lp_${id}`, lessonId: id });
    }
  };

const first: Placed = { id: A, title: 'Логарифмы', from: -10 };
const beside: Placed = { id: B, title: 'Информатика', from: -5, teacher: 'usr_igor' };

const start = (placed: Placed[], options: Partial<VisitOptions> = {}) => visit({ as: ARTEM, url: '/student/lesson', arrange: lessonsOf(...placed), ...options });

/** The hour so many minutes from the start of the test, in the zone of whichever machine runs it. */
const hour = (minutes: number) => {
  const at = new Date(Date.parse(T0) + minutes * MINUTE);
  return [at.getHours(), at.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':');
};

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const labelOf = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const shown = (app: AppHandle) => app.queryClient.getQueryData<GetLessonResponse>(['studentWork', 'getLiveLesson'])?.active?.lessonId ?? null;
const chosen = (app: AppHandle) => app.queryClient.getQueryData<{ lessonId: string } | null>(['studentWork', 'keptForm.lessonChoice', ''])?.lessonId ?? null;
/** Where he is marked present. */
const present = (app: AppHandle) =>
  app.mock.backend.store.participants
    .filter(({ studentId, joinedAt }) => studentId === ME && joinedAt !== null)
    .map(({ lessonId }) => lessonId)
    .sort();
const header = (app: AppHandle) => textIn(app, 'shell-app-bar');
const online = (app: AppHandle, is: boolean) => app.rntl.act(async () => network().setSimulatedOffline(!is));
const ids = (app: AppHandle, prefix: string) =>
  all(app.screen.container as unknown as HostNode, (node) => String(node.props.testID ?? '').startsWith(prefix) && !isHidden(node)).map((node) => String(node.props.testID).slice(prefix.length));

/** What the last run of the app has left on the disk. */
async function onDisk(): Promise<Record<string, string>> {
  type Storage = { getAllKeys(): Promise<string[]>; getItem(key: string): Promise<string | null> };
  const module = require('@react-native-async-storage/async-storage') as Storage & { default?: Storage };
  const storage = module.default ?? module;
  const keys = (await storage.getAllKeys()).filter((key) => key.startsWith('shbz-query'));
  return Object.fromEntries(await Promise.all(keys.map(async (key) => [key, (await storage.getItem(key)) ?? ''] as const)));
}

describe('«Какое занятие открыть?»', () => {
  it('stands in the place of the lesson when two are on at once: until he has pressed a row he is nowhere, and the header offers nothing', async () => {
    const app = await start([first, beside]);
    expect(textIn(app, 'lesson-choice')).toContain('Какое занятие открыть?');
    expect(labelOf(app, `lesson-choice-${A}`)).toBe(`Логарифмы, Идёт до ${hour(50)}, Анна Петрова, Игорь Соколов`);
    expect(labelOf(app, `lesson-choice-${B}`)).toBe(`Информатика, Идёт до ${hour(55)}, Игорь Соколов`);
    expect([hasTestId(app, 'lesson-live'), hasTestId(app, 'lesson-header-actions')]).toEqual([false, false]);
    await wait(app, 40_000, 'he thinks');
    expect(present(app)).toEqual([]);

    await tap(app, `#lesson-choice-${B}`);
    expect([shown(app), chosen(app), present(app)]).toEqual([B, B, [B]]);
    expect(header(app)).toContain('Информатика');
    // The header has the buttons of this lesson, and the other one is a row under it.
    expect(hasTestId(app, 'lesson-header-actions')).toBe(true);
    expect(ids(app, 'lesson-other-')).toEqual([A]);
    expect(labelOf(app, `lesson-other-${A}`)).toBe(`Логарифмы, Идёт до ${hour(50)}, Анна Петрова, Игорь Соколов`);
  });

  it('before they begin it says when they do; the lesson the server would open is a choice as well', async () => {
    const app = await start([{ ...first, from: 4 }, { ...beside, from: 4 }]);
    expect(labelOf(app, `lesson-choice-${A}`)).toBe(`Логарифмы, Начнётся в ${hour(4)}, Анна Петрова, Игорь Соколов`);
    await tap(app, `#lesson-choice-${A}`);
    expect([shown(app), chosen(app), present(app)]).toEqual([A, A, [A]]);
  });

  it('comes by itself on the page that waits, five minutes before the two begin', async () => {
    const app = await start([{ ...first, from: 6 }, { ...beside, from: 6 }]);
    expect(hasTestId(app, 'lesson-waiting')).toBe(true);
    await wait(app, 62_000, 'five minutes before the start');
    expect(hasTestId(app, 'lesson-choice')).toBe(true);
    expect(present(app)).toEqual([]);
  });

  it('is not asked of lessons one after another, nor of one he has entered already', async () => {
    const next = await start([{ ...first, from: -58 }, { ...beside, from: 2 }]);
    expect([hasTestId(next, 'lesson-choice'), hasTestId(next, 'lesson-live'), present(next)]).toEqual([false, true, [A]]);
    expect(labelOf(next, `lesson-other-${B}`)).toBe(`Информатика, Начнётся в ${hour(2)}, Игорь Соколов`);

    const entered = await start([{ ...first, joined: true }, beside]);
    expect([hasTestId(entered, 'lesson-choice'), shown(entered), ids(entered, 'lesson-other-')]).toEqual([false, A, [B]]);
  });

  it('two of one name are told apart by who leads them, in the rows and in the header', async () => {
    const app = await start([{ ...first, title: 'Математика' }, { ...beside, title: 'Математика' }]);
    expect(labelOf(app, `lesson-choice-${B}`)).toBe(`Математика, Идёт до ${hour(55)}, Игорь Соколов`);
    await tap(app, `#lesson-choice-${B}`);
    expect(header(app)).toContain('Математика, Игорь Соколов');
  });

  it('a schedule that cannot be read asks nothing: the lesson of the server opens', async () => {
    const app = await start([first, beside], {
      arrange: async (handle) => {
        lessonsOf(first, beside)(handle);
        handle.runtime.api.studentStudy.getSchedule = async () => {
          throw new (require('@/api') as typeof import('@/api')).ApiError({ code: 'notFound', message: 'нет', status: 404 });
        };
      },
    });
    expect([hasTestId(app, 'lesson-choice'), hasTestId(app, 'lesson-live'), shown(app)]).toEqual([false, true, A]);
  });
});

describe('a page that is open', () => {
  it('is never turned into the question: nobody has answered «я в классе» yet, and another lesson begins', async () => {
    const app = await start([first, { ...beside, from: 6 }], {
      arrange: async (handle) => {
        lessonsOf(first, { ...beside, from: 6 })(handle);
        handle.mock.controls.set('forceNextError', { method: 'studentWork.joinLesson', error: 'network', times: 50 });
      },
    });
    expect([hasTestId(app, 'lesson-live'), present(app)]).toEqual([true, []]);
    await wait(app, 2 * MINUTE, 'the other one is open');
    expect([hasTestId(app, 'lesson-choice'), shown(app), ids(app, 'lesson-other-')]).toEqual([false, A, [B]]);
    await wait(app, 6 * MINUTE, 'and has begun');
    expect([hasTestId(app, 'lesson-choice'), shown(app), ids(app, 'lesson-other-')]).toEqual([false, A, [B]]);
  });

  it('a third one that begins is one more row; nothing on the page is replaced', async () => {
    const app = await start([first, beside, { id: C, title: 'Разбор пробника', from: 8 }]);
    await tap(app, `#lesson-choice-${A}`);
    expect(ids(app, 'lesson-other-')).toEqual([B]);
    await wait(app, 4 * MINUTE, 'the third one is open');
    expect([shown(app), ids(app, 'lesson-other-'), present(app)]).toEqual([A, [B, C], [A]]);
    expect(labelOf(app, `lesson-other-${C}`)).toContain(`Разбор пробника, Начнётся в ${hour(8)}`);
  });

  it('stays when two others compete for its place, and gives way to the question when it closes', async () => {
    const app = await start([{ ...first, from: -56 }, { ...beside, from: 4 }, { id: C, title: 'Разбор пробника', from: 4 }]);
    // At 12:00 only the first one is on: two others begin together in four minutes, and he has not been anywhere.
    expect(hasTestId(app, 'lesson-choice')).toBe(true);
    await tap(app, `#lesson-choice-${A}`);
    await wait(app, 6 * MINUTE, 'the first one is over');
    expect([shown(app), ids(app, 'lesson-other-'), labelOf(app, `lesson-other-${B}`)]).toEqual([A, [B, C], `Информатика, Идёт до ${hour(64)}, Игорь Соколов`]);

    const entered = await start([{ ...first, from: -56, joined: true }, { ...beside, from: 4 }, { id: C, title: 'Разбор пробника', from: 4 }]);
    await wait(entered, 6 * MINUTE, 'the first one is over');
    expect([hasTestId(entered, 'lesson-choice'), shown(entered), present(entered)]).toEqual([false, A, [A]]);
    await wait(entered, 19 * MINUTE, 'and closed');
    expect([hasTestId(entered, 'lesson-choice'), present(entered)]).toEqual([true, [A]]);
  });
});

describe('one after another', () => {
  it('the next one takes the tab at its start, the last one is a row until it closes and opens again by it', async () => {
    const app = await start([{ ...first, from: -58 }, { ...beside, from: 2 }]);
    await wait(app, 2 * MINUTE + 5_000, 'the next one has begun');
    expect([shown(app), chosen(app), header(app).includes('Информатика')]).toEqual([B, null, true]);
    expect(labelOf(app, `lesson-other-${A}`)).toBe(`Логарифмы, Можно досдать до ${hour(22)}, Анна Петрова, Игорь Соколов`);
    await tap(app, `#lesson-other-${A}`);
    expect([shown(app), chosen(app), ids(app, 'lesson-other-')]).toEqual([A, A, [B]]);
    // Its twenty minutes are over: the other one is there by itself.
    await wait(app, 21 * MINUTE, 'closed');
    expect([shown(app), chosen(app), ids(app, 'lesson-other-')]).toEqual([B, null, []]);
  });

  it('not out of his hands: «Решение № …» is open, and the next one waits until it is closed; the shot stays with its lesson', async () => {
    const app = await start([{ ...first, from: -58, joined: true }, { ...beside, from: 2 }]);
    const [number] = await submittableLessonNumbers(app);
    await tap(app, `#lesson-tile-${number}`);
    await tap(app, `#lesson-submit-${number}`);
    device().picker.nextAssets = [{ uri: 'file:///data/user/0/cache/ImagePicker/solution-1.jpg', name: 'solution-1.jpg', mimeType: 'image/jpeg', size: 240_000 }];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    expect(hasTestId(app, 'lesson-preview-send')).toBe(true);
    await wait(app, 3 * MINUTE, 'the next one has begun');
    expect([shown(app), hasTestId(app, 'lesson-preview-send')]).toEqual([A, true]);
    await tap(app, 'button:Закрыть');
    expect(shown(app)).toBe(B);
    await tap(app, `#lesson-other-${A}`);
    expect(textIn(app, `lesson-submit-${number}`)).toBe('Сдать фото · 1');
  });

  it('whoever has come by the button gives way to the next one too: there was nothing to choose', async () => {
    const app = await start([{ ...first, from: -40 }, { ...beside, from: 20 }], { url: '/student' });
    await tap(app, '#schedule-next-enter');
    expect([app.path(), shown(app), chosen(app), present(app)]).toEqual(['/student/lesson', A, null, [A]]);
    await wait(app, 20 * MINUTE + 5_000, 'the next one has begun');
    expect(shown(app)).toBe(B);
  });
});

describe('the choice', () => {
  it('is there after a restart, and ends with its lesson', async () => {
    const app = await start([first, { ...beside, minutes: 30 }]);
    await tap(app, `#lesson-choice-${B}`);
    await app.advance(5_000);
    const storage = await onDisk();
    expect(Object.keys(storage).length).toBeGreaterThan(0);

    const again = await start([first, { ...beside, minutes: 30 }], { storage });
    expect([hasTestId(again, 'lesson-choice'), shown(again), chosen(again), present(again)]).toEqual([false, B, B, [B]]);
    // 12:25 is its end; until 12:45 it stays on the page.
    await wait(again, 26 * MINUTE, 'over');
    expect([shown(again), chosen(again)]).toEqual([B, B]);
    await wait(again, 20 * MINUTE, 'closed');
    expect([shown(again), chosen(again)]).toEqual([A, null]);
  });

  it('finished by the teacher it is over at once, and the other one opens by itself', async () => {
    const app = await start([first, beside]);
    await tap(app, `#lesson-choice-${B}`);
    await app.rntl.act(async () => {
      app.mock.backend.store.lessons.update(B, { finishedAt: new Date(Date.now()).toISOString() });
      void app.queryClient.invalidateQueries();
    });
    await app.settle();
    expect([hasTestId(app, 'lesson-choice'), shown(app), chosen(app), ids(app, 'lesson-other-')]).toEqual([false, A, null, []]);
  });

  it('goes with the sign-out: the next pupil of this phone is asked by himself', async () => {
    const app = await start([first, beside]);
    await tap(app, `#lesson-choice-${B}`);
    await app.open('/settings');
    await tap(app, '#settings-logout');
    if (app.path() !== '/login') await tap(app, 'button:Выйти');
    await app.settle();
    expect([app.path(), chosen(app)]).toEqual(['/login', null]);
    // The same one, as if he had never been there.
    for (const { id } of app.mock.backend.store.participants.filter((row) => row.studentId === ME)) app.mock.backend.store.participants.update(id, { joinedAt: null });
    await typeTestId(app, 'login-input', ARTEM);
    await typeTestId(app, 'password-input', passwordFor(ARTEM));
    await tap(app, '#login-submit');
    await app.settle();
    await app.open('/student/lesson');
    expect([hasTestId(app, 'lesson-choice'), present(app)]).toEqual([true, []]);
  });

  it('a second tap of a hurried finger does not go back: the lesson he has left stands where the new one stood', async () => {
    const app = await start([{ ...first, joined: true }, beside]);
    app.mock.controls.set('latency', { minMs: 0, maxMs: 0 });
    await app.rntl.fireEvent.press(byTestId(app, `lesson-other-${B}`) as never);
    for (let step = 0; step < 20 && !hasTestId(app, `lesson-other-${A}`); step += 1) await app.advance(20);
    await app.rntl.fireEvent.press(byTestId(app, `lesson-other-${A}`) as never);
    await app.settle();
    expect(shown(app)).toBe(B);
    await wait(app, 1_000, 'a moment later');
    await tap(app, `#lesson-other-${A}`);
    expect(shown(app)).toBe(A);
  });
});

describe('without an answer', () => {
  it('the tab shows that it is loading, then the former lesson again, and says that the other one did not open', async () => {
    const app = await start([{ ...first, joined: true }, beside]);
    app.mock.controls.set('latency', { minMs: 3_000, maxMs: 3_000 });
    await app.rntl.fireEvent.press(byTestId(app, `lesson-other-${B}`) as never);
    await app.advance(1_000);
    expect([hasTestId(app, 'lesson-loading'), hasTestId(app, 'lesson-live'), hasTestId(app, 'lesson-header-actions')]).toEqual([true, false, false]);
    await app.advance(5_000);
    await app.settle();
    expect(shown(app)).toBe(B);
    app.mock.controls.set('latency', { minMs: 100, maxMs: 100 });

    await online(app, false);
    await tap(app, `#lesson-other-${A}`);
    expect([shown(app), chosen(app), textIn(app, 'lesson-choice-failed')]).toEqual([B, B, 'Не удалось открыть занятие']);
    expect(ids(app, 'lesson-other-')).toEqual([A]);
    await online(app, true);
    await wait(app, 2_000, 'the connection is back');
    await tap(app, `#lesson-other-${A}`);
    expect([shown(app), chosen(app), hasTestId(app, 'lesson-choice-failed')]).toEqual([A, A, false]);
  });

  it('the question stands again under those words, and he is still nowhere', async () => {
    const app = await start([first, beside]);
    await online(app, false);
    await tap(app, `#lesson-choice-${B}`);
    expect([hasTestId(app, 'lesson-choice'), textIn(app, 'lesson-choice-failed'), present(app)]).toEqual([true, 'Не удалось открыть занятие', []]);
    await tap(app, 'button:Закрыть');
    expect(hasTestId(app, 'lesson-choice-failed')).toBe(false);
  });

  it('a lesson the teacher has just finished does not open either, and its row goes', async () => {
    const app = await start([{ ...first, joined: true }, beside]);
    app.mock.backend.store.lessons.update(B, { finishedAt: new Date(Date.now()).toISOString() });
    await tap(app, `#lesson-other-${B}`);
    expect([shown(app), chosen(app), ids(app, 'lesson-other-'), present(app)]).toEqual([A, null, [], [A]]);
    expect(hasTestId(app, 'lesson-choice-failed')).toBe(true);
  });
});

describe('the ways to one of the two', () => {
  it('a link with ?lesson= opens that one and leaves the address; he is present there alone', async () => {
    const app = await start([first, beside], { url: `/student/lesson?lesson=${B}` });
    expect([shown(app), chosen(app), present(app), app.path()]).toEqual([B, B, [B], '/student/lesson']);
    // The same link once more, after he has gone to the other one by himself.
    await tap(app, `#lesson-other-${A}`);
    await app.open(`/student/lesson?lesson=${B}`);
    expect([shown(app), chosen(app)]).toEqual([B, B]);
  });

  it('a link to a lesson that is not open now is the plain one', async () => {
    const evening: Placed = { id: C, title: 'Разбор пробника', from: 300 };
    for (const lesson of [C, 'les_gone']) {
      const app = await start([first, evening], { url: `/student/lesson?lesson=${lesson}` });
      expect([shown(app), chosen(app), app.path(), hasTestId(app, 'lesson-choice-failed')]).toEqual([A, null, '/student/lesson', false]);
    }
    const asked = await start([first, beside, evening], { url: `/student/lesson?lesson=${C}` });
    expect([hasTestId(asked, 'lesson-choice'), present(asked)]).toEqual([true, []]);
  });

  it('the number of a link waits for the lesson he has to choose first', async () => {
    const number = (app: AppHandle) => app.queryClient.getQueryData<GetLessonResponse>(['studentWork', 'getLiveLesson'])!.active!.items.filter(({ isExtra }) => !isExtra).at(-1)!.number;
    const app = await start([first, beside]);
    const last = number(app);
    await app.open(`/student/lesson?number=${last}`);
    expect(hasTestId(app, 'lesson-choice')).toBe(true);
    await tap(app, `#lesson-choice-${A}`);
    expect([hasTestId(app, `lesson-item-${last}`), app.path()]).toEqual([true, '/student/lesson']);
  });

  it('«Задан на занятии» of a number names its lesson: it opens, and nothing is asked', async () => {
    const app = await start([first, beside]);
    expect(hasTestId(app, 'lesson-choice')).toBe(true);
    const { number } = app.queryClient.getQueryData<GetLessonResponse>(['studentWork', 'getLiveLesson'])!.active!.items[0]!;
    await app.open(`/student/numbers/${number}`);
    await tap(app, '#number-lesson');
    expect([hasTestId(app, 'lesson-choice'), shown(app), chosen(app), present(app)]).toEqual([false, A, A, [A]]);
    expect(hasTestId(app, `lesson-item-${number}`)).toBe(true);
  });

  it('the row of the bell about a lesson is read by entering it, not by the question', async () => {
    const app = await start([], {
      arrange: (handle) => {
        lessonsOf(first, beside)(handle);
        const { store } = handle.mock.backend;
        const params = { variant: 'assigned', title: 'Логарифмы', startsAt: store.lessons.get(A)!.startsAt };
        store.notifications.insert({ id: 'ntf_first', userId: ME, type: 'lesson-scheduled', title: '', body: null, href: '/student/deadlines', params, readAt: null, createdAt: T0 } as never);
      },
    });
    const isRead = () => app.mock.backend.store.notifications.get('ntf_first')!.readAt !== null;
    await wait(app, 5_000, 'he thinks');
    expect([hasTestId(app, 'lesson-choice'), isRead()]).toEqual([true, false]);
    await tap(app, `#lesson-choice-${A}`);
    await wait(app, 2_000, 'he is there');
    expect([shown(app), isRead()]).toEqual([A, true]);
  });

  it('«Обзор»: the card is of the lesson he has chosen, its button opens that one, the other one goes «в это же время»', async () => {
    const app = await start([first, beside], { url: '/student' });
    expect(textIn(app, 'schedule-next-lesson-name')).toBe('Логарифмы');
    expect(textIn(app, 'schedule-next-following')).toMatch(/^В это же время: Информатика/);
    // The window of the other one: what goes on beside it, and the way into it.
    await tap(app, '#schedule-next-following');
    expect(textIn(app, 'schedule-sheet-clash')).toBe(`В это время у тебя уже: Логарифмы, ${hour(-10)}–${hour(50)}.\nКакое открыть, выберешь во вкладке «Занятие».`);
    await tap(app, '#schedule-sheet-enter');
    expect([app.path(), shown(app), chosen(app), present(app)]).toEqual(['/student/lesson', B, B, [B]]);

    await app.open('/student');
    expect(textIn(app, 'schedule-next-lesson-name')).toBe('Информатика');
    expect(textIn(app, 'schedule-next-following')).toMatch(/^В это же время: Логарифмы/);
    await tap(app, '#schedule-next-enter');
    expect([shown(app), ids(app, 'lesson-other-')]).toEqual([B, [A]]);
    await app.open('/student/deadlines');
    expect(textIn(app, 'schedule-next-lesson-name')).toBe('Информатика');
  });

  it('let into another one over the tab itself: its window says that he chooses here, and its button opens that one', async () => {
    const app = await start([{ ...first, joined: true }, beside], {
      arrange: (handle) => {
        lessonsOf({ ...first, joined: true }, beside)(handle);
        const { store } = handle.mock.backend;
        // He has only asked to be let into the other one.
        store.participants.delete(`lp_${B}`);
        store.joinRequests.insert({ ...store.joinRequests.all()[0]!, id: 'jr_artem', lessonId: B, studentId: ME, status: 'PENDING' });
      },
    });
    expect(ids(app, 'lesson-other-')).toEqual([]);
    await tap(app, `#lesson-request-${B}`);
    expect(textIn(app, 'schedule-sheet-clash')).toMatch(/\nЕсли пустят, выберешь, какое открыть\.$/);
    await app.rntl.act(async () => {
      const { store } = app.mock.backend;
      store.participants.insert({ ...store.participants.by('lessonId', A).find(({ studentId }) => studentId === ME)!, id: `lp_${B}`, lessonId: B, joinedAt: null });
      store.joinRequests.delete('jr_artem');
      void app.queryClient.invalidateQueries({ queryKey: ['studentStudy', 'getSchedule'] });
    });
    await app.settle();
    expect(textIn(app, 'schedule-sheet-clash')).toMatch(/\nКакое открыть, выберешь здесь\.$/);
    await tap(app, '#schedule-sheet-enter');
    expect([shown(app), chosen(app), ids(app, 'lesson-other-')]).toEqual([B, B, [A]]);
  });

  it('the button of the card opens its lesson when nothing is chosen yet: the question has been answered by it', async () => {
    const app = await start([first, beside], { url: '/student' });
    await tap(app, '#schedule-next-enter');
    expect([hasTestId(app, 'lesson-choice'), shown(app), chosen(app), present(app)]).toEqual([false, A, A, [A]]);
  });
});

describe('a tablet', () => {
  it('the question on the page, then the rows over the two panels of the lesson', async () => {
    const app = await start([first, beside], { device: onTablet });
    await tap(app, `#lesson-choice-${A}`);
    const order = ids(app, 'lesson-').filter((id) => id === 'others' || id === 'items');
    expect(order).toEqual(['others', 'items']);
    expect(all(byTestId(app, 'lesson-items') as HostNode, (node) => node.props.testID === `lesson-other-${B}`)).toEqual([]);
  });
});

describe('a number of a lesson without a statement (102 · 1.7)', () => {
  /** One number of his lesson loses its text; `pdf` — its topic has the tasks PDF, or not. */
  const withoutText = (pdf: boolean, options: Partial<LaunchOptions> = {}) => {
    let number = '';
    const app = start([{ ...first, joined: true }], {
      arrange: (handle) => {
        lessonsOf({ ...first, joined: true })(handle);
        const { store } = handle.mock.backend;
        const participant = store.participants.by('lessonId', A).find(({ studentId }) => studentId === ME)!;
        const item = store.lessonItems.by('participantId', participant.id).find(({ isExtra }) => !isExtra)!;
        const row = store.numbers.get(item.homeworkNumberId)!;
        number = row.number;
        store.numbers.update(row.id, { conditionLatex: '  ' });
        const withFile = store.topics.filter(({ homeworkFileId }) => homeworkFileId !== null)[0]!;
        store.topics.update(row.topicId, { homeworkFileId: pdf ? withFile.homeworkFileId : null });
      },
      ...options,
    });
    return app.then((handle) => ({ app: handle, number }));
  };
  const open = async (app: AppHandle, number: string) => {
    if (!hasTestId(app, `lesson-item-${number}`)) await tap(app, `#lesson-tile-${number}`);
  };

  it('says so in its place while it is his to solve; the button stays, the line about the notebook does not', async () => {
    const { app, number } = await withoutText(false);
    await open(app, number);
    expect(textIn(app, `lesson-no-condition-${number}`)).toMatch(/^Условия пока нет(, спроси учителя)?$/);
    expect([hasTestId(app, `lesson-condition-${number}`), hasTestId(app, `lesson-notebook-${number}`)]).toEqual([false, false]);
    expect(visibleText(app)).not.toContain('Условие — в PDF');
  });

  it('a topic with a tasks PDF offers it, as in a homework', async () => {
    const { app, number } = await withoutText(true);
    await open(app, number);
    expect([textIn(app, `lesson-condition-pdf-${number}`), hasTestId(app, `lesson-no-condition-${number}`)]).toEqual(['Условие — в PDF заданий темы', false]);
  });
});
