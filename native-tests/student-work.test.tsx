// Student homework and live-lesson behaviour on the native tree, driven through the UI against the in-process
// mock server: the note of a homework card after a refused save and with overlapping saves, the "I am in
// class" call after a failure, the photo preview of a lesson that must never lock the submit buttons, and
// photos picked beyond the free slots.
//
// A homework and a live lesson show ONE card — of the number selected in the strip of tiles — so a test
// first brings its number on screen (`showHomeworkNumber`, a `lesson-tile-<number>`).
import { describe, expect, it, jest } from '@jest/globals';

import { AI_PERSONAL_SCOPES } from '../src/api/types';
import { byTestId, fill, root, tap, visibleText, visit } from './support/drive';
import { device } from './support/fakes';
import type { AppHandle } from './support/launch';
import { keepPickedPhotosWhole, openQuestion, showHomeworkNumber, submittableLessonNumbers } from './support/student';
import { all, flattenStyle, isHidden, pressables, textOf, type HostNode } from './support/tree';

// jest-expo answers the image manipulator's native calls with `undefined`, so every picked photo would fail
// to re-encode. A pass-through stand-in: the "re-encoded" JPEG is the picked file itself.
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

const ILYA = 'ilya@example.com';
const photo = (index: number) => ({
  uri: `file:///data/user/0/cache/ImagePicker/solution-${index}.jpg`,
  name: `solution-${index}.jpg`,
  mimeType: 'image/jpeg' as const,
  size: 240_000,
});

/** Runs a mock call while the fake clock moves (the mock sleeps its latency on that clock). */
async function call<T>(app: AppHandle, request: () => Promise<T>): Promise<T> {
  const pending = request();
  await app.advance(1500);
  return pending;
}

async function serverNote(app: AppHandle, assignmentId: string, number: string): Promise<string | undefined> {
  const detail = await call(app, () => app.mock.studentWork.getHomework(assignmentId));
  return detail.assignment.numbers.find((candidate) => candidate.number === number)?.note;
}

async function blur(app: AppHandle, testID: string): Promise<void> {
  const node = byTestId(app, testID);
  expect(node).not.toBeNull();
  await app.rntl.fireEvent(node as never, 'blur');
}

/** The dashed "add" tile of a homework's photo row. */
const ADD_PHOTO = '#homework-photos-grid-add';

function isDisabled(node: HostNode | null): boolean {
  const state = node?.props.accessibilityState as { disabled?: boolean } | undefined;
  return Boolean(state?.disabled ?? node?.props.disabled);
}

/** A bare press (also of a control an open sheet would cover on a device), then the app settles. */
async function pressNode(app: AppHandle, testID: string): Promise<void> {
  const node = byTestId(app, testID);
  expect(node).not.toBeNull();
  await app.rntl.fireEvent.press(node as never);
  await app.settle();
}

/** Numbers of the cards of a kind on screen: a homework and a live lesson show one at a time. */
function shownCards(app: AppHandle, prefix: 'lesson-item-' | 'number-card-'): string[] {
  const id = new RegExp(`^${prefix}(\\d+)$`);
  return all(root(app), (node) => id.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.testID).slice(prefix.length));
}

/** Takes one photo from the gallery for the number on the card and sends it, without touching a tile. */
async function handIn(app: AppHandle, number: string): Promise<void> {
  device().picker.nextAssets = [photo(1)];
  await pressNode(app, `lesson-submit-${number}`);
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await tap(app, '#lesson-preview-send');
}

/** A tablet window: panels instead of a scrolled page. */
const asTablet = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 1024, height: 1366, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

describe('homework card note', () => {
  it('a refused save is not taken for saved: blur sends it again, «Повторить» is offered', async () => {
    const app = await visit({
      as: ILYA,
      url: '/student/homeworks/hw_ilya_today',
      // A refusal (403). A 503 is transient and waited out by the queue instead (see the test below).
      arrange: ({ mock }) => mock.controls.set('forceNextError', { method: 'studentStudy.saveNumberNote', error: 'unauthorized', times: 1 }),
    });
    await openQuestion(app, '218');
    await fill(app, '#number-note-218', 'важная заметка');
    await app.advance(700);
    await app.settle();
    expect(byTestId(app, 'number-note-error-218')).not.toBeNull();
    expect(byTestId(app, 'number-note-retry-218')).not.toBeNull();
    expect(await serverNote(app, 'hw_ilya_today', '218')).toBe('');

    // Leaving the field sends the unsaved draft again (the forced failure was for one call only).
    await blur(app, 'number-note-218');
    await app.settle();
    expect(await serverNote(app, 'hw_ilya_today', '218')).toBe('важная заметка');
    expect(byTestId(app, 'number-note-error-218')).toBeNull();
  });

  it('a draft typed offline and refused when the queue sends it is never shown as saved, and blur sends it again', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_open' });
    const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
    await showHomeworkNumber(app, '305');
    await app.rntl.act(async () => setSimulatedOffline(true));
    await openQuestion(app, '305');
    await fill(app, '#number-note-305', 'заметка без сети');
    await app.advance(700);
    await app.settle();
    expect(visibleText(app)).toContain('Сохраним при подключении');
    app.mock.controls.set('forceNextError', { method: 'studentStudy.saveNumberNote', error: 'unauthorized', times: 1 });
    await app.rntl.act(async () => setSimulatedOffline(false));
    await app.settle();
    expect(app.mock.controls.get().forceNextError).toBeNull(); // the queue's request was refused
    expect(await serverNote(app, 'hw_ilya_open', '305')).toBe('');
    expect(byTestId(app, 'number-note-status-305')).toBeNull(); // no «Сохранено» for a refused draft
    expect((byTestId(app, 'number-note-305')?.props as { value?: string }).value).toBe('заметка без сети');

    await blur(app, 'number-note-305');
    await app.settle();
    expect(await serverNote(app, 'hw_ilya_open', '305')).toBe('заметка без сети');
  });

  it('a 503 on save is not a refusal and not «Сохранено»: the card says it will retry, and the queue re-sends it by itself', async () => {
    const app = await visit({
      as: ILYA,
      url: '/student/homeworks/hw_ilya_today',
      arrange: ({ mock }) => mock.controls.set('forceNextError', { method: 'studentStudy.saveNumberNote', error: 'serviceUnavailable', times: 1 }),
    });
    await openQuestion(app, '218');
    await fill(app, '#number-note-218', 'после 503');
    await app.advance(700);
    await app.settle();
    expect(byTestId(app, 'number-note-error-218')).toBeNull();
    expect(textOf(byTestId(app, 'number-note-status-218') as HostNode)).toBe('Не сохранено, повторим');
    expect(await serverNote(app, 'hw_ilya_today', '218')).toBe('');

    await app.advance(6_000); // the first backoff step (5 s), no blur, no reconnect
    await app.settle();
    expect(await serverNote(app, 'hw_ilya_today', '218')).toBe('после 503');
    expect(visibleText(app)).not.toContain('Не сохранено, повторим');
  });

  it.each([0, 1, 2, 3])('overlapping saves end with the newest text on the server (%i saves made before)', async (warmup) => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_open' });
    // Moves the mock's call counter, so the two saves below get different simulated latencies.
    for (let index = 0; index < warmup; index += 1) await call(app, () => app.mock.studentStudy.getHomeworkDeadlines());
    // 301 is solved, so it is not in the strip: its card is reached through «Все номера».
    await showHomeworkNumber(app, '301');
    await openQuestion(app, '301');
    await fill(app, '#number-note-301', 'one');
    await app.advance(700); // leaving the field has sent «one»
    await openQuestion(app, '301');
    await fill(app, '#number-note-301', 'one two');
    await blur(app, 'number-note-301'); // sent while «one» is still on its way
    await app.settle();
    expect(await serverNote(app, 'hw_ilya_open', '301')).toBe('one two');
    expect((byTestId(app, 'number-note-301')?.props as { value?: string }).value).toBe('one two');
  });
});

describe('live lesson', () => {
  it('a refusal that a repeat cannot fix has a ✕, and the shots stay with their number', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    const [number] = shownCards(app, 'lesson-item-');
    // Not the switched-off check: without the AI the solution is taken (100 O7).
    await app.rntl.act(async () => app.mock.controls.set('forceNextError', { method: 'studentWork.submitLessonItem', error: 'notFound', times: 1 }));
    await handIn(app, number);
    await app.advance(2000);
    await app.settle();
    const buttons = () => app.rntl.within(byTestId(app, `lesson-submit-error-${number}`) as never).queryAllByRole('button');
    expect(buttons().map((node) => node.props.accessibilityLabel)).toEqual(['Открыть фото', 'Закрыть']);
    await app.rntl.fireEvent.press(buttons()[1]);
    await app.settle();
    expect(byTestId(app, `lesson-submit-error-${number}`)).toBeNull();
    // Not «Отправить ещё раз»: it would be refused once more. The shots are there, in their window.
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLesson'] }));
    await app.advance(1000);
    expect(textOf(byTestId(app, `lesson-submit-${number}`) as HostNode)).toBe('Сдать фото · 1');
  });

  it('repeats "I am in class" by itself until it arrives: 3 seconds, then 10 (95-sync-student §2.5)', async () => {
    const app = await visit({
      as: 'kirill@example.com',
      url: '/student/lesson',
      arrange: ({ mock }) => mock.controls.set('forceNextError', { method: 'studentWork.joinLesson', error: 'network', times: 2 }),
    });
    const joinedAt = () => app.mock.backend.store.participants.findUnique('lessonStudent', 'les_live|usr_kirill')?.joinedAt ?? null;
    expect(joinedAt()).toBeNull();
    await app.advance(4000);
    expect(joinedAt()).toBeNull();
    await app.advance(11_000);
    await app.settle();
    expect(joinedAt()).not.toBeNull();
    // Nothing of it is the student's business.
    expect(visibleText(app)).not.toContain('Нет связи с сервером');
  });

  it('keeps the shots of a failed hand-in: the main button sends the same ones', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    const [number] = await submittableLessonNumbers(app);
    await app.rntl.act(async () => app.mock.controls.set('forceNextError', { method: 'studentWork.submitLessonItem', error: 'network', times: 1 }));
    device().picker.nextAssets = [photo(1)];
    await pressNode(app, `lesson-tile-${number}`);
    await pressNode(app, `lesson-submit-${number}`);
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await tap(app, '#lesson-preview-send');
    await app.advance(2000);
    await app.settle();
    const notice = byTestId(app, `lesson-submit-error-${number}`);
    expect(notice).not.toBeNull();
    // No ✕ next to it: it would throw away shots that are nowhere else. And no word of the connection: the strip on top has it.
    expect(app.rntl.within(notice as never).queryAllByRole('button').map((node) => node.props.testID)).toStrictEqual([`lesson-photos-${number}`]);
    expect(textOf(notice as HostNode)).toBe('Решение не отправленоОткрыть фото');
    expect(textOf(byTestId(app, `lesson-submit-${number}`) as HostNode).replaceAll('\u00a0', ' ')).toBe('Отправить ещё раз · 1 фото');
    const submissions = () => app.mock.backend.store.submissions.count();
    const before = submissions();
    await pressNode(app, `lesson-submit-${number}`);
    await app.advance(2000);
    await app.settle();
    expect(submissions()).toBe(before + 1);
    expect(byTestId(app, `lesson-submit-error-${number}`)).toBeNull();
  });

  it('a hand-in whose answer alone was lost: the notice goes as soon as the lesson shows the photos', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    const [number] = await submittableLessonNumbers(app);
    await app.rntl.act(async () => app.mock.controls.set('forceNextError', { method: 'studentWork.submitLessonItem', error: 'network', times: 1 }));
    device().picker.nextAssets = [photo(1)];
    await pressNode(app, `lesson-tile-${number}`);
    await pressNode(app, `lesson-submit-${number}`);
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await tap(app, '#lesson-preview-send');
    await app.advance(2000);
    await app.settle();
    expect(byTestId(app, `lesson-submit-error-${number}`)).not.toBeNull();

    const lesson = (await call(app, () => app.mock.studentWork.getLiveLesson())).active;
    const item = lesson?.items.find((candidate) => candidate.number === number);
    if (!lesson || !item) throw new Error('no item');
    await call(app, () => app.mock.studentWork.submitLessonItem(lesson.lessonId, item.id, [photo(1)]));
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLesson'] }));
    await app.advance(1000);
    expect(textOf(byTestId(app, `lesson-item-${number}`) as HostNode)).toContain('Проверяется…');
    expect(byTestId(app, `lesson-submit-error-${number}`)).toBeNull();
  });

  it('the card stays on the number just handed in — «Проверяется…», then the outcome — though no tile was tapped', async () => {
    const app = await visit({
      as: 'polina@example.com',
      url: '/student/lesson',
      arrange: ({ mock }) => mock.controls.set('nextCheckOutcome', { kind: 'verdicts', verdicts: ['CORRECT'] }),
    });
    const [number] = shownCards(app, 'lesson-item-');
    const others = await submittableLessonNumbers(app);
    expect(others.filter((other) => other !== number).length).toBeGreaterThan(0); // another number does wait for the student

    await handIn(app, number);
    // Every state on the way is of the same number: checked, then judged.
    const seen: string[] = [];
    for (let step = 0; step < 60 && seen.at(-1) !== 'outcome'; step += 1) {
      await app.advance(250);
      expect(shownCards(app, 'lesson-item-')).toEqual([number]);
      const text = textOf(byTestId(app, `lesson-item-${number}`) as HostNode);
      const state = text.includes('Проверяется…') ? 'checking' : 'outcome';
      if (seen.at(-1) !== state) seen.push(state);
    }
    expect(seen).toEqual(['checking', 'outcome']);
    expect(byTestId(app, `lesson-outcome-${number}`)).not.toBeNull();
    await app.advance(10_000);
    expect(shownCards(app, 'lesson-item-')).toEqual([number]);
  });

  it('handed in without a check (the limit of the day is over): the card stays and says who will look at it', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    const [number] = shownCards(app, 'lesson-item-');
    await app.rntl.act(async () => app.mock.controls.exhaust(AI_PERSONAL_SCOPES.lesson, 'usr_polina'));
    await handIn(app, number);
    await app.advance(3000);
    await app.settle();
    expect(shownCards(app, 'lesson-item-')).toEqual([number]);
    // Who looks at it, and nothing of why: the reason may be any of three (100 §3.1).
    expect(textOf(byTestId(app, `lesson-item-${number}`) as HostNode)).not.toMatch(/закончились/);
  });

  it('a number handed in over the tab (on the whiteboard) is the one the student comes back to', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    const [first] = shownCards(app, 'lesson-item-');
    const lesson = (await call(app, () => app.mock.studentWork.getLiveLesson())).active;
    const other = lesson?.items.find((item) => item.canSubmit && item.number !== first && byTestId(app, `lesson-tile-${item.number}`) !== null);
    expect(other).toBeDefined();
    if (!lesson || !other) return;

    await app.open('/student/theory');
    await call(app, () => app.mock.studentWork.submitLessonItem(lesson.lessonId, other.id, [photo(1)]));
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLesson'] }));
    await app.advance(1000);
    await app.open('/student/lesson');
    expect(shownCards(app, 'lesson-item-')).toEqual([other.number]);
  });

  it('repeats "I am in class" on the next entry into the tab after a failed call', async () => {
    const app = await visit({
      as: 'kirill@example.com',
      url: '/student/lesson',
      arrange: ({ mock }) => mock.controls.set('forceNextError', { method: 'studentWork.joinLesson', error: 'network', times: 1 }),
    });
    expect(byTestId(app, 'lesson-live')).not.toBeNull();
    const before = await call(app, () => app.mock.studentWork.getLiveLesson());
    expect(before.active?.joinedAt).toBeNull();

    await app.open('/student/homeworks');
    await app.open('/student/lesson');
    const after = await call(app, () => app.mock.studentWork.getLiveLesson());
    expect(after.active?.joinedAt).not.toBeNull();
  });

  it('a preview that is still marked open does not lock the other submit buttons', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    const [first, other] = await submittableLessonNumbers(app);
    expect(other).toBeDefined();
    device().picker.nextAssets = [photo(1)];
    await pressNode(app, `lesson-tile-${first}`);
    await pressNode(app, `lesson-submit-${first}`);
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await app.settle();
    expect(byTestId(app, 'lesson-preview')).not.toBeNull();

    // If the sheet was refused by the OS, the strip and the card are what the student sees: they must
    // still work — another number can be chosen and its button is not locked …
    await pressNode(app, `lesson-tile-${other}`);
    expect(byTestId(app, `lesson-submit-${first}`)).toBeNull(); // one card at a time
    expect(isDisabled(byTestId(app, `lesson-submit-${other}`))).toBe(false);
    // … and pressing it starts over with a fresh source sheet, not the stuck preview.
    await pressNode(app, `lesson-submit-${other}`);
    expect(byTestId(app, 'photo-source-library')).not.toBeNull();
    expect(byTestId(app, 'lesson-preview')).toBeNull();
  });
});

describe('homework photos', () => {
  it('photos picked beyond the free slots are reported, not dropped silently', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_open' });
    const before = await call(app, () => app.mock.studentWork.getHomework('hw_ilya_open'));
    const free = before.limits.maxPhotosPerAssignment - before.assignment.photos.length;
    expect(free).toBeGreaterThan(0);
    // The fake picker, like the web file input, ignores `selectionLimit`.
    device().picker.nextAssets = Array.from({ length: free + 2 }, (_, index) => photo(index));
    // The tile is a plus without a text: its name is what a screen reader says.
    expect(byTestId(app, ADD_PHOTO.slice(1))?.props.accessibilityLabel).toBe('Добавить фото');
    await tap(app, ADD_PHOTO);
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await app.settle();
    expect(byTestId(app, 'homework-photos-pick-problem')).not.toBeNull();
    expect(visibleText(app)).toContain(`Выбрано ${free + 2} фото, добавить удалось только ${free}`);
    const after = await call(app, () => app.mock.studentWork.getHomework('hw_ilya_open'));
    expect(after.assignment.photos.length).toBe(before.limits.maxPhotosPerAssignment);
  });
});

// 90-addendum-1 A.3 rule 3: a control locked for `retryAfterSeconds` says when it unlocks for as long as it is
// locked — the line must not live inside the error notice of one card (finding #102).
describe('cool-down stays explained apart from the error notice', () => {
  const WAIT_LINE = /Повторить можно через/;
  const waitLines = (app: AppHandle) => (visibleText(app).match(/Повторить можно через/g) ?? []).length;

  it('photo upload: the add tile stays explained', async () => {
    const app = await visit({
      as: ILYA,
      url: '/student/homeworks/hw_ilya_open',
      arrange: ({ mock }) =>
        mock.controls.set('forceNextError', { method: 'studentWork.uploadHomeworkPhotos', error: 'rateLimited', times: 1 }),
    });
    device().picker.nextAssets = [photo(1)];
    await tap(app, ADD_PHOTO);
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await app.settle();
    // The photo is not lost: it stays with a red edge, and the notice with «Повторить» cannot be dismissed over it.
    expect(byTestId(app, 'homework-photos-unsent')).not.toBeNull();
    expect(visibleText(app)).toContain('1 фото не загружено');
    expect(isDisabled(byTestId(app, 'homework-photos-retry'))).toBe(true);
    // Once on the page: under the button that is locked by it as well — the photo has to go first (round 5).
    expect(byTestId(app, 'homework-check-wait')).not.toBeNull();
    expect(isDisabled(byTestId(app, 'homework-check-start'))).toBe(true);
    expect(waitLines(app)).toBe(1);

    // The student takes the photo off himself: the notice goes with it, the add tile stays locked and explained.
    const before = (await call(app, () => app.mock.studentWork.getHomework('hw_ilya_open'))).assignment.photos.length;
    await tap(app, `button:Удалить фото ${before + 1} из ${before + 1}, solution-1.jpg`);
    await tap(app, 'button:Убрать');
    await app.settle();
    expect(byTestId(app, 'homework-photos-unsent')).toBeNull();
    expect(visibleText(app)).toMatch(WAIT_LINE);
    expect(byTestId(app, 'homework-photos-wait')).not.toBeNull();
  });

  it('homework check: the start button stays explained (daily budget)', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_soon' });
    device().picker.nextAssets = [photo(1)];
    await tap(app, ADD_PHOTO);
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await app.advance(3000);
    await app.settle();
    await app.rntl.act(async () => app.mock.controls.exhaust('api:homework-checks:global', 'global'));
    await tap(app, '#homework-check-start');
    await app.advance(1500);
    await app.settle();
    expect(byTestId(app, 'homework-check-start-error')).not.toBeNull();
    expect(byTestId(app, 'homework-check-wait')).not.toBeNull();
    expect(waitLines(app)).toBe(1);

    const dismiss = app.screen.queryAllByRole('button').find((node) => node.props.accessibilityLabel === 'Закрыть');
    expect(dismiss).toBeDefined();
    await app.rntl.fireEvent.press(dismiss as never);
    await app.settle();
    expect(byTestId(app, 'homework-check-start-error')).toBeNull();
    expect(isDisabled(byTestId(app, 'homework-check-start'))).toBe(true);
    expect(byTestId(app, 'homework-check-wait')).not.toBeNull();
  });

  it('live lesson: a line under the button explains every locked card, not only the one with the notice', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    const numbers = await submittableLessonNumbers(app);
    expect(numbers.length).toBeGreaterThan(1);
    // The hourly limit: a daily one no longer refuses — the solution is then accepted without a check (22.12.2026).
    await app.rntl.act(async () => app.mock.controls.exhaust('api:lesson-checks', 'usr_polina'));
    const submits = () =>
      app.screen.queryAllByRole('button').filter((node) => /^lesson-submit-(?!error|wait)/.test(String(node.props.testID)));
    // The lesson shows one card at a time: every number that can be submitted is looked at in turn.
    const everyCardLocked = async (): Promise<boolean> => {
      let locked = true;
      for (const number of [...numbers].reverse()) {
        await pressNode(app, `lesson-tile-${number}`);
        locked = locked && isDisabled(byTestId(app, `lesson-submit-${number}`)) && byTestId(app, 'lesson-submit-wait') !== null;
      }
      return locked;
    };
    expect(byTestId(app, 'lesson-submit-wait')).toBeNull();
    device().picker.nextAssets = [photo(1)];
    await pressNode(app, `lesson-tile-${numbers[0]}`);
    await app.rntl.fireEvent.press(submits()[0]);
    await app.settle();
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await app.settle();
    await tap(app, '#lesson-preview-send');
    await app.advance(3000);
    await app.settle();

    expect(app.screen.queryAllByTestId(/^lesson-submit-error-/).length).toBe(1);
    expect(byTestId(app, 'lesson-submit-wait')).not.toBeNull();
    expect(waitLines(app)).toBe(1);
    expect(submits().every((node) => isDisabled(node))).toBe(true);

    const errorNotice = app.screen.queryAllByTestId(/^lesson-submit-error-/)[0];
    // The shots are kept: the main button sends them once the wait is over, and there is no ✕ that would drop them.
    const buttons = app.rntl.within(errorNotice).queryAllByRole('button');
    expect(buttons.map((node) => node.props.testID)).toStrictEqual([`lesson-photos-${numbers[0]}`]);
    // The numbers never tried are locked and explained by the same single line.
    expect(await everyCardLocked()).toBe(true);
    expect(waitLines(app)).toBe(1);
  });
});

// Finding #119: on web a Text keeps `min-width: auto` (its longest word), so a flex-item title needs
// `minWidth: 0` to shrink and wrap a long unbroken word inside the card instead of leaving it.
describe('deadline card title wraps inside the card', () => {
  // The deadline card is gone: the day panel under the schedule's month lists the day's homeworks as rows.
  // A row's title is not a flex item of the row any more — it lies in the column of texts, and it is that
  // column that must be able to shrink (the title takes the column's width and wraps inside it).
  it('the title of a homework row in the day panel of the schedule wraps inside a column that can shrink', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    // Every day of the month is pressable; a day with homeworks says so in its name.
    const day = pressables(root(app)).find(
      (node) => /^calendar-day-/.test(String(node.props.testID)) && /ДЗ: \d+/.test(String(node.props.accessibilityLabel ?? '')),
    );
    expect(day).toBeDefined();
    await tap(app, `#${String(day?.props.testID)}`);
    expect(byTestId(app, 'schedule-day-panel')).not.toBeNull();
    const card = all(root(app), (node) => /^schedule-deadline-/.test(String(node.props.testID)) && !isHidden(node))[0];
    expect(card).toBeDefined();
    // Beside «до 23:59» stands the title, the one text of three lines — of five with the large text of this window: it wraps rather than being cut at one.
    const title = all(card, (node) => node.type === 'Text' && node.props.numberOfLines === 5)[0];
    const words = (text: string) => text.replaceAll('\u00a0', ' ').replaceAll('\n', ' · ');
    expect(textOf(title).length).toBeGreaterThan(0);
    expect(words(String(card.props.accessibilityLabel ?? ''))).toContain(words(textOf(title)));
    // A name of two parts stands in a `FactLine`: every part shrinks inside it, and the line itself inside the column of the row.
    const styles: ReturnType<typeof flattenStyle>[] = [];
    for (let node = title.parent; node; node = node.parent) styles.push(flattenStyle(node.props.style));
    const column = styles.findIndex((style) => style.flex === 1 && style.minWidth === 0);
    expect(column).toBeGreaterThanOrEqual(0);
    expect(styles.slice(0, column).every((style) => style.flexShrink !== 0 && style.width === undefined)).toBe(true);
  });

  // What «Обзор» shows instead of the hero card: the homework rows, the next to hand in first. It is the flex item
  // holding the text that must be able to shrink inside the card: the column of texts of a homework row.
  it('the texts of a homework row on «Обзор» can shrink inside the card', async () => {
    const app = await visit({ as: ILYA, url: '/student' });
    const card = byTestId(app, 'home-upcoming-card-hw_ilya_today');
    expect(card).not.toBeNull();
    const title = all(card as HostNode, (node) => node.type === 'Text')[0];
    expect(textOf(title).length).toBeGreaterThan(0);
    expect(title.props.numberOfLines).toBe(3);
    const shrinking = flattenStyle(title.parent?.props.style);
    expect(shrinking.flex).toBe(1);
    expect(shrinking.minWidth).toBe(0);
  });
});

// The homework's own check marks the numbers: the shown one is solved, and another becomes the first that needs work.
describe('the number of a homework the screen chose itself', () => {
  it('stays on its card when the check marks it solved', async () => {
    const app = await visit({
      as: ILYA,
      url: '/student/homeworks/hw_ilya_open',
      arrange: ({ mock }) => mock.controls.set('nextCheckOutcome', { kind: 'verdicts', verdicts: Array.from({ length: 12 }, () => 'CORRECT' as const) }),
    });
    const [number] = shownCards(app, 'number-card-');
    expect(number).toBeDefined();
    const statusOf = async () =>
      (await call(app, () => app.mock.studentWork.getHomework('hw_ilya_open'))).assignment.numbers.find((candidate) => candidate.number === number)?.status;
    expect(await statusOf()).not.toBe('GREEN');
    device().picker.nextAssets = [photo(1)];
    await tap(app, ADD_PHOTO);
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await app.advance(3000);
    await app.settle();
    await tap(app, '#homework-check-start');
    await app.advance(60_000);
    await app.settle();
    expect(await statusOf()).toBe('GREEN');
    expect(shownCards(app, 'number-card-')).toEqual([number]);
  });
});

// The header of a tablet stood in a 720 pt column while loading and at the full width with the data: it jumped 152 pt.
describe('a tablet header stands still from the first frame', () => {
  /** The narrowest `maxWidth` of the boxes around the header's bell. */
  const columnOf = (app: AppHandle): number => {
    let width = Number.POSITIVE_INFINITY;
    for (let node = byTestId(app, 'app-bar-bell'); node; node = node.parent) {
      const { maxWidth } = flattenStyle(node.props.style);
      if (typeof maxWidth === 'number') width = Math.min(width, maxWidth);
    }
    return width;
  };

  it.each(['/student', '/student/lesson', '/student/homeworks', '/student/deadlines', '/student/theory'])('%s', async (url) => {
    const app = await visit({ as: ILYA, url, noSettle: true, arrange: asTablet });
    let frames = 0;
    for (let step = 0; step < 40; step += 1) {
      if (byTestId(app, 'app-bar-bell')) {
        frames += 1;
        expect(columnOf(app)).toBe(Number.POSITIVE_INFINITY);
      }
      await app.advance(50);
    }
    expect(frames).toBeGreaterThan(10);
  });

  it.each(['/student/homeworks', '/student/theory', '/student'])('%s: a failed load as well', async (url) => {
    const app = await visit({
      as: ILYA,
      url,
      arrange: (handle) => {
        asTablet();
        const method = { '/student/homeworks': 'studentWork.listHomeworks', '/student/theory': 'studentStudy.getTheoryLibrary', '/student': 'studentWork.listHomeworks' }[url];
        handle.mock.controls.set('forceNextError', { method: String(method), error: 'unauthorized', times: 10 });
      },
    });
    expect(all(root(app), (node) => /-error$/.test(String(node.props.testID)) && !isHidden(node)).length).toBeGreaterThan(0);
    expect(columnOf(app)).toBe(Number.POSITIVE_INFINITY);
  });
});

// The free width of a row is shared after paddings and borders, so an empty box without them moved the last chips.
describe('the score table', () => {
  it('an incomplete last row is filled with boxes that have the padding and the border of a chip', async () => {
    const app = await visit({ as: ILYA, url: '/student/info' });
    const rowOf = (chip: HostNode) => (chip.parent as HostNode).children.filter((child): child is HostNode => typeof child !== 'string');
    const chip = byTestId(app, 'exam-scale-32') as HostNode;
    const row = rowOf(chip);
    // As many columns as the grid has room for: five in the window of the tests, and 32 marks leave three boxes empty.
    expect(rowOf(byTestId(app, 'exam-scale-1') as HostNode)).toHaveLength(5);
    expect(row).toHaveLength(5);
    const box = (node: HostNode) => {
      const { flex, paddingHorizontal, borderWidth } = flattenStyle(node.props.style);
      return { flex, paddingHorizontal, borderWidth };
    };
    expect(row.slice(2).map(box)).toEqual([box(chip), box(chip), box(chip)]);
  });
});
