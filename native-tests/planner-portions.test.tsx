// Parts of the planner's pages that do not come (95-sync-lessons §2.1, §2.8.1): a portion of the lessons, a day of the
// developer's calendar, the mark of a number. What stands on the page stays, the place of the part says why, and it can be
// asked for again. And a lesson that runs over midnight on a server that counts it among the past ones.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const OLGA = 'teacher3@example.com';
const DEV = 'dev@example.com';
const OFFLINE = 'Нет связи с сервером — нужно проверить интернет и повторить.';

const asTablet = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 1194, height: 834, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

/** The next read fails for good: a read is tried twice before the screen hears about it. */
const failRead = (app: AppHandle, method: string) => app.mock.controls.set('forceNextError', { method, error: 'serviceUnavailable', times: 2 });

async function setOffline(app: AppHandle, offline: boolean): Promise<void> {
  await app.rntl.act(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/services/network') as typeof import('@/services/network')).setSimulatedOffline(offline);
  });
}

const says = (app: AppHandle, testID: string) => textOf(byTestId(app, testID) as HostNode).replace(/\u00a0/g, ' ');
const expanded = (app: AppHandle, testID: string) => ((byTestId(app, testID)?.props.accessibilityState ?? {}) as { expanded?: boolean }).expanded;

describe('«Занятия»: a portion that does not come', () => {
  /** The first read closes a lesson of yesterday on the server, which tells every list to read itself again: let it. */
  const openList = async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    await app.advance(5000);
    await app.settle();
    return app;
  };

  it('a failure of the past ones leaves the list, says why under the toggle, and asks again', async () => {
    const app = await openList();
    // What is over today came with the list: it stands there at once, and the reason under it (102 · 4.5).
    const rows = app.screen.queryAllByTestId(/^lesson-open-/).length + 3;
    failRead(app, 'planner.listLessons');
    await tap(app, '#lessons-past-toggle');
    await app.settle();
    expect(hasTestId(app, 'lessons-list')).toBe(true);
    expect(app.screen.queryAllByTestId(/^lesson-open-/)).toHaveLength(rows);
    expect(byTestId(app, 'lessons-past')).toBeTruthy();
    expect(hasTestId(app, 'lessons-past-error')).toBe(true);
    // Said once: not at the head of the page too.
    expect(hasTestId(app, 'lessons-refresh-error')).toBe(false);
    await tap(app, '#lessons-past-error-retry');
    await app.settle();
    expect(hasTestId(app, 'lessons-past-error')).toBe(false);
    expect(app.screen.queryAllByTestId(/^lesson-open-/).length).toBeGreaterThan(rows);
  });

  it('after a failure the section can be folded back', async () => {
    const app = await openList();
    failRead(app, 'planner.listLessons');
    await tap(app, '#lessons-past-toggle');
    await app.settle();
    await tap(app, '#lessons-past-toggle');
    await app.settle();
    expect(expanded(app, 'lessons-past-toggle')).toBe(false);
    expect(hasTestId(app, 'lessons-past-error')).toBe(false);
  });

  it('offline the opened section says that there is no connection, and fills by itself when it is back', async () => {
    const app = await openList();
    await setOffline(app, true);
    await tap(app, '#lessons-past-toggle');
    await app.advance(8000);
    expect(hasTestId(app, 'lessons-list')).toBe(true);
    expect(says(app, 'lessons-past-error')).toContain(OFFLINE);
    const today = app.screen.queryAllByTestId(/^lesson-open-/).length;
    await setOffline(app, false);
    await app.advance(8000);
    await app.settle();
    expect(hasTestId(app, 'lessons-past-error')).toBe(false);
    expect(app.screen.queryAllByTestId(/^lesson-open-/).length).toBeGreaterThan(today);
  });
});

describe('«Новое занятие»: a list of students that does not come', () => {
  it('the search and the tabs stay, and the other tab still opens', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new' });
    const tab = async (index: number) => {
      await app.rntl.fireEvent.press(app.rntl.within(app.screen.getByTestId('lesson-targets-scope')).getAllByRole('radio')[index]);
      await app.settle();
    };
    failRead(app, 'planner.getLessonTargets');
    await tab(1);
    expect(hasTestId(app, 'lesson-targets-error')).toBe(true);
    expect(hasTestId(app, 'lesson-targets-search')).toBe(true);
    expect(hasTestId(app, 'lesson-targets-list')).toBe(false);
    await tab(0);
    expect(hasTestId(app, 'lesson-targets-error')).toBe(false);
    expect(hasTestId(app, 'lesson-targets-list')).toBe(true);
  });
});

describe('a lesson that runs over midnight', () => {
  it('a tablet whose server counts it among the past ones opens the list and shows it', async () => {
    const app = await visit({
      as: OLGA,
      url: '/teacher/lessons',
      arrange: ({ runtime }) => {
        asTablet();
        const planner = runtime.api.planner;
        const real = planner.listLessons.bind(planner);
        planner.listLessons = async (query) => {
          const answer = await real(query);
          const running = {
            id: 'les_midnight',
            title: 'Идёт с вечера',
            autoTitle: false,
            nameNearTime: 'Идёт с вечера',
            status: 'ACTIVE' as const,
            durationMinutes: 1200,
            createdAt: '2026-11-10T09:00:00.000Z',
            startsAt: '2026-11-15T20:30:00.000Z',
            soloStudentName: null,
            isOpen: false,
            hasTeacher: true,
            leaders: [],
            participantsCount: 1,
            readyCount: 1,
            failedCount: 0,
            pendingCount: 0,
            manage: { canDelete: true, leave: null, primaryName: 'Анна Петрова', hasNumbers: true },
            boardPdfUntil: null,
          };
          return { ...answer, upcomingTotal: 0, pastTotal: 1, lessons: query?.past ? [running] : [] };
        };
      },
    });
    expect(hasTestId(app, 'route-error')).toBe(false);
    expect(hasTestId(app, 'lessons-past-toggle')).toBe(true);
    expect(hasTestId(app, 'lesson-open-les_midnight')).toBe(true);
  });
});

describe("the developer's «Расписание»: a day that does not come", () => {
  const DAY = 'calendar-day-2026-11-18';

  it('the month stays, the day says why and loads when asked again', async () => {
    const app = await visit({ as: DEV, url: '/developer/schedule' });
    failRead(app, 'planner.getPlatformSchedule');
    await tap(app, `#${DAY}`);
    await app.settle();
    expect(hasTestId(app, 'schedule-error')).toBe(false);
    expect(hasTestId(app, DAY)).toBe(true);
    expect(hasTestId(app, 'staff-schedule-day-error')).toBe(true);
    expect(hasTestId(app, 'staff-schedule-day-loading')).toBe(false);
    expect(hasTestId(app, 'staff-schedule-upcoming')).toBe(true);
    expect(hasTestId(app, 'schedule-refresh-error')).toBe(false);
    await tap(app, '#staff-schedule-day-error-retry');
    await app.settle();
    expect(hasTestId(app, 'staff-schedule-day-error')).toBe(false);
    expect(hasTestId(app, 'staff-schedule-day-loading')).toBe(false);
  });

  it('offline the day says that there is no connection instead of spinning', async () => {
    const app = await visit({ as: DEV, url: '/developer/schedule' });
    await setOffline(app, true);
    await tap(app, `#${DAY}`);
    await app.advance(8000);
    expect(says(app, 'staff-schedule-day-error')).toContain(OFFLINE);
    expect(hasTestId(app, 'staff-schedule-day-loading')).toBe(false);
  });
});

describe('«Расписание» of a teacher', () => {
  it("a colleague's lesson that has begun offers nothing: its row is no button and is still read as one element", async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    // By this hour it is one of several that are over: they stand behind the fold of today.
    await tap(app, '#staff-schedule-day-past');
    const dead = byTestId(app, 'staff-schedule-lesson-les_open_empty');
    expect(dead).toBeTruthy();
    expect(dead?.props.accessibilityRole).toBeUndefined();
    expect(dead?.parent?.props.accessible).toBe(true);
    expect(String(dead?.parent?.props.accessibilityLabel)).toContain('Прошло');
    expect(byTestId(app, 'staff-schedule-lesson-les_live')?.props.accessibilityRole).toBe('button');
  });
});

describe('«Решение»: a mark that was not saved', () => {
  const POLINA = 'lp_les_live_polina';
  const ITEM = 'li_les_live_polina_010209';

  const openReview = async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, `#lesson-participant-toggle-${POLINA}`);
    await app.settle();
    await tap(app, `#lesson-tile-${ITEM}`);
    await app.settle();
    await tap(app, `#lesson-item-submission-${ITEM}-review`);
    await app.settle();
    return app;
  };
  const markNotSolved = async (app: AppHandle) => {
    await app.rntl.fireEvent.press(app.rntl.within(app.screen.getByTestId(`lesson-item-result-${ITEM}`)).getAllByRole('radio')[2]);
    await app.settle();
  };

  it('says so next to the buttons', async () => {
    const app = await openReview();
    // The line of the marks themselves: the same under his numbers and here (round 5).
    const error = `lesson-item-error-${ITEM}`;
    expect(hasTestId(app, error)).toBe(false);
    app.mock.controls.set('forceNextError', { method: 'planner.setItemResult', error: 'notFound', times: 1 });
    await markNotSolved(app);
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(true);
    expect(hasTestId(app, error)).toBe(true);
    await markNotSolved(app);
    expect(hasTestId(app, error)).toBe(false);
  });

  it('says so in the student\'s sheet when a co-leader has taken the number out', async () => {
    const app = await openReview();
    app.mock.backend.store.lessonItems.delete(ITEM);
    await markNotSolved(app);
    await app.advance(1000);
    await app.settle();
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(false);
    expect(says(app, 'lesson-sheet-notice')).toContain('Задача занятия не найдена.');
  });
});
