// The pictures of the demo call on the phone's side (docs/spec/95-sync-lesson-call.md §3.4.4): the own camera is a view of
// `expo-camera` that the engine opens, turns and closes; a scripted person is a bundled picture. The rules of the engine
// itself are in tests/call-engine.test.ts.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';

import { OwnCamera } from '@/services/call/demo/own-camera';
import { createOwnCameraView } from '@/services/call/demo/own-camera-view';
import { PosterSource, POSTER_HIGH_SIDE, POSTER_LOW_SIDE } from '@/services/call/demo/poster-source';
import { createPosterView } from '@/services/call/demo/poster-video';

import { all, type HostNode } from './support/tree';

/** The host view of a native component by a prop only it has. */
function hostWith(screen: { root: unknown }, prop: string): HostNode | null {
  const root = screen.root as HostNode | null;
  return root ? (all(root, (node) => typeof node.type === 'string' && prop in node.props)[0] ?? null) : null;
}
const say = (node: HostNode | null, event: string, nativeEvent: object = {}) =>
  act(async () => (node?.props[event] as (event: object) => void)({ nativeEvent }));

afterEach(() => void jest.useRealTimers());

describe('the own camera', () => {
  async function opened() {
    const camera = new OwnCamera();
    const View = createOwnCameraView(camera);
    const screen = await render(<View quality="high" />);
    const view = () => hostWith(screen, 'facing');
    return { camera, screen, view };
  }

  it('is mounted while the engine wants it, and frees the camera only when the view has gone', async () => {
    const { camera, screen, view } = await opened();
    expect(view()).toBeNull();
    let started = false;
    await act(async () => void camera.open('user').then(() => (started = true)));
    expect(view()?.props).toMatchObject({ facing: 'front', mode: 'picture', ratio: '4:3', animateShutter: false });
    expect(started).toBe(false);
    await say(view(), 'onCameraReady');
    expect(started).toBe(true);
    let free = false;
    await act(async () => void camera.close().then(() => (free = true)));
    expect(view()).toBeNull();
    expect(free).toBe(true);
    await screen.unmount();
  });

  it('turns over in the same view; an iPhone says so with its list of lenses', async () => {
    const { camera, screen, view } = await opened();
    await act(async () => void camera.open('user'));
    await say(view(), 'onCameraReady');
    const before = view();
    let turned = false;
    await act(async () => void camera.turn('environment').then(() => (turned = true)));
    expect(view()?.props.facing).toBe('back');
    expect(view()).toBe(before);
    await say(view(), 'onAvailableLensesChanged', { lenses: [] });
    expect(turned).toBe(true);
    await screen.unmount();
  });

  it('a camera that does not start is a busy one', async () => {
    const { camera, screen, view } = await opened();
    const failed = jest.fn();
    await act(async () => void camera.open('user').catch((error: { kind: string }) => failed(error.kind)));
    await say(view(), 'onMountError', { message: 'Camera could not be started' });
    expect(failed).toHaveBeenCalledWith('busy');
    await screen.unmount();
  });
});

describe('a scripted person', () => {
  it('sends the size that was asked for, a small one over a weak link, and none when nobody looks', async () => {
    const source = new PosterSource('usr_anna:camera', { video: { key: 'room' }, weak: false, frozen: false });
    const Poster = createPosterView(source);
    const onSize = jest.fn();
    const screen = await render(<Poster quality="high" onSize={onSize} />);
    const load = () => say(hostWith(screen, 'onLoad'), 'onLoad', { source: { url: '', width: 1, height: 1 }, cacheType: 'memory' });
    await load();
    expect(onSize).toHaveBeenLastCalledWith(POSTER_HIGH_SIDE);
    await act(async () => source.update({ weak: true }));
    await load();
    expect(onSize).toHaveBeenLastCalledWith(POSTER_LOW_SIDE);
    await screen.rerender(<Poster quality="off" onSize={onSize} />);
    expect(screen.toJSON()).toBeNull();
    await screen.unmount();
  });

  it('says that the picture has stopped after four seconds, and that it moves again', async () => {
    jest.useFakeTimers();
    const source = new PosterSource('usr_anna:camera', { video: { key: 'photo1', sideways: true }, weak: false, frozen: false });
    const Poster = createPosterView(source);
    const onFrozen = jest.fn();
    const screen = await render(<Poster quality="low" onFrozen={onFrozen} />);
    await act(async () => source.update({ frozen: true }));
    await act(async () => void jest.advanceTimersByTime(3_999));
    expect(onFrozen).not.toHaveBeenCalled();
    await act(async () => void jest.advanceTimersByTime(1));
    expect(onFrozen).toHaveBeenLastCalledWith(true);
    await act(async () => source.update({ frozen: false }));
    expect(onFrozen).toHaveBeenLastCalledWith(false);
    await screen.unmount();
  });
});
