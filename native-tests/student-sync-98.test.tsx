// The student's screens after the sync of 23.12.2026, evening (docs/spec/98-sync-contract.md §3, 97-sync-student-shell): the
// time left before a lesson is one figure on every screen, a page does not say its title again, the header of «ЕГЭ · ОГЭ» keeps
// its height, the first line of a newcomer stands by itself.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, visibleText, visit } from './support/drive';
import { T0, type AppHandle } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const ILYA = 'ilya@example.com';
const DASHA = 'dasha@example.com';
const TIMUR = 'timur@example.com';

const MINUTE = 60_000;
const textAt = (app: AppHandle, testID: string) => textOf(byTestId(app, testID)!).replaceAll('\u00a0', ' ');

describe('«Занятие» before a lesson', () => {
  // The lesson of the fixtures starts in ten minutes; its entry opens five minutes earlier.
  const soon = 'les_dasha_soon';

  it('counts to the start of the lesson, the same figure as «Расписание»', async () => {
    const app = await visit({ as: DASHA, url: '/student/lesson' });
    expect(app.mock.backend.store.lessons.get(soon)?.startsAt).toBe(new Date(Date.parse(T0) + 10 * MINUTE).toISOString());
    expect(textAt(app, 'lesson-countdown')).toContain('через 10 минут');
    await app.open('/student/deadlines');
    expect(textAt(app, 'schedule-next-lesson')).toContain('через 10 мин');
  });

  it('does not say that a lesson starts while its entry has only opened', async () => {
    const app = await visit({ as: DASHA, url: '/student/lesson' });
    // No connection when the entry opens: the tab still waits, on what it knows.
    app.mock.controls.set('forceNextError', { method: 'studentWork.getLiveLesson', error: 'network', times: 100 });
    await app.advance(6 * MINUTE);
    expect(hasTestId(app, 'lesson-waiting')).toBe(true);
    expect(textAt(app, 'lesson-countdown')).toMatch(/через [34] минуты/);
    expect(visibleText(app)).not.toContain('Занятие начинается');
    await app.advance(4 * MINUTE);
    expect(textAt(app, 'lesson-countdown')).toContain('Занятие начинается');
  });
});

describe('the page of a number', () => {
  it('does not repeat the number of its title: the mark has its word beside it', async () => {
    const app = await visit({ as: ILYA, url: '/student/numbers/118' });
    const id = app.mock.backend.store.numbers.all().find((row) => row.number === '118')!.id;
    const status = () => app.mock.backend.store.statuses.findUnique('studentNumber', `usr_ilya|${id}`);
    expect(status()?.status).toBe('RED');
    expect(textAt(app, 'number-card-status')).toBe('не решено');
    expect(textAt(app, 'number-card')).not.toContain('118');
    expect(byTestId(app, 'number-card-status')?.props.accessibilityLabel).toMatch(/^№ 118, /);

    app.mock.backend.store.statuses.update(status()!.id, { status: 'GREEN' });
    await app.rntl.act(async () => {
      void app.queryClient.refetchQueries({ queryKey: ['studentStudy', 'getNumberDetail'] });
    });
    await app.settle();
    expect(textAt(app, 'number-card-status')).toBe('решено');

    // Nothing is marked: the card begins with the statement, and its name says which number it is.
    app.mock.backend.store.statuses.update(status()!.id, { status: null });
    await app.rntl.act(async () => {
      void app.queryClient.refetchQueries({ queryKey: ['studentStudy', 'getNumberDetail'] });
    });
    await app.settle();
    expect(hasTestId(app, 'number-card-status')).toBe(false);
    expect(byTestId(app, 'number-card')?.props.accessibilityLabel).toMatch(/^№ 118, /);
  });
});

describe('«ЕГЭ · ОГЭ»', () => {
  it('keeps the line under the title on the page that has nothing to say there, and does not speak it', async () => {
    const app = await visit({ as: ILYA, url: '/student/info?exam=oge' });
    const room = () => all(byTestId(app, 'detail-app-bar')!, (node) => node.props.accessibilityElementsHidden === true && textOf(node) === 'Профильный уровень');
    // The height of «Профильный уровень», for no eye and no ear.
    expect(room().map((node) => flattenStyle(node.props.style as never).opacity)).toEqual([0]);

    await app.open('/student/info');
    expect(visibleText(app)).toContain('Профильный уровень');
    expect(room()).toEqual([]);
  });
});

describe('«С чего начать»', () => {
  it('starts with a whole thought, with the hints off and on', async () => {
    for (const hints of [false, true]) {
      const app = await visit({ as: TIMUR, url: '/student', hints });
      const line = all(app.screen.container as unknown as HostNode, (node) => /-line$/.test(String(node.props.testID ?? '')) && textOf(node).includes('открытое занятие')).map((node) => textOf(node).replaceAll('\u00a0', ' '));
      expect(line[0]).toMatch(/^Можно записаться на открытое занятие: в расписании \d+ заняти[еяй]\.$/);
      expect(visibleText(app)).not.toContain('А пока');
    }
  });
});
