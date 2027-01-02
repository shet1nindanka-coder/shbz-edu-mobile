// The sync of 24.12.2026 in the planner's area (docs/spec/99-sync-contract.md §6.3, §6.4, §7.3, §7.6): the one lesson menu of the
// schedule, the list and the board; «Отказаться» of the primary leader; the sheet of somebody else's lesson; an AI refusal that
// stays in the form with the wish. Driven through the UI on the mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

import { getDictionary } from '@/i18n/get-dictionary';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const DEV = 'dev@example.com';
const ru = getDictionary('ru');

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const isDisabled = (node: HostNode | null): boolean => ((node?.props.accessibilityState ?? {}) as { disabled?: boolean }).disabled === true;

/** Lets a sheet slide (an action sheet runs the chosen action once it has left). */
async function slide(app: AppHandle): Promise<void> {
  await app.advance(400);
  await app.settle();
}

const onTablet: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 1024, height: 768, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

/** «delete: [Удалить может только …]» — the rows of an open action sheet as they are read; a grey one in brackets. */
function rowsOf(app: AppHandle, sheet: string): string[] {
  const rows = all(app.screen.container as unknown as HostNode, (node) => node.props.accessibilityRole === 'menuitem' && String(node.props.testID ?? '').startsWith(`${sheet}-`));
  return rows.map((node) => {
    const text = plain(textOf(node));
    return `${String(node.props.testID).slice(sheet.length + 1)}: ${isDisabled(node) ? `[${text}]` : text}`;
  });
}

const OPEN_LESSON = [
  'handout: [Задания (PDF)Пока в наборе нет номеров]',
  'answers: [Ответы (PDF)Пока в наборе нет номеров]',
  'board-pdf: [PDF доски появится после занятия]',
  'move: Перенести',
  'leave: Отказаться вести',
];

describe('the one lesson menu (99 §6.3)', () => {
  it('a co-leader: the schedule, the panel of the list and the board show the same rows in the same order', async () => {
    const expected = [...OPEN_LESSON, 'delete: [Удалить может только Анна Петрова]'];
    const app = await visit({ as: IGOR, url: '/teacher/schedule' });
    expect(await tap(app, '#staff-schedule-lesson-les_open_few')).toBe(true);
    expect(rowsOf(app, 'schedule-lesson-actions')).toEqual(['openBoard: Перейти к занятию', ...expected]);
    await tap(app, '#schedule-lesson-actions-openBoard');
    await slide(app);
    expect(app.path()).toBe('/teacher/lessons/les_open_few');
    await tap(app, '#lesson-board-menu');
    await slide(app);
    // «Задания (PDF)» is the button of the page before the start; the board's own rows stand between the documents and the end.
    expect(rowsOf(app, 'lesson-board-actions')).toEqual([expected[1], expected[2], 'homework: [ДЗ по итогам — после занятия]', ...expected.slice(3)]);

    const tablet = await visit({ as: IGOR, url: '/teacher/lessons', arrange: onTablet });
    await tap(tablet, '#lesson-open-les_open_few');
    await tablet.settle();
    // The page of the lesson; «Доска» is the whiteboard alone (102 · 1.11).
    expect(textAt(tablet, 'lesson-detail-open')).toBe('Перейти к занятию');
    await tap(tablet, '#lesson-detail-menu');
    await slide(tablet);
    expect(rowsOf(tablet, 'lesson-detail-actions')).toEqual(expected);
  });

  it('a grey row says its action and its cause to a screen reader, and a lesson without a time offers to set it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons', arrange: onTablet });
    await tap(app, '#lesson-open-les_unscheduled');
    await app.settle();
    expect(textAt(app, 'lesson-detail-open')).toBe('Назначить время');
    await tap(app, '#lesson-detail-menu');
    await slide(app);
    // An individual lesson is deleted, not given up: there is no such row. Nor can it be moved before it has a time.
    expect(rowsOf(app, 'lesson-detail-actions').map((row) => row.split(':')[0])).toEqual(['handout', 'answers', 'board-pdf', 'move', 'delete']);
    expect(rowsOf(app, 'lesson-detail-actions')[3]).toBe('move: [ПеренестиВремя не назначено]');
    expect(byTestId(app, 'lesson-detail-actions-board-pdf')?.props.accessibilityLabel).toBe('PDF доски. PDF доски появится после занятия');
  });

  it('the running and the held lesson keep every row; the developer has no «Отказаться вести»', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#staff-schedule-lesson-les_live');
    expect(rowsOf(app, 'schedule-lesson-actions')).toEqual([
      'openBoard: Перейти к занятию',
      'handout: Задания (PDF)',
      'answers: Ответы (PDF)',
      'board-pdf: [PDF доски появится после занятия]',
      'move: [Перенести можно до начала]',
      'leave: [Отказаться можно до начала]',
      'delete: Удалить занятие',
    ]);

    const dev = await visit({ as: DEV, url: '/developer/schedule' });
    await tap(dev, '#staff-schedule-lesson-les_open_free');
    expect(rowsOf(dev, 'schedule-lesson-actions').map((row) => row.split(':')[0])).toEqual(['openBoard', 'handout', 'answers', 'board-pdf', 'move', 'delete']);
  });

  it('deletes a lesson right from the schedule: the row leaves, the page stays', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    const remove = jest.spyOn(app.runtime.api.planner, 'deleteLesson');
    await tap(app, '#staff-schedule-lesson-les_open_avail');
    await tap(app, '#schedule-lesson-actions-delete');
    await slide(app);
    expect(remove).not.toHaveBeenCalled();
    expect(hasTestId(app, 'lesson-delete-dialog')).toBe(true);
    await tap(app, 'button:Да, удалить');
    await app.advance(1000);
    await slide(app);
    expect(remove).toHaveBeenCalledWith('les_open_avail');
    expect(app.path()).toBe('/teacher/schedule');
    expect(hasTestId(app, 'lesson-delete-dialog')).toBe(false);
    expect(hasTestId(app, 'staff-schedule-lesson-les_open_avail')).toBe(false);
  });

  it('refused, the question of the schedule stays with the reason over its buttons, and the same button is the retry; the page does not move', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    // Every ScrollView of the jest preset shares one `scrollTo`.
    const { scrollTo } = (require('react-native') as unknown as { ScrollView: { prototype: { scrollTo: jest.Mock } } }).ScrollView.prototype; // eslint-disable-line @typescript-eslint/no-require-imports
    app.mock.controls.set('forceNextError', { method: 'planner.deleteLesson', error: 'network', times: 1 });
    await tap(app, '#staff-schedule-lesson-les_open_avail');
    await tap(app, '#schedule-lesson-actions-delete');
    await slide(app);
    scrollTo.mockClear();
    await tap(app, 'button:Да, удалить');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'lesson-delete-dialog')).toBe(true);
    expect(textAt(app, 'lesson-delete-error')).toBe('Не удалось удалить занятие.');
    expect(hasTestId(app, 'schedule-notice')).toBe(false);
    expect(scrollTo).not.toHaveBeenCalled();
    await tap(app, 'button:Да, удалить');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'lesson-delete-dialog')).toBe(false);
    expect(hasTestId(app, 'staff-schedule-lesson-les_open_avail')).toBe(false);
  });

  it('only the answer was lost: the question closes by itself when the lesson is gone from the list that was read again', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    const remove = app.runtime.api.planner.deleteLesson.bind(app.runtime.api.planner);
    const { ApiError } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    jest.spyOn(app.runtime.api.planner, 'deleteLesson').mockImplementationOnce(async (lessonId) => {
      await remove(lessonId);
      throw new ApiError({ code: 'network', message: '…', status: 0 });
    });
    await tap(app, '#staff-schedule-lesson-les_open_avail');
    await tap(app, '#schedule-lesson-actions-delete');
    await slide(app);
    await tap(app, 'button:Да, удалить');
    await app.advance(1500);
    await slide(app);
    expect(hasTestId(app, 'lesson-delete-dialog')).toBe(false);
    expect(hasTestId(app, 'staff-schedule-lesson-les_open_avail')).toBe(false);
  });

  it('what cannot be pressed again closes the question, and a card over the dock says why', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    const { ApiError } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    jest.spyOn(app.runtime.api.planner, 'releaseLessonLead').mockRejectedValueOnce(new ApiError({ code: 'releaseClosed', message: 'Занятие уже началось.', status: 409 }));
    await tap(app, '#staff-schedule-lesson-les_open_avail');
    await tap(app, '#schedule-lesson-actions-leave');
    await slide(app);
    await tap(app, 'button:Отказаться');
    await slide(app);
    expect(hasTestId(app, 'lesson-leave-dialog')).toBe(false);
    expect(textAt(app, 'schedule-notice')).toBe('Занятие уже началось.');
    await tap(app, '#schedule-notice-close');
    expect(hasTestId(app, 'schedule-notice')).toBe(false);
  });

  it('a refusal that names a wait: it counts down in the question, and in the row of the menu', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons', arrange: onTablet });
    await tap(app, '#lesson-open-les_open_avail');
    await app.settle();
    app.mock.controls.set('forceNextError', { method: 'planner.releaseLessonLead', error: 'rateLimited', times: 1 });
    await tap(app, '#lesson-detail-menu');
    await slide(app);
    await tap(app, '#lesson-detail-actions-leave');
    await slide(app);
    await tap(app, 'button:Отказаться');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'lesson-leave-error')).toBe(true);
    expect(textAt(app, 'lesson-leave-wait')).toMatch(/^Повторить можно через \d+ секунд/);
    await tap(app, 'button:Отмена');
    await slide(app);
    expect(hasTestId(app, 'lesson-leave-dialog')).toBe(false);
    expect(hasTestId(app, 'lessons-wait')).toBe(true);
    await tap(app, '#lesson-detail-menu');
    await slide(app);
    expect(isDisabled(byTestId(app, 'lesson-detail-actions-leave'))).toBe(true);
    expect(textAt(app, 'lesson-detail-actions-leave')).toMatch(/^Отказаться вестиПовторить можно через \d+ секунд/);
    expect(isDisabled(byTestId(app, 'lesson-detail-actions-delete'))).toBe(false);
  });

  it('«⋯» of a draft: a deletion that cools down after a refusal says until when, too', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_solo' });
    app.mock.controls.set('forceNextError', { method: 'planner.deleteHomeworkPlan', error: 'rateLimited', times: 1 });
    await tap(app, '#draft-board-menu');
    await slide(app);
    await tap(app, '#draft-board-actions-delete');
    await slide(app);
    await tap(app, `button:${ru.topics.widgets.confirm.confirm}`);
    await app.advance(1000);
    await slide(app);
    await tap(app, '#draft-board-menu');
    await slide(app);
    expect(isDisabled(byTestId(app, 'draft-board-actions-delete'))).toBe(true);
    expect(textAt(app, 'draft-board-actions-delete')).toMatch(/Повторить можно через \d+ секунд/);
    expect(isDisabled(byTestId(app, 'draft-board-actions-answers'))).toBe(false);
  });
});

describe('«Отказаться» on the board (99 R9, R10)', () => {
  it('the primary leader gives the lesson up with the question of the lists and is taken to the schedule', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_open_few' });
    const release = jest.spyOn(app.runtime.api.planner, 'releaseLessonLead');
    await tap(app, '#lesson-board-menu');
    await slide(app);
    await tap(app, '#lesson-board-actions-leave');
    await slide(app);
    const question = textAt(app, 'lesson-leave-dialog');
    expect(question).toMatch(/Вы перестанете его вести\. Записались: 5\./);
    // Игорь leads it too: it is not left without a teacher.
    expect(question).not.toContain('Других ведущих нет');
    await tap(app, 'button:Отказаться');
    await app.advance(1000);
    await slide(app);
    expect(release).toHaveBeenCalledWith('les_open_few');
    expect(app.path()).toMatch(/^\/teacher\/schedule/);
    expect(hasTestId(app, 'planner-schedule-screen')).toBe(true);
    expect(app.mock.backend.store.lessons.get('les_open_few')?.teacherId).toBe('usr_igor');
  });
});

describe("somebody else's lesson in the schedule (99 §6.4)", () => {
  it('a refusal is told in the sheet, the button waits with it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#staff-schedule-lesson-les_open_free');
    expect(labelOf(app, 'schedule-lead-when')).toMatch(/^[А-Я].*, \d{2}:\d{2}–\d{2}:\d{2}$/);
    app.mock.controls.set('forceNextError', { method: 'planner.takeLessonLead', error: 'serviceUnavailable', times: 1 });
    await tap(app, '#schedule-lead-submit');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'schedule-lead-sheet')).toBe(true);
    expect(hasTestId(app, 'schedule-lead-error')).toBe(true);
    expect(hasTestId(app, 'schedule-notice')).toBe(false);
    expect(isDisabled(byTestId(app, 'schedule-lead-submit'))).toBe(hasTestId(app, 'schedule-lead-wait'));
  });

  it('a lesson that is gone: the answer stays to be read, the button goes, the next lesson opens clean', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#staff-schedule-lesson-les_open_free');
    app.mock.backend.store.lessons.delete('les_open_free');
    await tap(app, '#schedule-lead-submit');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'schedule-lead-error')).toBe(true);
    expect(hasTestId(app, 'schedule-lead-submit')).toBe(false);
    expect(hasTestId(app, 'staff-schedule-lesson-les_open_free')).toBe(false);
    await tap(app, 'button:Закрыть');
    await slide(app);
    // The next lesson opens without that answer.
    await tap(app, '#staff-schedule-lesson-les_open_full');
    expect(hasTestId(app, 'schedule-lead-error')).toBe(false);
    expect(textAt(app, 'schedule-lead-submit')).toBe('Вести тоже');
  });
});

describe('an AI refusal stays in the form with the wish (99 §7.6)', () => {
  const WISH = 'Ещё задачи на подстановку';

  it('a lesson: the queue is full — the wish, the mode and the count stay; the next letter takes the refusal away; accepted, the sheet closes', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_tomorrow_group' });
    const participant = app.mock.backend.store.participants.by('lessonId', 'les_tomorrow_group').find((row) => row.studentId === 'usr_artem')!;
    await tap(app, `#lesson-participant-toggle-${participant.id}`);
    await slide(app);
    await tap(app, `#lesson-participant-ai-${participant.id}`);
    await slide(app);
    await tap(app, '#lesson-ai-pick-count-plus');
    await fill(app, '#lesson-ai-pick-note', WISH);
    app.mock.controls.set('planQueueFull', true);
    await tap(app, '#lesson-ai-pick-submit');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'lesson-ai-pick-sheet')).toBe(true);
    expect(textAt(app, 'lesson-ai-pick-refusal')).toBe('Очередь ИИ-подбора переполнена. Попробуйте ещё раз через несколько минут.');
    expect(byTestId(app, 'lesson-ai-pick-note')?.props.value).toBe(WISH);
    expect(textAt(app, 'lesson-ai-pick-count-value')).toBe('4');
    // Said once: the board behind the sheet has no notice of its own.
    expect(hasTestId(app, 'lesson-notice')).toBe(false);

    await fill(app, '#lesson-ai-pick-note', `${WISH}!`);
    expect(hasTestId(app, 'lesson-ai-pick-refusal')).toBe(false);
    app.mock.controls.set('planQueueFull', false);
    await tap(app, '#lesson-ai-pick-submit');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'lesson-ai-pick-sheet')).toBe(false);
    // The student's sheet is back, and his set is being picked.
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(true);
    // The next form starts anew.
    expect(visibleText(app)).not.toContain(WISH);
  });

  it('a draft: too many requests — the refusal and the wait in the form, the button locked for as long', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_solo' });
    await tap(app, '#draft-participant-ai-lp_hp_solo_ilya');
    await slide(app);
    await fill(app, '#lesson-ai-pick-note', 'добавь ещё две');
    app.mock.controls.set('forceNextError', { method: 'planner.regenerateParticipant', error: 'rateLimited', times: 1 });
    await tap(app, '#lesson-ai-pick-submit');
    await app.advance(1000);
    await slide(app);
    expect(hasTestId(app, 'lesson-ai-pick-refusal')).toBe(true);
    expect(hasTestId(app, 'lesson-ai-pick-wait')).toBe(true);
    expect(isDisabled(byTestId(app, 'lesson-ai-pick-submit'))).toBe(true);
    expect(byTestId(app, 'lesson-ai-pick-note')?.props.value).toBe('добавь ещё две');
    expect(hasTestId(app, 'draft-notice')).toBe(false);
  });

  it('«Повторить» of a failed pick has no form: its refusal stays on the board', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/homework-plans/hp_errors',
      arrange: ({ mock }) => void mock.controls.set('planQueueFull', true),
    });
    const failed = app.mock.backend.store.participants.by('lessonId', 'hp_errors').find((row) => row.planError !== null)!;
    if (hasTestId(app, `draft-participant-toggle-${failed.id}`)) {
      await tap(app, `#draft-participant-toggle-${failed.id}`);
      await slide(app);
    }
    expect(await tap(app, `#draft-plan-${failed.id}-retry`)).toBe(true);
    await app.advance(1000);
    await slide(app);
    expect(visibleText(app)).toContain('Очередь ИИ-подбора переполнена.');
  });
});
