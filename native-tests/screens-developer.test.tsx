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
    expect(byTestId(app, 'accounts-toolbar-found')).not.toBeNull();
    expect(byTestId(app, 'account-student-usr_ilya')).not.toBeNull();
    expect(byTestId(app, 'account-student-usr_maria')).toBeNull();

    // A filter from the sheet becomes a chip under the row; removing it gives the list back.
    expect(await tap(app, '#accounts-toolbar-open')).toBe(true);
    await wait(app, 500, 'open the sheet');
    expect(await tap(app, '#accounts-toolbar-option-activity-active')).toBe(true);
    await wait(app, 2000, 'apply the filter');
    expect(byTestId(app, 'accounts-toolbar-chip-activity')).not.toBeNull();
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

  // SYNC-TODO(developer): the page is a placeholder until its third version is built (95-sync-developer §3.6.1); this
  // case describes the second one and is rewritten with it.
  it.skip('statistics: the section title switch in the header and the period switch on the right', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    expect(byTestId(app, 'section-title-switch')).not.toBeNull();
    expect(byTestId(app, 'section-segments')).toBeNull();
    expect(byTestId(app, 'stats-period')).not.toBeNull();
    await wait(app, 3000, 'load the statistics');
    expect(byTestId(app, 'stats-pulse')).not.toBeNull();
    expect(byTestId(app, 'stats-teachers')).not.toBeNull();
    const weekRange = visibleText(app);
    expect(await tap(app, 'tab:30 дней')).toBe(true);
    await wait(app, 3000, 'load the 30 days');
    expect(byTestId(app, 'stats-pulse')).not.toBeNull();
    expect(visibleText(app)).not.toBe(weekRange);
  });
});
