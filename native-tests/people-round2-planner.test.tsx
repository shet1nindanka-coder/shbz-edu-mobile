// What the teachers of the second walk of the test people stumbled over in homework drafts and on the lesson (docs/qa/round-02.md),
// driven through the UI on the mock server: the same homework for one more student, a pick that found nothing, the issue that
// changes the whole page at once, a stack of works marked without closing the sheet.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';

const WISH = 'Логарифмы, 4 задачи, от простых к сложным';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
/** What the parts of it are called for a screen reader: a line of facts («Черновик · ученик его не видит») draws its dots, they are no text. */
const saidIn = (app: AppHandle, id: string): string =>
  plain(all(byTestId(app, id)!, (node) => typeof node.props.accessibilityLabel === 'string').map((node) => String(node.props.accessibilityLabel)).join(' | '));
const stateOf = (app: AppHandle, id: string) => (byTestId(app, id)?.props.accessibilityState ?? {}) as { checked?: boolean; selected?: boolean; disabled?: boolean };
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

/** Lets a sheet slide out and the next one in. */
async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

async function wait(app: AppHandle, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1000) await app.advance(Math.min(left, 1000));
  await app.settle();
}

/** «Поставить срок» → «Сегодня» → «Готово»: the end of the day. */
async function setDeadlineToday(app: AppHandle): Promise<void> {
  await tap(app, '#draft-new-set-deadline');
  await tap(app, 'button:Сегодня');
  await tap(app, 'button:Готово');
  await slide(app);
}

/** «Черновики ДЗ» → «Новое ДЗ» → the student. */
async function newDraftFor(app: AppHandle, studentId: string): Promise<void> {
  await tap(app, '#drafts-new');
  await app.settle();
  await tap(app, `#draft-targets-student-${studentId}`);
  await app.settle();
}

/** The draft of Илья whose wish finds nothing: all its numbers are counted, issued or lie in another draft. */
async function pickNothing(): Promise<AppHandle> {
  const app = await visit({ as: ANNA, url: '/teacher/homework-plans' });
  await newDraftFor(app, 'usr_ilya');
  await fill(app, '#draft-new-note', WISH);
  await setDeadlineToday(app);
  await tap(app, '#draft-new-submit');
  await app.settle();
  await wait(app, 20_000);
  return app;
}

describe('«Новое ДЗ» says what is missing and remembers', () => {
  it('without a deadline the button is «Поставить срок» and opens the date; the last deadline is offered to the next homework', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans' });
    await newDraftFor(app, 'usr_timur');
    expect(textAt(app, 'draft-new-set-deadline')).toBe('Поставить срок');
    expect(stateOf(app, 'draft-new-set-deadline').disabled).not.toBe(true);
    expect(hasTestId(app, 'draft-new-submit')).toBe(false);
    await setDeadlineToday(app);
    expect(hasTestId(app, 'draft-new-set-deadline')).toBe(false);
    expect(textAt(app, 'draft-new-submit')).toBe('Подобрать ДЗ');
    await fill(app, '#draft-new-note', 'линейные уравнения, 2 задачи');
    await tap(app, '#draft-new-submit');
    await app.settle();
    await wait(app, 20_000);
    expect(app.path()).toMatch(/^\/teacher\/homework-plans\/hp_/);

    // «Такое же ещё ученику» in «⋯»: the choice of the student, then his form with the wish and the deadline.
    await tap(app, '#draft-board-menu');
    await tap(app, '#draft-board-actions-same');
    await slide(app);
    expect(app.path()).toBe('/teacher/homework-plans/new');
    await tap(app, '#draft-targets-student-usr_polina');
    await app.settle();
    expect(byTestId(app, 'draft-new-note')?.props.value).toBe('линейные уравнения, 2 задачи');
    expect(textAt(app, 'draft-new-submit')).toBe('Подобрать ДЗ');

    // Left without a draft: the next «Новое ДЗ» is empty, only the last deadline is offered in its date sheet.
    await tap(app, '#draft-new-app-bar-back');
    await app.settle();
    await tap(app, '#draft-board-app-bar-back');
    await app.settle();
    await newDraftFor(app, 'usr_timur');
    expect(byTestId(app, 'draft-new-note')?.props.value).toBe('');
    await tap(app, '#draft-new-set-deadline');
    await slide(app);
    expect(textAt(app, 'draft-new-deadline-suggestion')).toMatch(/^Как в прошлый раз: .+, 23:59$/);
    // The whole answer in one press: it closes the sheet (round 5).
    await tap(app, '#draft-new-deadline-suggestion');
    await slide(app);
    expect(hasTestId(app, 'draft-new-submit')).toBe(true);
  });

  it('a set made by hand goes along as numbers; the ones the other student has counted are left out', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_solo' });
    await tap(app, '#draft-board-menu');
    await tap(app, '#draft-board-actions-same');
    await slide(app);
    await tap(app, '#draft-targets-student-usr_polina');
    await app.settle();
    // «Выбрать вручную»: the minutes and the wish are the AI's.
    expect(hasTestId(app, 'draft-new-daily-minutes')).toBe(false);
    expect(textAt(app, 'draft-new-selected')).toBe('Выбрано: 4');
    expect(stateOf(app, 'draft-new-submit').disabled).not.toBe(true);
    // The grid stands on the topic of those numbers.
    expect(textAt(app, 'draft-new-numbers-topic')).toContain('Логарифмические уравнения');
  });

  it('after a lesson an empty wish is said to mean its topics', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/new?lessonId=les_g4' });
    expect(String(byTestId(app, 'draft-new-note')?.props.placeholder)).toBe('Можно не писать: ИИ возьмёт темы этого занятия');
    const student = await visit({ as: ANNA, url: '/teacher/homework-plans/new?studentId=usr_ilya' });
    expect(String(byTestId(student, 'draft-new-note')?.props.placeholder)).toContain('Например');
  });
});

describe('a pick that found nothing', () => {
  it('one reason, the way to the other draft, one button — with the request still in its field', async () => {
    const app = await pickNothing();
    const participant = idsOf(app, /^draft-plan-.*-error$/)[0]!.replace(/^draft-plan-|-error$/g, '');
    expect(textAt(app, `draft-plan-${participant}-error`)).toContain('Свободных номеров по этой просьбе нет: они решены, выданы, были на занятии или лежат в другом черновике.');
    // The same request would find the same.
    expect(hasTestId(app, `draft-plan-${participant}-retry`)).toBe(false);
    expect(labelOf(app, 'draft-other-hp_ready')).toBe('Черновик «Логарифмы к пятнице», 4 номера');
    expect(textAt(app, `draft-participant-ai-${participant}`)).toBe('Изменить просьбу');

    await tap(app, `#draft-participant-ai-${participant}`);
    await slide(app);
    expect(byTestId(app, 'lesson-ai-pick-note')?.props.value).toBe(WISH);
    // Another request is remembered in its turn.
    await fill(app, '#lesson-ai-pick-note', 'логарифмы, 2 задачи');
    await tap(app, '#lesson-ai-pick-submit');
    await slide(app);
    await wait(app, 20_000);
    await tap(app, `#draft-participant-ai-${participant}`);
    await slide(app);
    expect(byTestId(app, 'lesson-ai-pick-note')?.props.value).toBe('логарифмы, 2 задачи');
    await tap(app, 'button:Закрыть');
    await slide(app);

    // «Добавить номер» opens on what was asked for, not on the first topic of the bank.
    await tap(app, `#draft-participant-add-${participant}`);
    await slide(app);
    expect(textAt(app, 'draft-add-topic')).toContain('Логарифмические уравнения');
    await tap(app, 'button:Закрыть');
    await slide(app);
    await tap(app, '#draft-other-hp_ready');
    await app.settle();
    expect(app.path()).toBe('/teacher/homework-plans/hp_ready');
  });

  it('of several students the row says what has happened; «Повторить» stands only where it can help', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_errors' });
    for (const id of ['artem', 'kirill', 'polina']) {
      expect(textAt(app, `draft-participant-toggle-lp_hp_errors_${id}`)).toContain('ИИ не подобрал номера');
      expect(textAt(app, `draft-participant-toggle-lp_hp_errors_${id}`)).not.toContain('Ошибка');
    }
    expect(labelOf(app, 'draft-participant-toggle-lp_hp_errors_kirill')).toContain('Свободных номеров по этой просьбе нет');
    await tap(app, '#draft-participant-toggle-lp_hp_errors_artem');
    await slide(app);
    // The model did not answer: the same request may be answered now.
    expect(hasTestId(app, 'draft-plan-lp_hp_errors_artem-retry')).toBe(true);
    // The app does not have the words this set was asked for with: «Изменить просьбу» over an empty field asks «which one?».
    expect(textAt(app, 'draft-participant-ai-lp_hp_errors_artem')).toBe('Подобрать ИИ');
    await tap(app, 'button:Закрыть');
    await slide(app);
    await tap(app, '#draft-participant-toggle-lp_hp_errors_kirill');
    await slide(app);
    expect(hasTestId(app, 'draft-plan-lp_hp_errors_kirill-retry')).toBe(false);
  });
});

describe('«Выдать ДЗ»', () => {
  it('changes the whole page in one frame, before the draft is read again; «Отменить» too', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_manual' });
    const participant = idsOf(app, /^draft-participant-lp_/)[0]!.replace('draft-participant-', '');
    const reads = heldReads(app);
    await pressOnly(app, 'draft-issue-all');
    expect(reads.waiting()).toBe(1);
    expect(textAt(app, 'draft-notice')).toContain('ДЗ выдано: 1 ученику.');
    expect(saidIn(app, 'draft-board-app-bar')).toMatch(/Выдано · срок: /);
    expect(textAt(app, 'draft-board-app-bar')).not.toContain('ученик его не видит');
    expect(hasTestId(app, 'draft-issue-all')).toBe(false);
    expect(idsOf(app, /^draft-item-remove-/)).toEqual([]);
    expect(hasTestId(app, `draft-participant-homework-${participant}`)).toBe(true);
    expect(textAt(app, 'draft-same-for-another')).toBe('Такое же ещё ученику');

    // The read that comes after it says the same.
    await reads.answer(app);
    expect(textAt(app, 'draft-notice')).toContain('ДЗ выдано: 1 ученику.');
    expect(saidIn(app, 'draft-board-app-bar')).toMatch(/Выдано · срок: /);

    await pressOnly(app, 'draft-notice-undo');
    expect(textAt(app, 'draft-notice')).toBe('Выдача отменена — это снова черновик, ученик его не видит.');
    expect(saidIn(app, 'draft-board-app-bar')).toContain('Черновик · ученик его не видит');
    expect(hasTestId(app, 'draft-issue-all')).toBe(true);
    expect(hasTestId(app, 'draft-same-for-another')).toBe(false);
    await reads.answer(app);
    expect(saidIn(app, 'draft-board-app-bar')).toContain('Черновик · ученик его не видит');
  });
});

describe('the lesson: a stack of works', () => {
  it('«ждут отметки: 3» by the number of works; the title breaks where its dot is and is spoken whole', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/lessons/les_live_igor' });
    expect(textAt(app, 'lesson-board-figure')).toBe('ждут отметки: 3');
    expect(plain(visibleText(app))).not.toContain('ждёт отметки 3');

    const anna = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const [title] = all(byTestId(anna, 'lesson-board-app-bar')!, (node) => node.props.accessibilityRole === 'header');
    expect(textOf(title!)).toBe('Открытое занятие\nЛогарифмические уравнения');
    expect(plain(String(title!.props.accessibilityLabel))).toBe('Открытое занятие · Логарифмические уравнения');
  });

  it('«Дальше» goes on to the next work in the same sheet; after the last one «Готово» returns to the student', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/lessons/les_live_igor' });
    const rows = idsOf(app, /^lesson-participant-toggle-/);
    const sofia = rows.find((id) => /sofia/.test(id))!;
    await tap(app, `#${sofia}`);
    await slide(app);
    const waiting = idsOf(app, /^lesson-tile-/).filter((id) => /ждёт отметки/.test(labelOf(app, id)));
    expect(waiting.length).toBeGreaterThan(1);
    await tap(app, `#${waiting[0]}`);
    await tap(app, `#lesson-item-submission-${waiting[0]!.replace('lesson-tile-', '')}-review`);
    await slide(app);
    for (const [index, tile] of waiting.entries()) {
      const id = tile.replace('lesson-tile-', '');
      expect(hasTestId(app, `lesson-item-result-${id}`)).toBe(true);
      expect(hasTestId(app, 'lesson-review-meaning')).toBe(false);
      await tap(app, `#lesson-item-result-${id}-PARTIAL`);
      await app.settle();
      // A yellow number is counted: what it takes to have it redone is said over the marks.
      expect(textAt(app, 'lesson-review-meaning')).toContain('Засчитан: решён не с первого раза или с недочётами. Чтобы переделать — «не решила».');
      if (index < waiting.length - 1) {
        expect(textAt(app, 'lesson-review-next')).toMatch(/^Дальше: № \d+$/);
        await tap(app, '#lesson-review-next');
        await app.settle();
      }
    }
    expect(textAt(app, 'lesson-review-done')).toBe('Готово');
    await tap(app, '#lesson-review-done');
    await slide(app);
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(false);
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(true);
    expect(stateOf(app, waiting.at(-1)!).selected).toBe(true);
  });
});

/** The reads of a draft wait until they are let go: what is on the screen meanwhile is what the action itself has put there. */
function heldReads(app: AppHandle) {
  const { planner } = app.runtime.api;
  const read = planner.getHomeworkPlanBoard.bind(planner);
  let held: (() => void)[] = [];
  jest.spyOn(planner, 'getHomeworkPlanBoard').mockImplementation((planId) => new Promise((resolve, reject) => held.push(() => void read(planId).then(resolve, reject))));
  return {
    waiting: () => held.length,
    answer: async (handle: AppHandle) => {
      const answers = held;
      held = [];
      for (const answer of answers) answer();
      await handle.settle();
    },
  };
}

/** A press without waiting for the reads after it. */
async function pressOnly(app: AppHandle, testID: string): Promise<void> {
  await app.rntl.fireEvent.press(app.screen.getByTestId(testID));
  for (let i = 0; i < 6; i += 1) await app.advance(300);
}
