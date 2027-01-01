// What the pupils of the eighth walk of the test people stumbled over in a video call and on the whiteboard: a red handset nobody
// answered, buttons without a word, nine glyphs without names, a board they thought was their own.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, tap, visibleText, visit, wait } from './support/drive';
import { currentApp, launch, type AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

// A phone, not a simulator: that one has no camera at all.
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
/** A press, and only as much time after it as it is told. */
const touch = async (app: AppHandle, testID: string, wait = 500) => {
  const node = byTestId(app, testID);
  if (!node) throw new Error(`no «${testID}» on ${app.path()}`);
  await app.rntl.fireEvent.press(node as never);
  await app.advance(wait);
};
const placeOf = (app: AppHandle, testID: string) => {
  const styles = [byTestId(app, testID)?.props.style].flat(Infinity) as ({ top?: number; bottom?: number } | null | undefined)[];
  const { top, bottom } = Object.assign({}, ...styles) as { top?: number; bottom?: number };
  return { top, bottom };
};
/** The lesson, the button, the check without the devices, the call. */
async function inCall(): Promise<AppHandle> {
  const app = await launch({ as: 'artem@example.com', url: '/student/lesson', device: (state) => void (state.picker.cameraPermission = true) });
  await app.advance(1_000);
  await touch(app, 'lesson-call', 2_500);
  // The camera of the phone has started: only the host view of `expo-camera` has `facing`.
  const [camera] = all(root(app), (node) => typeof node.type === 'string' && 'facing' in node.props);
  await app.rntl.act(async () => (camera.props.onCameraReady as (event: object) => void)({ nativeEvent: {} }));
  await app.advance(100);
  await touch(app, 'call-mic');
  await touch(app, 'call-camera');
  await touch(app, 'call-join', 0);
  for (let step = 0; step < 50 && !hasTestId(app, 'call-minimize'); step += 1) await app.advance(200);
  await app.advance(400);
  return app;
}

afterEach(async () => {
  await currentApp()?.unmount();
});

describe('the call answers in words (Даша, Софья)', () => {
  it('what is on after joining, and what a press has done; each for a moment', async () => {
    const app = await inCall();
    expect(textIn(app, 'call-message')).toBe('Тебя не видно и не слышно');
    await app.advance(3_500);
    expect(plain(visibleText(app))).not.toContain('Тебя не видно');
    await touch(app, 'call-mic');
    expect(textIn(app, 'call-message')).toBe('Микрофон включён');
    await touch(app, 'call-mic');
    expect(textIn(app, 'call-message')).toBe('Микрофон выключен');
  });

  it('the red handset: that nobody sees him any more, and the way back for eight seconds', async () => {
    const app = await inCall();
    await touch(app, 'call-leave', 1_000);
    expect(app.path()).toBe('/student/lesson');
    expect(textIn(app, 'call-left-said')).toBe('Тебя больше не видно и не слышно');
    // Over the header of a phone: at the bottom it lay on «Сдать фото», and she had left to take that photo (Даша).
    expect(placeOf(app, 'call-resume-chip')).toEqual({ top: expect.any(Number), bottom: undefined });
    // Here «Видеозвонок» of this lesson stands right under it: the words alone, and the finger goes through them (Софья, round 10).
    expect(hasTestId(app, 'call-resume')).toBe(false);
    expect(hasTestId(app, 'lesson-call')).toBe(true);
    // On any other page the way back is the chip's.
    await app.rntl.act(async () => app.router.navigate('/student/homeworks'));
    await app.advance(500);
    await touch(app, 'call-resume', 2_500);
    expect(hasTestId(app, 'call-full')).toBe(true);
    await touch(app, 'call-leave', 1_000);
    await app.advance(8_000);
    expect(hasTestId(app, 'call-resume-chip')).toBe(false);
  });

  it('from the window over the whiteboard he comes back into the window', async () => {
    const app = await inCall();
    await touch(app, 'call-board', 2_000);
    if (hasTestId(app, 'call-window-open')) await touch(app, 'call-window-open', 1_000);
    await touch(app, 'call-leave', 500);
    expect(app.path()).toBe('/board/les_live');
    expect(placeOf(app, 'call-resume-chip')).toEqual({ top: undefined, bottom: expect.any(Number) });
    await touch(app, 'call-resume', 3_000);
    expect(app.path()).toBe('/board/les_live');
    expect(hasTestId(app, 'call-window')).toBe(true);
  });

  it('a check that was left is no call he has left', async () => {
    const app = await launch({ as: 'artem@example.com', url: '/student/lesson', device: (state) => void (state.picker.cameraPermission = true) });
    await app.advance(1_000);
    await touch(app, 'lesson-call', 2_500);
    await touch(app, 'call-back', 1_000);
    expect(hasTestId(app, 'call-resume-chip')).toBe(false);
  });
});

describe('the whiteboard (Игорь, Ольга, Даша, Полина, Тимур)', () => {
  it('says once that everybody sees it, and every tool its name after a press', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/board/les_live' });
    expect(textIn(app, 'board-toast')).toBe('Доска общая: все видят, что ты пишешь');
    // The tool the board opens with has not been pressed.
    expect(hasTestId(app, 'board-tool-name')).toBe(false);
    for (const [tool, name] of [
      ['laser', 'Указка: след исчезнет сам'],
      ['select', 'Выбрать: нажать или обвести'],
      ['hand', 'Двигать лист'],
      ['pen', 'Перо'],
    ] as const) {
      await touch(app, `board-tool-${tool}`);
      expect(textIn(app, 'board-tool-name')).toBe(name);
    }
    await app.advance(3_500);
    expect(hasTestId(app, 'board-tool-name')).toBe(false);
    await tap(app, '#board-back');
    await go(app, '/board/les_live');
    expect(hasTestId(app, 'board-toast')).toBe(false);
  });

  it('a teacher hears it before the lesson alone', async () => {
    const running = await visit({ as: 'teacher@example.com', url: '/board/les_live' });
    expect(hasTestId(running, 'board-toast')).toBe(false);
    const early = await visit({
      as: 'teacher@example.com',
      url: '/board/les_live',
      arrange: ({ mock }) => void mock.backend.store.lessons.update('les_live', { startsAt: new Date(Date.now() + 20 * 60_000).toISOString() }),
    });
    expect(textIn(early, 'board-toast')).toBe('Доска общая: кто войдёт, увидит всё');
  });
});

const go = async (app: AppHandle, url: string) => {
  await app.rntl.act(async () => app.router.navigate(url as never));
  await wait(app, 1_000, 'the page is open');
};
