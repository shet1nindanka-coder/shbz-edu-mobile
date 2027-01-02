// What the pupils and the teacher of the third walk of the test people stumbled over in a video call: a button that worked once, a tap
// that opened the window and switched the microphone on, a window that lay on the tools and forgot that it had been folded.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, visibleText } from './support/drive';
import { currentApp, launch, type AppHandle } from './support/launch';
import { all } from './support/tree';

// A phone, not a simulator: that one has no camera at all.
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

/** A press, and only as much time after it as it is told. */
const touch = async (app: AppHandle, testID: string, wait = 1_000) => {
  const node = byTestId(app, testID);
  if (!node) throw new Error(`no «${testID}» on ${app.path()}`);
  await app.rntl.fireEvent.press(node as never);
  await app.advance(wait);
};
const label = (app: AppHandle, testID: string) => String(byTestId(app, testID)?.props.accessibilityLabel ?? '');

/** He has switched both on himself in an earlier call; without that a pupil begins with both off (102 · 3.8). */
const SEEN_AND_HEARD = { 'shbz-call-prefs': JSON.stringify({ usr_artem: { camera: true, mic: true, facing: 'user' } }) };

/** The lesson, the button, the check. */
async function check(): Promise<AppHandle> {
  const app = await launch({ as: 'artem@example.com', url: '/student/lesson', storage: SEEN_AND_HEARD, device: (state) => void (state.picker.cameraPermission = true) });
  await app.advance(1_000);
  await touch(app, 'lesson-call');
  await app.advance(1_500);
  // The camera of the phone has started: only the host view of `expo-camera` has `facing`.
  const [camera] = all(root(app), (node) => typeof node.type === 'string' && 'facing' in node.props);
  await app.rntl.act(async () => (camera.props.onCameraReady as (event: object) => void)({ nativeEvent: {} }));
  await app.advance(100);
  return app;
}
async function inCall(): Promise<AppHandle> {
  const app = await check();
  await touch(app, 'call-join');
  await app.advance(5_000);
  return app;
}

afterEach(async () => {
  await currentApp()?.unmount();
});

describe('the call (Софья, Игорь, Артём)', () => {
  it('«сеткой» and «крупно» change places at every press', async () => {
    const app = await inCall();
    const [all, one] = ['Показать всех сеткой', 'Показать одного крупно'];
    expect(label(app, 'call-grid')).toBe(all);
    for (const next of [one, all, one, all]) {
      await touch(app, 'call-grid');
      expect(label(app, 'call-grid')).toBe(next);
    }
  });

  it('the window that has just opened under the finger takes no press: the microphone stays as it was', async () => {
    const app = await inCall();
    await touch(app, 'call-mic');
    expect(label(app, 'call-mic')).toBe('Включить микрофон');
    await touch(app, 'call-minimize', 50);
    expect(hasTestId(app, 'call-window')).toBe(true);
    await touch(app, 'call-mic', 500);
    expect(label(app, 'call-mic')).toBe('Включить микрофон');

    // Folded and opened again, also twice quickly.
    await touch(app, 'call-window-collapse', 50);
    await touch(app, 'call-window-open', 500);
    expect(hasTestId(app, 'call-window-open')).toBe(true);
    await touch(app, 'call-window-open', 50);
    await touch(app, 'call-mic', 50);
    await touch(app, 'call-window-collapse', 500);
    expect(hasTestId(app, 'call-window-collapse')).toBe(true);
    expect(label(app, 'call-mic')).toBe('Включить микрофон');
    // Then it is a button again.
    await touch(app, 'call-mic');
    expect(label(app, 'call-mic')).toBe('Выключить микрофон');
  });

  it('a window that was folded once is folded the next time, also after a restart', async () => {
    const app = await inCall();
    await touch(app, 'call-minimize');
    expect(hasTestId(app, 'call-window-collapse')).toBe(true);
    await touch(app, 'call-window-collapse');
    // The camera was on: it is seen in the capsule and is switched off there; its button stays.
    expect(label(app, 'call-camera')).toBe('Выключить камеру');
    await touch(app, 'call-camera');
    expect(label(app, 'call-camera')).toBe('Включить камеру');
    await touch(app, 'lesson-call');
    expect(hasTestId(app, 'call-full')).toBe(true);
    await touch(app, 'call-minimize');
    expect(hasTestId(app, 'call-window-open')).toBe(true);
    // Folded without a camera there is no such button.
    expect(hasTestId(app, 'call-camera')).toBe(false);
    const { getAppRuntime } = jest.requireActual<typeof import('@/providers')>('@/providers');
    // Of the one who is signed in (round 6): on a tablet of the class the next one had the window where the teacher had left it.
    expect(JSON.parse((await getAppRuntime().storage.getItem('shbz-call-window:usr_artem')) ?? '{}')).toMatchObject({ collapsed: { page: true, board: null } });
  });

  it('the place the whole device had goes to the first who opens a call, and then it is gone', async () => {
    const { getAppRuntime } = jest.requireActual<typeof import('@/providers')>('@/providers');
    const app = await launch({
      as: 'artem@example.com',
      url: '/student/lesson',
      device: (state) => void (state.picker.cameraPermission = true),
      storage: { 'shbz-call-window': JSON.stringify({ page: null, board: null, width: null, collapsed: { page: true, board: null } }) },
    });
    await app.advance(1_000);
    await touch(app, 'lesson-call');
    await app.advance(1_500);
    await touch(app, 'call-join');
    await app.advance(5_000);
    await touch(app, 'call-minimize');
    expect(hasTestId(app, 'call-window-open')).toBe(true);
    const { storage } = getAppRuntime();
    expect(await storage.getItem('shbz-call-window')).toBeNull();
    expect(JSON.parse((await storage.getItem('shbz-call-window:usr_artem')) ?? '{}')).toMatchObject({ collapsed: { page: true } });
  });

  it('«Доска» opens the whiteboard with the call folded over it, and «back» leads to the lesson', async () => {
    const app = await inCall();
    await touch(app, 'call-board');
    await app.advance(2_000);
    expect(app.path()).toBe('/board/les_live');
    expect(hasTestId(app, 'call-window-open')).toBe(true);
    // From the whiteboard to the page of the call and back: the same whiteboard, no second one over it.
    await touch(app, 'call-window-open');
    await app.rntl.act(async () => app.router.navigate('/call/les_live' as never));
    await app.advance(1_000);
    await touch(app, 'call-board');
    expect(app.path()).toBe('/board/les_live');
    await touch(app, 'board-back');
    expect(app.path()).toBe('/student/lesson');
  });

  it('the check says that nobody sees him yet, what is on, and what he comes in with', async () => {
    const app = await launch({ as: 'artem@example.com', url: '/student/lesson', device: (state) => void (state.picker.cameraPermission = true) });
    await app.advance(1_000);
    await touch(app, 'lesson-call', 2_500);
    // The first time nothing is on (102 · 3.8).
    expect(visibleText(app)).toContain('Тебя пока не видно и не слышно');
    expect(visibleText(app)).toContain('Войти без камеры и микрофона');
    expect(visibleText(app)).toContain('Камера выключена');
    await touch(app, 'call-mic');
    expect(visibleText(app)).toContain('Войти без камеры');
    expect(visibleText(app)).not.toContain('Войти без камеры и микрофона');
    await touch(app, 'call-camera');
    expect(visibleText(app)).toContain('Войти в звонок');
    await touch(app, 'call-mic');
    expect(visibleText(app)).toContain('Войти без микрофона');
    expect(visibleText(app)).toContain('Тебя пока не видно и не слышно');
  });
});
