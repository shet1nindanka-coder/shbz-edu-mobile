// 102 · 3.8 (owner 02.01.2027): a pupil comes into his first call silent and unseen — three of them were frightened by their own face in round 3 —, what he
// switches himself is how he comes in the next time, and alone with the teacher he is told that nobody hears him. The rules are in tests/call-storage,
// call-engine and lesson-call-screen; here is the app around them.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, visibleText } from './support/drive';
import { currentApp, launch, type AppHandle, type LaunchOptions } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

// A phone, not a simulator: that one has no camera at all.
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const label = (app: AppHandle, testID: string) => String(byTestId(app, testID)?.props.accessibilityLabel ?? '');
const message = (app: AppHandle) => (hasTestId(app, 'call-message') ? textIn(app, 'call-message') : null);
/** The host view of `expo-camera`: only it has `facing`. */
const cameras = (app: AppHandle): HostNode[] => all(root(app), (node) => typeof node.type === 'string' && 'facing' in node.props);
const touch = async (app: AppHandle, testID: string, wait = 500) => {
  const node = byTestId(app, testID);
  if (!node) throw new Error(`no «${testID}» on ${app.path()}`);
  await app.rntl.fireEvent.press(node as never);
  await app.advance(wait);
};
const ready = async (app: AppHandle) => {
  await app.rntl.act(async () => (cameras(app)[0].props.onCameraReady as (event: object) => void)({ nativeEvent: {} }));
  await app.advance(100);
};
const stored = async () => {
  const { getAppRuntime } = jest.requireActual<typeof import('@/providers')>('@/providers');
  return JSON.parse((await getAppRuntime().storage.getItem('shbz-call-prefs')) ?? 'null') as unknown;
};

/** The running lesson one to one. */
const aloneWithTeacher: LaunchOptions['arrange'] = ({ mock }) => {
  const { participants } = mock.backend.store;
  for (const row of participants.by('lessonId', 'les_live')) if (row.studentId !== 'usr_artem') participants.delete(row.id);
};
/** The lesson, the button, the check. */
async function check(options: LaunchOptions = {}): Promise<AppHandle> {
  const app = await launch({ as: 'artem@example.com', url: '/student/lesson', device: (state) => void (state.picker.cameraPermission = true), ...options });
  await app.advance(1_000);
  await touch(app, 'lesson-call', 2_500);
  return app;
}
async function join(app: AppHandle): Promise<void> {
  await touch(app, 'call-join', 0);
  for (let step = 0; step < 50 && !hasTestId(app, 'call-minimize'); step += 1) await app.advance(200);
  await app.advance(400);
}

afterEach(async () => {
  await currentApp()?.unmount();
});

describe('the first call of a pupil', () => {
  it('begins with both off: no camera is opened, the phone asks for nothing, and every word says so', async () => {
    const app = await check({ device: (state) => void (state.picker.cameraPermission = false) });
    expect(cameras(app)).toHaveLength(0);
    // He has allowed nothing, and nobody has asked: there is no card about a refusal.
    expect(hasTestId(app, 'call-problem')).toBe(false);
    expect([label(app, 'call-mic'), label(app, 'call-camera')]).toEqual(['Включить микрофон', 'Включить камеру']);
    for (const words of ['Камера выключена', 'Тебя пока не видно и не слышно', 'Войти без камеры и микрофона']) expect(plain(visibleText(app))).toContain(words);
    expect(textIn(app, 'call-join')).toBe('Войти без камеры и микрофона');
    // Now he presses, and now the phone is asked.
    await touch(app, 'call-camera');
    expect(hasTestId(app, 'call-problem')).toBe(true);
  });

  it('whoever pressed nothing comes in the same way again; what he has switched himself is on the next time', async () => {
    const app = await check();
    await join(app);
    await touch(app, 'call-leave', 1_000);
    expect(await stored()).toBeNull();
    await touch(app, 'lesson-call', 2_500);
    expect(textIn(app, 'call-join')).toBe('Войти без камеры и микрофона');

    await touch(app, 'call-camera');
    await ready(app);
    await touch(app, 'call-mic');
    expect(await stored()).toEqual({ usr_artem: { camera: true, mic: true, facing: 'user' } });
    await touch(app, 'call-back', 1_000);
    await touch(app, 'lesson-call', 2_500);
    await ready(app);
    expect(textIn(app, 'call-join')).toBe('Войти в звонок');
  });

  it('what another person of this phone had is not his, nor is the record of the whole phone', async () => {
    const on = { camera: true, mic: true, facing: 'user' };
    for (const record of [{ usr_polina: on }, on]) {
      const app = await check({ storage: { 'shbz-call-prefs': JSON.stringify(record) } });
      expect(cameras(app)).toHaveLength(0);
      expect(textIn(app, 'call-join')).toBe('Войти без камеры и микрофона');
      await app.unmount();
    }
  });

  it('a teacher comes in seen and heard, as before', async () => {
    const app = await launch({ as: 'teacher@example.com', url: '/call/les_live', device: (state) => void (state.picker.cameraPermission = true) });
    await app.advance(2_500);
    expect(cameras(app)).toHaveLength(1);
    expect([label(app, 'call-mic'), textIn(app, 'call-join')]).toEqual(['Выключить микрофон', 'Войти в звонок']);
  });
});

describe('alone with the teacher', () => {
  it('«Тебя не слышно · Включить» stands until it is pressed, and never comes back in this call', async () => {
    const app = await check({ arrange: aloneWithTeacher });
    await join(app);
    expect(message(app)).toBe('Тебя не слышноВключить');
    expect(label(app, 'call-unheard')).toBe('Тебя не слышно. Включить микрофон');
    expect(byTestId(app, 'call-unheard')?.props.accessibilityRole).toBe('button');
    expect(Number(flattenStyle(byTestId(app, 'call-unheard')!.props.style).minHeight)).toBeGreaterThanOrEqual(44);
    await app.advance(10_000);
    expect(message(app)).toBe('Тебя не слышноВключить');
    // A press of the camera is answered over it, for a moment.
    await touch(app, 'call-camera');
    await ready(app);
    expect(message(app)).toBe('Камера включена');
    await app.advance(3_500);
    expect(message(app)).toBe('Тебя не слышноВключить');

    await touch(app, 'call-unheard');
    expect([message(app), label(app, 'call-mic')]).toEqual(['Микрофон включён', 'Выключить микрофон']);
    await app.advance(3_500);
    expect(message(app)).toBeNull();
    // He wants to be silent now: he knows the button.
    await touch(app, 'call-mic');
    expect(message(app)).toBe('Микрофон выключен');
    await app.advance(3_500);
    expect(message(app)).toBeNull();
    expect(await stored()).toEqual({ usr_artem: { camera: true, mic: false, facing: 'user' } });
  });

  it('is of the page: in the window the crossed microphone says it; the page says it again', async () => {
    const app = await check({ arrange: aloneWithTeacher });
    await join(app);
    await app.advance(4_000);
    await touch(app, 'call-minimize', 1_000);
    expect(hasTestId(app, 'call-window')).toBe(true);
    expect(message(app)).toBeNull();
    await touch(app, 'lesson-call', 1_000);
    expect(message(app)).toBe('Тебя не слышноВключить');
  });

  it('goes when another pupil comes in: among several silence is nothing', async () => {
    const app = await check({ arrange: aloneWithTeacher });
    await join(app);
    await app.advance(4_000);
    expect(message(app)).toBe('Тебя не слышноВключить');
    await app.rntl.act(async () => void app.mock.controls.set('callCrowd', true));
    await app.advance(1_000);
    expect(hasTestId(app, 'call-grid')).toBe(true);
    expect(message(app)).toBeNull();
  });
});
