// Regressions of the planner, groups, calls and statistics areas, driven through the UI on the mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { hasTestId, pressTestId, tap, visibleText, visit, wait } from './support/drive';
import { pickLessonStartToday } from './support/planner';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

// SYNC-TODO(developer): the statistics are a placeholder until their third version is built (95-sync-developer §3.6.1);
// these cases describe the second one and are rewritten with it.
describe.skip('statistics: the period and the sort of a link', () => {
  it('opens the 30 days with the teachers sorted by the linked column', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics?period=30d&sort=calls' });
    expect(hasTestId(app, 'stats-pulse')).toBe(true);
    const text = visibleText(app);
    expect(text).toContain('Последние 30 дней');
    // The sort's column name stands next to the sort button.
    expect(text).toContain('Звонков родителям');
  });

  it('the period switch writes ?period=30d, the week drops it, and the picked sort goes along', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    expect(visibleText(app)).toContain('Неделя с');
    expect(await pressTestId(app, 'stats-sort-open')).toBe(true);
    expect(await pressTestId(app, 'stats-sort-calls')).toBe(true);
    expect(visibleText(app)).toContain('Звонков родителям');

    expect(await tap(app, 'tab:30 дней')).toBe(true);
    await wait(app, 2_000, 'statistics of 30 days');
    expect(app.path()).toContain('period=30d');
    expect(app.path()).toContain('sort=calls');
    expect(visibleText(app)).toContain('Последние 30 дней');

    expect(await tap(app, 'tab:Эта неделя')).toBe(true);
    await wait(app, 2_000, 'statistics of the week');
    expect(app.path()).not.toContain('period=');
    expect(visibleText(app)).toContain('Неделя с');
  });

  it('a risk row opens the developer\'s student card', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    expect(await pressTestId(app, 'stats-risk-usr_kirill')).toBe(true);
    await wait(app, 1_000, 'student card');
    expect(app.path()).toBe('/developer/students/usr_kirill');
  });
});

describe('creating a lesson after the form was left', () => {
  it('does not replace the screen the teacher went back to', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_timur/lessons' });
    await app.open('/teacher/lessons/new?studentId=usr_timur');
    expect(app.path()).toContain('/teacher/lessons/new');
    // Every lesson start needs a time (93-sync-lessons §2.5.3), or the button stays off.
    await pickLessonStartToday(app, '#lesson-new-starts-at');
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
