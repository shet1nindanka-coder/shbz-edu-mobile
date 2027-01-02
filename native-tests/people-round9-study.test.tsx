// What the pupils of the ninth walk of the test people — a school that is a year old — stumbled over in «Расписание», on the overview, in the
// theory, the bell and the profile (docs/qa/round-09.md). Driven through the UI against the in-process mock server.
import { afterEach, describe, expect, it } from '@jest/globals';

import type { ScheduleLessonDto } from '@/api/types';

import { byTestId, hasTestId, keyOf, root, tap, visit, wait, type VisitOptions } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

const DAY = 24 * 60 * 60_000;
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const spoken = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const idsOf = (app: AppHandle, inside: string, pattern: RegExp): string[] =>
  all(byTestId(app, inside) as HostNode, (node) => pattern.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.testID));

/** The one of the app that is on: every launch has its own modules. */
const native = () => require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
const setWindow = (width: number, height: number) => {
  const window = { width, height, scale: 2, fontScale: 1 };
  native().Dimensions.set({ window, screen: window });
};
const onTablet = () => setWindow(1180, 820);
afterEach(() => setWindow(402, 874));

/** The last button of that name: of a question, not the one it was asked from. */
async function answer(app: AppHandle, label: string): Promise<void> {
  await app.rntl.fireEvent.press(pressables(root(app)).filter((node) => keyOf(node) === `button:${label}` && !isHidden(node)).at(-1) as never);
}

const scheduleOf = async (app: AppHandle): Promise<readonly ScheduleLessonDto[]> => {
  const read = app.mock.studentStudy.getSchedule();
  await app.advance(1_500);
  return (await read).lessons;
};

/** The app stands on Monday, 16 November 2026, noon. */
const day = (offset: number, hour: number) => new Date(Date.parse('2026-11-16T00:00:00.000+03:00') + offset * DAY + hour * 60 * 60_000).toISOString();
type Arrange = NonNullable<VisitOptions['arrange']>;
/** So many open lessons of others on that day. */
const others = ({ mock }: Parameters<Arrange>[0], count: number, offset: number): string[] => {
  const { store } = mock.backend;
  const [open] = store.lessons.filter((row) => row.isOpen && row.startsAt !== null);
  if (!open) throw new Error('an open lesson is needed');
  return Array.from({ length: count }, (_, index) => {
    const id = `les_round9_${offset < 0 ? 'past' : 'next'}${Math.abs(offset)}_${index}`;
    store.lessons.insert({ ...open, id, startsAt: day(offset, 10 + index), durationMinutes: 45, status: 'PLANNED', finishedAt: null } as never);
    return id;
  });
};
const ROWS = /^schedule-lesson-les_[a-z_\d]+$/;

describe('a day that is over (Мария, Кирилл, Полина)', () => {
  it('begins with his own lesson; those of others stand behind one row, and the month has no ring of theirs', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines', arrange: (launched) => void others(launched, 3, -4) });
    const own = (await scheduleOf(app)).filter((lesson) => lesson.enrolled && lesson.startsAt.startsWith('2026-11-12'));
    expect(own.length).toBeGreaterThan(0);
    // The week before this one is folded on a phone (102 · 4.10).
    await tap(app, '#calendar-prev');
    await tap(app, '#calendar-day-2026-11-12');
    const rows = () => idsOf(app, 'schedule-day-panel', ROWS);
    expect(rows()).toEqual(own.map((lesson) => `schedule-lesson-${lesson.id}`));
    const [, folded] = /^Другие занятия \((\d+)\)$/.exec(textIn(app, 'schedule-day-others-toggle')) ?? [];
    expect(Number(folded)).toBeGreaterThanOrEqual(3);
    await tap(app, '#schedule-day-others-toggle');
    expect(rows()).toHaveLength(own.length + Number(folded));
    // Another day and this one again — folded again.
    await tap(app, '#calendar-day-2026-11-13');
    await tap(app, '#calendar-day-2026-11-12');
    expect(rows()).toHaveLength(own.length);
    // A day with nothing of his is not marked; he still finds what was there.
    const strangers = app.mock.backend.store.lessons.filter((row) => row.id.startsWith('les_round9'));
    for (const row of strangers) app.mock.backend.store.lessons.update(row.id, { startsAt: day(-6, 10 + strangers.indexOf(row)) });
    await app.rntl.act(async () => void app.queryClient.refetchQueries({ queryKey: ['studentStudy', 'getSchedule'] }));
    await wait(app, 2_000, 'read again');
    expect(spoken(app, 'calendar-day-2026-11-10')).toBe('10 ноября');
    await tap(app, '#calendar-day-2026-11-10');
    expect(textIn(app, 'schedule-day-body')).toMatch(/^Другие занятия \(\d+\)$/);
  });

  it('‹ and › lead to its neighbours, past the last drawn day too, and the arrows are the same ones', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    const now = () => [textIn(app, 'schedule-day-title'), textIn(app, 'calendar-month')];
    // The days of December that are drawn under November turn no month (102 · 4.9).
    await tap(app, '#calendar-day-2026-12-12');
    const arrow = byTestId(app, 'schedule-day-next');
    await tap(app, '#schedule-day-next');
    expect(now()).toEqual(['13 декабря', 'Ноябрь 2026 г.']);
    await tap(app, '#schedule-day-next');
    expect(now()).toEqual(['14 декабря', 'Декабрь 2026 г.']);
    // Not drawn anew for the other day: a screen reader stays on it.
    expect(byTestId(app, 'schedule-day-next')).toBe(arrow);
    await tap(app, '#calendar-day-2026-11-30');
    expect(now()).toEqual(['30 ноября', 'Декабрь 2026 г.']);
    await tap(app, '#schedule-day-prev');
    expect(now()).toEqual(['29 ноября', 'Ноябрь 2026 г.']);
  });

  it('before the first day the server gives lessons of it says so, and not that there was nothing', async () => {
    const app = await visit({
      as: 'ilya@example.com',
      url: '/student/deadlines?day=2026-09-10',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const [homework] = store.homeworks.filter((row) => row.studentId === 'usr_ilya');
        if (!homework) throw new Error('a homework of his is needed');
        store.homeworks.update(homework.id, { deadlineAt: '2026-09-09T17:00:00.000Z' });
      },
    });
    const line = 'Занятия здесь видны с 3 октября';
    expect(hasTestId(app, 'schedule-day-empty')).toBe(false);
    expect(textIn(app, 'schedule-day-reach')).toBe(line);
    // A homework of that day stands first, the line under it.
    await tap(app, '#schedule-day-prev');
    expect(textIn(app, 'schedule-day-body')).toMatch(new RegExp(`^.+выполнено.+${line}$|^.+просрочено.+${line}$`));
    await app.open('/student/deadlines?day=2026-10-03');
    await wait(app, 500, 'the day');
    expect(hasTestId(app, 'schedule-day-reach')).toBe(false);
    // … and so the list of his past lessons ends.
    await tap(app, '#schedule-past-toggle');
    while (hasTestId(app, 'schedule-past-more')) await tap(app, '#schedule-past-more');
    expect(textIn(app, 'schedule-past-end')).toBe(line);
  });

  it('a newcomer had nothing before that day: his past lessons end without the line', async () => {
    const app = await visit({
      as: 'vera.g@example.com',
      url: '/student/deadlines',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const [own] = store.participants.filter((row) => row.studentId === 'usr_vera');
        if (!own) throw new Error('a lesson of hers is needed');
        store.lessons.update(own.lessonId, { startsAt: day(-1, 12) });
      },
    });
    await tap(app, '#schedule-past-toggle');
    expect(idsOf(app, 'schedule-past', ROWS).length).toBeGreaterThan(0);
    expect(hasTestId(app, 'schedule-past-end')).toBe(false);
  });

  it('the button of an empty day says what is there: a lesson, or the deadline of a homework', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines?day=2027-02-10' });
    const { lessons, items } = await (async () => {
      const read = app.mock.studentStudy.getHomeworkDeadlines();
      const schedule = await scheduleOf(app);
      return { lessons: schedule.filter((lesson) => lesson.enrolled && lesson.status !== 'FINISHED'), items: (await read).items };
    })();
    const last = Math.max(...lessons.map((lesson) => Date.parse(lesson.startsAt)));
    const due = Math.max(...items.filter((item) => item.deadlineAt && item.solvedCount < item.totalNumbers).map((item) => Date.parse(item.deadlineAt as string)));
    expect(textIn(app, 'schedule-day-jump')).toMatch(due > last ? /^Срок ДЗ — / : /^Твоё занятие — /);
    await app.rntl.act(async () => {
      for (const row of app.mock.backend.store.homeworks.filter((homework) => homework.studentId === 'usr_ilya')) app.mock.backend.store.homeworks.update(row.id, { deadlineAt: null });
      void app.queryClient.refetchQueries({ queryKey: ['studentStudy', 'getHomeworkDeadlines'] });
    });
    await wait(app, 2_000, 'read again');
    expect(textIn(app, 'schedule-day-jump')).toMatch(/^Твоё занятие — /);
  });
});

describe('«Можно записаться» under his own lessons (Артём, Саша)', () => {
  const ahead: Arrange = (launched) => void others(launched, 8, 5);
  const listed = (app: AppHandle) => idsOf(app, 'schedule-list', /^schedule-lesson-les_round9_[a-z_\d]+$/).length;

  it('begins with a few rows; «Показать ещё» unfolds the rest, and a sign-up does not fold it', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines', arrange: ahead });
    const before = listed(app);
    expect(before).toBeLessThan(8);
    await tap(app, '#schedule-sign-up-more');
    expect(listed(app)).toBe(8);
    expect(hasTestId(app, 'schedule-sign-up-more')).toBe(false);
    await tap(app, '#schedule-lesson-les_round9_next5_7');
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 2_000, 'signed up');
    await answer(app, 'Закрыть');
    await wait(app, 1_000, 'closed');
    expect(listed(app)).toBe(8);
    // Left and come back to: a few rows again.
    await app.open('/student');
    await app.open('/student/deadlines');
    expect(hasTestId(app, 'schedule-sign-up-more')).toBe(true);
  });

  it('a link to it and the button over the month lead to the whole list', async () => {
    const linked = await visit({ as: 'ilya@example.com', url: '/student/deadlines?signUp=1', arrange: ahead });
    await wait(linked, 500, 'followed');
    expect(listed(linked)).toBe(8);
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines', arrange: ahead });
    await tap(app, '#schedule-to-sign-up');
    await wait(app, 100, 'the whole list');
    expect(listed(app)).toBe(8);
  });

  it('without a lesson of one’s own the list is whole, as before', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/deadlines', arrange: ahead });
    expect(listed(app)).toBe(8);
    expect(hasTestId(app, 'schedule-sign-up-more')).toBe(false);
  });
});

describe('two lessons of one name at one hour (Вера)', () => {
  it('the warning and the question name the teacher', async () => {
    const app = await visit({
      as: 'timur@example.com',
      url: '/student/deadlines',
      arrange: (launched) => {
        const [first = '', second = ''] = others(launched, 2, 5);
        const { store } = launched.mock.backend;
        store.lessons.update(first, { title: 'Математика', autoTitle: false, teacherId: 'usr_igor', startsAt: day(5, 18) });
        store.lessons.update(second, { title: 'Математика', autoTitle: false, teacherId: 'usr_anna', startsAt: day(5, 18) });
      },
    });
    const open = async (id: string) => {
      await app.open(`/student/deadlines?lesson=${id}`);
      await wait(app, 1_000, 'its window');
    };
    await open('les_round9_next5_0');
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 2_000, 'signed up');
    await answer(app, 'Закрыть');
    await wait(app, 1_000, 'closed');
    await open('les_round9_next5_1');
    expect(textIn(app, 'schedule-sheet-clash')).toMatch(/^В это время у тебя уже: Математика, Игорь Соколов, \d\d:00–\d\d:45/);
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 2_000, 'signed up');
    await tap(app, '#schedule-sheet-cancel');
    await wait(app, 1_000, 'the question');
    expect(textIn(app, 'schedule-cancel-dialog')).toMatch(/:45\.\nВедёт Анна Петрова\.\n/);
  });

  it('a lesson of others that is over has the theory of the topic its name says', async () => {
    const app = await visit({
      as: 'vera.g@example.com',
      url: '/student/deadlines',
      arrange: (launched) => {
        const [id = ''] = others(launched, 1, -2);
        const { store } = launched.mock.backend;
        const topic = store.topics.filter((row) => row.theoryFileId !== null)[0];
        store.lessons.update(id, { title: `Открытое занятие · ${topic?.title ?? ''}`, autoTitle: false });
      },
    });
    await app.open('/student/deadlines?lesson=les_round9_past2_0');
    await wait(app, 1_500, 'its window');
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Прошло · тебя в списке не было');
    const [row] = idsOf(app, 'schedule-lesson-sheet', /^schedule-sheet-theory-/);
    expect(spoken(app, row as string) || textIn(app, row as string)).toMatch(/^Теория: /);
  });
});

describe('«Мой прогресс» on a phone (Артём)', () => {
  const manyTopics: Arrange = ({ mock }) => {
    const { store } = mock.backend;
    const [topic] = store.topics.all();
    const [number] = store.numbers.all();
    const [mark] = store.statuses.all();
    if (!topic || !number || !mark) throw new Error('a topic, a number and a mark are needed');
    store.statuses.deleteWhere((row) => row.studentId === 'usr_timur');
    for (let n = 1; n <= 12; n += 1) {
      store.topics.insert({ ...topic, id: `top_r9_${n}`, title: `Тема ${n}`, order: 1_000 + n } as never);
      store.numbers.insert({ ...number, id: `num_r9_${n}`, topicId: `top_r9_${n}`, number: `9${100 + n}` } as never);
      store.statuses.insert({ ...mark, id: `st_r9_${n}`, studentId: 'usr_timur', homeworkNumberId: `num_r9_${n}`, status: n === 11 ? 'RED' : 'GREEN' } as never);
    }
  };
  const rows = (app: AppHandle) => idsOf(app, 'home-progress', /^home-progress-topic-/).map((id) => id.replace('home-progress-topic-top_r9_', ''));

  it('shows six of them, the red one among them, in the order of the book; the rest unfolds in place and stays over a number', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student', arrange: manyTopics });
    expect(rows(app)).toEqual(['1', '2', '3', '4', '5', '11']);
    expect(textIn(app, 'home-progress-more')).toBe('Показать ещё 6');
    await tap(app, '#home-progress-more');
    expect(rows(app)).toHaveLength(12);
    expect(hasTestId(app, 'home-progress-more')).toBe(false);
    await app.open('/student/theory');
    await app.open('/student');
    expect(rows(app)).toHaveLength(6);
  });

  it('is whole on a tablet', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student', arrange: manyTopics, device: onTablet });
    expect(rows(app)).toHaveLength(12);
  });
});

describe('the theory (Вера, Полина, Саша)', () => {
  it('a tablet opens it with the topic picked last; the last line says that the other topics have none', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/theory', device: onTablet });
    const [, , third] = idsOf(app, 'theory-list', /^theory-card-/);
    await tap(app, `#${third}`);
    expect(app.queryClient.getQueryData(['studentStudy', 'lastTheory'])).toBe(third?.replace('theory-card-', ''));
    const { isPersistableQueryKey } = require('@/services/query/persist-policy') as typeof import('@/services/query/persist-policy'); // eslint-disable-line @typescript-eslint/no-require-imports
    expect(isPersistableQueryKey(['studentStudy', 'lastTheory'])).toBe(true);
    // The next start of the app: what was kept is there before the page is.
    const again = await visit({ as: 'ilya@example.com', url: '/student', device: onTablet });
    await again.rntl.act(async () => void again.queryClient.setQueryData(['studentStudy', 'lastTheory'], third?.replace('theory-card-', '')));
    await again.open('/student/theory');
    expect((byTestId(again, third as string)?.props.accessibilityState as { selected?: boolean }).selected).toBe(true);
  });

  it('says it only when a topic of his own is not there, and not under a search', async () => {
    const without: Arrange = ({ mock }) => {
      const { store } = mock.backend;
      const [homework] = store.homeworks.filter((row) => row.studentId === 'usr_ilya');
      const topic = store.topics.get(homework?.topicId ?? '');
      if (topic) store.topics.update(topic.id, { theoryFileId: null } as never);
    };
    const app = await visit({ as: 'ilya@example.com', url: '/student/theory', arrange: without });
    await wait(app, 1_500, 'the topics of his own');
    expect(textIn(app, 'theory-rest-none')).toBe('По остальным темам теории пока нет');
    const newcomer = await visit({ as: 'vera.g@example.com', url: '/student/theory' });
    await wait(newcomer, 1_500, 'the topics of her own');
    expect(hasTestId(newcomer, 'theory-rest-none')).toBe(false);
  });
});

describe('the bell (Игорь, Мария, Даша)', () => {
  const bell = (rows: { id: string; minutes: number; read: boolean }[]): Arrange => ({ mock }) => {
    const { store } = mock.backend;
    store.notifications.deleteWhere((row) => row.userId === 'usr_dasha');
    for (const { id, minutes, read } of rows) {
      const createdAt = new Date(Date.now() - minutes * 60_000).toISOString();
      store.notifications.insert({ id, userId: 'usr_dasha', type: 'platform-announcement', title: `Новость ${id}`, body: '', params: null, href: null, createdAt, readAt: read ? createdAt : null } as never);
    }
  };
  const rows = (app: AppHandle) => idsOf(app, 'notifications-sheet', /^notification-r\d+$/).map((id) => id.replace('notification-', ''));

  it('of the days before, what has not been read stands first; a row that opens nothing is read where it stands, and the sheet stays', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/notifications', arrange: bell([{ id: 'r1', minutes: 25 * 60, read: true }, { id: 'r2', minutes: 26 * 60, read: true }, { id: 'r3', minutes: 3 * 24 * 60, read: false }]) });
    expect(rows(app)).toEqual(['r3', 'r1', 'r2']);
    expect(byTestId(app, 'notification-r3')?.props.accessibilityRole).toBe('text');
    await tap(app, '#notification-r3');
    await wait(app, 1_000, 'read');
    expect(app.path()).toBe('/notifications');
    expect(rows(app)).toEqual(['r3', 'r1', 'r2']);
    expect((byTestId(app, 'notification-r3')?.props.accessibilityState as { selected?: boolean }).selected).toBe(false);
    expect(hasTestId(app, 'notifications-older')).toBe(false);
  });

  it('a list as long as the server gives it ends with a word', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/notifications', arrange: bell(Array.from({ length: 25 }, (_, index) => ({ id: `r${index}`, minutes: 10 + index, read: true }))) });
    expect(rows(app)).toHaveLength(20);
    expect(textIn(app, 'notifications-older')).toBe('Более ранние здесь не показаны');
  });
});
