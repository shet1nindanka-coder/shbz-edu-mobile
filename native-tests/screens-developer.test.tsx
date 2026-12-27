// Every developer screen, opened by deep link on a cold start.
import { describe, expect, it } from '@jest/globals';

import { byTestId, fill, tap, visibleText, visit, wait } from './support/drive';

const DEV = 'dev@example.com';
const TOPICS = ['top_linear', 'top_quadratic', 'top_derivative', 'top_log', 'top_systems', 'top_empty', 'top_word', 'top_exp'];
const PANEL_TABS = ['status', 'actions', 'broadcast', 'settings'];

describe('developer screens as dev@example.com', () => {
  it.each([
    ['content.topics', '/developer/topics'],
    ['developer.accounts', '/developer/accounts'],
    ['calls.list', '/developer/calls'],
    ['calls.list with a student to flash', '/developer/calls?studentId=usr_kirill'],
    ['stats.main', '/developer/panel/statistics'],
    ['developer.panel', '/developer/panel'],
    ['developer.journal', '/developer/panel/journal'],
    ['developer.journal filtered', '/developer/panel/journal?outcome=failed&days=7'],
    ['planner.lessons', '/developer/lessons'],
    ['planner.drafts', '/developer/homework-plans'],
    ['planner.schedule', '/developer/schedule'],
    ['planner.lessonBoard', '/developer/lessons/les_live'],
    ['planner.lessonBoard of an open lesson nobody leads', '/developer/lessons/les_open_free'],
  ])('%s  %s', async (_screen, url) => {
    await visit({ as: DEV, url });
  });

  it.each(PANEL_TABS)('developer.panel  /developer/panel?tab=%s', async (tab) => {
    await visit({ as: DEV, url: `/developer/panel?tab=${tab}` });
  });

  it.each(TOPICS)('content.topic  /developer/topics/%s', async (topicId) => {
    await visit({ as: DEV, url: `/developer/topics/${topicId}` });
  });

  it.each(TOPICS)('content.topicEdit  /developer/topics/%s/edit', async (topicId) => {
    await visit({ as: DEV, url: `/developer/topics/${topicId}/edit` });
  });

  it.each([['top_linear', '118'], ['top_quadratic', '204'], ['top_log', '010207'], ['top_word', '501'], ['top_derivative', '301']])('content.number  /developer/topics/%s/numbers/%s', async (topicId, number) => {
    await visit({ as: DEV, url: `/developer/topics/${topicId}/numbers/${number}` });
  });
});

describe('developer screens: entities that do not exist', () => {
  it.each(['/developer/topics/top_nothing', '/developer/topics/top_nothing/edit', '/developer/topics/top_linear/numbers/999'])('%s is the 404 shell', async (url) => {
    await visit({ as: DEV, url, expectNotFound: true });
  });

  it("a student's route does not exist for a developer: the app opens the developer's home", async () => {
    await visit({ as: DEV, url: '/student/homeworks', expectPath: '/developer/topics' });
  });
});

// ───────────────────────────── the flows of 91-sync-developer ─────────────────────────────

describe('developer flows synced with the site', () => {
  it('accounts: the header switches to «Звонки», the list searches inside the tab and filters show removable chips', async () => {
    const app = await visit({ as: DEV, url: '/developer/accounts' });
    expect(byTestId(app, 'section-title-switch-calls.list')).not.toBeNull();
    expect(byTestId(app, 'accounts-toolbar-search')).not.toBeNull();
    // The landing is the developer's «★ Избранные» (93-sync-developer §3.6), as on the site.
    expect(byTestId(app, 'account-student-usr_kirill')).not.toBeNull();
    // No owner picker and no teacher binding anywhere in the create form.
    expect(visibleText(app)).not.toMatch(/Учитель ученика|Без учителя/);

    // The search applies after the debounce; it stays inside the students' tab.
    expect(await fill(app, '#accounts-toolbar-search', 'Илья')).toBe(true);
    await wait(app, 2000, 'debounced search');
    // The button says how many its tab has, so of a search it says nothing (round 7).
    expect(String(byTestId(app, 'accounts-toolbar-open')?.props.accessibilityLabel)).toMatch(/Ученики$/);
    expect(byTestId(app, 'account-student-usr_ilya')).not.toBeNull();
    expect(byTestId(app, 'account-student-usr_maria')).toBeNull();

    // A filter from the sheet becomes a chip under the row; removing it gives the list back.
    expect(await tap(app, '#accounts-toolbar-open')).toBe(true);
    await wait(app, 500, 'open the sheet');
    expect(await tap(app, '#accounts-toolbar-option-activity-active')).toBe(true);
    await wait(app, 2000, 'apply the filter');
    // How many are found with the search and the filter stands on the filter.
    expect(String(byTestId(app, 'accounts-toolbar-chip-activity')?.props.accessibilityLabel)).toMatch(/, \d+$/);
    await tap(app, '#accounts-toolbar-done');
    await wait(app, 500, 'close the sheet');
    expect(await tap(app, '#accounts-toolbar-chip-activity')).toBe(true);
    await wait(app, 2000, 'remove the chip');
    expect(byTestId(app, 'accounts-toolbar-chip-activity')).toBeNull();
  });

  it('accounts: the teachers tab lists teachers with their lessons; the search is kept', async () => {
    const app = await visit({ as: DEV, url: '/developer/accounts' });
    await tap(app, '#accounts-toolbar-open');
    await wait(app, 500, 'open the sheet');
    expect(await tap(app, '#accounts-toolbar-option-role-teachers')).toBe(true);
    await wait(app, 2000, 'switch to teachers');
    await tap(app, '#accounts-toolbar-done');
    await wait(app, 500, 'close the sheet');
    expect(byTestId(app, 'account-student-usr_ilya')).toBeNull();
    expect(byTestId(app, 'account-teacher-usr_anna')).not.toBeNull();
  });

  it('journal: the section title switch, the people search and the «Выгрузить» menu', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/journal' });
    expect(byTestId(app, 'section-title-switch')).not.toBeNull();
    expect(byTestId(app, 'section-segments')).toBeNull();
    expect(byTestId(app, 'journal-toolbar-search')).not.toBeNull();
    expect(await tap(app, '#journal-export-open')).toBe(true);
    await wait(app, 500, 'open the export menu');
    expect(byTestId(app, 'journal-export')).not.toBeNull();
  });

  it('topic editor: a typed statement waits unsaved — after «Назад» and the save of the topic — and a save clears it (98 R31)', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics/top_systems/edit' });
    expect(await tap(app, 'tab:Условия и ответы')).toBe(true);
    await wait(app, 500, 'the list of numbers');
    expect(await tap(app, '#answers-number-401')).toBe(true);
    await wait(app, 2000, 'open the number');
    expect(await fill(app, '#latex-condition-input', 'Решите $x + y = 5$')).toBe(true);
    await wait(app, 300, 'typed');
    expect(await tap(app, '#detail-app-bar-back')).toBe(true);
    await wait(app, 2000, 'back to the editor');
    expect(String(byTestId(app, 'answers-number-401')?.props.accessibilityLabel)).toBe('Открыть номер 401. Условие не сохранено');

    expect(await tap(app, 'tab:Тема')).toBe(true);
    await wait(app, 500, 'the form');
    expect(await fill(app, '#edit-description', 'Новое описание')).toBe(true);
    expect(await tap(app, '#edit-save')).toBe(true);
    await wait(app, 4000, 'save the topic');
    expect(await tap(app, 'tab:Условия и ответы')).toBe(true);
    await wait(app, 500, 'the list again');
    expect(await tap(app, '#answers-number-401')).toBe(true);
    await wait(app, 2000, 'open the number again');
    expect(byTestId(app, 'latex-condition-input')?.props.value).toBe('Решите $x + y = 5$');

    expect(await tap(app, '#latex-condition-save')).toBe(true);
    await wait(app, 3000, 'save the statement');
    expect(await tap(app, '#detail-app-bar-back')).toBe(true);
    await wait(app, 3000, 'back to the editor');
    expect(String(byTestId(app, 'answers-number-401')?.props.accessibilityLabel)).toBe('Открыть номер 401');
  });

  it('panel: the sheet of the availability says what each of the two sources saw', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel' });
    await wait(app, 3000, 'load the monitor');
    expect(await tap(app, '#server-availability')).toBe(true);
    await wait(app, 500, 'open the sheet');
    expect(visibleText(app)).toContain('check-host: 20 из 20');
    expect(visibleText(app)).toContain('Globalping: 15 из 15');
  });

  it('statistics: the section title switch in the header, the period button and the three blocks of this month', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    expect(byTestId(app, 'section-title-switch')).not.toBeNull();
    expect(byTestId(app, 'section-segments')).toBeNull();
    await wait(app, 3000, 'load the statistics');
    for (const block of ['stats-hours', 'stats-progress', 'stats-work', 'stats-footer']) expect(byTestId(app, block)).not.toBeNull();
    const month = visibleText(app);
    expect(month).toContain('Этот месяц');
    // The hours of the seed: Анна leads, the developer's own lesson is a row, two lessons were not credited.
    expect(byTestId(app, 'stats-hours-row-usr_anna')).not.toBeNull();
    expect(byTestId(app, 'stats-hours-row-usr_dev')).not.toBeNull();
    expect(byTestId(app, 'stats-not-credited')).not.toBeNull();

    expect(await tap(app, '#stats-period')).toBe(true);
    await wait(app, 500, 'open the period sheet');
    expect(await tap(app, '#stats-period-prev-week')).toBe(true);
    await wait(app, 3000, 'load the last week');
    expect(app.path()).toBe('/developer/panel/statistics?period=prev-week');
    expect(visibleText(app)).toContain('Прошлая неделя');
    expect(visibleText(app)).not.toBe(month);
  });

  it('statistics: a topic opens its students over the page, «back» keeps the period; a student opens his way', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics?period=prev-week' });
    await wait(app, 3000, 'load the statistics');
    expect(await tap(app, '#stats-topic-top_quadratic')).toBe(true);
    await wait(app, 3000, 'load the students of the topic');
    expect(app.path()).toBe('/developer/panel/statistics/students?topic=top_quadratic');
    expect(visibleText(app)).toContain('Квадратные функции');
    expect(byTestId(app, 'stats-topic-figures')).not.toBeNull();

    expect(await tap(app, '#stats-student-usr_sasha')).toBe(true);
    await wait(app, 500, 'open the way of the student');
    expect(byTestId(app, 'stats-journey-sheet')).not.toBeNull();
    expect(byTestId(app, 'stats-step-top_quadratic')).not.toBeNull();
    expect(await tap(app, '#stats-journey-card')).toBe(true);
    await wait(app, 1000, 'student card');
    expect(app.path()).toBe('/developer/students/usr_sasha');
  });

  it('statistics: the search finds a student whatever topic is open, and gives the topic back when it is cleared', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics/students?topic=top_quadratic' });
    await wait(app, 3000, 'load the students of the topic');
    expect(await fill(app, '#stats-students-search', 'вера')).toBe(true);
    await wait(app, 3000, 'debounced search');
    expect(byTestId(app, 'stats-topic-figures')).toBeNull();
    expect(byTestId(app, 'stats-student-usr_vera')).not.toBeNull();
    expect(await tap(app, '#stats-students-search-clear')).toBe(true);
    await wait(app, 3000, 'the topic again');
    expect(byTestId(app, 'stats-topic-figures')).not.toBeNull();
    expect(await tap(app, '#stats-students-reset')).toBe(true);
    await wait(app, 3000, 'the attention list');
    expect(visibleText(app)).toContain('Требуют внимания');
    expect(byTestId(app, 'stats-student-usr_kirill')).not.toBeNull();
  });
});
