// The React half of the one lesson call (docs/spec/95-sync-lesson-call.md §3.8.3, §3.4.5, §3.4.6, §7.1): what the app tells
// it — who is signed in, the background, the lock — and what it gives back: the camera to a photo, the counter of the
// button. The rules themselves are in tests/call-session.test.ts.
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { qk } from '@/api';
import type { LessonCallPage } from '@/api/types';
import { LessonCallProvider, useLessonCall, type LessonCallValue } from '@/providers/call-provider';
import { getQueryClient } from '@/providers/query';
import { CALL_LEFT_REFRESH_MS, type CallEngine, type CallSnapshot } from '@/services/call';
import { borrowCamera } from '@/services/camera';
import { setOverlayCover } from '@/ui';

import { setAppState } from './support/fakes';

const mockLog: string[] = [];
type MockSession = { status: string; user: { id: string } | null; legal: { gate: 'ok' | 'accept' } };
const mockSignedIn: MockSession = { status: 'signedIn', user: { id: 'usr_artem' }, legal: { gate: 'ok' } };
let mockSession: MockSession = mockSignedIn;
let engine: CallEngine & { to(patch: Partial<CallSnapshot>): void };

function mockEngine(input: { lessonId: string; role: string }) {
  mockLog.push(`engine ${input.lessonId} ${input.role}`);
  let snapshot = { status: 'preview', ended: null } as CallSnapshot;
  const listeners = new Set<() => void>();
  engine = {
    lessonId: input.lessonId,
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    prepare: async () => void mockLog.push('prepare'),
    join: async () => void mockLog.push('join'),
    dispose: () => void mockLog.push('dispose'),
    setForeground: (foreground: boolean) => void mockLog.push(foreground ? 'camera back' : 'camera off'),
    suspendCamera: async () => {
      mockLog.push('lent');
      return () => void mockLog.push('returned');
    },
    to: (patch: Partial<CallSnapshot>) => {
      snapshot = { ...snapshot, ...patch };
      listeners.forEach((listener) => listener());
    },
  } as unknown as typeof engine;
  return engine;
}

jest.mock('@/providers/services', () => ({
  getAppRuntime: () => ({
    createCallEngine: mockEngine,
    storage: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
  }),
}));
jest.mock('@/providers/session-provider', () => ({ useSession: () => mockSession }));

const LESSON = { lessonId: 'les_live', title: 'Математика, среда 18:00', role: 'student' } as const;
let value: LessonCallValue;

function Probe() {
  const current = useLessonCall();
  useEffect(() => {
    value = current;
  });
  return <Text>{current.call ? current.call.title : 'no call'}</Text>;
}

const tree = () => (
  <LessonCallProvider>
    <Probe />
  </LessonCallProvider>
);

beforeEach(() => {
  mockLog.length = 0;
  mockSession = mockSignedIn;
  getQueryClient().clear();
});

afterAll(() => getQueryClient().clear());

describe('LessonCallProvider', () => {
  it('without a call it does nothing', async () => {
    const screen = await render(tree());
    await act(async () => setAppState('background'));
    await act(async () => setAppState('active'));
    (await borrowCamera())();
    expect(screen.getByText('no call')).toBeTruthy();
    expect(mockLog).toEqual([]);
    await screen.unmount();
  });

  it('opens a call and lends its camera until it is closed', async () => {
    const screen = await render(tree());
    await act(async () => value.open(LESSON));
    expect(screen.getByText(LESSON.title)).toBeTruthy();
    const giveBack = await borrowCamera();
    giveBack();
    await act(async () => value.close());
    (await borrowCamera())();
    expect(mockLog).toEqual(['engine les_live student', 'prepare', 'lent', 'returned', 'dispose']);
    await screen.unmount();
  });

  it('the camera follows the app, and waits behind the lock', async () => {
    const screen = await render(tree());
    await act(async () => value.setStage(LESSON.lessonId));
    await act(async () => value.open(LESSON));
    mockLog.length = 0;
    // Control Centre, a system question.
    await act(async () => setAppState('inactive'));
    await act(async () => setAppState('active'));
    expect(mockLog).toEqual([]);
    await act(async () => setAppState('background'));
    await act(async () => setOverlayCover(<Text>locked</Text>));
    await act(async () => setAppState('active'));
    expect(mockLog).toEqual(['camera off']);
    await act(async () => setOverlayCover(null));
    expect(mockLog).toEqual(['camera off', 'camera back']);
    await screen.unmount();
    expect(mockLog).toEqual(['camera off', 'camera back', 'dispose']);
  });

  it('after leaving, the counter does not count the viewer, and is read again a little later', async () => {
    jest.useFakeTimers();
    const key = qk('lessonCalls', 'getCall', LESSON.lessonId);
    const people = [{ id: 'usr_anna' }, { id: 'usr_artem' }];
    getQueryClient().setQueryData(key, { people, myDevice: 'abcd' });
    const screen = await render(tree());
    await act(async () => value.open(LESSON, { joinNow: true }));
    await act(async () => engine.to({ status: 'connected' }));
    expect(value.live).toBe(true);
    await act(async () => engine.to({ status: 'ended', ended: 'left' }));
    expect(value.live).toBe(false);
    const page = getQueryClient().getQueryData<LessonCallPage>(key);
    expect(page?.people.map((person) => person.id)).toEqual(['usr_anna']);
    expect(page?.myDevice).toBeNull();
    const isStale = () => getQueryClient().getQueryState(key)?.isInvalidated;
    await act(async () => void jest.advanceTimersByTime(CALL_LEFT_REFRESH_MS - 1));
    expect(isStale()).toBe(false);
    await act(async () => void jest.advanceTimersByTime(1));
    expect(isStale()).toBe(true);
    await screen.unmount();
    jest.useRealTimers();
  });

  // The rules of the platform stand in front of everything of the platform, a call included (100 §8.1).
  it.each([
    ['a sign-out', { status: 'signedOut', user: null, legal: { gate: 'ok' } }],
    ['the rules of the platform', { ...mockSignedIn, legal: { gate: 'accept' } }],
  ] satisfies [string, MockSession][])('%s ends the call', async (_what, next) => {
    const screen = await render(tree());
    await act(async () => value.open(LESSON));
    mockSession = next;
    await screen.rerender(tree());
    expect(screen.getByText('no call')).toBeTruthy();
    expect(mockLog).toContain('dispose');
    await screen.unmount();
  });
});
