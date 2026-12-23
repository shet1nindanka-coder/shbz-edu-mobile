// Regressions of the planner, groups, calls and statistics areas, driven through the UI on the mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { hasTestId, pressTestId, tap, visibleText, visit, wait } from './support/drive';
import { pickLessonStartToday } from './support/planner';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

describe('statistics: the period and the sort of a link', () => {
  it('opens the linked period with the teachers sorted by the linked column', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics?period=prev-week&sort=calls' });
    const text = visibleText(app);
    expect(text).toContain('Прошлая неделя');
    // The sort's column name stands on the sort button.
    expect(text).toContain('Звонков родителям');
  });

  it('an old link («30 дней», the lessons sort) opens this month by homework', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics?period=30d&sort=lessons' });
    const text = visibleText(app);
    expect(text).toContain('Этот месяц');
    expect(text).toContain('Выдано ДЗ');
  });

  it('a picked period is written into the address, this month drops it, and the picked sort goes along', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    expect(await pressTestId(app, 'stats-sort-open')).toBe(true);
    expect(await pressTestId(app, 'stats-sort-calls')).toBe(true);
    expect(visibleText(app)).toContain('Звонков родителям');

    expect(await tap(app, '#stats-period')).toBe(true);
    expect(await tap(app, '#stats-period-prev-month')).toBe(true);
    await wait(app, 2_000, 'statistics of the last month');
    expect(app.path()).toContain('period=prev-month');
    expect(app.path()).toContain('sort=calls');
    expect(visibleText(app)).toContain('Прошлый месяц');

    expect(await tap(app, '#stats-period')).toBe(true);
    expect(await tap(app, '#stats-period-month')).toBe(true);
    await wait(app, 2_000, 'statistics of this month');
    expect(app.path()).not.toContain('period=');
    expect(app.path()).toContain('sort=calls');
    expect(visibleText(app)).toContain('Этот месяц');
  });

  it('own dates are two days of the same sheet and go into the address', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    expect(await tap(app, '#stats-period')).toBe(true);
    expect(hasTestId(app, 'stats-period-custom-fields')).toBe(false);
    expect(await tap(app, '#stats-period-custom')).toBe(true);
    expect(hasTestId(app, 'stats-period-from')).toBe(true);
    expect(await tap(app, '#stats-period-apply')).toBe(true);
    await wait(app, 2_000, 'statistics of the picked days');
    expect(app.path()).toMatch(/period=custom&from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}/);
    expect(visibleText(app)).toContain('Свои даты');
  });

  it("a student who needs attention: his way through the topics, then the developer's student card", async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    expect(await pressTestId(app, 'stats-student-usr_kirill')).toBe(true);
    expect(hasTestId(app, 'stats-journey-body')).toBe(true);
    expect(await pressTestId(app, 'stats-journey-card')).toBe(true);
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
