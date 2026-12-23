// Teacher screens, part 3: the teacher with nothing, the second owner (isolation, no realtime), and
// entities that do not exist.
import { describe, expect, it } from '@jest/globals';

import { hasTestId, visit } from './support/drive';
import type { PersonaLogin } from './support/launch';

const ANNA = 'teacher@example.com';

const LISTS: [string, string][] = [
  ['teacher.home', '/teacher'],
  ['teacher.students', '/teacher/students'],
  ['planner.lessons', '/teacher/lessons'],
  ['planner.drafts', '/teacher/homework-plans'],
  ['calls.list', '/teacher/calls'],
  ['content.topics', '/teacher/topics'],
  ['planner.schedule', '/teacher/schedule'],
  ['planner.lessonNew (target chooser)', '/teacher/lessons/new'],
];

/** 92 §4: five dock items for every teacher, no «ещё». */
async function dockItems(as: PersonaLogin): Promise<void> {
  const app = await visit({ as, url: '/teacher' });
  for (const id of ['dock-overview', 'dock-topics', 'dock-students', 'dock-lessons', 'dock-schedule']) expect(hasTestId(app, id)).toBe(true);
  expect(hasTestId(app, 'dock-more')).toBe(false);
}

describe('teacher screens as teacher3@example.com (empty states)', () => {
  it.each(LISTS)('%s  %s', async (_screen, url) => {
    await visit({ as: 'teacher3@example.com', url });
  });

  it('(dock)  the five sections of the dock over /teacher', () => dockItems('teacher3@example.com'));
});

describe('teacher screens as teacher2@example.com (second owner, realtime refused)', () => {
  it.each(LISTS)('%s  %s', async (_screen, url) => {
    await visit({ as: 'teacher2@example.com', url });
  });

  it('(dock)  the five sections of the dock over /teacher', () => dockItems('teacher2@example.com'));

  // Students are shared (92 R1): every student card opens for every teacher; «les_live» is co-led by Игорь.
  it.each(['/teacher/students/usr_sofia', '/teacher/students/usr_sofia/assign', '/teacher/students/usr_sofia/lessons', '/teacher/students/usr_ilya/review', '/teacher/lessons/les_igor_1', '/teacher/lessons/les_live'])('%s', async (url) => {
    await visit({ as: 'teacher2@example.com', url });
  });

  // Lessons and drafts stay their leaders' own.
  it.each(['/teacher/lessons/les_g4', '/teacher/homework-plans/hp_ready'])("another teacher's %s is the 404 shell", async (url) => {
    await visit({ as: 'teacher2@example.com', url, expectNotFound: true });
  });
});

describe('teacher screens: entities that do not exist', () => {
  it.each(['/teacher/students/usr_nobody', '/teacher/topics/top_nothing', '/teacher/topics/top_linear/numbers/999', '/teacher/lessons/les_nothing', '/teacher/homework-plans/hp_nothing'])(
    '%s is the 404 shell',
    async (url) => {
      await visit({ as: ANNA, url, expectNotFound: true });
    },
  );

  it('planner.draftNew without a source is the student chooser, of an unknown student the 404 shell (98 §5.1)', async () => {
    await visit({ as: ANNA, url: '/teacher/homework-plans/new' });
    await visit({ as: ANNA, url: '/teacher/homework-plans/new?studentId=usr_nope', expectNotFound: true });
  });

  it("a developer's route does not exist for a teacher: the app opens the teacher's home", async () => {
    await visit({ as: ANNA, url: '/developer/panel', expectPath: '/teacher' });
  });
});
