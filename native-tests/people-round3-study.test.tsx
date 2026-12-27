// What the pupils of the third walk of the test people stumbled over on the overview, in the schedule, on the page of a number, in the
// bell and in the profile, driven through the UI against the in-process mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, tap, typeTestId, visibleText, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const prop = (app: AppHandle, testID: string, name: string) => plain(String(byTestId(app, testID)?.props[name] ?? ''));
/** Presses without letting any time pass after it, like a second tap in a row. */
const touch = (app: AppHandle, testID: string) => app.rntl.fireEvent.press(byTestId(app, testID) as never);
const inside = (app: AppHandle, scope: string, testID: string) =>
  all(byTestId(app, scope) as HostNode, (node) => node.props.testID === testID && !isHidden(node))[0] ?? null;

describe('the window of a lesson (Илья, Мария, Саша)', () => {
  it('opens over the overview, and its cross leaves him there', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student' });
    await tap(app, '#schedule-next-following');
    await wait(app, 500, 'the window');
    expect(hasTestId(app, 'schedule-sheet-when')).toBe(true);
    expect(app.path()).toBe('/student');
    await tap(app, 'button:Закрыть');
    await wait(app, 500, 'closed');
    expect(hasTestId(app, 'schedule-sheet-when')).toBe(false);
    expect(app.path()).toBe('/student');
  });

  it('a second tap in a row does not take the request back; «Отозвать просьбу» answers in the open window', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    const signup = () => app.mock.backend.store.joinRequests.filter((row) => row.lessonId === 'les_live' && row.studentId === 'usr_ilya' && row.status === 'PENDING').length;
    await app.rntl.fireEvent.press(inside(app, 'schedule-day-panel', 'schedule-lesson-les_live') as never);
    await wait(app, 500, 'the window');
    expect(textIn(app, 'schedule-sheet-note')).toBe('Учитель решит, пустить ли');
    await touch(app, 'schedule-sheet-request');
    // Until the other button has come, and not a moment longer.
    for (let step = 0; step < 100 && !hasTestId(app, 'schedule-sheet-withdraw'); step += 1) await app.advance(50);
    expect(signup()).toBe(1);
    await touch(app, 'schedule-sheet-withdraw');
    await wait(app, 3_000, 'nothing has been sent');
    expect(signup()).toBe(1);

    await tap(app, '#schedule-sheet-withdraw');
    await wait(app, 1_000, 'withdrawn');
    expect(signup()).toBe(0);
    expect(textIn(app, 'schedule-sheet-note')).toBe('Просьба отозвана');
    expect(hasTestId(app, 'schedule-sheet-request')).toBe(true);
    // Of this visit only.
    await tap(app, 'button:Закрыть');
    await wait(app, 500, 'closed');
    await app.rntl.fireEvent.press(inside(app, 'schedule-day-panel', 'schedule-lesson-les_live') as never);
    await wait(app, 500, 'opened again');
    expect(textIn(app, 'schedule-sheet-note')).toBe('Учитель решит, пустить ли');
  });

  it('a request that waits is on the overview, and is taken back from there', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/student' });
    expect(prop(app, 'home-requests', 'accessibilityLabel')).toBe('Ждём ответа учителя');
    const row = pressables(byTestId(app, 'home-requests') as HostNode)[0];
    expect(plain(String(row?.props.accessibilityLabel))).toMatch(/\. Ждём ответа учителя\. Сегодня, \d\d:\d\d–\d\d:\d\d$/);
    await tap(app, `#${String(row?.props.testID)}`);
    await wait(app, 500, 'the window');
    await tap(app, '#schedule-sheet-withdraw');
    await wait(app, 1_000, 'withdrawn');
    expect(hasTestId(app, 'home-requests')).toBe(false);
    // The window has not emptied under the finger.
    expect(textIn(app, 'schedule-sheet-note')).toBe('Просьба отозвана');
    expect(app.path()).toBe('/student');
  });

  it('a lesson for him alone says so where no title does', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    const day = app.mock.studentStudy.getSchedule();
    await app.advance(1_500);
    const alone = (await day).lessons.find((lesson) => lesson.enrolled && !lesson.isOpen && !/индивидуальн/i.test(lesson.nameNearTime) && lesson.status === 'PLANNED');
    expect(alone).toBeDefined();
    await app.open(`/student/deadlines?lesson=${String(alone?.id)}`);
    await wait(app, 500, 'its day');
    // In the name, as a teacher writes it himself (round 4): in its row and in its window.
    expect(plain(textOf(inside(app, 'schedule-day-panel', `schedule-lesson-${String(alone?.id)}`) as HostNode))).toMatch(/Индивидуальное\n\S/);
    expect(plain(visibleText(app))).toMatch(/Индивидуальное( · |\n)\S/);
  });
});

describe('lessons that are over (Илья, Саша)', () => {
  it('are folded under the list, the last one first; the picked day is one row there', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    expect(hasTestId(app, 'schedule-past')).toBe(false);
    expect(prop(app, 'schedule-past-toggle', 'accessibilityLabel')).toMatch(/^Мои прошедшие занятия \(\d+\)$/);
    await tap(app, '#schedule-past-toggle');
    const ids = () =>
      all(byTestId(app, 'schedule-past') as HostNode, (node) => /^schedule-(lesson-les|day-elsewhere)/.test(String(node.props.testID)) && !isHidden(node)).map((node) =>
        String(node.props.testID),
      );
    const rows = app.mock.studentStudy.getSchedule();
    await app.advance(1_500);
    const past = (await rows).lessons.filter((lesson) => lesson.enrolled && lesson.status === 'FINISHED').map((lesson) => lesson.id);
    expect(ids()).toEqual([...past].reverse().map((id) => `schedule-lesson-${id}`));

    // What is over has no list and no places; it has its topics, and a word of its whiteboard.
    await app.rntl.fireEvent.press(inside(app, 'schedule-past', ids()[0] as string) as never);
    await wait(app, 500, 'the window');
    expect(textIn(app, 'schedule-sheet-meta')).not.toMatch(/Занято|Записано/);
    expect(textIn(app, 'schedule-sheet-topics')).toMatch(/^Тем[аы]: /);
    expect(hasTestId(app, 'schedule-sheet-board-pdf') || hasTestId(app, 'schedule-sheet-pdf-note')).toBe(true);
    expect(visibleText(app)).not.toContain('PDF доски нет.');
  });
});

describe('the page of a number (Саша, Вера, Даша)', () => {
  it('keeps the place of the verdict while it is read, and asks for it before the number has come', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student' });
    const { studentWork, studentStudy } = app.runtime.api;
    const read = studentWork.getHomework.bind(studentWork);
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    const homework = jest.spyOn(studentWork, 'getHomework').mockImplementation(async (...args) => {
      await held;
      return read(...args);
    });
    const detail = jest.spyOn(studentStudy, 'getNumberDetail');
    await app.rntl.act(async () => app.router.push('/student/numbers/215' as never));
    await app.advance(20);
    expect(detail).toHaveBeenCalled();
    expect(hasTestId(app, 'number-card')).toBe(false);
    expect(homework).toHaveBeenCalled();
    await app.advance(2_000);
    expect(hasTestId(app, 'number-card')).toBe(true);
    expect(prop(app, 'number-check-reading', 'accessibilityLabel')).toBe('Автопроверка: загружаем');
    release();
    await wait(app, 2_000, 'the homework has come');
    expect(hasTestId(app, 'number-check-reading')).toBe(false);
    expect(textIn(app, 'check-result-215')).toMatch(/^Автопроверка: перерешай/);
    // Until when it is handed in, with the hour.
    expect(textIn(app, 'number-homework')).toMatch(/\d\d:\d\d/);
  });

  it('the place goes when the read has failed', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student' });
    jest.spyOn(app.runtime.api.studentWork, 'getHomework').mockRejectedValue(new Error('broken'));
    await app.open('/student/numbers/215');
    await wait(app, 20_000, 'every attempt is over');
    expect(hasTestId(app, 'number-card')).toBe(true);
    expect(hasTestId(app, 'number-check-reading')).toBe(false);
  });

  it('says of its own note that nobody reads it, and at a lesson where to ask instead', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student/numbers/207' });
    expect(hasTestId(app, 'number-lesson')).toBe(true);
    if (hasTestId(app, 'number-homework')) throw new Error('207 stands in a homework now: take another number of the lesson');
    expect(prop(app, 'number-note-input', 'placeholder')).toBe('Заметка для себя — учитель её не увидит');
    await app.rntl.fireEvent.changeText(byTestId(app, 'number-note-input') as never, 'почему минус?');
    await wait(app, 3_000, 'saved');
    expect(textIn(app, 'number-note-status-owner')).toBe('Учитель это не увидит: спроси на доске или в видеозвонке');
  });

  it('a solved one that no homework has ever had is told so', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student/numbers/022001' });
    expect(textIn(app, 'number-nowhere')).toBe('Отмечен на занятии или учителем, не в ДЗ');
  });
});

describe('the bell (Вера, Мария, Полина)', () => {
  it('«Назначено занятие» opens that very lesson', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student' });
    await tap(app, '#app-bar-bell');
    const row = pressables(root(app)).find((node) => /^notification-/.test(String(node.props.testID)) && /^(Новое\. )?Назначено занятие/.test(String(node.props.accessibilityLabel)));
    await tap(app, `#${String(row?.props.testID)}`);
    await wait(app, 1_500, 'the lesson');
    expect(app.path()).toMatch(/^\/student\/deadlines/);
    expect(textIn(app, 'schedule-sheet-entry')).toMatch(/^Вход — во вкладке «Занятие»/);
  });

  it('news of the lesson he is at goes out by itself, news of another one stays', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student' });
    const { store } = app.mock.backend;
    const live = app.mock.studentWork.getLiveLesson();
    await app.advance(1_500);
    const { active } = await live;
    expect(active).not.toBeNull();
    const add = (type: 'lesson-join-decided' | 'lesson-scheduled', startsAt: string, params: object) =>
      store.notifications.insert({
        id: store.nextId('ntf'),
        userId: 'usr_sofia',
        type,
        title: 'Занятие',
        body: null,
        params: { title: 'Занятие', startsAt, ...params } as never,
        href: '/student/lesson',
        readAt: null,
        createdAt: new Date().toISOString(),
      }).id;
    const letIn = add('lesson-join-decided', active?.startsAt ?? '', { decision: 'approve' });
    const other = add('lesson-scheduled', '2030-01-01T10:00:00.000Z', {});
    const unread = (id: string) => store.notifications.get(id)?.readAt === null;
    void app.queryClient.invalidateQueries({ queryKey: ['shell', 'listNotifications'] });
    await wait(app, 1_000, 'the bell');
    expect([unread(letIn), unread(other)]).toEqual([true, true]);
    await app.open('/student/lesson');
    await wait(app, 1_500, 'at the lesson');
    expect([unread(letIn), unread(other)]).toEqual([false, true]);
  });
});

describe('what was said twice, or only with the hints on (Вера, Саша)', () => {
  it('letters in the search have one answer', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/number-search', expectPath: null });
    expect(hasTestId(app, 'number-search-format')).toBe(true);
    await typeTestId(app, 'number-search-input', 'линейные');
    expect(hasTestId(app, 'number-search-letters')).toBe(true);
    expect(hasTestId(app, 'number-search-format')).toBe(false);
  });

  it('when a reminder comes stands under its switch; the framed cell of the table is explained', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/settings', hints: false });
    expect(textIn(app, 'settings-reminder-lessonStart')).toContain('За 10 минут до занятия и в момент начала.');
    expect(textIn(app, 'settings-reminder-homeworkDeadlines')).toContain('За сутки и за два часа до срока сдачи.');
    await app.open('/student/info');
    expect(textIn(app, 'exam-scale-threshold')).toContain('Порог: 5 первичных → 27 тестовых, в рамке');
  });
});
