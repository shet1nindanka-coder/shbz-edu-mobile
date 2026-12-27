// On the real route tree after the seventh walk of the test people (docs/qa/round-07.md): a section that was opened by its name tells its
// page so, and the lists of the developer say who leads each lesson.
import { describe, expect, it, jest } from '@jest/globals';

import type { AppLink } from '@/navigation';

import { byTestId, hasTestId, pressTestId, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@/screens/student/StudentTheoryScreen', () => {
  const { createElement, useState } = require('react') as typeof import('react');
  return {
    StudentTheoryScreen: function Probe() {
      const { useSectionOpened } = require('@/navigation') as typeof import('@/navigation');
      const { Screen, Text } = require('@/ui') as typeof import('@/ui');
      const [opened, setOpened] = useState(0);
      useSectionOpened('student.theory', () => setOpened((n) => n + 1));
      return createElement(Screen, null, createElement(Text, { testID: 'opened' }, String(opened)));
    },
  };
});

const plain = (text: string) => text.replaceAll('\u00a0', ' ');

describe('a section that was opened by its name (Илья, Кирилл)', () => {
  const navigation = () => require('@/navigation') as typeof import('@/navigation');
  const open = async (app: AppHandle, link: AppLink) => {
    await app.rntl.act(async () => {
      navigation().navigateTo(link, 'STUDENT');
    });
    await app.settle();
  };
  const back = async (app: AppHandle) => {
    await app.rntl.act(async () => {
      app.router.back();
    });
    await app.settle();
  };
  const opened = (app: AppHandle) => textOf(byTestId(app, 'opened')!);
  const NUMBER: AppLink = { screen: 'student.number', number: '204' };

  it('hears the dock under the page that lies over it, and says nothing of «Назад»', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/theory' });
    // Opened by its address, and pressed while it is in front: that is `useTabAgain`.
    await pressTestId(app, 'dock-theory');
    expect(opened(app)).toBe('0');
    await open(app, NUMBER);
    expect(app.path()).toMatch(/^\/student\/numbers\/204/);
    await back(app);
    expect(app.path()).toBe('/student/theory');
    expect(opened(app)).toBe('0');
    await open(app, NUMBER);
    await pressTestId(app, 'dock-theory');
    expect(app.path()).toBe('/student/theory');
    expect(opened(app)).toBe('1');
    // From another section, and from a page over another section.
    await pressTestId(app, 'dock-overview');
    await pressTestId(app, 'dock-theory');
    expect(opened(app)).toBe('2');
    await pressTestId(app, 'dock-overview');
    await open(app, NUMBER);
    await pressTestId(app, 'dock-overview');
    expect(app.path()).toBe('/student');
    await pressTestId(app, 'dock-theory');
    expect(opened(app)).toBe('3');
  });
});

describe('the lessons of everybody, for the developer', () => {
  it('a row ends with who leads the lesson, for him alone', async () => {
    const captions = (app: AppHandle) =>
      all(app.screen.container as unknown as HostNode, (part) => typeof part.props.testID === 'string' && part.props.testID.startsWith('lesson-open-')).map((row) => plain(textOf(row)));
    const developer = await visit({ as: 'dev@example.com', url: '/developer/lessons' });
    expect(hasTestId(developer, 'lessons-compose')).toBe(true);
    const rows = captions(developer);
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.filter((row) => !/ведёт |без ведущего/.test(row))).toEqual([]);
    const teacher = await visit({ as: 'teacher@example.com', url: '/teacher/lessons' });
    expect(captions(teacher).filter((row) => /ведёт |без ведущего/.test(row))).toEqual([]);
  });
});
