// The teacher's side of the sync of 01.01.2027 (docs/spec/101-sync-contract.md §10), driven through the UI on the mock server: the last press on a mark waits
// for the one that is being saved — in a homework, in «Занятия» of the card, on the board of a lesson —, «Выдать всем» passes over a pupil whose numbers are
// being picked, and what moves less. It is Monday, 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, press, tap, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ANNA = 'teacher@example.com';
const ILYA = '/teacher/students/usr_ilya';
const LIVE = '/teacher/lessons/les_live';
const POLINA = 'lp_les_live_polina';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const stateOf = (app: AppHandle, id: string) => (byTestId(app, id)?.props.accessibilityState ?? {}) as { checked?: boolean; disabled?: boolean; busy?: boolean };
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));
const tileOf = (app: AppHandle, number: string): string => idsOf(app, /^lesson-tile-/).find((id) => textAt(app, id) === number)!;

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

/** A press without waiting for the answer: the request stays on its way. */
async function hit(app: AppHandle, id: string): Promise<void> {
  await app.rntl.fireEvent.press(app.screen.getByTestId(id));
  await app.advance(200);
}

/** Later than this the same button is pressed on purpose, not by the second tap of a double tap. */
const PAST_DOUBLE_TAP = 500;

type Sent = { args: readonly unknown[]; answer: (error?: unknown) => Promise<void> };

/** The server answers this method only when it is told to: `answer()` — it does what was asked, `answer(error)` — it refuses. */
function held(app: AppHandle, member: object, method: string): Sent[] {
  const methods = member as Record<string, (...args: unknown[]) => Promise<unknown>>;
  const real = methods[method]!.bind(member);
  const sent: Sent[] = [];
  jest.spyOn(methods, method).mockImplementation(
    (...args) =>
      new Promise((resolve, reject) => {
        sent.push({
          args,
          answer: async (error) => {
            if (error) reject(error);
            else void real(...args).then(resolve, reject);
            await app.advance(1_000);
          },
        });
      }),
  );
  return sent;
}

function noConnection(): unknown {
  const { ApiError } = require('@/api') as typeof import('@/api');
  return ApiError.network('Нет связи.');
}

const BUSY = 'Слишком часто, подождите.';
/** Refused with a reason and a wait. */
function tooOften(): unknown {
  const { ApiError } = require('@/api') as typeof import('@/api');
  return new ApiError({ code: 'rateLimited', message: BUSY, status: 429, retryAfterSeconds: 30 });
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('a mark pressed while another one is being saved', () => {
  const NUMBER = 'num_211';
  const HOMEWORK = 'hw_ilya_uncertain';
  const ROW = `review-number-status-${NUMBER}`;
  const statusOf = (app: AppHandle) => app.mock.backend.store.statuses.all().find((row) => row.studentId === 'usr_ilya' && row.homeworkNumberId === NUMBER)?.status;
  const openHomework = async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/review` });
    await tap(app, `#review-assignment-toggle-${HOMEWORK}`);
    await slide(app);
    return { app, sent: held(app, app.runtime.api.teacherStudents, 'setNumberStatus') };
  };

  it('in a homework: it is shown at once, waits and goes next; the buttons are «занято», never switched off', async () => {
    const { app, sent } = await openHomework();
    await hit(app, `${ROW}-YELLOW`);
    expect(stateOf(app, `${ROW}-YELLOW`)).toMatchObject({ checked: true, disabled: false, busy: true });
    await hit(app, `${ROW}-GREEN`);
    expect(stateOf(app, `${ROW}-GREEN`)).toMatchObject({ checked: true, disabled: false });
    expect(sent).toHaveLength(1);

    await sent[0]!.answer();
    // The first is written, and the page does not go back to it.
    expect(stateOf(app, `${ROW}-GREEN`).checked).toBe(true);
    expect(sent.map(({ args }) => args[2])).toEqual(['YELLOW', 'GREEN']);
    await sent[1]!.answer();
    await app.settle();
    expect(stateOf(app, `${ROW}-GREEN`)).toMatchObject({ checked: true, busy: false });
    expect(statusOf(app)).toBe('GREEN');
    expect(hasTestId(app, 'review-lost-marks')).toBe(false);
  });

  it('… the second refused: the number shows the first, the card names it, and «Повторить» sends the second', async () => {
    const { app, sent } = await openHomework();
    await hit(app, `${ROW}-YELLOW`);
    await hit(app, `${ROW}-GREEN`);
    await sent[0]!.answer();
    await sent[1]!.answer(noConnection());
    await app.settle();
    // Not the red or empty one from before both presses: the server has taken the first.
    expect(stateOf(app, `${ROW}-YELLOW`)).toMatchObject({ checked: true, busy: false });
    expect(textAt(app, 'review-lost-marks')).toMatch(/№ 211/);

    await hit(app, 'review-lost-marks-undo');
    expect(sent[2]!.args[2]).toBe('GREEN');
    expect(stateOf(app, `${ROW}-GREEN`).checked).toBe(true);
    await sent[2]!.answer();
    await app.settle();
    expect(statusOf(app)).toBe('GREEN');
    expect(hasTestId(app, 'review-lost-marks')).toBe(false);
  });

  it('… the page is left between the two: the second arrives all the same', async () => {
    const { app, sent } = await openHomework();
    await hit(app, `${ROW}-YELLOW`);
    await hit(app, `${ROW}-GREEN`);
    // `app.open` waits for the answers that are held here.
    await app.rntl.act(async () => app.router.navigate('/teacher/lessons'));
    await app.advance(1_000);
    expect(app.path()).toMatch(/^\/teacher\/lessons/);
    await sent[0]!.answer();
    expect(sent).toHaveLength(2);
    await sent[1]!.answer();
    expect(statusOf(app)).toBe('GREEN');
  });

  it('… the page is left and opened again: the press on its way is shown, and a new one goes after it, not before', async () => {
    const { app, sent } = await openHomework();
    await hit(app, `${ROW}-YELLOW`);
    await hit(app, `${ROW}-GREEN`);
    await app.rntl.act(async () => app.router.navigate('/teacher/lessons'));
    await app.advance(1_000);
    await app.rntl.act(async () => app.router.navigate(`${ILYA}/review`));
    await app.advance(2_000);
    await hit(app, `review-assignment-toggle-${HOMEWORK}`);
    await app.advance(1_000);
    // Marked already, as the press that waits says: a tile among the others, with its buttons in the sheet of the number.
    await app.rntl.fireEvent.press(byTestId(app, `review-tile-${NUMBER}`) as never);
    await app.advance(500);
    const inSheet = `review-number-sheet-status-${NUMBER}`;
    expect(stateOf(app, `${inSheet}-GREEN`)).toMatchObject({ checked: true, busy: true });
    await hit(app, `${inSheet}-RED`);
    expect(stateOf(app, `${inSheet}-RED`).checked).toBe(true);
    expect(sent).toHaveLength(1);
    await sent[0]!.answer();
    await sent[1]!.answer();
    await app.settle();
    expect(sent.map(({ args }) => args[2])).toEqual(['YELLOW', 'RED']);
    expect(statusOf(app)).toBe('RED');
    expect(stateOf(app, `${inSheet}-RED`)).toMatchObject({ checked: true, busy: false });
  });

  it('… left and opened again, and then refused: the page that stands now says why, and for how long marks wait', async () => {
    const { app, sent } = await openHomework();
    await hit(app, `${ROW}-YELLOW`);
    await app.rntl.act(async () => app.router.navigate('/teacher/lessons'));
    await app.advance(1_000);
    await app.rntl.act(async () => app.router.navigate(`${ILYA}/review`));
    await app.advance(2_000);
    await hit(app, `review-assignment-toggle-${HOMEWORK}`);
    await sent[0]!.answer(tooOften());
    await app.settle();
    expect(textAt(app, `review-number-row-error-${NUMBER}`)).toBe(BUSY);
    expect(hasTestId(app, `review-wait-${HOMEWORK}`)).toBe(true);
    expect(stateOf(app, `${ROW}-YELLOW`)).toMatchObject({ checked: false, disabled: true });
  });

  it('… the lit one pressed again and put back: «Снимаем…» until the last answer, «Вернуть» after it', async () => {
    const { app, sent } = await openHomework();
    await hit(app, `${ROW}-GREEN`);
    await app.advance(PAST_DOUBLE_TAP);
    // The lit one once more: it is taken off, after the first has been written.
    await hit(app, `${ROW}-GREEN`);
    expect(textAt(app, `review-number-cleared-${NUMBER}`)).toBe('Снимаем…');
    await sent[0]!.answer();
    expect(textAt(app, `review-number-cleared-${NUMBER}`)).toBe('Снимаем…');
    await sent[1]!.answer();
    await app.settle();
    expect(sent.map(({ args }) => args[2])).toEqual(['GREEN', null]);
    expect(textAt(app, `review-number-cleared-${NUMBER}`)).toContain('Вернуть');
  });

  // Until the queue the second tap fell on a button that was switched off.
  it('a double tap sets it: its second tap does not take it off again, and another mark is taken at once', async () => {
    const { app, sent } = await openHomework();
    const twice = async (value: string) => {
      await app.rntl.fireEvent.press(app.screen.getByTestId(`${ROW}-${value}`));
      await app.advance(120);
      await app.rntl.fireEvent.press(app.screen.getByTestId(`${ROW}-${value}`));
      await app.advance(50);
    };
    await twice('YELLOW');
    expect(stateOf(app, `${ROW}-YELLOW`).checked).toBe(true);
    await twice('GREEN');
    expect(stateOf(app, `${ROW}-GREEN`).checked).toBe(true);
    await sent[0]!.answer();
    await sent[1]!.answer();
    await app.settle();
    expect(sent.map(({ args }) => args[2])).toEqual(['YELLOW', 'GREEN']);
    expect(statusOf(app)).toBe('GREEN');
  });

  it('in «Занятия» of the card', async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/lessons` });
    await tap(app, '#student-lessons-past');
    await tap(app, '#student-lesson-toggle-les_d2');
    await app.settle();
    const sent = held(app, app.runtime.api.planner, 'setItemResult');
    const item = idsOf(app, /^lesson-item-li_/)[0]!.replace('lesson-item-', '');
    const at = (value: string) => stateOf(app, `lesson-item-result-${item}-${value}`);
    const [first, second] = (['NOT_SOLVED', 'PARTIAL', 'SOLVED'] as const).filter((value) => !at(value).checked);
    await hit(app, `lesson-item-result-${item}-${first}`);
    expect(at(first!)).toMatchObject({ checked: true, disabled: false, busy: true });
    await hit(app, `lesson-item-result-${item}-${second}`);
    expect(at(second!).checked).toBe(true);
    await sent[0]!.answer();
    expect(at(second!).checked).toBe(true);
    await sent[1]!.answer(noConnection());
    await app.settle();
    // Back to what was taken, and the second is the one that was lost.
    expect(at(first!)).toMatchObject({ checked: true, busy: false });
    expect(textAt(app, `lesson-item-lost-${item}`)).toBe('отметка не сохранилась');
    const { lostMarksOf } = require('@/services/lost-marks/lost-marks-store') as typeof import('@/services/lost-marks/lost-marks-store');
    expect(lostMarksOf('lesson:les_d2').map(({ key, value }) => [key, value])).toEqual([[item, second]]);
  });

  /** «Занятия» of the card with that lesson open, while answers are held: for a while it only loads, and after a return the lesson may be open. */
  const unfold = async (app: AppHandle) => {
    for (const id of ['student-lessons-past', 'student-lesson-toggle-les_d2']) {
      for (let waited = 0; waited < 5_000 && !hasTestId(app, id); waited += 500) await app.advance(500);
      if (!hasTestId(app, 'student-lesson-open-les_d2')) await hit(app, id);
    }
    await app.advance(500);
  };

  /** A past lesson on both pages: «Занятия» of the card, which the test begins on, and its own board. */
  const openBoth = async () => {
    const app = await visit({ as: ANNA, url: `${ILYA}/lessons` });
    await tap(app, '#student-lessons-past');
    await tap(app, '#student-lesson-toggle-les_d2');
    await app.settle();
    const item = idsOf(app, /^lesson-item-li_/)[0]!.replace('lesson-item-', '');
    const number = app.mock.backend.store.lessonItems.get(item)!.homeworkNumberId.replace('num_', '');
    const at = (value: string) => `lesson-item-result-${item}-${value}`;
    const [first, second] = (['NOT_SOLVED', 'PARTIAL', 'SOLVED'] as const).filter((value) => !stateOf(app, at(value)).checked);
    const sent = held(app, app.runtime.api.planner, 'setItemResult');
    const toBoard = async () => {
      await app.rntl.act(async () => app.router.navigate('/teacher/lessons/les_d2'));
      await app.advance(2_000);
      if (!hasTestId(app, at(first!))) await hit(app, tileOf(app, number));
      await app.advance(600);
    };
    const back = async () => {
      await app.rntl.act(async () => app.router.back());
      await app.advance(1_500);
    };
    return { app, sent, item, at, first: first!, second: second!, toBoard, back };
  };

  // Two queues for one number: the board of the lesson knew nothing of the press on the card, and the server kept whichever came last.
  it('… on the card, and the lesson is opened: the mark is there, and the next press there goes after it', async () => {
    const { app, sent, item, at, first, second, toBoard } = await openBoth();
    await hit(app, at(first));
    await toBoard();
    expect(stateOf(app, at(first))).toMatchObject({ checked: true, busy: true });
    await hit(app, at(second));
    expect(stateOf(app, at(second)).checked).toBe(true);
    expect(sent).toHaveLength(1);
    await sent[0]!.answer();
    expect(stateOf(app, at(second)).checked).toBe(true);
    await sent[1]!.answer();
    // Before anything has been read again: the page shows what the other one has sent for it.
    expect(stateOf(app, at(second))).toMatchObject({ checked: true, busy: false });
    await app.settle();
    expect(sent.map(({ args }) => args[3])).toEqual([first, second]);
    expect(app.mock.backend.store.lessonItems.get(item)?.result).toBe(second);
    expect(stateOf(app, at(second)).checked).toBe(true);
  });

  // The page that had sent the request was the only one to hear why it was refused and for how long marks wait (101 §18.3).
  it.each(['card', 'board'])('… refused with a reason and a wait, sent by the %s: the board says both, and so does the card after it', async (by) => {
    const { app, sent, item, at, first, second, toBoard, back } = await openBoth();
    if (by === 'card') await hit(app, at(first));
    await toBoard();
    if (by === 'board') await hit(app, at(first));
    await hit(app, at(second));
    expect(sent).toHaveLength(1);
    await sent[0]!.answer(tooOften());
    await app.settle();
    expect(textAt(app, `lesson-item-error-${item}`)).toBe(BUSY);
    expect(textAt(app, idsOf(app, /^lesson-result-wait-/)[0]!)).toMatch(/^Повторить можно через \d+ секунд/);
    expect(stateOf(app, at(second))).toMatchObject({ checked: false, disabled: true });
    await back();
    await unfold(app);
    expect(textAt(app, 'student-lesson-error-les_d2')).toContain(BUSY);
    expect(hasTestId(app, 'student-lesson-wait-les_d2')).toBe(true);
    expect(stateOf(app, at(second)).disabled).toBe(true);
    // Closed there, it has been read; the mark is lost all the same.
    await app.rntl.fireEvent.press(app.rntl.within(app.screen.getByTestId('student-lesson-error-les_d2')).getByRole('button'));
    await app.advance(200);
    expect(hasTestId(app, 'student-lesson-error-les_d2')).toBe(false);
    expect(textAt(app, `lesson-item-lost-${item}`)).toBe('отметка не сохранилась');
    await app.advance(31_000);
    expect(stateOf(app, at(second)).disabled).toBe(false);
  });

  it('… the number has been taken out meanwhile: the board says so, also of a mark the card has sent', async () => {
    const { app, sent, item, at, first, toBoard } = await openBoth();
    await hit(app, at(first));
    await toBoard();
    app.mock.backend.store.lessonItems.delete(item);
    await sent[0]!.answer();
    await app.advance(2_000);
    await app.settle();
    expect(hasTestId(app, at(first))).toBe(false);
    expect(textAt(app, 'lesson-notice')).toContain('Задача занятия не найдена.');
  });

  it('… and with the board under the card the card says it, for as long as the teacher is there; the board does not say it once more', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_d2' });
    await app.rntl.act(async () => app.router.navigate(`${ILYA}/lessons`));
    await unfold(app);
    const item = idsOf(app, /^lesson-item-open-li_/)[0]!.replace('lesson-item-open-', '');
    const sent = held(app, app.runtime.api.planner, 'setItemResult');
    await hit(app, `lesson-item-result-${item}-SKIPPED`);
    app.mock.backend.store.lessonItems.delete(item);
    await sent[0]!.answer();
    // Both are read again, and the number leaves both.
    await app.advance(3_000);
    await app.settle();
    expect(hasTestId(app, `lesson-item-open-${item}`)).toBe(false);
    expect(textAt(app, 'student-lesson-error-les_d2')).toContain('Задача занятия не найдена.');
    await app.rntl.act(async () => app.router.back());
    await app.advance(1_500);
    await app.settle();
    expect(hasTestId(app, 'lesson-board-app-bar')).toBe(true);
    expect([hasTestId(app, 'lesson-notice'), hasTestId(app, 'lesson-lost-marks')]).toEqual([false, false]);
  });

  // The board laid the mark it had saved itself over the newer one of the card until it was read again.
  it('… marked on the board, then on the card: back on the board the newer one stands, before anything is read again', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_d2' });
    const [tile] = idsOf(app, /^lesson-tile-/);
    if (tile) await hit(app, tile);
    await app.advance(600);
    const item = idsOf(app, /^lesson-item-result-li_[^:]*-SOLVED$/)[0]!.replace(/^lesson-item-result-|-SOLVED$/g, '');
    const at = (value: string) => `lesson-item-result-${item}-${value}`;
    const [first, second] = (['PARTIAL', 'NOT_SOLVED', 'SOLVED'] as const).filter((value) => !stateOf(app, at(value)).checked);
    const sent = held(app, app.runtime.api.planner, 'setItemResult');
    const reads = held(app, app.runtime.api.planner, 'getLessonBoard');
    await hit(app, at(first!));
    await sent[0]!.answer();
    await app.rntl.act(async () => app.router.navigate(`${ILYA}/lessons`));
    await app.advance(1_500);
    await unfold(app);
    await hit(app, at(second!));
    await app.rntl.act(async () => app.router.back());
    await app.advance(1_000);
    expect(stateOf(app, at(second!))).toMatchObject({ checked: true, busy: true });
    await sent[1]!.answer();
    expect(stateOf(app, at(second!))).toMatchObject({ checked: true, busy: false });
    expect(stateOf(app, at(first!)).checked).toBe(false);
    for (const read of reads) await read.answer();
    await app.settle();
    expect(stateOf(app, at(second!)).checked).toBe(true);
  });

  describe('on the board of a lesson', () => {
    const openNumber = async () => {
      const app = await visit({ as: ANNA, url: LIVE });
      await tap(app, `#lesson-participant-toggle-${POLINA}`);
      await slide(app);
      await tap(app, `#${tileOf(app, '010206')}`);
      const sent = held(app, app.runtime.api.planner, 'setItemResult');
      const group = idsOf(app, /^lesson-item-result-li_[^:]*$/).find((id) => !/-(SOLVED|PARTIAL|NOT_SOLVED|SKIPPED)$/.test(id))!;
      const resultOf = () => app.mock.backend.store.lessonItems.by('participantId', POLINA).find((row) => row.homeworkNumberId === 'num_010206')?.result;
      return { app, sent, resultOf, id: (value: string) => `${group}-${value}` };
    };

    // The bar keeps its place when another number is picked: two thumbs, or the marks of a tablet beside its tiles. The button was deaf to the next number too.
    it('the same mark for the next number, 340 ms after the first one: both are marked', async () => {
      const { app, sent, id } = await openNumber();
      const next = tileOf(app, '010207');
      await app.rntl.fireEvent.press(app.screen.getByTestId(id('SOLVED')));
      await app.advance(170);
      await app.rntl.fireEvent.press(app.screen.getByTestId(next));
      await app.advance(170);
      const button = idsOf(app, /^lesson-item-result-li_[^:]*-SOLVED$/)[0]!;
      expect(button).not.toBe(id('SOLVED'));
      await app.rntl.fireEvent.press(app.screen.getByTestId(button));
      await app.advance(50);
      expect(sent.map(({ args }) => args[3])).toEqual(['SOLVED', 'SOLVED']);
      // The second tap of a double tap on it is not «take it off» there either.
      await app.rntl.fireEvent.press(app.screen.getByTestId(button));
      await app.advance(50);
      expect(stateOf(app, button)).toMatchObject({ checked: true, busy: true });
    });

    it('«не решила», then «решила»: both go, and a read of the board between them does not bring the first back', async () => {
      const { app, sent, resultOf, id } = await openNumber();
      await hit(app, id('NOT_SOLVED'));
      expect(stateOf(app, id('NOT_SOLVED'))).toMatchObject({ checked: true, disabled: false, busy: true });
      await hit(app, id('SOLVED'));
      expect(stateOf(app, id('SOLVED')).checked).toBe(true);
      expect(sent).toHaveLength(1);
      await sent[0]!.answer();
      // The mark has sent its event, and the board is read while the second is on its way.
      await app.advance(3_000);
      expect(resultOf()).toBe('NOT_SOLVED');
      expect(stateOf(app, id('SOLVED')).checked).toBe(true);
      await sent[1]!.answer();
      await app.settle();
      expect(resultOf()).toBe('SOLVED');
      expect(stateOf(app, id('SOLVED'))).toMatchObject({ checked: true, busy: false });
      expect(idsOf(app, /^lesson-item-error-/)).toEqual([]);
    });

    it('… the board is left and opened again in between: the same', async () => {
      const { app, sent, resultOf, id } = await openNumber();
      await hit(app, id('NOT_SOLVED'));
      await hit(app, id('SOLVED'));
      await app.rntl.act(async () => app.router.navigate('/teacher/schedule'));
      await app.advance(1_000);
      await app.rntl.act(async () => app.router.navigate(LIVE));
      await app.advance(2_000);
      if (!hasTestId(app, id('SOLVED'))) {
        await hit(app, `lesson-participant-toggle-${POLINA}`);
        await app.advance(1_000);
        await hit(app, tileOf(app, '010206'));
        await app.advance(500);
      }
      expect(stateOf(app, id('SOLVED'))).toMatchObject({ checked: true, busy: true });
      await hit(app, id('PARTIAL'));
      await sent[0]!.answer();
      await sent[1]!.answer();
      await app.settle();
      expect(sent.map(({ args }) => args[3])).toEqual(['NOT_SOLVED', 'PARTIAL']);
      expect(resultOf()).toBe('PARTIAL');
      expect(stateOf(app, id('PARTIAL'))).toMatchObject({ checked: true, busy: false });
    });

    it('… the second refused: the first stands, and the line over the marks sends the second', async () => {
      const { app, sent, resultOf, id } = await openNumber();
      await hit(app, id('NOT_SOLVED'));
      await hit(app, id('SOLVED'));
      await sent[0]!.answer();
      await sent[1]!.answer(noConnection());
      await app.settle();
      expect(stateOf(app, id('NOT_SOLVED')).checked).toBe(true);
      expect(textAt(app, idsOf(app, /^lesson-item-error-/)[0]!)).toBe('Отметка не сохранилась');
      await hit(app, idsOf(app, /^lesson-item-retry-/)[0]!);
      expect(sent[2]!.args[3]).toBe('SOLVED');
      await sent[2]!.answer();
      await app.settle();
      expect(resultOf()).toBe('SOLVED');
    });

    it('… the first refused: the second is not sent, it is the one that is kept', async () => {
      const { app, sent, resultOf, id } = await openNumber();
      const before = resultOf() ?? null;
      await hit(app, id('NOT_SOLVED'));
      await hit(app, id('SOLVED'));
      await sent[0]!.answer(noConnection());
      await app.settle();
      expect(sent).toHaveLength(1);
      expect(resultOf() ?? null).toBe(before);
      await hit(app, idsOf(app, /^lesson-item-retry-/)[0]!);
      expect(sent[1]!.args[3]).toBe('SOLVED');
      await sent[1]!.answer();
    });
  });
});

describe('«Добавить номер» while somebody else changes the set', () => {
  it('a picked number that has reached it meanwhile is not picked any more, also when it is taken out again', async () => {
    const KIRILL = 'lp_les_live_kirill';
    const app = await visit({ as: ANNA, url: LIVE });
    await tap(app, `#lesson-participant-toggle-${KIRILL}`);
    await slide(app);
    await tap(app, `#lesson-participant-add-${KIRILL}`);
    await slide(app);
    const [first, second] = idsOf(app, /^lesson-add-number-/).map((id) => id.replace('lesson-add-number-', ''));
    await tap(app, `#lesson-add-number-${first}`);
    await tap(app, `#lesson-add-number-${second}`);
    const picked = () => idsOf(app, /^lesson-add-selected-/).map((id) => id.replace('lesson-add-selected-', ''));
    expect(picked()).toEqual([first, second]);

    // His laptop: the first one goes into the set, and out of it again.
    const rowsOf = () => app.mock.backend.store.lessonItems.by('participantId', KIRILL);
    const rows = rowsOf();
    const [main, extra] = [false, true].map((isExtra) => rows.filter((row) => row.isExtra === isExtra).map((row) => row.homeworkNumberId));
    const save = (ids: string[], known: string[]) => app.rntl.act(async () => void app.runtime.api.planner.saveLessonItems('les_live', KIRILL, ids, extra!, known));
    await save([...main!, `num_${first}`], [...main!, ...extra!]);
    await slide(app);
    expect(rowsOf()).toHaveLength(rows.length + 1);
    expect(picked()).toEqual([second]);
    await save(main!, [...main!, `num_${first}`, ...extra!]);
    // The fingerprint of the board is asked for every 15 s.
    await app.advance(16_000);
    await slide(app);
    expect(rowsOf()).toHaveLength(rows.length);
    expect(picked()).toEqual([second]);
  });
});

describe('«Выдать всем» while the numbers of one of them are being picked anew', () => {
  it('one has his homework, the other is named with the reason', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_ready' });
    const participantId = 'lp_hp_ready_ilya';
    // On the other device of the teacher: here the button has counted two.
    const picking = app.runtime.api.planner.regenerateParticipant('hp_ready', participantId);
    await app.advance(500);
    await picking;
    await hit(app, 'draft-issue-all');
    await app.advance(600);
    expect(textAt(app, `draft-issue-failure-${participantId}`)).toBe('Илья Смирнов: ИИ ещё подбирает номера — выдайте, когда закончит.');
    expect(app.mock.backend.store.participants.get(participantId)?.issuedAssignmentId).toBeNull();
    expect(app.mock.backend.store.participants.get('lp_hp_ready_maria')?.issuedAssignmentId).not.toBeNull();
  });
});

describe('what moves', () => {
  it('the pupils of «Новое занятие» are pale while a search is on its way', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new' });
    const { StyleSheet } = require('react-native') as typeof import('react-native');
    const opacity = () => (StyleSheet.flatten(byTestId(app, 'lesson-targets-list')!.props.style as never) as { opacity?: number }).opacity;
    expect(opacity()).toBeUndefined();
    const sent = held(app, app.runtime.api.planner, 'getLessonTargets');
    await app.rntl.fireEvent.changeText(app.screen.getByTestId('lesson-targets-search'), 'Пол');
    await app.advance(1_000);
    expect(sent.length).toBeGreaterThan(0);
    expect(opacity()).toBe(0.55);
    await sent.at(-1)!.answer();
    await app.settle();
    expect(opacity()).toBeUndefined();
  });

  it('with «уменьшить движение» the viewer of files stands at once, otherwise it slides in', async () => {
    for (const [reduced, animation] of [[false, 'slide'], [true, 'none']] as const) {
      const app = await visit({
        as: ANNA,
        url: LIVE,
        arrange: () => {
          (require('react-native-reanimated') as { useReducedMotion: () => boolean }).useReducedMotion = () => reduced;
        },
      });
      await tap(app, `#lesson-participant-toggle-${POLINA}`);
      await slide(app);
      const [photo] = all(byTestId(app, 'lesson-participant-sheet')!, (node) => /^Открыть фото/.test(String(node.props.accessibilityLabel ?? '')));
      await press(app, photo!, 'the photo');
      await slide(app);
      expect(hasTestId(app, 'lesson-photos-student')).toBe(true);
      // It lies over the student's sheet, which has a motion of its own.
      const windows = all(app.screen.container as unknown as HostNode, (node) => node.type === 'Modal' && all(node, (inner) => inner.props.testID === 'lesson-photos-student').length > 0);
      expect(windows.at(-1)?.props.animationType).toBe(animation);
    }
  });
});
