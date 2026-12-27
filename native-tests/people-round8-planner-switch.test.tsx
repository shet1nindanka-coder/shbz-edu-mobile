// «Выбрать вручную» in a new lesson and a new homework on a phone: the form becomes the header of the list of numbers, another tree of the
// page. The eighth walk of the test people (docs/qa/round-08.md): with the press it stood at its top again, a screen and a half above.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSectionReveal } from '@/screens/planner/shared/use-section-reveal';
import { ThemeProvider } from '@/theme';
import { lightTheme } from '@/theme/theme';

const PHONE = { width: 402, height: 874 };

afterEach(() => {
  jest.restoreAllMocks();
});

describe('useSectionReveal (Игорь)', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, ...PHONE }, insets: { top: 0, right: 0, bottom: 0, left: 0 } }}>
      <ThemeProvider mode="light">{children}</ThemeProvider>
    </SafeAreaProvider>
  );

  it('opens on the section, once it is laid out; a page that opens by hand from the start opens at its top', async () => {
    const margin = lightTheme.space.md;
    /** The list begins at 190 of the window, the section 520 below the top of its content; it is as long as it has been drawn. */
    const page = { longest: 0, at: 0 };
    const scroll = {
      getInnerViewRef: () => ({}),
      measureInWindow: (done: (x: number, y: number) => void) => done(0, 190),
      scrollTo: jest.fn(({ y }: { y: number; animated: boolean }) => {
        page.at = Math.min(y, page.longest);
      }),
    };
    const section = {
      measureInWindow: (done: (x: number, y: number) => void) => done(0, 190 + 520 - page.at),
      measureLayout: (_content: unknown, done: (x: number, y: number) => void) => done(0, 520),
    };
    const frames: (() => void)[] = [];
    jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(() => run(0)));
    const nextFrame = () => act(async () => frames.splice(0).forEach((run) => run()));

    const hook = await renderHook(({ tree }: { tree: string }) => useSectionReveal(() => scroll as never, tree), { wrapper, initialProps: { tree: 'ai' } });
    hook.result.current.sectionRef.current = section as never;
    expect(frames).toHaveLength(0);
    await act(async () => hook.result.current.carry());
    await hook.rerender({ tree: 'manual' });
    // The header of the list is there, its rows are not yet: the page cannot stand so low.
    await nextFrame();
    expect(page.at).toBe(0);
    page.longest = 4000;
    await nextFrame();
    expect(page.at).toBe(520 - margin);
    await nextFrame();
    expect(frames).toHaveLength(0);
    expect(scroll.scrollTo.mock.calls.every(([to]) => to.animated === false)).toBe(true);

    // Without a press on the switch nothing moves.
    scroll.scrollTo.mockClear();
    await hook.rerender({ tree: 'ai' });
    expect(frames).toHaveLength(0);
    expect(scroll.scrollTo).not.toHaveBeenCalled();
  });
});
