/**
 * Steps of the planner screens that several suites need.
 */
import { tap } from './drive';
import { device } from './fakes';
import type { AppHandle } from './launch';

const isIos = () => (require('react-native') as typeof import('react-native')).Platform.OS === 'ios'; // eslint-disable-line @typescript-eslint/no-require-imports

/**
 * Gives a lesson start (a `requireTime` `DateTimeField`: «Новое занятие», the open lesson form, the board's
 * «Назначить время») today's date and the hour the site's list opens on — a past hour moves to the nearest
 * future 5-minute step — the way a teacher does: «Сегодня», then the time (iOS: the time row of the inline
 * picker; Android: the system dialogs, answered with OK), then «Готово». Every lesson start needs a time since
 * the December sync (93-sync-lessons §2.5.3).
 */
export async function pickLessonStartToday(app: AppHandle, fieldSelector: string): Promise<void> {
  await tap(app, fieldSelector);
  if (isIos()) {
    await tap(app, 'button:Сегодня');
    await tap(app, '#date-time-time-row');
  } else {
    const before = device().dateDialogs;
    device().dateDialogs = 'accept';
    try {
      await tap(app, '#date-time-date-row');
      await app.settle();
      await tap(app, '#date-time-time-row');
      await app.settle();
    } finally {
      device().dateDialogs = before;
    }
  }
  await tap(app, 'button:Готово');
  await app.settle();
}
