// The student «Расписание» and what it changes elsewhere (91-sync-student §3.7, §2.2, §2.6): the screen's
// blocks, signing up for an open lesson from a row's sheet, asking to join a lesson that is on and the «урок»
// tab waiting for the teacher's answer, the homework's «Скачать задания» and its photos already sent.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, keyOf, root, tap, visibleText, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, pressables, type HostNode } from './support/tree';

const ILYA = 'ilya@example.com';
const MARIA = 'maria@example.com';

/** A node with this testID inside the subtree of `scopeId`. */
function inside(app: AppHandle, scopeId: string, testID: string): HostNode | null {
  const scope = byTestId(app, scopeId);
  if (!scope) return null;
  return all(scope, (node) => node.props.testID === testID && !isHidden(node))[0] ?? null;
}

/** Runs a mock call while the fake clock moves (the mock sleeps its latency on that clock). */
async function call<T>(app: AppHandle, request: () => Promise<T>): Promise<T> {
  const pending = request();
  await app.advance(1500);
  return pending;
}

describe('the student schedule', () => {
  it('shows the next lesson, the month with the picked day, and both lists', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    expect(byTestId(app, 'schedule-next-up')).not.toBeNull();
    expect(byTestId(app, 'schedule-calendar')).not.toBeNull();
    // The picked day is today and lives in the month's card: there is no day popup.
    expect(inside(app, 'schedule-calendar', 'schedule-day-panel')).not.toBeNull();
    expect(byTestId(app, 'schedule-mine')).not.toBeNull();
    expect(byTestId(app, 'schedule-open')).not.toBeNull();
    expect(inside(app, 'schedule-mine', 'schedule-lesson-les_open_mine')).not.toBeNull();
    expect(inside(app, 'schedule-open', 'schedule-lesson-les_open_avail')).not.toBeNull();
    // A lesson that is over is not listed (it stays in the month).
    expect(inside(app, 'schedule-open', 'schedule-lesson-les_open_past')).toBeNull();
    expect(inside(app, 'schedule-mine', 'schedule-lesson-les_open_past')).toBeNull();
    // No «Календарь | Занятия» switch.
    expect(visibleText(app)).not.toContain('Календарь | Занятия');
  });

  it('signs up for an open lesson from its sheet; the lesson moves to «Мои занятия»', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    const row = inside(app, 'schedule-open', 'schedule-lesson-les_open_avail');
    expect(row).not.toBeNull();
    await app.rntl.fireEvent.press(row as never);
    await wait(app, 500, 'open the sheet');
    expect(byTestId(app, 'schedule-lesson-sheet')).not.toBeNull();
    expect(await tap(app, '#schedule-sheet-signup')).toBe(true);
    await wait(app, 3000, 'sign up');
    expect(inside(app, 'schedule-mine', 'schedule-lesson-les_open_avail')).not.toBeNull();
    expect(inside(app, 'schedule-open', 'schedule-lesson-les_open_avail')).toBeNull();
    const rows = await call(app, () => app.mock.studentStudy.getSchedule());
    expect(rows.lessons.find((lesson) => lesson.id === 'les_open_avail')?.enrolled).toBe(true);
  });

  it('a refused sign-up keeps the sheet open with the server\'s words', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    const row = inside(app, 'schedule-open', 'schedule-lesson-les_open_avail');
    await app.rntl.fireEvent.press(row as never);
    await wait(app, 500, 'open the sheet');
    // The last seats go to someone else meanwhile.
    app.mock.backend.store.lessons.update('les_open_avail', { capacity: 0 });
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 3000, 'sign up');
    expect(byTestId(app, 'schedule-sheet-error')).not.toBeNull();
  });

  it('«Отменить запись» asks first; «Не отменять» brings the lesson\'s sheet back, the confirm frees the seat', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    const row = inside(app, 'schedule-mine', 'schedule-lesson-les_open_mine');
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
    // This time the confirm: the dialog closes and the sheet does not come back.
    expect(await tap(app, '#schedule-sheet-cancel')).toBe(true);
    await wait(app, 1000, 'the dialog again');
    const confirm = byTestId(app, 'schedule-cancel-dialog');
    expect(confirm).not.toBeNull();
    // The confirm button, not the dialog's title «Отменить запись?».
    const confirmButton = pressables(confirm as HostNode).find((node) => keyOf(node) === 'button:Отменить запись');
    expect(confirmButton).toBeDefined();
    await app.rntl.fireEvent.press(confirmButton as never);
    await wait(app, 3000, 'cancel the sign-up');
    expect(byTestId(app, 'schedule-cancel-dialog')).toBeNull();
    expect(byTestId(app, 'schedule-lesson-sheet')).toBeNull();
    rows = await call(app, () => app.mock.studentStudy.getSchedule());
    expect(rows.lessons.find((lesson) => lesson.id === 'les_open_mine')?.enrolled).toBe(false);
  });

  it('asks to join a lesson that is on; the «урок» tab then waits for the teacher', async () => {
    const app = await visit({ as: ILYA, url: '/student/deadlines' });
    // A lesson of the picked day (today) is a row of the day under the month; the lists below leave it out.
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
