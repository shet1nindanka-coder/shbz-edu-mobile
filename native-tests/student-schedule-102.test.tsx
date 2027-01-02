// The pupil's «Расписание» after the owner's list of 02.01.2027 (docs/spec/102-owner-list.md §3.4): the month that begins with this week, the pale days
// of its neighbours, his homeworks among his lessons, the day said once, the end in the place of the length. Driven through the UI against the
// in-process mock server; the app stands on Monday, 16 November 2026, noon.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import type { ScheduleLessonDto } from '@/api/types';

import { byTestId, hasTestId, root, tap, visit, wait, type VisitOptions } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, flattenStyle, isHidden, textOf, type HostNode } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const spoken = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const nodesIn = (app: AppHandle, scope: string, pattern: RegExp): HostNode[] => {
  const place = byTestId(app, scope);
  return place ? all(place, (node) => pattern.test(String(node.props.testID)) && !isHidden(node)) : [];
};
const idsIn = (app: AppHandle, scope: string, pattern: RegExp) => nodesIn(app, scope, pattern).map((node) => String(node.props.testID));
/** What every `Text` of a row says, in order. */
const linesOf = (row: HostNode) => all(row, (node) => node.type === 'Text' && !(node.parent && hasText(node.parent))).map((node) => plain(textOf(node)));
const hasText = (node: HostNode): boolean => node.type === 'Text' || (node.parent ? hasText(node.parent) : false);

const native = () => require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
const setWindow = (width: number, height: number) => {
  const window = { width, height, scale: 2, fontScale: 1 };
  native().Dimensions.set({ window, screen: window });
};
afterEach(() => setWindow(402, 874));

const scheduleOf = async (app: AppHandle): Promise<readonly ScheduleLessonDto[]> => {
  const read = app.mock.studentStudy.getSchedule();
  await app.advance(1_500);
  return (await read).lessons;
};

const days = (app: AppHandle) => idsIn(app, 'schedule-calendar', /^calendar-day-\d/).map((id) => id.slice('calendar-day-'.length));
const month = (app: AppHandle) => textIn(app, 'calendar-month');
const ROW = /^schedule-(lesson-les|deadline-hw)_[a-z_\d]+$/;
const ILYA = { as: 'ilya@example.com', url: '/student/deadlines' } as const;
const at = (iso: string) => new Date(iso).toISOString();

describe('the month begins with this week (4.10)', () => {
  it('on a phone: this week first, four weeks, the next month pale among them; ‹ brings the beginning, then the month before', async () => {
    const app = await visit(ILYA);
    expect([month(app), days(app)[0], days(app).at(-1), days(app).length]).toEqual(['Ноябрь 2026 г.', '2026-11-16', '2026-12-13', 28]);
    expect(hasTestId(app, 'calendar-today')).toBe(false);
    expect(spoken(app, 'calendar-prev')).toBe('Показать начало месяца');

    await tap(app, '#calendar-prev');
    // The same month, whole: no more than it has.
    expect([month(app), days(app)[0], days(app).at(-1)]).toEqual(['Ноябрь 2026 г.', '2026-10-26', '2026-12-06']);
    expect(spoken(app, 'calendar-prev')).toBe('Предыдущий месяц');
    expect(textIn(app, 'schedule-day-panel')).toMatch(/^Сегодня/);
    // «Сегодня» brings this week back to the top, though today is picked.
    expect(hasTestId(app, 'calendar-today')).toBe(true);

    await tap(app, '#calendar-prev');
    expect(month(app)).toBe('Октябрь 2026 г.');
    // › from the month before shows all of this one: the 7th to the 15th are not skipped.
    await tap(app, '#calendar-next');
    expect([month(app), days(app)[0]]).toEqual(['Ноябрь 2026 г.', '2026-10-26']);
    await tap(app, '#calendar-today');
    expect([days(app)[0], hasTestId(app, 'calendar-today')]).toEqual(['2026-11-16', false]);

    // From the month after it comes folded.
    await tap(app, '#calendar-next');
    expect([month(app), days(app)[0]]).toEqual(['Декабрь 2026 г.', '2026-11-30']);
    await tap(app, '#calendar-prev');
    expect([month(app), days(app)[0]]).toEqual(['Ноябрь 2026 г.', '2026-11-16']);
  });

  it('a day of a folded week brings its week: ‹ of the day, a link; the next picked day folds nothing', async () => {
    const app = await visit(ILYA);
    await tap(app, '#schedule-day-prev');
    expect([textIn(app, 'schedule-day-title'), month(app), days(app)[0]]).toEqual(['15 ноября', 'Ноябрь 2026 г.', '2026-10-26']);
    await tap(app, '#calendar-day-2026-11-18');
    expect(days(app)[0]).toBe('2026-10-26');
    await tap(app, '#calendar-today');
    expect(days(app)[0]).toBe('2026-11-16');

    await app.open('/student/deadlines?day=2026-11-03');
    await wait(app, 1_000, 'the link');
    expect([textIn(app, 'schedule-day-title'), days(app)[0]]).toEqual(['3 ноября', '2026-10-26']);
  });

  it('stays whole behind the page of a homework, and is folded when the section is opened anew or its tab is pressed again', async () => {
    const app = await visit(ILYA);
    await tap(app, '#calendar-prev');
    const [homework] = nodesIn(app, 'schedule-list', /^schedule-deadline-hw_[a-z_\d]+$/);
    await app.rntl.fireEvent.press(homework as never);
    await app.settle();
    expect(app.path()).toMatch(/^\/student\/homeworks\//);
    await tap(app, '#detail-app-bar-back');
    expect([app.path(), days(app)[0]]).toEqual(['/student/deadlines', '2026-10-26']);
    await tap(app, '#dock-overview');
    await tap(app, '#dock-deadlines');
    expect(days(app)[0]).toBe('2026-11-16');
    await tap(app, '#calendar-prev');
    await tap(app, '#dock-deadlines');
    expect(days(app)[0]).toBe('2026-11-16');
    // A picked day is not forgotten, so the month opens with it.
    await tap(app, '#schedule-day-prev');
    await tap(app, '#dock-overview');
    await tap(app, '#dock-deadlines');
    expect([textIn(app, 'schedule-day-title'), days(app)[0]]).toEqual(['15 ноября', '2026-10-26']);
  });

  it('a tablet has the whole month; split to the width of a phone it folds by the same rule', async () => {
    const app = await visit({ ...ILYA, device: () => setWindow(1180, 820) });
    expect([days(app)[0], spoken(app, 'calendar-prev')]).toEqual(['2026-10-26', 'Предыдущий месяц']);
    await app.rntl.act(async () => setWindow(402, 874));
    await app.settle();
    expect(days(app)[0]).toBe('2026-11-16');
    await app.rntl.act(async () => setWindow(1180, 820));
    await app.settle();
    await tap(app, '#calendar-day-2026-11-05');
    await app.rntl.act(async () => setWindow(402, 874));
    await app.settle();
    // The picked day is in sight on both sides.
    expect([textIn(app, 'schedule-day-title'), days(app)[0]]).toEqual(['5 ноября', '2026-10-26']);
  });
});

describe('the days of the neighbour months (4.9) and what the marks say (9.7, 1.13)', () => {
  it('a tap on a pale day opens it and turns no month; «Ближайшее» and the arrows turn it only past the last drawn day', async () => {
    const app = await visit(ILYA);
    await tap(app, '#calendar-day-2026-12-02');
    expect([textIn(app, 'schedule-day-title'), month(app)]).toEqual(['2 декабря', 'Ноябрь 2026 г.']);
    expect(byTestId(app, 'calendar-day-2026-12-02')?.props.accessibilityState).toMatchObject({ selected: true });
    // Today in the first week of the next month: its panel hangs there, and «Сегодня» still leads to its own month.
    const last = await visit({ ...ILYA, arrange: () => void jest.setSystemTime(Date.parse('2026-11-30T09:00:00.000Z')) });
    await tap(last, '#calendar-next');
    expect([month(last), textIn(last, 'schedule-day-panel').startsWith('Сегодня'), hasTestId(last, 'calendar-today')]).toEqual(['Декабрь 2026 г.', true, true]);
  });

  it('two lessons of his on one day have their number, those of others none; one line says what the marks are', async () => {
    const app = await visit({
      ...ILYA,
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const mine = store.participants.filter((row) => row.studentId === 'usr_ilya').map((row) => store.lessons.get(row.lessonId));
        const ahead = mine.filter((row) => row && row.status === 'PLANNED' && Date.parse(row.startsAt ?? '') > Date.now()).slice(0, 2);
        if (ahead.length < 2) throw new Error('two lessons of his ahead are needed');
        ahead.forEach((row, index) => store.lessons.update(row!.id, { startsAt: at(`2026-11-27T${13 + index}:00:00+03:00`), durationMinutes: 45 }));
      },
    });
    expect(spoken(app, 'calendar-day-2026-11-27')).toMatch(/^27 ноября, занятий: \d+, твоих: 2/);
    expect(all(byTestId(app, 'calendar-day-2026-11-27') as HostNode, (node) => node.props.testID === 'calendar-mark-count').map(textOf)).toEqual(['2']);
    const legend = () => all(root(app), (node) => /^calendar-legend-/.test(String(node.props.testID))).map((node) => textOf(node));
    expect(legend()).toEqual(['твоё занятие', 'открытое', 'срок ДЗ']);
    const off = await visit({ ...ILYA, hints: false });
    expect(all(root(off), (node) => node.props.testID === 'calendar-legend')).toHaveLength(0);
  });

  it('a newcomer has rings alone, and reads what a ring is', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/deadlines' });
    expect(all(root(app), (node) => /^calendar-legend-/.test(String(node.props.testID))).map((node) => textOf(node))).toEqual(['открытое']);
  });
});

describe('his homeworks among his lessons (4.11)', () => {
  const order = async (app: AppHandle, scope = 'schedule-list') => {
    const lessons = await scheduleOf(app);
    const read = app.mock.studentStudy.getHomeworkDeadlines();
    await app.advance(1_500);
    const { items } = await read;
    return idsIn(app, scope, ROW).map((id) => {
      const lesson = lessons.find((row) => id === `schedule-lesson-${row.id}`);
      const homework = items.find((row) => id === `schedule-deadline-${row.id}`);
      if (!lesson && !homework) throw new Error(`${id} is neither`);
      return { id, own: lesson ? lesson.enrolled : true, at: Date.parse(lesson?.startsAt ?? homework!.deadlineAt!), homework };
    });
  };

  it('stand by time in «Мои занятия и ДЗ», only those that are still his to do; the day is said at its first row', async () => {
    const app = await visit(ILYA);
    expect(textIn(app, 'schedule-part-own')).toBe('Мои занятия и ДЗ');
    const rows = (await order(app)).filter((row) => row.own);
    expect(rows.map((row) => row.at)).toEqual([...rows.map((row) => row.at)].sort((left, right) => left - right));
    const homeworks = rows.filter((row) => row.homework);
    expect(homeworks.length).toBeGreaterThan(1);
    expect(rows.length).toBeGreaterThan(homeworks.length);
    for (const row of homeworks) expect([row.homework!.solvedCount < row.homework!.totalNumbers, row.at >= Date.now()]).toEqual([true, true]);

    const [today, ...later] = nodesIn(app, 'schedule-list', ROW);
    expect(linesOf(today!)[0]).toBe('Сегодня');
    // Once in this part, and every row has it for the ear.
    const own = [today!, ...later].slice(0, rows.length);
    const saying = own.filter((row) => linesOf(row)[0] === 'Сегодня');
    expect(saying).toHaveLength(1);
    expect(own.every((row) => /^(Сегодня|Завтра|[А-Я][а-я], )/.test(String(row.props.accessibilityLabel)))).toBe(true);
    const names = own.map((row) => plain(String(row.props.accessibilityLabel)).split(/, (?=до |\d\d:)/)[0]);
    own.forEach((row, index) => expect(/^(Сегодня|Завтра|[А-Я][а-я], )/.test(linesOf(row)[0]!)).toBe(index === 0 || names[index] !== names[index - 1]));
  });

  it('one row in the list and in its day: «до 20:00» in the column of the time, the state, the figure; it opens the homework', async () => {
    const app = await visit(ILYA);
    const inList = nodesIn(app, 'schedule-list', /^schedule-deadline-hw_ilya_today$/)[0]!;
    const inDay = nodesIn(app, 'schedule-day-panel', /^schedule-deadline-hw_ilya_today$/)[0]!;
    const withoutDay = linesOf(inList).filter((line) => line !== 'Сегодня');
    expect(withoutDay).toEqual(linesOf(inDay));
    expect(withoutDay[0]).toMatch(/^до \d\d:\d\d$/);
    expect(withoutDay.at(-1)).toMatch(/^\d+\/\d+$/);
    // The deadline is said once.
    expect(textOf(inDay).match(/\d\d:\d\d/g)).toHaveLength(1);
    expect(plain(String(inList.props.accessibilityLabel))).toMatch(/^Сегодня, до \d\d:\d\d, ДЗ.*\. Выполнено \d+ из \d+$/);
    await app.rntl.fireEvent.press(inList as never);
    await app.settle();
    expect(app.path()).toBe('/student/homeworks/hw_ilya_today');
  });

  it('one that is sent and waits for the teacher leaves the list and stays in its day', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/deadlines?day=2026-11-15' });
    expect(hasTestId(app, 'schedule-deadline-hw_artem_sent')).toBe(true);
    expect(idsIn(app, 'schedule-list', ROW)).not.toContain('schedule-deadline-hw_artem_sent');
    expect(idsIn(app, 'schedule-day-panel', ROW)).toContain('schedule-deadline-hw_artem_sent');
  });

  const ALONE: VisitOptions['arrange'] = ({ mock }) => void mock.backend.store.participants.deleteWhere((row) => row.studentId === 'usr_ilya');

  it('without a lesson of his own: on a phone in a card of their own under the month, on a tablet «Сроки ДЗ» of the one list', async () => {
    const phone = await visit({ ...ILYA, arrange: ALONE });
    expect(idsIn(phone, 'schedule-list', /^schedule-deadline-/)).toEqual([]);
    const own = idsIn(phone, 'schedule-homework-list', ROW);
    expect(own.length).toBeGreaterThan(1);
    expect(own.every((id) => id.startsWith('schedule-deadline-'))).toBe(true);
    // No title over it: for the ear alone.
    expect(String(byTestId(phone, 'schedule-homework-list')?.props.accessibilityLabel)).toBe('Сроки ДЗ');
    expect(hasTestId(phone, 'schedule-part-own')).toBe(false);
    const ids = all(root(phone), (node) => typeof node.props.testID === 'string' && !isHidden(node)).map((node) => String(node.props.testID));
    expect(ids.indexOf('schedule-list')).toBeLessThan(ids.indexOf('schedule-calendar'));
    expect(ids.indexOf('schedule-calendar')).toBeLessThan(ids.indexOf('schedule-homework-list'));

    const tablet = await visit({ ...ILYA, arrange: ALONE, device: () => setWindow(1180, 820) });
    expect(textIn(tablet, 'schedule-part-own')).toBe('Сроки ДЗ');
    expect(hasTestId(tablet, 'schedule-homework-list')).toBe(false);
  });

  it('on a small phone the figure gives its place to a long word of the name', async () => {
    const app = await visit({
      ...ILYA,
      device: () => setWindow(320, 568),
      arrange: ({ mock }) => void mock.backend.store.homeworks.update('hw_ilya_today', { title: 'Логарифмические неравенства' }),
    });
    const row = nodesIn(app, 'schedule-list', /^schedule-deadline-hw_ilya_today$/)[0]!;
    expect(linesOf(row).some((line) => /^\d+\/\d+$/.test(line))).toBe(false);
    expect(linesOf(row).at(-1)).toMatch(/^Выполнено \d+ из \d+$/);
  });
});

describe('the end in the place of the length (3.3), nothing left out (1.9)', () => {
  it('«до 18:25» under the hour, for the eye and for the ear; one finished before its time has none', async () => {
    const app = await visit({
      as: 'artem@example.com',
      url: '/student/deadlines',
      // The lesson that is on, finished by the teacher a minute ago.
      arrange: ({ mock }) => void mock.backend.store.lessons.update('les_live', { status: 'FINISHED', finishedAt: new Date(Date.now() - 60_000).toISOString() }),
    });
    const lessons = await scheduleOf(app);
    const clock = (value: number) => new Date(value).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    let early = 0;
    for (const row of nodesIn(app, 'schedule-day-panel', /^schedule-lesson-les_[a-z_\d]+$/)) {
      const lesson = lessons.find((entry) => `schedule-lesson-${entry.id}` === row.props.testID)!;
      const end = Date.parse(lesson.startsAt) + lesson.durationMinutes * 60_000;
      const isEarly = lesson.status === 'FINISHED' && Date.now() < end;
      early += Number(isEarly);
      expect(linesOf(row)[1] === `до ${clock(end)}`).toBe(!isEarly);
      expect(plain(String(row.props.accessibilityLabel)).startsWith(isEarly ? `${clock(Date.parse(lesson.startsAt))}, ` : `${clock(Date.parse(lesson.startsAt))}, до ${clock(end)}, `)).toBe(true);
    }
    expect(textOf(byTestId(app, 'student-deadlines-screen')!)).not.toMatch(/\d мин/);
    expect(early).toBe(1);
  });

  it('pressing a day changes the panel of the day alone', async () => {
    const app = await visit(ILYA);
    const list = () => textIn(app, 'schedule-list');
    const before = list();
    await tap(app, '#calendar-day-2026-11-18');
    expect(list()).toBe(before);
    expect(before).not.toContain('под календарём');
  });

  it('all names of a list stand on one edge, and so do those of a day with a homework', async () => {
    const app = await visit({ ...ILYA, device: () => setWindow(402, 874) });
    const columns = (scope: string) => new Set(nodesIn(app, scope, ROW).map((row) => flattenStyle((row.children[0] as HostNode).props.style).width));
    expect([...columns('schedule-list')]).toEqual([88]);
    expect([...columns('schedule-day-panel')]).toEqual([72]);
  });
});
