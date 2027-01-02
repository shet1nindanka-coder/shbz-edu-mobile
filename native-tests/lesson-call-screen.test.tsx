// The video call in the running app, on the phone's side (docs/spec/95-sync-lesson-call.md §3.8.2): one host draws it, so
// the own camera is ONE view from the check before the call to its end — a second one would be a black picture and a
// blinking light on every minimise. What the screens look like is checked by eye on the web export.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';

import { byTestId, hasTestId, root, visibleText } from './support/drive';
import { device } from './support/fakes';
import { T0, currentApp, launch, type AppHandle } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

// A phone, not a simulator: that one has no camera at all.
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

/** The host view of `expo-camera`: only it has `facing`. */
const cameras = (app: AppHandle): HostNode[] => all(root(app), (node) => typeof node.type === 'string' && 'facing' in node.props);
/** The boxes around a control that scale it: the content of the call is scaled on its way from place to place. */
const scaledBy = (app: AppHandle, testID: string): HostNode[] => {
  const found: HostNode[] = [];
  for (let node = byTestId(app, testID)?.parent ?? null; node; node = node.parent) {
    const { transform } = flattenStyle(node.props.style);
    if (Array.isArray(transform) && transform.some((step: object) => 'scale' in step)) found.push(node);
  }
  return found;
};
const press = async (app: AppHandle, testID: string) => {
  const node = byTestId(app, testID);
  if (!node) throw new Error(`no «${testID}» on ${app.path()}`);
  await app.rntl.fireEvent.press(node as never);
  await app.advance(1_000);
};
const ready = async (app: AppHandle) => {
  await app.rntl.act(async () => (cameras(app)[0].props.onCameraReady as (event: object) => void)({ nativeEvent: {} }));
  await app.advance(100);
};

/** He has switched both on himself once: a pupil begins without them (102 · 3.8, `native-tests/call-silent-start.test.tsx`), and these tests follow his camera. */
const SEEN_AND_HEARD = { 'shbz-call-prefs': JSON.stringify({ usr_artem: { camera: true, mic: true, facing: 'user' } }) };

/** The way of a student: the lesson, the button, the check. */
async function check(arrange?: (app: Pick<AppHandle, 'mock'>) => void): Promise<AppHandle> {
  const app = await launch({ as: 'artem@example.com', url: '/student/lesson', storage: SEEN_AND_HEARD, device: (state) => void (state.picker.cameraPermission = true), arrange });
  await app.advance(1_000);
  await press(app, 'lesson-call');
  await app.advance(1_500);
  return app;
}

afterEach(async () => {
  await currentApp()?.unmount();
});

describe('the video call', () => {
  it('has one own camera from the check to the end, whatever its shape', async () => {
    const app = await check();
    expect(app.path()).toBe('/call/les_live');
    expect(hasTestId(app, 'call-full')).toBe(true);
    const role = byTestId(app, 'call-full')?.props.role;
    expect(role).toBe('region');
    const camera = cameras(app)[0];
    expect(cameras(app)).toHaveLength(1);
    await ready(app);
    const same = () => expect(cameras(app)).toEqual([camera]);

    await press(app, 'call-join');
    await app.advance(5_000);
    expect(hasTestId(app, 'call-minimize')).toBe(true);
    same();
    await press(app, 'call-grid');
    same();

    // Minimised: a window over the lesson, then a capsule, then the page again.
    await press(app, 'call-minimize');
    expect(app.path()).toBe('/student/lesson');
    expect(hasTestId(app, 'call-window')).toBe(true);
    // One element in both shapes: react-native-web would build a region anew, and the camera with it.
    expect(byTestId(app, 'call-window')?.props.role).toBe(role);
    same();
    expect(scaledBy(app, 'call-window-collapse')).toHaveLength(1);
    await press(app, 'call-window-collapse');
    expect(hasTestId(app, 'call-window-open')).toBe(true);
    // Every speaker has a name of another length: the capsule changes its width and never its scale.
    expect(scaledBy(app, 'call-window-open')).toHaveLength(0);
    same();
    await press(app, 'call-window-open');
    await press(app, 'lesson-call');
    expect(app.path()).toBe('/call/les_live');
    expect(hasTestId(app, 'call-full')).toBe(true);
    same();

    await press(app, 'call-leave');
    expect(app.path()).toBe('/student/lesson');
    expect(cameras(app)).toHaveLength(0);
    expect(hasTestId(app, 'call-window')).toBe(false);
  });

  it('a phone without the permission is told where to allow the camera, and may enter without it', async () => {
    const app = await check(({ mock }) => mock.controls.set('callDevices', { camera: 'denied', mic: null }));
    expect(hasTestId(app, 'call-problem')).toBe(true);
    // Never the words about Safari. An iPhone asks once in its life: the settings; Android may be asked again after the first refusal.
    expect(visibleText(app)).toContain('Разрешить камеру — в настройках телефона.');
    expect(visibleText(app)).toContain(Platform.OS === 'ios' ? 'Открыть настройки' : 'Повторить');
    expect(visibleText(app)).toContain('Войти без камеры');
    expect(cameras(app)).toHaveLength(0);
    await press(app, 'call-join');
    await app.advance(2_000);
    expect(hasTestId(app, 'call-minimize')).toBe(true);
    await press(app, 'call-problem-hide');
    expect(hasTestId(app, 'call-problem')).toBe(false);
  });

  // 102, call-names: on the whiteboard of this lesson she is «Полина М.», and in the call beside it she was «Полина Морозова».
  it('a pupil reads the others as on the whiteboard and the teacher whole; the teacher reads whole names', async () => {
    const plain = (text: string) => text.replaceAll('\u00a0', ' ');
    const app = await check();
    expect(plain(textOf(byTestId(app, 'call-people') as HostNode))).toBe('В звонке: Анна Петрова, Полина М.');
    await ready(app);
    await press(app, 'call-join');
    await app.advance(5_000);
    const spoken = all(root(app), (node) => typeof node.props.accessibilityLabel === 'string').map((node) => plain(String(node.props.accessibilityLabel)));
    expect(spoken.some((label) => label.includes('Полина М.'))).toBe(true);
    expect([...spoken, visibleText(app)].some((text) => text.includes('Морозова'))).toBe(false);
    await app.unmount();

    const teacher = await launch({ as: 'teacher@example.com', url: '/call/les_live', device: (state) => void (state.picker.cameraPermission = true) });
    await teacher.advance(2_500);
    expect(plain(textOf(byTestId(teacher, 'call-people') as HostNode))).toContain('Артём Кузнецов');
  });

  it('behind the biometric lock nothing opens: the camera, the question for it and the way back wait for the unlock', async () => {
    const app = await launch({
      as: 'artem@example.com',
      url: '/call/les_live',
      storage: { ...SEEN_AND_HEARD, 'shbz-app-device': JSON.stringify({ biometricLock: true }) },
      device: (state) => {
        state.picker.cameraPermission = true;
        state.biometrics.nextResult = { success: false, error: 'user_cancel' };
      },
    });
    await app.advance(3_000);
    expect(app.path()).toBe('/call/les_live');
    expect(hasTestId(app, 'lock-screen')).toBe(true);
    expect(cameras(app)).toHaveLength(0);
    expect(all(root(app), (node) => node.props.testID === 'call-full')).toHaveLength(0);

    device().biometrics.nextResult = { success: true };
    await press(app, 'lock-unlock');
    await app.advance(1_500);
    expect(hasTestId(app, 'lock-screen')).toBe(false);
    expect(hasTestId(app, 'call-join')).toBe(true);
    expect(cameras(app)).toHaveLength(1);
  });

  it('a return that fails in the window opens the page with the reason and «Повторить», and does not lose the call', async () => {
    const app = await check();
    await ready(app);
    await press(app, 'call-join');
    await app.advance(2_000);
    await press(app, 'call-minimize');
    await app.rntl.act(async () => void app.mock.controls.callEvent('lose'));
    await app.advance(500);
    expect(hasTestId(app, 'call-window-end')).toBe(true);
    app.mock.controls.set('callNextJoin', 'network');
    await press(app, 'call-return');
    await app.advance(3_000);
    expect(app.path()).toBe('/call/les_live');
    expect(visibleText(app)).toContain('Сеть не пускает в звонок');
    expect(visibleText(app)).toContain('Повторить');
    await press(app, 'call-join');
    await app.advance(3_000);
    expect(hasTestId(app, 'call-minimize')).toBe(true);
    expect(visibleText(app)).not.toContain('Сеть не пускает в звонок');
  });

  it('the same when the page was minimised on the way in: the window tells why and offers one more try', async () => {
    const stored = { lessonId: 'les_live', title: 'Занятие', role: 'student', userId: 'usr_artem', at: Date.parse(T0) - 60_000 };
    const app = await launch({ as: 'artem@example.com', url: '/student/lesson', storage: { 'shbz-call': JSON.stringify(stored) }, device: (state) => void (state.picker.cameraPermission = true) });
    await app.advance(1_000);
    app.mock.controls.set('latency', { minMs: 4_000, maxMs: 4_000 });
    app.mock.controls.set('callNextJoin', 'network');
    await press(app, 'lesson-call');
    await press(app, 'call-minimize');
    await app.advance(6_000);
    expect(app.path()).toBe('/student/lesson');
    expect(hasTestId(app, 'call-window')).toBe(true);
    expect(visibleText(app)).toContain('Сеть не пускает в звонок');
    await press(app, 'call-problem-action');
    await app.advance(6_000);
    expect(hasTestId(app, 'call-window')).toBe(true);
    expect(visibleText(app)).not.toContain('Сеть не пускает в звонок');
  });

  it('a call that has ended here does not hide the one that is open: the button of the lesson opens the check', async () => {
    const app = await check();
    await ready(app);
    await press(app, 'call-join');
    await app.advance(2_000);
    await press(app, 'call-minimize');
    await app.rntl.act(async () => void app.mock.controls.callEvent('finished'));
    // The end stays in its window until the server has said that the call is open after all.
    await app.advance(3_000);
    expect(hasTestId(app, 'call-window-end')).toBe(true);
    await press(app, 'lesson-call');
    await app.advance(2_000);
    expect(app.path()).toBe('/call/les_live');
    expect(hasTestId(app, 'call-end')).toBe(false);
    expect(hasTestId(app, 'call-join')).toBe(true);
  });

  it('leaving the check turns the camera off at once', async () => {
    const app = await check();
    await ready(app);
    await press(app, 'call-back');
    expect(app.path()).toBe('/student/lesson');
    expect(cameras(app)).toHaveLength(0);
    expect(hasTestId(app, 'call-full')).toBe(false);
  });

  it('the end of the call for everyone is said on its page, and the page goes with it', async () => {
    const app = await check();
    await ready(app);
    await press(app, 'call-join');
    await app.advance(2_000);
    await app.rntl.act(async () => void app.mock.controls.callEvent('finished'));
    await app.advance(500);
    expect(hasTestId(app, 'call-end')).toBe(true);
    expect(visibleText(app)).toContain('Звонок завершён.');
    expect(cameras(app)).toHaveLength(0);
  });
});
