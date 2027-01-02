// What the pupils of the tenth and last walk of the test people stumbled over on the overview, in «Расписание», on the page of a number, in the bell and
// the profile (docs/qa/round-10.md). Driven through the UI against the in-process mock server.
import { afterEach, describe, expect, it } from '@jest/globals';

import type { ScheduleLessonDto } from '@/api/types';

import { byTestId, hasTestId, tap, typeTestId, visit, wait, type VisitOptions } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, flattenStyle, isHidden, textOf, type HostNode } from './support/tree';

const MINUTE = 60_000;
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
const onTablet = () => setWindow(820, 1180);
afterEach(() => setWindow(402, 874));

type Arrange = NonNullable<VisitOptions['arrange']>;
type Store = Parameters<Arrange>[0]['mock']['backend']['store'];
const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE).toISOString();

const scheduleOf = async (app: AppHandle): Promise<readonly ScheduleLessonDto[]> => {
  const read = app.mock.studentStudy.getSchedule();
  await app.advance(1_500);
  return (await read).lessons;
};
const openWindow = async (app: AppHandle, id: string) => {
  await app.open(`/student/deadlines?lesson=${id}`);
  await wait(app, 1_500, 'its window');
};
/** A lesson that is on, and the student is in it. */
const runningOf = (store: Store, studentId: string) => {
  const mine = new Set(store.participants.by('studentId', studentId).map((row) => row.lessonId));
  const lesson = store.lessons.all().find((row) => mine.has(row.id) && row.startsAt !== null && Date.parse(row.startsAt) < Date.now() && Date.parse(row.startsAt) + row.durationMinutes * MINUTE > Date.now());
  if (!lesson) throw new Error('a lesson that is on is needed');
  return lesson;
};

describe('«Обзор» (Илья, Артём, Саша, Вера)', () => {
  const DAY = 24 * 60 * MINUTE;
  /** Six homeworks ahead, a day apart, and three that are overdue. */
  const many =
    (photoIn: string | null): Arrange =>
    ({ mock }) => {
      const { store } = mock.backend;
      const [homework] = store.homeworks.by('studentId', 'usr_ilya');
      const [entry] = store.homeworkNumbers.by('assignmentId', homework?.id ?? '');
      const [photo] = store.homeworkPhotos.all();
      if (!homework || !entry || !photo) throw new Error('a homework with a number and a photo is needed');
      const number = store.numbers.all().find((row) => !store.statuses.by('studentId', 'usr_ilya').some((mark) => mark.homeworkNumberId === row.id));
      for (const row of store.homeworks.by('studentId', 'usr_ilya')) store.homeworks.delete(row.id);
      for (const [id, days] of [['a', 1], ['b', 2], ['c', 3], ['d', 4], ['e', 5], ['f', 6], ['late1', -2], ['late2', -3], ['late3', -4]] as const) {
        store.homeworks.insert({ ...homework, id: `hw_${id}`, title: `Домашнее ${id}`, deadlineAt: new Date(Date.now() + days * DAY).toISOString(), createdAt: ago(10 * 24 * 60) });
        store.homeworkNumbers.insert({ ...entry, id: `hn_${id}`, assignmentId: `hw_${id}`, homeworkNumberId: number?.id ?? entry.homeworkNumberId } as never);
      }
      if (photoIn) store.homeworkPhotos.insert({ ...photo, id: 'hwp_r10', assignmentId: `hw_${photoIn}`, createdAt: ago(5) });
    };
  const rows = (app: AppHandle) => idsOf(app, 'home-upcoming', /^home-upcoming-(card-hw_[a-z\d]+|overdue|all)$/).map((id) => id.replace(/^home-upcoming-(card-hw_)?/, ''));

  // 102 · 1.8: two of them stand first, so the row is there from the third on.
  it('«Просрочено: 3» is a row of its own and leads to the overdue homeworks; «Все ДЗ» has no figure', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student', arrange: many(null) });
    expect(rows(app)).toEqual(['late1', 'late2', 'a', 'b', 'overdue', 'all']);
    expect([textIn(app, 'home-upcoming-overdue'), textIn(app, 'home-upcoming-all')]).toEqual(['Просрочено: 3', 'Все ДЗ']);
    await tap(app, '#home-upcoming-overdue');
    await wait(app, 1_000, 'the list');
    expect(app.path().split('?')[0]).toBe('/student/homeworks');
    // Asked for once: the next time the list opens as ever.
    const { takeOverdueAsk } = require('@/screens/student/work/overdue-ask') as typeof import('@/screens/student/work/overdue-ask'); // eslint-disable-line @typescript-eslint/no-require-imports
    expect(takeOverdueAsk()).toBe(false);
  });

  it('a photo nobody has handed in is seen in the sixth homework too, on a phone and on a tablet', async () => {
    for (const device of [undefined, onTablet]) {
      const app = await visit({ as: 'ilya@example.com', url: '/student', arrange: many('f'), device });
      expect(rows(app)).toEqual(['late1', 'late2', 'a', 'b', 'f', 'overdue', 'all']);
      expect(textIn(app, 'home-upcoming-card-hw_f')).toContain('фото не сдано');
    }
  });

  it('a request names the lesson and who leads it; on a tablet it stands on a card like that of the lesson under it', async () => {
    const asked: Arrange = ({ mock }) => {
      const { store } = mock.backend;
      store.joinRequests.insert({ id: 'jr_r10', lessonId: 'les_live', studentId: 'usr_timur', status: 'PENDING', createdAt: ago(1), decidedAt: null, decidedById: null } as never);
    };
    const phone = await visit({ as: 'timur@example.com', url: '/student', arrange: asked });
    const lesson = (await scheduleOf(phone)).find((row) => row.id === 'les_live');
    const [first = '', ...others] = lesson?.teacherNames ?? [];
    const leaders = others.length > 0 ? `${first} и ещё ${others.length}` : first;
    expect(leaders).not.toBe('');
    expect(textIn(phone, 'home-request-les_live')).toContain(leaders);
    // The time is heard, not seen: it stands in the window.
    expect(textIn(phone, 'home-request-les_live')).not.toMatch(/\d\d:\d\d/);
    expect(spoken(phone, 'home-request-les_live')).toMatch(new RegExp(`^Ждём ответа учителя.+${leaders}.+\\d\\d:\\d\\d–\\d\\d:\\d\\d$`));
    const tablet = await visit({ as: 'timur@example.com', url: '/student', arrange: asked, device: onTablet });
    const fill = (testID: string) => flattenStyle(byTestId(tablet, testID)?.props.style as never).backgroundColor;
    expect(fill('home-requests')).toBeDefined();
    expect(flattenStyle(byTestId(tablet, 'home-request-les_live')?.props.style as never).paddingHorizontal).toBe(16);
  });

  it('a lesson whose time is out is grey, without the mint dot, and can still be opened', async () => {
    const at = (left: number): Arrange => ({ mock }) => {
      const { store } = mock.backend;
      const lesson = runningOf(store, 'usr_sofia');
      store.lessons.update(lesson.id, { startsAt: ago(lesson.durationMinutes - left) });
    };
    const live = await visit({ as: 'sofia@example.com', url: '/student', arrange: at(30) });
    expect([textIn(live, 'schedule-next-lesson-kicker'), hasTestId(live, 'schedule-next-lesson-dot')]).toEqual(['Идёт сейчас', true]);
    const over = await visit({ as: 'sofia@example.com', url: '/student', arrange: at(-10) });
    expect([textIn(over, 'schedule-next-lesson-kicker'), hasTestId(over, 'schedule-next-lesson-dot')]).toEqual(['Время занятия вышло', false]);
    expect(hasTestId(over, 'schedule-next-enter')).toBe(true);
  });
});

describe('the nearest homework over the month (Артём)', () => {
  it('says what the others are counted by, also while it is checked', async () => {
    const app = await visit({
      as: 'ilya@example.com',
      url: '/student/deadlines',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const day = new Date(Date.now() + 2 * 24 * 60 * MINUTE).toISOString();
        const open = store.homeworks.by('studentId', 'usr_ilya').filter((row) => row.deadlineAt !== null && Date.parse(row.deadlineAt) > Date.now());
        store.homeworks.by('studentId', 'usr_ilya').forEach((row) => store.homeworks.update(row.id, { deadlineAt: open.includes(row) ? day : null }));
      },
    });
    const line = () => textIn(app, 'schedule-next-deadline-due');
    expect(line()).toMatch(/до среды, \d\d:\d\d ?и ещё \d ДЗ в этот день$/);
    const shown = spoken(app, 'schedule-next-deadline');
    await app.rntl.act(async () =>
      void app.queryClient.setQueryData(['studentWork', 'listHomeworks'], (data: { assignments: object[] }) => ({ ...data, assignments: data.assignments.map((row) => ({ ...row, latestCheckStatus: 'CHECKING' })) })),
    );
    await app.advance(50);
    expect(shown).toMatch(/и ещё \d ДЗ в этот день$/);
    expect(line()).toMatch(/^Проверяется… ?до среды, \d\d:\d\d ?и ещё \d ДЗ в этот день$/);
  });
});

describe('the window of a lesson that is over (Кирилл, Полина, Мария)', () => {
  it('finished before its time it has no end, and says that it ended earlier', async () => {
    const app = await visit({
      as: 'sofia@example.com',
      url: '/student/deadlines',
      arrange: ({ mock }) => void mock.backend.store.lessons.update(runningOf(mock.backend.store, 'usr_sofia').id, { status: 'FINISHED', finishedAt: ago(1) }),
    });
    const today = new Date().toDateString();
    const own = (await scheduleOf(app)).find((row) => row.enrolled && row.status === 'FINISHED' && new Date(row.startsAt).toDateString() === today && Date.parse(row.startsAt) + row.durationMinutes * MINUTE > Date.now());
    if (!own) throw new Error('the finished lesson is needed');
    // In sight on the day of today, though others' lessons are folded there.
    expect(hasTestId(app, `schedule-lesson-${own.id}`)).toBe(true);
    await openWindow(app, own.id);
    expect(textIn(app, 'schedule-sheet-when')).toMatch(/^Сегодня в \d\d:\d\d$/);
    expect(spoken(app, 'schedule-sheet-when')).toMatch(/^Сегодня в \d\d:\d\d$/);
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Твоё занятие · закончилось раньше');
    // Somebody who was not in it.
    const other = await visit({
      as: 'timur@example.com',
      url: '/student/deadlines',
      arrange: ({ mock }) => void mock.backend.store.lessons.update('les_live', { status: 'FINISHED', finishedAt: ago(1) }),
    });
    await openWindow(other, 'les_live');
    expect(textIn(other, 'schedule-lesson-sheet')).toContain('Закончилось раньше · тебя в списке не было');
  });

  it('a request nobody has answered is told of in the same words as on «Занятие»', async () => {
    const after = (request: boolean): Arrange => ({ mock }) => {
      const { store } = mock.backend;
      store.lessons.update('les_live', { startsAt: ago(95) });
      if (request) store.joinRequests.insert({ id: 'jr_r10', lessonId: 'les_live', studentId: 'usr_timur', status: 'PENDING', createdAt: ago(40), decidedAt: null, decidedById: null } as never);
    };
    const app = await visit({ as: 'timur@example.com', url: '/student/lesson', arrange: after(true) });
    expect(textIn(app, 'lesson-join-pending-text')).toBe('Учитель не ответил на просьбу');
    await openWindow(app, 'les_live');
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Прошло · учитель не ответил на просьбу');
    const silent = await visit({ as: 'timur@example.com', url: '/student/deadlines', arrange: after(false) });
    await openWindow(silent, 'les_live');
    expect(textIn(silent, 'schedule-lesson-sheet')).toContain('Прошло · тебя в списке не было');
  });
});

describe('the page of a number (Софья, Илья, Саша)', () => {
  const change = async (app: AppHandle, key: readonly string[], patch: (data: never) => unknown) => {
    await app.rntl.act(async () => void app.queryClient.setQueryData(key, patch));
    await app.advance(50);
  };

  it('a red number handed in again on the lesson has no red over it, and says when it was sent and who marks it', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/numbers/010213' });
    await change(app, ['studentStudy', 'getNumberDetail', '010213'], (data: { number: object }) => ({ ...data, number: { ...data.number, status: 'RED' } }));
    const submission = { id: 'sub', itemId: 'li', status: 'DONE', verdict: 'UNCERTAIN', comment: null, errorCode: null, submittedAt: new Date().toISOString(), checkedAt: null, checkSkipped: true };
    const item = (patch: object) =>
      change(app, ['studentWork', 'getLiveLesson'], (data: { active: { items: { number: string }[] } }) => ({
        ...data,
        active: { ...data.active, items: data.active.items.map((entry) => (entry.number === '010213' ? { ...entry, ...patch } : entry)) },
      }));
    await item({ result: null, closed: false, submission });
    expect(textIn(app, 'number-lesson-word')).toMatch(/^Сдано на занятии сегодня в \d\d:\d\d, отметку поставит учитель$/);
    expect(hasTestId(app, 'number-card-status')).toBe(false);
    expect(spoken(app, 'number-card')).toBe('№ 010213, не решено');
    // The teacher has given back what the check had counted: it takes no photo any more, and «перерешай» would lead nowhere.
    await item({ result: 'NOT_SOLVED', closed: true, submission: { ...submission, verdict: 'CORRECT', checkSkipped: false } });
    expect(textIn(app, 'number-lesson-word')).toBe('Учитель не засчитал. Спроси его');
  });

  it('a broken statement asks to ask the teacher only where he would hear it', async () => {
    const his = await visit({ as: 'ilya@example.com', url: '/student/numbers/220' });
    expect(textIn(his, 'number-card')).toContain('Ошибка в условии, не у тебя. Спроси учителя');
    const nowhere = await visit({ as: 'sasha@example.com', url: '/student/numbers/220' });
    expect(textIn(nowhere, 'number-card')).toContain('Ошибка в условии, не у тебя');
    expect(textIn(nowhere, 'number-card')).not.toContain('Спроси учителя');
  });

  it('that a mark is older than the homework is said once, at the mark', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/numbers/010209' });
    expect([textIn(app, 'number-card-status'), textIn(app, 'number-card-hint')]).toEqual(['не решено', 'Отметка — с прошлой работы']);
    expect(textIn(app, 'number-card').match(/с прошлой работы/g)).toHaveLength(1);
  });
});

describe('the bell and the profile (Илья, Кирилл, Мария)', () => {
  it('what has come today stands first, read or not; «Назначен срок» opens the page of its number', async () => {
    const app = await visit({
      as: 'dasha@example.com',
      url: '/notifications',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        store.notifications.deleteWhere((row) => row.userId === 'usr_dasha');
        const row = (id: string, minutes: number, read: boolean, more: object = {}) =>
          store.notifications.insert({ id, userId: 'usr_dasha', type: 'platform-announcement', title: `Новость ${id}`, body: '', params: null, href: null, createdAt: ago(minutes), readAt: read ? ago(minutes) : null, ...more } as never);
        row('r1', 5, true);
        row('r2', 60, false, { type: 'homework-assigned', href: '/student/homeworks', params: { variant: 'deadline', topic: 'Линейные уравнения', numbers: '120', count: 1, deadlineAt: ago(-24 * 60) } });
        row('r3', 2 * 24 * 60, true);
        row('r4', 5 * 24 * 60, false);
      },
    });
    expect(idsOf(app, 'notifications-sheet', /^notification-r\d+$/)).toEqual(['notification-r1', 'notification-r2', 'notification-r4', 'notification-r3']);
    await tap(app, '#notification-r2');
    await wait(app, 1_000, 'the number');
    expect(app.path()).toBe('/student/numbers/120');
  });

  it('an erased name is called empty, for a pupil and for a teacher, and nothing is sent', async () => {
    for (const as of ['maria@example.com', 'teacher@example.com'] as const) {
      const app = await visit({ as, url: '/settings' });
      await tap(app, '#settings-account');
      await typeTestId(app, 'settings-name', ' ');
      await tap(app, '#settings-save-name');
      expect(textIn(app, 'settings-profile-notice')).toBe('Имя не может быть пустым');
    }
  });
});
