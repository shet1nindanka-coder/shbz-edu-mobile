// The video call in the running app, on the phone's side (docs/spec/95-sync-lesson-call.md §3.8.2): one host draws it, so
// the own camera is ONE view from the check before the call to its end — a second one would be a black picture and a
// blinking light on every minimise. What the screens look like is checked by eye on the web export.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, visibleText } from './support/drive';
import { currentApp, launch, type AppHandle } from './support/launch';
import { all, type HostNode } from './support/tree';

// A phone, not a simulator: that one has no camera at all.
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

/** The host view of `expo-camera`: only it has `facing`. */
const cameras = (app: AppHandle): HostNode[] => all(root(app), (node) => typeof node.type === 'string' && 'facing' in node.props);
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

/** The way of a student: the lesson, the button, the check. */
async function check(arrange?: (app: Pick<AppHandle, 'mock'>) => void): Promise<AppHandle> {
  const app = await launch({ as: 'artem@example.com', url: '/student/lesson', device: (state) => void (state.picker.cameraPermission = true), arrange });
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
    same();
    await press(app, 'call-window-collapse');
    expect(hasTestId(app, 'call-window-open')).toBe(true);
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
    // An iPhone asks once in its life: the settings, not «Повторить», and never the words about Safari.
    expect(visibleText(app)).toContain('Разрешить камеру — в настройках телефона.');
    expect(visibleText(app)).toContain('Открыть настройки');
    expect(visibleText(app)).toContain('Войти без камеры');
    expect(cameras(app)).toHaveLength(0);
    await press(app, 'call-join');
    await app.advance(2_000);
    expect(hasTestId(app, 'call-minimize')).toBe(true);
    await press(app, 'call-problem-hide');
    expect(hasTestId(app, 'call-problem')).toBe(false);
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
