// `useOpenedFrom` on the real route tree: the lesson board is replaced by a probe that says what the hook gave it.
import { expect, it, jest } from '@jest/globals';

import type { AppLink } from '@/navigation';

import { byTestId, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf } from './support/tree';

jest.mock('@/screens/planner/PlannerLessonBoardScreen', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { createElement } = require('react') as typeof import('react');
  const { Text } = require('react-native') as typeof import('react-native');
  return {
    PlannerLessonBoardScreen: function Probe() {
      const { useOpenedFrom } = require('@/navigation') as typeof import('@/navigation');
      return createElement(Text, { testID: 'opened-from' }, useOpenedFrom() ?? 'nothing');
    },
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
});

const LESSON: AppLink = { screen: 'planner.lessonBoard', lessonId: 'les_g4' };

async function open(app: AppHandle, link: AppLink): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { navigateTo } = require('@/navigation') as typeof import('@/navigation');
  await app.rntl.act(async () => {
    navigateTo(link, 'TEACHER');
  });
  await app.settle();
}

const answer = (app: AppHandle) => textOf(byTestId(app, 'opened-from')!);

it('names the page of the dock the lesson was opened from', async () => {
  const app = await visit({ as: 'teacher@example.com', url: '/teacher/schedule' });
  await open(app, LESSON);
  expect(answer(app)).toBe('planner.schedule');
  await open(app, { screen: 'planner.lessons' });
  await open(app, LESSON);
  expect(answer(app)).toBe('planner.lessons');
});

it('a lesson that has replaced the screen it was made on was opened from the page under that screen', async () => {
  const app = await visit({ as: 'teacher@example.com', url: '/teacher/lessons' });
  await open(app, { screen: 'planner.lessonNew' });
  await app.rntl.act(async () => {
    app.router.replace('/teacher/lessons/les_g4');
  });
  await app.settle();
  expect(answer(app)).toBe('planner.lessons');
});

it('is null over another pushed screen', async () => {
  const app = await visit({ as: 'teacher@example.com', url: '/teacher/students' });
  await open(app, { screen: 'teacher.student.about', studentId: 'usr_ilya' });
  await open(app, LESSON);
  expect(answer(app)).toBe('nothing');
});
