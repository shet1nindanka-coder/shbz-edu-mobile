// What two teachers and the developer said about lessons, homework drafts and «Расписание» on the seventh walk of the test people
// (docs/qa/round-07.md). Driven through the UI on the mock server; it is Monday, 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visit } from './support/drive';
import { launch, type AppHandle, type LaunchOptions } from './support/launch';
import { all, isHidden, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const DEV = 'dev@example.com';
const LIVE = '/teacher/lessons/les_live';
const POLINA = 'lp_les_live_polina';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const isSelected = (app: AppHandle, id: string): boolean => ((byTestId(app, id)?.props.accessibilityState ?? {}) as { selected?: boolean }).selected === true;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID) && !isHidden(node)).map((node) => String(node.props.testID));
const picked = (app: AppHandle): string[] => idsOf(app, /^(lesson|draft)-tile-/).filter((id) => isSelected(app, id)).map((id) => textAt(app, id));
const saidIn = (app: AppHandle, id: string): string => plain(all(byTestId(app, id)!, () => true).map((node) => node.props.accessibilityLabel ?? '').join(' | '));
const storeOf = (app: Pick<AppHandle, 'mock'>) => app.mock.backend.store;
const inPanel = (app: AppHandle): string[] => idsOf(app, /^lesson-participant-lp_/).map((id) => id.replace('lesson-participant-', ''));

const PHONE = { width: 402, height: 874 };
const UPRIGHT = { width: 820, height: 1180 };

function setWindow(size: { width: number; height: number }): void {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { ...size, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}
const inWindow = (size: { width: number; height: number }): NonNullable<LaunchOptions['arrange']> => () => setWindow(size);

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

/** Every pair «who is in the panel · which number is open» that was on the screen in the first two seconds. */
async function framesOf(app: AppHandle): Promise<string[]> {
  const frames = new Set<string>();
  for (let at = 0; at < 2000; at += 40) {
    await app.advance(40);
    const [who] = inPanel(app);
    if (who !== undefined) frames.add([who, ...picked(app)].join(' '));
  }
  return [...frames];
}

afterEach(() => {
  setWindow(PHONE);
  jest.restoreAllMocks();
});

/** The student's mark of a number, as the server has it. */
function mark(app: Pick<AppHandle, 'mock'>, studentId: string, homeworkNumberId: string, status: 'GREEN' | 'YELLOW', statusChangedAt: string): void {
  const { statuses } = storeOf(app);
  const rows = statuses.by('studentId', studentId);
  const row = rows.find((entry) => entry.homeworkNumberId === homeworkNumberId);
  if (row) statuses.update(row.id, { status, statusChangedAt });
  else statuses.insert({ ...rows[0]!, id: `st_${studentId}_${homeworkNumberId}`, homeworkNumberId, status, statusChangedAt });
}

/** «Тема» of the open sheet. */
async function pickTopic(app: AppHandle, sheet: string, title: string): Promise<void> {
  await tap(app, `#${sheet}-topic`);
  await tap(app, `${title}`);
  await slide(app);
}

describe('a lesson opened from the card of a student, on a tablet (Анна)', () => {
  it('shows him from the first frame, and nobody else before him', async () => {
    const byItself = await visit({ as: ANNA, url: LIVE, arrange: inWindow(UPRIGHT) });
    expect(inPanel(byItself)).not.toEqual([POLINA]);

    const app = await launch({ as: ANNA, url: `${LIVE}?studentId=usr_polina`, arrange: inWindow(UPRIGHT), noSettle: true });
    expect(await framesOf(app)).toEqual([`${POLINA} 010206`]);
    await slide(app);
    expect(inPanel(app)).toEqual([POLINA]);
    // Followed once: the address no longer asks for him.
    expect(app.path()).not.toContain('usr_polina');
  });

  it('on the number the link names, in the same frame', async () => {
    const app = await launch({ as: ANNA, url: `${LIVE}?studentId=usr_polina&homeworkNumberId=num_010210`, arrange: inWindow(UPRIGHT), noSettle: true });
    expect(await framesOf(app)).toEqual([`${POLINA} 010210`]);
  });

  it('a lesson kept from before he joined it: nobody stands in his place while it is read again', async () => {
    const app = await visit({ as: ANNA, url: LIVE, arrange: inWindow(UPRIGHT) });
    const [byItself] = inPanel(app);
    await app.open('/teacher/schedule');
    type Board = { participants: { id: string }[] };
    await app.rntl.act(async () => {
      app.queryClient.setQueryData(['planner', 'getLessonBoard', 'les_live'], (board: Board | undefined) => board && { ...board, participants: board.participants.filter(({ id }) => id !== POLINA) }, { updatedAt: 1 });
    });
    await app.rntl.act(async () => app.router.navigate(`${LIVE}?studentId=usr_polina` as never));
    const frames = await framesOf(app);
    expect(frames.some((frame) => frame.startsWith(byItself!))).toBe(false);
    expect(frames).toEqual([`${POLINA} 010206`]);
  });

  it('a phone opens his sheet once the page stands, as before', async () => {
    const app = await visit({ as: ANNA, url: `${LIVE}?studentId=usr_polina`, expectPath: LIVE });
    await slide(app);
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(true);
    expect(inPanel(app)).toEqual([POLINA]);
  });
});

describe('«Добавить номер» says what the student has the number in already (Игорь)', () => {
  it('a draft: at the lesson of today, in a homework that is overdue; the added number says the same in the set', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_conflict' });
    await tap(app, '#draft-participant-toggle-lp_hp_conflict_kirill');
    await slide(app);
    await tap(app, '#draft-participant-add-lp_hp_conflict_kirill');
    await slide(app);
    // The set is there: its own topic is open, as before.
    expect(labelOf(app, 'draft-add-number-120')).toMatch(/120/);
    await pickTopic(app, 'draft-add', 'Логарифмические уравнения');
    // What he has to solve already stands folded after the numbers he has not.
    expect(hasTestId(app, 'draft-add-number-010203')).toBe(false);
    await tap(app, '#draft-add-given-toggle');
    expect(labelOf(app, 'draft-add-number-010203')).toContain('На занятии сегодня, ещё без отметки');
    expect(labelOf(app, 'draft-add-number-010210')).not.toContain('На занятии');
    await pickTopic(app, 'draft-add', 'Квадратные функции');
    await tap(app, '#draft-add-given-toggle');
    expect(labelOf(app, 'draft-add-number-204')).toContain('Уже в ДЗ до 7 нояб., просрочено');

    // A warning, not a lock.
    await tap(app, '#draft-add-number-204');
    await tap(app, '#draft-add-submit');
    await slide(app);
    expect(textAt(app, 'draft-item-facts-num_204')).toBe('Уже в ДЗ до 7 нояб., просрочено');
    expect(saidIn(app, 'draft-item-num_204')).toContain('№ 204, Уже в ДЗ до 7 нояб., просрочено');
  });

  it('a set the AI has picked says it too; an issued homework does not', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/homework-plans/hp_solo',
      arrange: ({ mock }) => void mock.backend.store.lessonItems.update(mock.backend.store.lessonItems.by('participantId', 'lp_hp_solo_ilya')[0]!.id, { homeworkNumberId: 'num_120' }),
    });
    await tap(app, '#draft-tile-num_120');
    expect(textAt(app, 'draft-item-facts-num_120')).toContain('в ДЗ до 14 нояб., просрочено');
  });

  it('an empty draft opens on the topic the student works on, not on the first of the bank', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_errors' });
    await tap(app, '#draft-participant-toggle-lp_hp_errors_artem');
    await slide(app);
    await tap(app, '#draft-participant-add-lp_hp_errors_artem');
    await slide(app);
    expect(textAt(app, 'draft-add-topic')).toBe('Квадратные функции');
  });

  it('«Новое ДЗ» by hand says it as well: two pages of one homework cannot say different things', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/new?studentId=usr_ilya' });
    await tap(app, 'radio:Выбрать вручную');
    await app.settle();
    await pickTopic(app, 'draft-new-numbers', 'Линейные уравнения');
    // Nothing else of the topic is left: what he has already stands open (round 10).
    expect(hasTestId(app, 'draft-new-numbers-none-free')).toBe(true);
    expect(labelOf(app, 'draft-new-numbers-number-120')).toContain('Уже в ДЗ до 14 нояб., просрочено');
  });

  it('a lesson: his marks on the cards, a counted number is folded and can still be picked', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/lessons/les_igor_day_1', arrange: (handle) => mark(handle, 'usr_sofia', 'num_211', 'GREEN', '2026-11-01T09:00:00.000Z') });
    await tap(app, '#lesson-participant-add-lp_les_igor_day_1_sofia');
    await slide(app);
    // Nobody of this lesson has a number: it opens on what she works on now. 204 lies unmarked on the lesson that is going on.
    expect(textAt(app, 'lesson-add-topic')).toBe('Квадратные функции');
    await tap(app, '#lesson-add-given-toggle');
    expect(labelOf(app, 'lesson-add-number-204')).toMatch(/не решено.*На занятии сегодня, ещё без отметки/i);
    expect(hasTestId(app, 'lesson-add-number-211')).toBe(false);
    await tap(app, '#lesson-add-counted-toggle');
    await tap(app, '#lesson-add-number-211');
    await tap(app, '#lesson-add-to-main');
    await slide(app);
    expect(idsOf(app, /^lesson-tile-/).map((id) => textAt(app, id))).toEqual(['211']);
  });
});

describe('a number of a lesson that is done in the homework already (Игорь)', () => {
  it('solved before the lesson: the date gives way to it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_anna_sofia', arrange: (handle) => mark(handle, 'usr_sofia', 'num_308', 'GREEN', '2026-11-15T09:00:00.000Z') });
    const tile = idsOf(app, /^lesson-tile-/).find((id) => textAt(app, id) === '308')!;
    await tap(app, `#${tile}`);
    expect(textAt(app, idsOf(app, /^lesson-item-in-homework-/)[0]!)).toBe('в ДЗ уже решено');
    // Once, and not «решено» after it.
    expect(saidIn(app, idsOf(app, /^lesson-item-li/)[0]!)).toMatch(/№ 308,[^|]* в ДЗ уже решено( \||$)/);
  });

  it('the mark has come since the lesson began: the board does not carry it, the card asks for it', async () => {
    const app = await visit({
      as: ANNA,
      url: LIVE,
      arrange: (handle) => {
        storeOf(handle).homeworkNumbers.insert({ id: 'hwn_test', assignmentId: 'hw_polina_limit', homeworkNumberId: 'num_010210' });
        mark(handle, 'usr_polina', 'num_010210', 'YELLOW', '2026-11-16T08:58:00.000Z');
      },
    });
    await tap(app, `#lesson-participant-toggle-${POLINA}`);
    await slide(app);
    await tap(app, `#${idsOf(app, /^lesson-tile-/).find((id) => textAt(app, id) === '010210')!}`);
    expect(textAt(app, idsOf(app, /^lesson-item-in-homework-/)[0]!)).toBe('в ДЗ уже засчитано, с ошибками');
  });
});

describe('«ДЗ выдано» names whom and what (Игорь)', () => {
  it('of several — by their first names, only those who have got it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_ready' });
    await tap(app, '#draft-issue-all');
    await app.settle();
    expect(textAt(app, 'draft-notice')).toMatch(/^ДЗ выдано: (Илья, Мария|Мария, Илья), до \S+, \d+ ноября, \d\d:\d\dОтменить$/);
  });
});

describe('«Расписание»', () => {
  it('says how much the teacher leads on the picked day, in its week and in its month; why less than the rows — as a hint', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/schedule' });
    const said = labelOf(app, 'staff-schedule-day-hours');
    expect(said).toMatch(/^Вы ведёте \d+ занятий, \d+ ч( \d+ мин)?, за неделю провели \d+ \(\d+ ч( \d+ мин)?\), впереди \d+, за ноябрь провели \d+ \(\d+ ч( \d+ мин)?\), впереди \d+$/);
    expect(textAt(app, 'staff-schedule-day-hours-hint')).toBe('Занятия в одно время считаются один раз');

    const quiet = await visit({ as: IGOR, url: '/teacher/schedule', hints: false });
    expect(labelOf(quiet, 'staff-schedule-day-hours')).toBe(said);
    expect(hasTestId(quiet, 'staff-schedule-day-hours-hint')).toBe(false);
    // January holds nothing of his.
    await tap(quiet, '#calendar-next');
    await tap(quiet, '#calendar-next');
    await tap(quiet, '#calendar-day-2027-01-12');
    expect(hasTestId(quiet, 'staff-schedule-day-hours')).toBe(false);
  });

  it('names the leader to the developer in every row, and tells how many lessons stand under the calendar', async () => {
    const app = await visit({ as: DEV, url: '/developer/schedule' });
    expect(hasTestId(app, 'staff-schedule-day-hours')).toBe(false);
    expect(textAt(app, 'staff-schedule-lesson-les_dasha_soon')).toContain('Даша Беловаведёт Анна Петрова');
    expect(labelOf(app, 'staff-schedule-lesson-les_dasha_soon')).toContain('Даша Белова · ведёт Анна Петрова');
    expect(textAt(app, 'staff-schedule-lesson-les_open_free')).toContain('Без ведущего');
    expect(textAt(app, 'staff-schedule-lesson-les_dev_lead')).toContain('Ведёт разработчик');
    expect(textAt(app, 'staff-schedule-day-elsewhere-all')).toMatch(/под календарём\d+$/);
  });
});
