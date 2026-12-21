// Regressions of the planner, groups, calls and statistics areas, driven through the UI on the mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { hasTestId, visit, wait } from './support/drive';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

// The statistics deep-link cases (?view= / ?studentId=) went with the old statistics page (94 R23).
// SYNC-TODO(developer): native cases for the new statistics page (?period= / ?sort=).

describe('creating a lesson after the form was left', () => {
  it('does not replace the screen the teacher went back to', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_timur/lessons' });
    await app.open('/teacher/lessons/new?studentId=usr_timur');
    expect(app.path()).toContain('/teacher/lessons/new');
    const create = jest.spyOn(app.runtime.api.planner, 'createLesson');
    // Submit and leave before the (simulated) server has answered.
    const submit = app.screen.getByTestId('lesson-new-submit');
    await app.rntl.act(async () => {
      app.rntl.fireEvent.press(submit);
      app.router.back();
    });
    await wait(app, 5_000, 'lesson create resolved after the form was left');
    expect(create).toHaveBeenCalledTimes(1);
    expect(app.path()).toBe('/teacher/students/usr_timur/lessons');
  });
});

describe('group forms submitted from the keyboard', () => {
});
