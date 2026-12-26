// The second look at the phone (23.12.2026): states a person meets when something is not as usual — no connection, a page
// that is not open yet, a locked board. What only rendering shows; the pure parts are in tests/board-pointer.test.ts.
import { afterEach, describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, PersonaLogin } from './support/launch';
import { textOf } from './support/tree';

const ILYA = 'ilya@example.com';
const ANNA = 'teacher@example.com';

const setOffline = (offline: boolean) =>
  (require('@/services/network') as typeof import('@/services/network')).setSimulatedOffline(offline); // eslint-disable-line @typescript-eslint/no-require-imports
afterEach(() => setOffline(false));

/** The app is running, the connection goes, and a page that was never read is opened. */
async function openOffline(as: PersonaLogin, url: string): Promise<AppHandle> {
  const app = await visit({ as, url: '/settings' });
  await app.rntl.act(async () => {
    app.queryClient.clear();
    setOffline(true);
  });
  const { router } = require('expo-router') as typeof import('expo-router'); // eslint-disable-line @typescript-eslint/no-require-imports
  await app.rntl.act(async () => router.navigate(url as never));
  await app.settle();
  await app.advance(4000);
  await app.settle();
  return app;
}
const title = (app: AppHandle): string => textOf(byTestId(app, 'detail-app-bar') as never);

describe('no connection', () => {
  it('the bell says what is wrong and reads again, it does not pulse for ever', async () => {
    const app = await openOffline(ILYA, '/notifications');
    expect(hasTestId(app, 'notifications-error')).toBe(true);
    await app.rntl.act(async () => setOffline(false));
    await tap(app, 'button:Попробовать снова');
    await app.settle();
    expect(hasTestId(app, 'notifications-error')).toBe(false);
    expect(hasTestId(app, 'notifications-mark-all')).toBe(true);
  });

  // The link and the title used to say one and the same («‹ Домашние задания / Домашние задания», «‹ К занятию / К занятию»).
  it.each<[PersonaLogin, string, string, string]>([
    // Opened by a link, with nothing of his under it: back is the overview, so «‹ Домашние задания», «‹ Ученики» would not be true.
    [ILYA, '/student/homeworks/hw_ilya_multi', 'Назад', 'Домашнее задание'],
    [ANNA, '/teacher/students/usr_ilya', 'Назад', 'Ученик'],
    [ANNA, '/board/les_live', 'К занятию', 'Доска'],
  ])('%s %s: the header names the page, and the link the place it leads to', async (as, url, back, name) => {
    const app = await openOffline(as, url);
    expect(title(app)).toBe(`${back}${name}`);
  });
});

describe('a page that is not open yet', () => {
  it('names the moment it opens with the hints off, and the day when it is not today', async () => {
    const board = await visit({ as: ANNA, url: '/board/les_ilya_tomorrow', hints: false });
    expect(visibleText(board)).toMatch(/Доска ещё не открыта[\s\S]*Откроется \d+ [а-я]+ в \d\d:\d\d/);
    const call = await visit({ as: ANNA, url: '/call/les_ilya_tomorrow', hints: false });
    expect(visibleText(call)).toMatch(/Звонок ещё не открыт[\s\S]*Откроется \d+ [а-я]+ в \d\d:\d\d/);
    expect(visibleText(call)).not.toContain('Страница обновится');
  });
});

describe('the profile', () => {
  it('names a reminder by what it is about, not by the tab it once led to', async () => {
    const app = await visit({ as: ILYA, url: '/settings' });
    expect(textOf(byTestId(app, 'settings-reminder-homeworkDeadlines') as never)).toContain('Домашние задания');
    expect(textOf(byTestId(app, 'settings-reminder-lessonStart') as never)).toContain('Занятия');
  });
});
