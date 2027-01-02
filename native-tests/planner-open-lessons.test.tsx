// The planner after groups were removed (27.11.2026): an individual lesson is for one student picked on the
// chooser, a lesson for several is an open lesson of the schedule. Driven through the UI on the mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { pickLessonStartToday } from './support/planner';
import { textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

function arm(app: AppHandle, method: string, error: 'rateLimited' | 'notFound' | 'serviceUnavailable', times = 1): void {
  app.mock.controls.set('forceNextError', { method, error, times });
}

async function call<T>(app: AppHandle, request: () => Promise<T>): Promise<T> {
  const pending = request();
  await app.advance(3000);
  return pending;
}

/** The queries the spy saw invalidated, as JSON keys. */
function invalidatedKeys(spy: { mock: { calls: unknown[][] } }): string[] {
  return spy.mock.calls.map(([filters]) => JSON.stringify((filters as { queryKey?: unknown } | undefined)?.queryKey));
}

/** Lets a bottom sheet (or an action sheet, which runs the chosen action once it is closed) slide. */
async function slide(app: AppHandle): Promise<void> {
  await app.advance(400);
  await app.settle();
}

describe('new lesson: the chooser of the student', () => {
  // There is no inner step since the December sync (93-sync-lessons §2.5.2): picking a student and «Сменить»
  // replace the route, so the iOS swipe stays on and "back" always leaves «Новое занятие».
  it('picking a student replaces the chooser, «Сменить» brings it back, the app bar arrow leaves the screen', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    await app.open('/teacher/lessons/new');
    // Screens of the root stack have the gesture off by design: count, and compare with the chooser.
    const gestureOffCount = () => {
      const nodes: HostNode[] = [];
      const walkTree = (node: HostNode) => {
        if (node.props && node.props.gestureEnabled === false) nodes.push(node);
        for (const child of node.children ?? []) if (typeof child !== 'string') walkTree(child);
      };
      walkTree(app.screen.container as unknown as HostNode);
      return nodes.length;
    };
    const atChooser = gestureOffCount();
    expect(hasTestId(app, 'lesson-targets-list')).toBe(true);
    await tap(app, '#lesson-targets-student-usr_ilya');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/new?studentId=usr_ilya');
    expect(hasTestId(app, 'lesson-new-solo')).toBe(true);
    expect(gestureOffCount()).toBe(atChooser);
    await tap(app, '#lesson-new-student');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/new');
    expect(hasTestId(app, 'lesson-targets-list')).toBe(true);
    await tap(app, '#lesson-new-app-bar-back');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons');
  });

  it('a picked student that answers 404 shows the 404 page; back leaves «Новое занятие»', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    await app.open('/teacher/lessons/new');
    expect(hasTestId(app, 'lesson-targets-student-usr_ilya')).toBe(true);
    arm(app, 'planner.getLessonNewForm', 'notFound', 3);
    await tap(app, '#lesson-targets-student-usr_ilya');
    await app.advance(3000);
    await app.settle();
    expect(hasTestId(app, 'not-found')).toBe(true);
    await app.rntl.act(async () => {
      app.router.back();
    });
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons');
  });

  it('the teacher\'s favorites first, everyone on the second tab, anyone by name', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new' });
    const targets = jest.spyOn(app.runtime.api.planner, 'getLessonTargets');
    // Анна has favorites: two tabs; «Все ученики» asks the server for everyone.
    const scope = app.screen.getByTestId('lesson-targets-scope');
    await app.rntl.fireEvent.press(app.rntl.within(scope).getAllByRole('radio')[1]);
    await app.settle();
    expect(targets.mock.calls.some(([query]) => (query as { scope?: string } | undefined)?.scope === 'all')).toBe(true);
    await tap(app, '#lesson-targets-search');
    const field = app.screen.getByTestId('lesson-targets-search');
    await app.rntl.fireEvent.changeText(field, 'Илья');
    await app.advance(400);
    await app.settle();
    expect(targets.mock.calls.some(([query]) => (query as { q?: string } | undefined)?.q === 'Илья')).toBe(true);
    expect(hasTestId(app, 'lesson-targets-student-usr_ilya')).toBe(true);
    expect(hasTestId(app, 'lesson-targets-scope')).toBe(false);
  });
});

describe('plan completion refreshes what shows the lesson (#220)', () => {
  it('the board tells the list, the schedule and the student card when the plan of a new lesson is ready', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya' });
    await tap(app, '#lesson-new-title');
    await app.rntl.fireEvent.changeText(app.screen.getByTestId('lesson-new-title'), 'STALETEST');
    // Every lesson start needs a time (93-sync-lessons §2.5.3).
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    const invalidate = jest.spyOn(app.queryClient, 'invalidateQueries');
    await app.rntl.fireEvent.press(app.screen.getByTestId('lesson-new-submit'));
    await app.advance(3000);
    expect(app.path()).toMatch(/\/teacher\/lessons\/les_/);
    invalidate.mockClear();
    for (let second = 0; second < 40; second += 1) await app.advance(1000);
    await app.settle();
    const keys = invalidatedKeys(invalidate);
    expect(keys).toContain(JSON.stringify(['planner', 'listLessons']));
    expect(keys).toContain(JSON.stringify(['planner', 'getSchedule']));
    expect(keys).toContain(JSON.stringify(['teacherStudents']));
  });
});

describe('staff schedule: taking, joining and giving up an open lesson', () => {
  it('a teacher takes a leaderless lesson from the row\'s sheet', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    expect(hasTestId(app, 'staff-schedule-calendar')).toBe(true);
    expect(hasTestId(app, 'staff-schedule-upcoming')).toBe(true);
    const take = jest.spyOn(app.runtime.api.planner, 'takeLessonLead');
    expect(await tap(app, '#staff-schedule-lesson-les_open_free')).toBe(true);
    // One thing can be done with somebody else's lesson: a sheet of facts with one button, not a menu (99 §6.4).
    expect(hasTestId(app, 'schedule-lesson-actions')).toBe(false);
    expect(hasTestId(app, 'schedule-lead-sheet')).toBe(true);
    expect(textOf(byTestId(app, 'schedule-lead-submit')!)).toBe('Вести занятие');
    expect(textOf(byTestId(app, 'schedule-lead-meta')!)).toContain('Ведущий пока не назначен');
    await tap(app, '#schedule-lead-submit');
    await slide(app);
    expect(take).toHaveBeenCalledWith('les_open_free');
    expect(hasTestId(app, 'schedule-lead-sheet')).toBe(false);
    const schedule = await call(app, () => app.mock.planner.getSchedule());
    const taken = schedule.lessons.find((lesson) => lesson.id === 'les_open_free');
    expect(taken?.hasTeacher).toBe(true);
    expect(taken?.teacherNames).toContain('Анна Петрова');
  });

  it('joins a lesson another teacher leads as a co-leader («Вести тоже»)', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    const take = jest.spyOn(app.runtime.api.planner, 'takeLessonLead');
    expect(await tap(app, '#staff-schedule-lesson-les_open_full')).toBe(true);
    expect(textOf(byTestId(app, 'schedule-lead-submit')!)).toBe('Вести тоже');
    await tap(app, '#schedule-lead-submit');
    await slide(app);
    expect(take).toHaveBeenCalledWith('les_open_full');
  });

  it('gives up her own lesson before the start, and a refusal is shown on the screen', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    const release = jest.spyOn(app.runtime.api.planner, 'releaseLessonLead');
    arm(app, 'planner.releaseLessonLead', 'serviceUnavailable');
    expect(await tap(app, '#staff-schedule-lesson-les_open_avail')).toBe(true);
    expect(hasTestId(app, 'schedule-lesson-actions-openBoard')).toBe(true);
    await tap(app, '#schedule-lesson-actions-leave');
    await slide(app);
    // Asked first (98 R28): whose lesson, when, how many signed up, and that nobody is left to lead it.
    expect(release).not.toHaveBeenCalled();
    const question = visibleText(app).replace(/\u00a0/g, ' ');
    expect(question).toMatch(/Отказаться от занятия\?/);
    expect(question).toMatch(/«.+», .+, \d{2}:\d{2}\. Вы перестанете его вести\./);
    expect(question).toContain('Других ведущих нет — занятие останется без учителя.');
    await tap(app, 'button:Отказаться');
    await slide(app);
    expect(release).toHaveBeenCalledWith('les_open_avail');
    // The question stays and says it over its buttons (round 5).
    expect(hasTestId(app, 'lesson-leave-dialog')).toBe(true);
    expect(hasTestId(app, 'lesson-leave-error')).toBe(true);
  });

  // A lesson is made in «Занятия»; the schedule has a way to it under an empty day alone (102 · 4.3, tests in planner-schedule-102). The open lesson is the second
  // kind of the one «Новое занятие» screen, switched in the header; a created lesson opens its board in place of the form.
  it('«Новое занятие»: the open kind creates an open lesson and opens its board', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    const create = jest.spyOn(app.runtime.api.planner, 'createOpenLesson');
    await tap(app, '#lessons-compose');
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/new');
    expect(await tap(app, 'tab:Открытое, с записью')).toBe(true);
    await app.settle();
    expect(app.path()).toBe('/teacher/lessons/new?kind=open');
    expect(hasTestId(app, 'lesson-new-open')).toBe(true);
    // No date yet: the main button is the way to it, and nothing can be sent.
    expect([hasTestId(app, 'open-lesson-set-time'), hasTestId(app, 'open-lesson-submit')]).toEqual([true, false]);
    // A teacher leads his own lesson: there is no teacher picker.
    expect(hasTestId(app, 'open-lesson-teacher')).toBe(false);
    await tap(app, '#open-lesson-title');
    await app.rntl.fireEvent.changeText(app.screen.getByTestId('open-lesson-title'), 'Разбор олимпиады');
    await tap(app, '#open-lesson-capacity-minus');
    await pickLessonStartToday(app, '#open-lesson-starts-at');
    await tap(app, '#open-lesson-submit');
    await app.advance(3000);
    await slide(app);
    expect(create).toHaveBeenCalledTimes(1);
    const body = create.mock.calls[0][0] as { title?: string; capacity: number; startsAt: string; teacherId?: string };
    expect(body.title).toBe('Разбор олимпиады');
    expect(body.capacity).toBe(9);
    expect(body.teacherId).toBeUndefined();
    expect(hasTestId(app, 'lesson-new-open')).toBe(false);
    expect(app.path()).toMatch(/^\/teacher\/lessons\/les_/);
    expect(visibleText(app)).toContain('Разбор олимпиады');
  });

  it('the developer\'s form names a teacher, and his schedule has no lead actions', async () => {
    const app = await visit({ as: DEV, url: '/developer/schedule' });
    // Today has lessons: no day with one offers to make another (102 · 4.3).
    expect(hasTestId(app, 'staff-schedule-day-compose')).toBe(false);
    await app.rntl.act(async () => {
      app.router.push('/developer/lessons/new');
    });
    await app.settle();
    expect(await tap(app, 'tab:Открытое, с записью')).toBe(true);
    await app.settle();
    expect(hasTestId(app, 'open-lesson-teacher')).toBe(true);
    await app.rntl.act(async () => {
      app.router.back();
    });
    await app.settle();
    expect(app.path()).toBe('/developer/schedule');
    expect(await tap(app, '#staff-schedule-lesson-les_open_free')).toBe(true);
    expect(hasTestId(app, 'schedule-lesson-actions-openBoard')).toBe(true);
    expect(hasTestId(app, 'schedule-lesson-actions-leave')).toBe(false);
  });
});

/** An answer to a late student waits five seconds for «Отменить» before it is sent (round 5). */
async function answered(app: AppHandle): Promise<void> {
  for (let i = 0; i < 12; i += 1) await app.advance(500);
  await app.settle();
}

describe('open lesson board', () => {
  it('a student asking to join the running lesson is let in from the board', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const board = await call(app, () => app.mock.planner.getLessonBoard('les_live'));
    // Мария waits for the decision; Егор, declined earlier, is not listed.
    expect(board.joinRequests).toHaveLength(1);
    const request = board.joinRequests[0];
    expect(hasTestId(app, 'lesson-join-requests')).toBe(true);
    expect(visibleText(app)).toContain(request.studentName);
    const decide = jest.spyOn(app.runtime.api.planner, 'decideJoinRequest');
    await tap(app, `#lesson-join-approve-${request.id}`);
    await answered(app);
    expect(decide).toHaveBeenCalledWith('les_live', request.id, 'approve');
    // His row keeps its place with the answer: the class under it does not move under the finger (round 5).
    expect(hasTestId(app, `lesson-join-approve-${request.id}`)).toBe(false);
    expect(visibleText(app)).toContain('На занятии');
    const after = await call(app, () => app.mock.planner.getLessonBoard('les_live'));
    expect(after.participants.some((participant) => participant.studentId === request.studentId)).toBe(true);
  });

  it('a refused decision is reported and the request stays', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const board = await call(app, () => app.mock.planner.getLessonBoard('les_live'));
    const request = board.joinRequests[0];
    arm(app, 'planner.decideJoinRequest', 'serviceUnavailable');
    await tap(app, `#lesson-join-decline-${request.id}`);
    await answered(app);
    expect(visibleText(app)).toContain('Сервис временно недоступен');
    expect(hasTestId(app, `lesson-join-request-${request.id}`)).toBe(true);
  });

  it('the attendance of a running lesson is one choice out of four words, saved once', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const save = jest.spyOn(app.runtime.api.planner, 'setAttendance');
    await tap(app, '#lesson-participant-toggle-lp_les_live_kirill');
    await slide(app);
    const chip = () => byTestId(app, 'lesson-attendance-lp_les_live_kirill');
    expect(chip()).toBeTruthy();
    expect(textOf(chip()!)).toBe('не отмечено');
    await tap(app, '#lesson-attendance-lp_les_live_kirill');
    await slide(app);
    // Nothing is saved on the way to the word.
    expect(save).not.toHaveBeenCalled();
    expect(['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'].map((mark) => textOf(byTestId(app, `lesson-attendance-${mark}`)!))).toEqual(['был', 'опоздал', 'не был', 'по уважительной']);
    await tap(app, '#lesson-attendance-ABSENT');
    await slide(app);
    expect(save.mock.calls.map((args) => args.slice(0, 3))).toEqual([['les_live', 'lp_les_live_kirill', 'ABSENT']]);
    expect(textOf(chip()!)).toBe('не был');
    expect(hasTestId(app, 'lesson-attendance-sheet')).toBe(false);
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(true);
    // The word that stands already only closes the choice.
    await tap(app, '#lesson-attendance-lp_les_live_kirill');
    await slide(app);
    await tap(app, '#lesson-attendance-ABSENT');
    await slide(app);
    expect(save).toHaveBeenCalledTimes(1);
    expect(hasTestId(app, 'lesson-attendance-sheet')).toBe(false);
  });

  it('«Изменить с ИИ»: an edit needs a request; adding sends how many numbers', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_tomorrow_group' });
    const board = await call(app, () => app.mock.planner.getLessonBoard('les_tomorrow_group'));
    const participant = board.participants.find((row) => row.items.length > 0);
    expect(participant).toBeDefined();
    if (!participant) return;
    const regenerate = jest.spyOn(app.runtime.api.planner, 'regenerateParticipant');
    await tap(app, `#lesson-participant-toggle-${participant.id}`);
    await slide(app);
    expect(await tap(app, `#lesson-participant-ai-${participant.id}`)).toBe(true);
    await slide(app);
    expect(hasTestId(app, 'lesson-ai-pick-sheet')).toBe(true);
    // An open lesson offers the replace too.
    await tap(app, 'radio:Изменить по просьбе');
    expect((byTestId(app, 'lesson-ai-pick-submit')?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled).toBe(true);
    await tap(app, 'radio:Добавить к набору');
    await tap(app, '#lesson-ai-pick-count-plus');
    await tap(app, '#lesson-ai-pick-note');
    await app.rntl.fireEvent.changeText(app.screen.getByTestId('lesson-ai-pick-note'), 'Ещё задачи на подстановку');
    await tap(app, '#lesson-ai-pick-submit');
    await slide(app);
    expect(regenerate).toHaveBeenCalledTimes(1);
    expect(regenerate.mock.calls[0][1]).toBe(participant.id);
    expect(regenerate.mock.calls[0][2]).toEqual({ teacherNote: 'Ещё задачи на подстановку', addCount: 4 });
  });

  it('the developer sets the leaders of a leaderless lesson from «Управление уроком»', async () => {
    const app = await visit({ as: DEV, url: '/developer/lessons/les_open_free' });
    expect(visibleText(app)).toContain('Ведущий пока не назначен');
    const leaders = jest.spyOn(app.runtime.api.planner, 'setLessonLeaders');
    await tap(app, '#lesson-board-menu');
    await slide(app);
    expect(hasTestId(app, 'lesson-board-actions-leaders')).toBe(true);
    await tap(app, '#lesson-board-actions-leaders');
    await slide(app);
    expect(hasTestId(app, 'lesson-leaders-sheet')).toBe(true);
    expect(hasTestId(app, 'lesson-leaders-none')).toBe(true);
    await tap(app, '#lesson-leader-add');
    await slide(app);
    await tap(app, 'menuitem:Анна Петрова');
    await app.settle();
    expect(leaders).toHaveBeenCalledTimes(1);
    expect(leaders.mock.calls[0][0]).toBe('les_open_free');
    expect((leaders.mock.calls[0][1] as string[]).length).toBe(1);
    expect(hasTestId(app, 'lesson-leaders-none')).toBe(false);
  });
});
