// The student «Расписание» and what it changes elsewhere (91-sync-student §3.7, §2.2, §2.6): the screen's
// blocks, signing up for an open lesson from a row's sheet, asking to join a lesson that is on and the «урок»
// tab waiting for the teacher's answer, the homework's «Скачать задания» and its photos already sent.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, keyOf, root, tap, visibleText, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

const ILYA = 'ilya@example.com';
const MARIA = 'maria@example.com';

/** A node with this testID inside the subtree of `scopeId`. */
function inside(app: AppHandle, scopeId: string, testID: string): HostNode | null {
  const scope = byTestId(app, scopeId);
  if (!scope) return null;
  return all(scope, (node) => node.props.testID === testID && !isHidden(node))[0] ?? null;
}

/** The titled part of the one list a lesson stands in («own» / «other»); null — it is not in the list. */
function partOf(app: AppHandle, lessonId: string): string | null {
  const list = byTestId(app, 'schedule-list');
  let part = 'untitled';
  for (const node of list ? all(list, (entry) => typeof entry.props.testID === 'string' && !isHidden(entry)) : []) {
    const id = String(node.props.testID);
    if (id.startsWith('schedule-part-')) part = id.slice('schedule-part-'.length);
    if (id === `schedule-lesson-${lessonId}`) return part;
  }
  return null;
}

/** Runs a mock call while the fake clock moves (the mock sleeps its latency on that clock). */
async function call<T>(app: AppHandle, request: () => Promise<T>): Promise<T> {
  const pending = request();
  await app.advance(1500);
  return pending;
}

describe('the student schedule', () => {
  it('shows the next lesson, the month with the picked day, and one list of two titled parts', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    expect(byTestId(app, 'schedule-next-up')).not.toBeNull();
    expect(byTestId(app, 'schedule-calendar')).not.toBeNull();
    // The picked day is today and lives in the month's card: there is no day popup.
    expect(inside(app, 'schedule-calendar', 'schedule-day-panel')).not.toBeNull();
    expect(partOf(app, 'les_open_mine')).toBe('own');
    // Behind «Показать ещё» under lessons of his own (round 9 of the test people).
    expect(partOf(app, 'les_open_avail')).toBeNull();
    await tap(app, '#schedule-sign-up-more');
    expect(partOf(app, 'les_open_avail')).toBe('other');
    // A lesson that is over is not listed (it stays in the month).
    expect(partOf(app, 'les_open_past')).toBeNull();
    const text = visibleText(app);
    // What is his own has his homeworks as well (102 · 4.11).
    expect(textOf(byTestId(app, 'schedule-part-own')!)).toBe('Мои занятия и ДЗ');
    expect(text).toContain('Можно записаться');
    // Nothing stands above a card: no name of the next lesson's card, no count beside a title.
    expect(text).not.toContain('Следующее занятие');
    expect(text).not.toContain('Ближайший дедлайн');
    expect(textOf(byTestId(app, 'schedule-list')!)).not.toMatch(/Мои занятия ·|Можно записаться ·/);
    // The one line over the month that leads to the list says how many lessons are there (round 6 of the test people).
    expect(textOf(byTestId(app, 'schedule-to-sign-up')!)).toMatch(/^Можно записаться · \d+$/);
    // The day is said in the row, and the name does not repeat it.
    const row = inside(app, 'schedule-list', 'schedule-lesson-les_open_mine');
    expect(String(row?.props.accessibilityLabel)).toMatch(/^(Сегодня|Завтра|(Пн|Вт|Ср|Чт|Пт|Сб|Вс), \d+ [а-я]+\.?), \d\d:\d\d, /);
    // No «Календарь | Занятия» switch.
    expect(visibleText(app)).not.toContain('Календарь | Занятия');
  });

  it('signs up for an open lesson from its sheet; the lesson moves to «Мои занятия»', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    await tap(app, '#schedule-sign-up-more');
    const row = inside(app, 'schedule-list', 'schedule-lesson-les_open_avail');
    expect(row).not.toBeNull();
    await app.rntl.fireEvent.press(row as never);
    await wait(app, 500, 'open the sheet');
    expect(byTestId(app, 'schedule-lesson-sheet')).not.toBeNull();
    expect(await tap(app, '#schedule-sheet-signup')).toBe(true);
    await wait(app, 3000, 'sign up');
    expect(partOf(app, 'les_open_avail')).toBe('own');
    const rows = await call(app, () => app.mock.studentStudy.getSchedule());
    expect(rows.lessons.find((lesson) => lesson.id === 'les_open_avail')?.enrolled).toBe(true);
  });

  it('a refused sign-up keeps the sheet open with the server\'s words', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    await tap(app, '#schedule-sign-up-more');
    const row = inside(app, 'schedule-list', 'schedule-lesson-les_open_avail');
    await app.rntl.fireEvent.press(row as never);
    await wait(app, 500, 'open the sheet');
    // The last seats go to someone else meanwhile.
    app.mock.backend.store.lessons.update('les_open_avail', { capacity: 0 });
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 3000, 'sign up');
    expect(byTestId(app, 'schedule-sheet-error')).not.toBeNull();
  });

  it('«Отменить запись» asks first; whatever the answer, the lesson\'s sheet comes back; the confirm frees the seat and is told', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    const row = inside(app, 'schedule-list', 'schedule-lesson-les_open_mine');
    expect(row).not.toBeNull();
    await app.rntl.fireEvent.press(row as never);
    await wait(app, 500, 'open the sheet');
    expect(await tap(app, '#schedule-sheet-cancel')).toBe(true);
    await wait(app, 1000, 'the sheet leaves, the dialog takes its place');
    // One window at a time: the sheet has left before the dialog comes.
    expect(byTestId(app, 'schedule-lesson-sheet')).toBeNull();
    expect(byTestId(app, 'schedule-cancel-dialog')).not.toBeNull();
    expect(await tap(app, 'button:Не отменять')).toBe(true);
    await wait(app, 1000, 'keep the place');
    expect(byTestId(app, 'schedule-cancel-dialog')).toBeNull();
    expect(byTestId(app, 'schedule-lesson-sheet')).not.toBeNull();
    expect(byTestId(app, 'schedule-sheet-cancel')).not.toBeNull();
    // Nothing was sent: the student is still on the list.
    let rows = await call(app, () => app.mock.studentStudy.getSchedule());
    expect(rows.lessons.find((lesson) => lesson.id === 'les_open_mine')?.enrolled).toBe(true);
    // This time the confirm: the sheet comes back and says it (round 4: seven people took its silence for a fault).
    expect(await tap(app, '#schedule-sheet-cancel')).toBe(true);
    await wait(app, 1000, 'the dialog again');
    const confirm = byTestId(app, 'schedule-cancel-dialog');
    expect(confirm).not.toBeNull();
    // The confirm button, not the dialog's title «Отменить запись?».
    const confirmButton = pressables(confirm as HostNode).find((node) => keyOf(node) === 'button:Отменить запись');
    expect(confirmButton).toBeDefined();
    const enrolled = () => app.mock.backend.store.participants.filter((row) => row.lessonId === 'les_open_mine' && row.studentId === 'usr_ilya').length;
    await app.rntl.fireEvent.press(confirmButton as never);
    for (let step = 0; step < 100 && byTestId(app, 'schedule-sheet-signup') === null; step += 1) await app.advance(50);
    expect(byTestId(app, 'schedule-cancel-dialog')).toBeNull();
    expect(textOf(byTestId(app, 'schedule-sheet-note') as HostNode)).toBe('Запись отменена');
    expect(enrolled()).toBe(0);
    // «Записаться» has come under the finger that has just pressed: a second tap of a hurried one signs up for nothing.
    await app.rntl.fireEvent.press(byTestId(app, 'schedule-sheet-signup') as never);
    await wait(app, 3000, 'nothing has been sent');
    expect(enrolled()).toBe(0);
    expect(byTestId(app, 'schedule-sheet-signup')).not.toBeNull();
    rows = await call(app, () => app.mock.studentStudy.getSchedule());
    expect(rows.lessons.find((lesson) => lesson.id === 'les_open_mine')?.enrolled).toBe(false);
    // Of this visit only: the window opened again says what the press will come to.
    await tap(app, 'button:Закрыть');
    await wait(app, 1000, 'closed');
    await app.rntl.fireEvent.press(inside(app, 'schedule-list', 'schedule-lesson-les_open_mine') as never);
    await wait(app, 1000, 'opened again');
    expect(textOf(byTestId(app, 'schedule-sheet-note') as HostNode)).toBe('Запись можно отменить до начала');
  });

  it('«Отменить запись» of a lesson that has begun is grey with one line why; a lesson the teacher has set has none (102 · 1.12)', async () => {
    const openRow = async (as: 'artem@example.com' | 'dasha@example.com', lessonId: string) => {
      const app = await visit({ as, url: '/student/deadlines' });
      await app.rntl.fireEvent.press(inside(app, 'schedule-day-panel', `schedule-lesson-${lessonId}`) as never);
      await wait(app, 500, 'open the sheet');
      return app;
    };
    // Артём: the open lesson he signed up for has begun.
    const begun = await openRow('artem@example.com', 'les_live');
    const reason = 'Запись не отменить: занятие идёт';
    const button = byTestId(begun, 'schedule-sheet-cancel');
    expect(button?.props.accessibilityState).toMatchObject({ disabled: true });
    expect(button?.props.accessibilityLabel).toBe(`Отменить запись. ${reason}`);
    const line = byTestId(begun, 'schedule-sheet-cancel-reason');
    expect(textOf(line as HostNode)).toBe(reason);
    expect(line?.props.numberOfLines).toBe(1);
    expect(byTestId(begun, 'schedule-sheet-enter')).not.toBeNull();

    // Дарья: her teacher set it up. Whose it is, when, where one goes in — and no button, no line in its place.
    const set = await openRow('dasha@example.com', 'les_dasha_soon');
    const text = textOf(byTestId(set, 'schedule-lesson-sheet') as HostNode);
    expect(text).toContain('Назначено учителем');
    expect(text).not.toMatch(/Отменить/);
    for (const id of ['schedule-sheet-cancel', 'schedule-sheet-cancel-reason', 'schedule-sheet-note', 'schedule-sheet-enter']) expect(byTestId(set, id)).toBeNull();
    expect(byTestId(set, 'schedule-sheet-entry')).not.toBeNull();
  });

  it('without lessons of his own a newcomer has the open ones above the month, the picked day included', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/deadlines' });
    // Neither a lesson nor a homework: no empty cards on top.
    expect(byTestId(app, 'schedule-next-up')).toBeNull();
    const ids = all(root(app), (node) => typeof node.props.testID === 'string' && !isHidden(node)).map((node) => String(node.props.testID));
    expect(ids.indexOf('schedule-list')).toBeLessThan(ids.indexOf('schedule-calendar'));
    expect(ids).toContain('schedule-part-other');
    expect(ids).not.toContain('schedule-part-own');
    expect(partOf(app, 'les_live')).toBe('other');
  });

  it('with nothing ahead the page says so exactly once', async () => {
    const empty = 'Впереди занятий нет.';
    // Every lesson of the school is over: a newcomer without homework has no card on top, the line under the month says it.
    const alone = await visit({ as: 'timur@example.com', url: '/student' });
    const clear = (app: AppHandle) => {
      const { lessons } = app.mock.backend.store;
      for (const row of lessons.all()) lessons.update(row.id, { startsAt: new Date(Date.now() - 20 * 24 * 3600_000).toISOString() });
      // «Обзор» has read the schedule already, and it is still fresh.
      app.queryClient.removeQueries({ queryKey: ['studentStudy', 'getSchedule'] });
    };
    clear(alone);
    await alone.open('/student/deadlines');
    await alone.settle();
    expect(byTestId(alone, 'schedule-next-up')).toBeNull();
    expect(byTestId(alone, 'schedule-list-empty')).not.toBeNull();
    expect(visibleText(alone)).toContain(empty);
    // With a homework the card on top says it, and there is no second line about it: the homeworks are the list.
    const withHomework = await visit({ as: ILYA, url: '/student' });
    clear(withHomework);
    await withHomework.open('/student/deadlines');
    await withHomework.settle();
    expect(byTestId(withHomework, 'schedule-next-lesson-empty')).not.toBeNull();
    const listed = all(byTestId(withHomework, 'schedule-list')!, (node) => /^schedule-(lesson|deadline|part|list)-/.test(String(node.props.testID))).map((node) => String(node.props.testID));
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.every((id) => id.startsWith('schedule-deadline-'))).toBe(true);
    expect(visibleText(withHomework)).not.toContain(empty);
  });

  it('an own lesson of the picked day says so itself', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/deadlines' });
    const row = inside(app, 'schedule-day-panel', 'schedule-lesson-les_live');
    expect(row).not.toBeNull();
    expect(String(row?.props.accessibilityLabel)).toContain('Ты в списке');
  });

  it('asks to join a lesson that is on; the «урок» tab then waits for the teacher', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    // A lesson of the picked day (today) is a row of the day under the month, and of the list below.
    const row = inside(app, 'schedule-day-panel', 'schedule-lesson-les_live');
    expect(row).not.toBeNull();
    await app.rntl.fireEvent.press(row as never);
    await wait(app, 500, 'open the sheet');
    expect(await tap(app, '#schedule-sheet-request')).toBe(true);
    await wait(app, 3000, 'ask to join');
    const rows = await call(app, () => app.mock.studentStudy.getSchedule());
    expect(rows.lessons.find((lesson) => lesson.id === 'les_live')?.signup).toBe('requested');
  });
});

describe('the «урок» tab with a request to join', () => {
  it('says the teacher has not answered yet', async () => {
    const app = await visit({ as: MARIA, url: '/student/lesson' });
    expect(byTestId(app, 'lesson-join-pending')).not.toBeNull();
    expect(visibleText(app)).toContain('Ждём ответа учителя');
  });
});

describe('a homework of the student', () => {
  it('offers its tasks as a PDF in the header', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_today' });
    // The PDF itself is built by the mock's file layer, which the harness does not run.
    const download = jest
      .spyOn(app.runtime.api.studentWork, 'downloadHomeworkPdf')
      .mockImplementation(async () => ({ uri: 'file:///cache/homework-tasks.pdf', fileName: 'ДЗ — задания.pdf' }));
    expect(byTestId(app, 'homework-download-tasks')).not.toBeNull();
    expect(await tap(app, '#homework-download-tasks')).toBe(true);
    await wait(app, 1000, 'download the tasks');
    // Tasks only: the default format, no answers.
    expect(download).toHaveBeenCalledWith('hw_ilya_today');
    expect(byTestId(app, 'homework-pdf-error')).toBeNull();
  });

  it('keeps the photos already sent for a check in view', async () => {
    const probe = await visit({ as: ILYA, url: '/student/homeworks' });
    const list = await call(probe, () => probe.mock.studentWork.listHomeworks());
    let withGallery: string | null = null;
    for (const homework of list.assignments) {
      const detail = await call(probe, () => probe.mock.studentWork.getHomework(homework.id));
      if (detail.assignment.photoGallery.checked.length > 0) {
        withGallery = homework.id;
        break;
      }
    }
    expect(withGallery).not.toBeNull();
    const app = await visit({ as: ILYA, url: `/student/homeworks/${String(withGallery)}` });
    expect(byTestId(app, 'homework-sent-photos')).not.toBeNull();
    expect(root(app)).toBeDefined();
  });
});
