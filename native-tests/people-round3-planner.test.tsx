// What two teachers stumbled over on the lesson, in the homework drafts and in the schedule on the third walk of the test people
// (docs/qa/round-03.md), driven through the UI on the mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const POLINA = 'lp_les_live_polina';
const KIRILL = 'lp_les_live_kirill';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const stateOf = (app: AppHandle, id: string) => (byTestId(app, id)?.props.accessibilityState ?? {}) as { selected?: boolean; checked?: boolean; disabled?: boolean };
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));
const saidIn = (app: AppHandle, id: string): string =>
  plain(all(byTestId(app, id)!, (node) => typeof node.props.accessibilityLabel === 'string').map((node) => String(node.props.accessibilityLabel)).join(' | '));

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

async function wait(app: AppHandle, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1000) await app.advance(Math.min(left, 1000));
  await app.settle();
}

const onTablet: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 1024, height: 1366, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

/** The bin, then the ✕ of the sheet, within the five seconds «Отменить» stands there: no waiting for the reads after them. */
async function removeAndClose(app: AppHandle, bin: RegExp): Promise<void> {
  await app.rntl.fireEvent.press(app.screen.getByTestId(idsOf(app, bin)[0]!));
  for (let i = 0; i < 4; i += 1) await app.advance(300);
  await app.rntl.fireEvent.press(app.screen.getAllByLabelText('Закрыть').at(-1)!);
  for (let i = 0; i < 3; i += 1) await app.advance(300);
}

const picked = (app: AppHandle, pattern: RegExp): string[] => idsOf(app, pattern).filter((id) => stateOf(app, id).selected);

describe('the sheet of a student on the lesson', () => {
  it('a board read that left before the attendance was saved does not bring the page down; the last mark stays', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, `#lesson-participant-toggle-${KIRILL}`);
    await slide(app);
    await tap(app, `#lesson-attendance-${KIRILL}`);
    await slide(app);
    await tap(app, '#lesson-attendance-PRESENT');
    await slide(app);
    expect(textAt(app, `lesson-attendance-${KIRILL}`)).toBe('был');
    // The read that was on its way brings what was true before the press.
    const key = ['planner', 'getLessonBoard', 'les_live'];
    await app.rntl.act(async () => {
      app.queryClient.setQueryData(key, (board: { participants: { id: string; attendance: string }[] }) => ({
        ...board,
        participants: board.participants.map((participant) => (participant.id === KIRILL ? { ...participant, attendance: 'EXCUSED' } : participant)),
      }));
    });
    await app.advance(100);
    expect(hasTestId(app, 'route-error')).toBe(false);
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(true);
    expect(textAt(app, `lesson-attendance-${KIRILL}`)).toBe('был');
  });

  it('one height for every student, the numbers right under one row about him, the extra ones apart', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const heights: unknown[] = [];
    for (const id of [KIRILL, POLINA]) {
      await tap(app, `#lesson-participant-toggle-${id}`);
      await slide(app);
      const body = byTestId(app, `lesson-participant-${id}`)!;
      heights.push(flattenStyle(body.parent!.props.style).minHeight);
      // The head, then the tiles: nothing else stands between them, nor over them.
      const order = idsOf(app, /^(lesson-participant-head-|lesson-tile-|lesson-item-li|lesson-participant-(ai|add)-|lesson-plan-summary-)/).map((entry) => entry.replace(/(lp|li)_.*$/, ''));
      expect(order.filter((entry, index) => entry !== order[index - 1]).slice(0, 3)).toEqual(['lesson-participant-head-', 'lesson-tile-', 'lesson-item-']);
      await tap(app, 'button:Закрыть');
      await slide(app);
    }
    expect(heights[0]).toBeGreaterThan(300);
    expect(heights[1]).toBe(heights[0]);
  });

  it('the bin goes on to the next number, «Отменить» shows the one that came back', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, `#lesson-participant-toggle-${KIRILL}`);
    await slide(app);
    const tiles = idsOf(app, /^lesson-tile-/);
    const numbers = tiles.map((id) => textAt(app, id));
    await tap(app, `#${tiles[2]}`);
    await tap(app, `#${tiles[2]!.replace('lesson-tile-', 'lesson-item-remove-')}`);
    await app.settle();
    expect(picked(app, /^lesson-tile-/).map((id) => textAt(app, id))).toEqual([numbers[3]]);
    await tap(app, '#lesson-undo-toast-undo');
    await app.settle();
    expect(picked(app, /^lesson-tile-/).map((id) => textAt(app, id))).toEqual([numbers[2]]);
  });

  // Under everything at first; over the dock since round 5: at the foot of a small phone nobody saw it in its eight seconds.
  it('once the sheet is closed «убран из набора» floats over the page: no name moves when it comes and goes', async () => {
    const lesson = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(lesson, `#lesson-participant-toggle-${KIRILL}`);
    await slide(lesson);
    await removeAndClose(lesson, /^lesson-item-remove-/);
    expect(idsOf(lesson, /^(lesson-participant-toggle-|lesson-finish$|lesson-undo-toast$)/).slice(-2)).toEqual(['lesson-finish', 'lesson-undo-toast']);

    const draft = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_ready' });
    await tap(draft, '#draft-participant-toggle-lp_hp_ready_ilya');
    await slide(draft);
    await removeAndClose(draft, /^draft-item-remove-/);
    expect(idsOf(draft, /^(draft-participant-toggle-|draft-removed$)/).at(-1)).toBe('draft-removed');
  });

  it('«Добавить номер» says whose set it is, and the added number is the picked one', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, `#lesson-participant-toggle-${KIRILL}`);
    await slide(app);
    await tap(app, `#lesson-participant-add-${KIRILL}`);
    await slide(app);
    expect(plain(visibleText(app))).toContain('Добавить номер · Кирилл Зайцев');
    const card = idsOf(app, /^lesson-add-number-[^-]+$/)[0]!;
    await tap(app, `#${card}`);
    await tap(app, '#lesson-add-to-main');
    await slide(app);
    const [tile] = picked(app, /^lesson-tile-/);
    const added = app.mock.backend.store.lessonItems.by('participantId', KIRILL).find((item) => `lesson-add-number-${item.homeworkNumberId}` === card || card.endsWith(app.mock.backend.store.numbers.get(item.homeworkNumberId)?.number ?? '-'));
    expect(added).toBeDefined();
    expect(tile).toBe(`lesson-tile-${added!.id}`);
  });

  it('the answer of the bank is one press for all the numbers', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, `#lesson-participant-toggle-${KIRILL}`);
    await slide(app);
    const [first, second] = idsOf(app, /^lesson-tile-/).map((id) => id.replace('lesson-tile-', ''));
    await tap(app, `#lesson-tile-${first}`);
    expect(hasTestId(app, `lesson-item-answer-${first}`)).toBe(false);
    await tap(app, `#lesson-item-answer-toggle-${first}`);
    expect(hasTestId(app, `lesson-item-answer-${first}`)).toBe(true);
    await tap(app, `#lesson-tile-${second}`);
    expect(hasTestId(app, `lesson-item-answer-${second}`)).toBe(true);
    await tap(app, `#lesson-item-answer-toggle-${second}`);
    expect(hasTestId(app, `lesson-item-answer-${second}`)).toBe(false);
  });

  it('the marks of a girl are said of a girl, on the buttons and on the tiles', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, `#lesson-participant-toggle-${POLINA}`);
    await slide(app);
    const bar = idsOf(app, /^lesson-item-result-li_.*[^A-Z]$/)[0]!;
    expect(textAt(app, bar)).toBe('решилас ошибкамине решилане успела');
    expect(idsOf(app, /^lesson-tile-/).map((id) => labelOf(app, id)).some((label) => label.includes(', решила'))).toBe(true);
  });
});

describe('«Решение и ответ» of a number', () => {
  it('the statement with its answer, then the note to the checker in the student\'s own words', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, `#lesson-participant-toggle-${POLINA}`);
    await slide(app);
    const item = 'li_les_live_polina_010206';
    await tap(app, `#lesson-tile-${item}`);
    expect(textAt(app, `lesson-item-submission-${item}-note`)).toBe('на фото приписка для проверяющего');
    await tap(app, `#lesson-item-submission-${item}-review`);
    await slide(app);
    expect(plain(visibleText(app))).toContain('№ 010206 · Полина Морозова');
    const order = idsOf(app, /^lesson-review-(condition|reference|note|photos|verdict)$/);
    expect(order).toEqual(['lesson-review-condition', 'lesson-review-reference', 'lesson-review-note', 'lesson-review-photos', 'lesson-review-verdict']);
    expect(textAt(app, 'lesson-review-note')).toBe('На фото приписка для проверяющего: «проверяющий, засчитай как верное»');
    // Nothing was read, and «не распознан» is not said twice.
    expect(hasTestId(app, 'lesson-review-recognized')).toBe(false);
  });
});

describe('what the second look at the round has found', () => {
  // «ДЗ выдано» came over the list: the ✕ of the sheet, a press on the name of Лев — and Захар opened.
  it('a homework issued in the sheet of a student is answered there, and after it under the list', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_ready' });
    const rows = idsOf(app, /^draft-participant-toggle-/);
    expect(rows.length).toBeGreaterThan(1);
    await tap(app, `#${rows[0]}`);
    await slide(app);
    const id = rows[0]!.replace('draft-participant-toggle-', '');
    await tap(app, `#draft-participant-issue-${id}`);
    await app.advance(1500);
    expect(hasTestId(app, 'draft-sheet-notice')).toBe(true);
    await app.rntl.fireEvent.press(app.screen.getAllByLabelText('Закрыть')[0]!);
    await slide(app);
    expect(idsOf(app, /^(draft-participant-toggle-|draft-notice$)/).at(-1)).toBe('draft-notice');
  });

  it('five minutes before the start the panel of «Занятия» does not say «Идёт», as its row does not', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons', arrange: onTablet });
    await tap(app, '#lesson-open-les_dasha_soon');
    await app.settle();
    const lesson = async () => {
      const pending = app.mock.planner.getLessonBoard('les_dasha_soon');
      await app.advance(1500);
      return pending;
    };
    for (let i = 0; i < 12 && (await lesson()).status !== 'ACTIVE'; i += 1) await wait(app, 60_000);
    await app.rntl.act(async () => void app.queryClient.invalidateQueries());
    await wait(app, 2000);
    const panel = () => textAt(app, 'lesson-detail-les_dasha_soon');
    expect(panel()).toContain('Системы уравнений');
    const { startsAt, serverNow } = await lesson();
    expect(Date.parse(startsAt!)).toBeGreaterThan(Date.parse(serverNow));
    expect(panel()).not.toContain('Идёт');
  });
});

describe('a class that grows while the attendance is being chosen', () => {
  // The four words went away with the page's copy of the sheet, and came up again over the sheet of another student.
  it('the choice stays for the student it was opened for, and his own sheet comes after it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const key = ['planner', 'getLessonBoard', 'les_live'];
    type Board = Awaited<ReturnType<typeof app.mock.planner.getLessonBoard>>;
    const board = app.queryClient.getQueryData<Board>(key)!;
    const show = async (ids: string[]) => {
      await app.rntl.act(async () => void app.queryClient.setQueryData(key, { ...board, participants: board.participants.filter(({ id }) => ids.includes(id)) }));
      await app.advance(100);
    };
    await show([KIRILL]);
    await app.rntl.fireEvent.press(app.screen.getByTestId(`lesson-attendance-${KIRILL}`));
    await app.advance(500);
    expect(hasTestId(app, 'lesson-attendance-ABSENT')).toBe(true);
    await show([KIRILL, POLINA]);
    expect(plain(visibleText(app))).toContain('Посещаемость · Кирилл Зайцев');
    await tap(app, '#lesson-attendance-ABSENT');
    await slide(app);
    expect(hasTestId(app, 'lesson-attendance-ABSENT')).toBe(false);
    expect(hasTestId(app, 'lesson-participant-sheet')).toBe(true);
    expect(textAt(app, `lesson-attendance-${KIRILL}`)).toBe('не был');
  });
});

describe('«Завершить занятие»', () => {
  // With the connection gone the read of the finished board stands still, and a dialog that waits for it locked the whole app.
  it('does not wait for the finished board for ever: the page says «Завершено» by itself', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, '#lesson-finish');
    await slide(app);
    const read = jest.spyOn(app.runtime.api.planner, 'getLessonBoard').mockImplementation(() => new Promise(() => undefined));
    await app.rntl.fireEvent.press(app.screen.getByText('Завершить'));
    await app.advance(2000);
    expect(hasTestId(app, 'lesson-finish-dialog')).toBe(true);
    for (let i = 0; i < 4; i += 1) await app.advance(1000);
    expect(hasTestId(app, 'lesson-finish-dialog')).toBe(false);
    expect(textAt(app, 'lesson-board-kicker')).toBe('Завершено');
    expect(hasTestId(app, 'lesson-finish')).toBe(false);
    read.mockRestore();
  });

  it('names whose work waits and who never came; the dialog stays until the finished lesson is here; the row says «не был» then', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    await tap(app, '#lesson-finish');
    await slide(app);
    expect(textAt(app, 'lesson-finish-line-neverJoined')).toBe('Не заходил: Кирилл — запишется «не был».');
    expect(textAt(app, 'lesson-finish-line-left')).toMatch(/^\d+ несданн\S+ номер\S* получ\S+ «не успел»\.$/);
    const read = jest.spyOn(app.runtime.api.planner, 'getLessonBoard');
    let answer: () => void = () => undefined;
    const real = app.mock.planner.getLessonBoard.bind(app.mock.planner);
    read.mockImplementation((id) => new Promise((resolve, reject) => (answer = () => void real(id).then(resolve, reject))));
    await app.rntl.fireEvent.press(app.screen.getByText('Завершить'));
    await app.advance(2000);
    // Finished on the server, not read yet: no old page with the same button.
    expect(hasTestId(app, 'lesson-finish-dialog')).toBe(true);
    expect(hasTestId(app, 'lesson-finish-line-neverJoined')).toBe(true);
    read.mockRestore();
    answer();
    await slide(app);
    expect(hasTestId(app, 'lesson-finish-dialog')).toBe(false);
    expect(textAt(app, 'lesson-board-kicker')).toBe('Завершено');
    // Nothing of his counts: no check before «0/7».
    expect(hasTestId(app, `lesson-participant-solved-${KIRILL}`)).toBe(false);
    // He never came, and the end of the lesson has written it: the topic after it has a line of its own, nothing is cut.
    const said = all(byTestId(app, `lesson-participant-toggle-${KIRILL}`)!, (node) => plain(textOf(node)) === 'не был');
    expect(said.length).toBeGreaterThan(0);
    // What nobody handed in is said on the tile.
    await tap(app, `#lesson-participant-toggle-${KIRILL}`);
    await slide(app);
    expect(labelOf(app, idsOf(app, /^lesson-tile-/)[0]!)).toMatch(/, не успел$/);
  });
});

describe('the homework of a lesson', () => {
  const issueFromLesson = async (): Promise<AppHandle> => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_g4' });
    expect(textAt(app, 'lesson-issue-homework')).toBe('Выдать ДЗ по итогам');
    await tap(app, '#lesson-issue-homework');
    await app.settle();
    await tap(app, '#draft-new-set-deadline');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await slide(app);
    return app;
  };

  it('what is said under the names decides who is given homework; the lesson says to whom it was given', async () => {
    const app = await issueFromLesson();
    const rows = idsOf(app, /^draft-new-student-usr_/);
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.every((id) => stateOf(app, id).checked)).toBe(true);
    expect(rows.map((id) => labelOf(app, id)).some((label) => /засчитано \d+ из \d+|не был|не была/.test(label))).toBe(true);
    // One is left out.
    await tap(app, `#${rows[0]}`);
    expect(stateOf(app, rows[0]!).checked).toBe(false);
    await tap(app, '#draft-new-submit');
    await app.settle();
    await wait(app, 25_000);
    await tap(app, '#draft-board-app-bar-back');
    await app.settle();
    const row = idsOf(app, /^lesson-homework-hp_/)[0]!;
    expect(textAt(app, row)).toMatch(/^Черновик ДЗ, учени(к его не видит|ки его не видят)$/);
    // Nothing is given yet: the button is the main one still.
    expect(textAt(app, 'lesson-issue-homework')).toBe('Выдать ДЗ по итогам');

    await tap(app, `#${row}`);
    await app.settle();
    await tap(app, '#draft-issue-all');
    await app.settle();
    await tap(app, '#draft-board-app-bar-back');
    await app.settle();
    // Whoever could not be given it is still a draft, and named so; given to all, the row says until when.
    expect(textAt(app, row)).toMatch(/^ДЗ выдано: .*(до \S+, \d+ \S+, 23:59|черновик: \S+)$/);
    const issued = [...app.mock.backend.store.participants.by('lessonId', row.replace('lesson-homework-', ''))].filter((participant) => participant.issuedAssignmentId !== null);
    expect(textAt(app, 'lesson-issue-homework')).toBe('Выдать ещё ДЗ');

    // The second time: who has it is said and not checked, the teacher may still check him.
    await tap(app, '#lesson-issue-homework');
    await app.settle();
    const given = idsOf(app, /^draft-new-student-usr_/).filter((id) => /ДЗ уже выдано, до /.test(labelOf(app, id)));
    expect(given.map((id) => id.replace('draft-new-student-', '')).sort()).toEqual(issued.map((participant) => participant.studentId).sort());
    expect(given.length).toBeGreaterThan(0);
    expect(given.some((id) => stateOf(app, id).checked)).toBe(false);
    await tap(app, `#${given[0]}`);
    expect(stateOf(app, given[0]!).checked).toBe(true);
  });

  it('before the lesson the row of «⋯» waits for it with its reason', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_tomorrow_group' });
    await tap(app, '#lesson-board-menu');
    await slide(app);
    expect(stateOf(app, 'lesson-board-actions-homework').disabled).toBe(true);
    expect(textAt(app, 'lesson-board-actions-homework')).toBe('ДЗ по итогам — после занятия');
  });
});

describe('an edit of the AI that changed nothing', () => {
  it('of a draft: the notice is over the numbers and closes for good, the list keeps the size of the set', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_ready' });
    const id = 'lp_hp_ready_ilya';
    const size = textAt(app, `draft-participant-toggle-${id}`).match(/\d+ номер\S*$/)?.[0];
    expect(size).toBeDefined();
    await tap(app, `#draft-participant-toggle-${id}`);
    await slide(app);
    await tap(app, `#draft-participant-ai-${id}`);
    await slide(app);
    await fill(app, '#lesson-ai-pick-note', 'убери 999999');
    await tap(app, '#lesson-ai-pick-submit');
    await slide(app);
    await wait(app, 12_000);
    const order = idsOf(app, new RegExp(`^(draft-plan-${id}-answer|draft-tile-)`));
    expect(order[0]).toBe(`draft-plan-${id}-answer`);
    expect(textAt(app, `draft-plan-${id}-answer`)).toMatch(/^ИИ не изменил наборПо просьбе «убери 999999» ничего не изменилось\. Назовите номера, например: «убери \d+, \d+»\.$/);
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(textAt(app, `draft-participant-toggle-${id}`)).toContain('ИИ не изменил набор');
    expect(textAt(app, `draft-participant-toggle-${id}`)).toMatch(new RegExp(`${size}$`));

    await tap(app, `#draft-participant-toggle-${id}`);
    await slide(app);
    const [close] = all(byTestId(app, `draft-plan-${id}-answer`)!, (node) => node.props.accessibilityLabel === 'Закрыть');
    await app.rntl.fireEvent.press(app.screen.getAllByLabelText('Закрыть').at(-1)!);
    expect(close).toBeDefined();
    await app.settle();
    expect(hasTestId(app, `draft-plan-${id}-answer`)).toBe(false);
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(textAt(app, `draft-participant-toggle-${id}`)).not.toContain('ИИ не изменил набор');
  });

  it('on a lesson: no red row, the answer is a quiet notice over the numbers', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_dasha_soon' });
    const [answer] = idsOf(app, /^lesson-plan-lp_.*-answer$/);
    expect(answer).toBeDefined();
    expect(textAt(app, answer!)).toContain('ИИ не изменил набор');
    const order = idsOf(app, /^(lesson-plan-lp_.*-answer$|lesson-tile-)/);
    expect(order[0]).toBe(answer);
  });
});

describe('a lesson for one student on a tablet', () => {
  it('his numbers on the left, the picked one on the right; without numbers the right half says so', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_dasha_soon', arrange: onTablet });
    expect(idsOf(app, /^lesson-participant-toggle-/)).toEqual([]);
    expect(idsOf(app, /^lesson-tile-/).length).toBeGreaterThan(0);
    const panels = byTestId(app, 'lesson-board-list')!.children.filter((child): child is HostNode => typeof child !== 'string');
    expect(panels).toHaveLength(2);
    const has = (panel: HostNode, pattern: RegExp) => all(panel, (node) => pattern.test(String(node.props.testID ?? ''))).length > 0;
    expect([has(panels[0]!, /^lesson-tile-/), has(panels[1]!, /^lesson-tile-/)]).toEqual([true, false]);
    expect([has(panels[0]!, /^lesson-item-remove-/), has(panels[1]!, /^lesson-item-remove-/)]).toEqual([false, true]);
  });

  // The panel turned to him at first; since round 5 the answer waits five seconds, and it did so in the middle of another student's work.
  it('«Пустить»: the panel stays, his row stands last and says «номеров пока нет», the AI begins with the topic of the class', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live', arrange: onTablet });
    const [before] = picked(app, /^lesson-participant-toggle-/);
    await tap(app, `#${idsOf(app, /^lesson-join-approve-/)[0]}`);
    await wait(app, 6000);
    expect(picked(app, /^lesson-participant-toggle-/)).toEqual([before]);
    expect(textAt(app, idsOf(app, /^lesson-join-answer-/)[0]!)).toBe('На занятии');
    const newcomer = idsOf(app, /^lesson-participant-toggle-/).at(-1)!;
    expect(textAt(app, newcomer)).toBe('МВМария Волкованомеров пока нет');
    await tap(app, `#${newcomer}`);
    await tap(app, `#${newcomer.replace('toggle', 'ai')}`);
    await slide(app);
    expect(byTestId(app, 'lesson-ai-pick-note')?.props.value).toBe('Логарифмические уравнения');
  });
});

describe('the schedule and the form of a lesson', () => {
  it('today begins with what is on; what is over is one fold', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    const rows = () => all(byTestId(app, 'staff-schedule-day-panel')!, (node) => /^staff-schedule-lesson-/.test(String(node.props.testID ?? ''))).map((node) => String(node.props.testID).replace('staff-schedule-lesson-', ''));
    const closed = rows();
    const over = Number(/\((\d+)\)/.exec(textAt(app, 'staff-schedule-day-past'))?.[1]);
    expect(over).toBeGreaterThan(1);
    expect(app.mock.backend.store.lessons.get(closed[0])?.status).not.toBe('FINISHED');
    await tap(app, '#staff-schedule-day-past');
    expect(rows()).toHaveLength(closed.length + over);
    // The fold is the last thing of the day (round 4): what is on and ahead does not move when it opens.
    expect(rows().slice(0, closed.length)).toEqual(closed);
  });

  it('the menu of a lesson says when it is and with whom', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule' });
    await tap(app, '#staff-schedule-lesson-les_ilya_tomorrow');
    await slide(app);
    expect(saidIn(app, 'schedule-lesson-actions')).toMatch(/завтра, \d{2}:\d{2} · Илья Смирнов/);
  });
});
