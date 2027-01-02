// What the pupils of the third walk of the test people stumbled over on a lesson, in a homework and on the whiteboard, driven through
// the UI against the in-process mock server: a request that could not be taken back where it was seen, a tile that stayed red while its
// photo was being checked, a page of the whiteboard that went away under the pen.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf, type HostNode } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const labelOf = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const now = async <T,>(app: AppHandle, pending: Promise<T>): Promise<T> => {
  await app.advance(1_500);
  return pending;
};

describe('«Занятие» before the lesson (Илья, Вера)', () => {
  it('every request is a row, and is taken back right here', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student' });
    const { lessons } = await now(app, app.mock.studentStudy.getSchedule());
    const running = lessons.filter((lesson) => lesson.signup === 'request').slice(0, 2);
    expect(running).toHaveLength(2);
    for (const lesson of running) await now(app, app.mock.studentStudy.requestToJoinLesson(lesson.id));
    await tap(app, '#dock-lesson');
    await app.settle();
    for (const lesson of running) expect(hasTestId(app, `lesson-join-pending-${lesson.id}`)).toBe(true);
    // Over his own next lesson: no time of another one beside the time of his (Даша, round 8).
    expect(textIn(app, 'lesson-join-pending')).not.toMatch(/\d\d:\d\d/);

    await tap(app, `#lesson-join-pending-${running[0].id}`);
    expect(visibleText(app)).toContain('Отозвать просьбу');
    await tap(app, '#schedule-sheet-withdraw');
    await wait(app, 2_000, 'the request is taken back');
    expect(hasTestId(app, `lesson-join-pending-${running[0].id}`)).toBe(false);
    expect(hasTestId(app, `lesson-join-pending-${running[1].id}`)).toBe(true);
    expect(app.path()).toBe('/student/lesson');
  });

  it('the next lesson opens its window, says what will be here, and leads to the theory of its topic', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student/lesson' });
    expect(textIn(app, 'lesson-entry-line')).toMatch(/^19 ноября в \d\d:55 здесь сами откроются задачи и видеозвонок$/);
    expect(hasTestId(app, 'lesson-open-schedule')).toBe(false);
    // In two lines, and no dash at the end of the first one.
    expect(textIn(app, 'lesson-waiting-text')).toMatch(/^Следующее занятие\n[А-Я]/);
    await tap(app, '#lesson-upcoming');
    expect(visibleText(app)).toContain('Назначено учителем');
    // She stands in the tab «Занятие» already (Даша, round 3).
    expect(textIn(app, 'schedule-sheet-entry')).toMatch(/^Вход — на этой странице, 19 ноября с \d\d:\d\d$/);
    expect(app.path()).toBe('/student/lesson');
  });
});

describe('a lesson that is on (Полина, Кирилл)', () => {
  it('the lock answers in the line over the numbers, and the line comes back', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    expect(textIn(app, 'lesson-summary-progress')).toContain('у учителя');
    await tap(app, '#lesson-extra-locked');
    expect(textIn(app, 'lesson-extra-locked-line')).toBe('2 номера откроются, когда решишь ещё 4 из 5');
    await wait(app, 7_000, 'the words have gone');
    expect(hasTestId(app, 'lesson-extra-locked-line')).toBe(false);
  });

  it('a number that is being checked has no old mark, and one with the teacher asks for nothing', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    expect(labelOf(app, 'lesson-tile-010205')).toBe('010205, не решено');
    const lesson = await now(app, app.mock.studentWork.getLiveLesson());
    const item = lesson.active!.items.find((entry) => entry.number === '010205')!;
    const photo = { uri: 'file:///cache/solution.jpg', name: 'solution.jpg', mimeType: 'image/jpeg' as const, size: 240_000 };
    await now(app, app.mock.studentWork.submitLessonItem(lesson.active!.lessonId, item.id, [photo]));
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLesson'] }));
    await app.advance(1_000);
    expect(labelOf(app, 'lesson-tile-010205')).toBe('010205, проверяется');

    const waiting = lesson.active!.items.find((entry) => entry.result === null && entry.submission?.verdict === 'UNCERTAIN')!;
    await tap(app, `#lesson-tile-${waiting.number}`);
    expect(textIn(app, `lesson-submit-${waiting.number}`)).toBe('Сдать другое фото');
  });
});

describe('the whiteboard of a teacher (Анна)', () => {
  // The page was drawn from the answer the first visit had read: it did not know the new sheet, and she was sent to the last of the old ones.
  it('comes back to the sheet he has just added', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/board/les_live' });
    await wait(app, 1_000, 'the board is open');
    const sheet = () => String(labelOf(app, 'board-sheets'));
    expect(sheet()).toBe('Лист 1 из 6: Общий лист');
    await tap(app, '#board-menu');
    await tap(app, 'Новый лист');
    await wait(app, 1_000, 'the server has given its number');
    expect(sheet()).toBe('Лист 7 из 7: Общий лист · 3');
    await tap(app, '#board-back');
    expect(app.path()).toBe('/teacher/lessons/les_live');
    await wait(app, 2_000, 'the lesson is read');
    await tap(app, '#lesson-whiteboard');
    expect(sheet()).toBe('Лист 7 из 7: Общий лист · 3');
  });
});

describe('the whiteboard of a pupil (Полина)', () => {
  it('his own page stays his: the teacher does not take him along, «К учителю» does, and the next visit begins where he was', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    await tap(app, '#lesson-board');
    await wait(app, 3_000, 'the teacher is on the board');
    const page = () => String(labelOf(app, 'board-sheets')).match(/^Лист (\d)/)?.[1];
    const first = page();
    expect(hasTestId(app, 'board-to-teacher')).toBe(false);
    await tap(app, '#board-note-mine');
    const own = page();
    expect([first, own]).toEqual(['1', '4']);
    await wait(app, 30_000, 'the teacher goes on writing');
    expect(page()).toBe(own);
    expect(hasTestId(app, 'board-to-teacher')).toBe(true);

    await tap(app, '#board-back');
    expect(app.path()).toBe('/student/lesson');
    await tap(app, '#lesson-board');
    await wait(app, 3_000, 'the board is open again');
    expect(page()).toBe(own);
    await tap(app, '#board-to-teacher');
    expect(page()).toBe(first);
    expect(hasTestId(app, 'board-to-teacher')).toBe(false);
    // One name, on and off: the check says which.
    await tap(app, '#board-menu');
    expect(visibleText(app)).toContain('Следить за учителем');
    expect(plain(visibleText(app))).toContain('это ты');
    expect(plain(visibleText(app))).toContain('доска закроется, а листы с записями придут в PDF. Он 7 дней будет в расписании у этого занятия.');
  });
});
