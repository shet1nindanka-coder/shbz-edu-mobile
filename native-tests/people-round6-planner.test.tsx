// The tablet of two teachers on the sixth walk of the test people (docs/qa/round-06.md): it is turned, split with another app and joined
// again in the middle of a lesson, and nobody else may be under the marks. Driven through the UI on the mock server; it is Monday,
// 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

const ANNA = 'teacher@example.com';
const LIVE = '/teacher/lessons/les_live';
const ARTEM = 'lp_les_live_artem';
const KIRILL = 'lp_les_live_kirill';
const POLINA = 'lp_les_live_polina';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const isSelected = (app: AppHandle, id: string): boolean => ((byTestId(app, id)?.props.accessibilityState ?? {}) as { selected?: boolean }).selected === true;
const isDisabled = (app: AppHandle, id: string): boolean => ((byTestId(app, id)?.props.accessibilityState ?? {}) as { disabled?: boolean }).disabled === true;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));
const tileOf = (app: AppHandle, number: string): string => idsOf(app, /^(lesson|draft)-tile-/).find((id) => textAt(app, id) === number)!;
const picked = (app: AppHandle): string[] => idsOf(app, /^(lesson|draft)-tile-/).filter((id) => isSelected(app, id)).map((id) => textAt(app, id));

const PHONE = { width: 402, height: 874 };
const HALF = { width: 405, height: 1180 };
const UPRIGHT = { width: 820, height: 1180 };
const LYING = { width: 1180, height: 820 };

function setWindow(size: { width: number; height: number }): void {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { ...size, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}
const inWindow = (size: { width: number; height: number }): NonNullable<LaunchOptions['arrange']> => () => setWindow(size);

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

/** The tablet is turned, or another app comes beside this one and leaves again. */
async function become(app: AppHandle, size: { width: number; height: number }): Promise<void> {
  await app.rntl.act(async () => setWindow(size));
  await slide(app);
}

async function openStudent(app: AppHandle, id: string): Promise<void> {
  await tap(app, `#lesson-participant-toggle-${id}`);
  await slide(app);
}

/** Whose sheet stands over the class. */
const inSheet = (app: AppHandle): string | null => {
  const sheet = byTestId(app, 'lesson-participant-sheet');
  if (!sheet) return null;
  const [body] = all(sheet, (node) => /^lesson-participant-lp_/.test(String(node.props.testID ?? '')));
  return body ? String(body.props.testID).replace('lesson-participant-', '') : null;
};
const inPanel = (app: AppHandle): string[] => idsOf(app, /^lesson-participant-lp_/).map((id) => id.replace('lesson-participant-', ''));

afterEach(() => {
  setWindow(PHONE);
  jest.restoreAllMocks();
});

describe('a lesson in a window that becomes wider and narrower (Анна, Игорь)', () => {
  it('the student who was pressed stays, on his number; the ✕ is for good until he is pressed again', async () => {
    const app = await visit({ as: ANNA, url: LIVE, arrange: inWindow(LYING) });
    await openStudent(app, POLINA);
    await tap(app, `#${tileOf(app, '010210')}`);
    await slide(app);
    await become(app, HALF);
    expect(inSheet(app)).toBe(POLINA);
    expect(picked(app)).toEqual(['010210']);
    await become(app, LYING);
    expect(inPanel(app)).toEqual([POLINA]);
    expect(picked(app)).toEqual(['010210']);

    await become(app, HALF);
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(inSheet(app)).toBeNull();
    await become(app, LYING);
    expect(inPanel(app)).toEqual([POLINA]);
    await become(app, HALF);
    expect(inSheet(app)).toBeNull();
  });

  it('whom the tablet has opened by itself does not pop up in a narrow window; who was opened there is in the panel', async () => {
    const app = await visit({ as: ANNA, url: LIVE, arrange: inWindow(UPRIGHT) });
    const [byItself] = inPanel(app);
    expect(byItself).toBeDefined();
    await become(app, HALF);
    expect(inSheet(app)).toBeNull();
    const other = byItself === ARTEM ? KIRILL : ARTEM;
    await openStudent(app, other);
    await tap(app, 'button:Закрыть');
    await slide(app);
    await become(app, UPRIGHT);
    expect(inPanel(app)).toEqual([other]);
  });

  it('«Решение и ответ» stays through a turn, and the same student is under it', async () => {
    const app = await visit({ as: ANNA, url: LIVE, arrange: inWindow(HALF) });
    await openStudent(app, POLINA);
    expect(picked(app)).toEqual(['010206']);
    await tap(app, `#${idsOf(app, /^lesson-item-submission-.*-review$/)[0]!}`);
    await slide(app);
    expect(inSheet(app)).toBeNull();
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(true);
    await become(app, LYING);
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(true);
    await become(app, HALF);
    // One window at a time: iOS refuses the second.
    expect(inSheet(app)).toBeNull();
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(true);
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(false);
    expect(inSheet(app)).toBe(POLINA);
    expect(picked(app)).toEqual(['010206']);
  });

  it('a second press on his row opens the number he was left on; nothing jumps to another without a mark', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, ARTEM);
    const last = idsOf(app, /^lesson-tile-/).at(-1)!;
    await tap(app, `#${last}`);
    await tap(app, 'button:Закрыть');
    await slide(app);
    await openStudent(app, ARTEM);
    expect(picked(app)).toEqual([textAt(app, last)]);
  });

  it('«Перенести»: the picked time stays, and it can still be saved', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_ilya_tomorrow', arrange: inWindow(UPRIGHT) });
    await tap(app, '#lesson-board-menu');
    await slide(app);
    await tap(app, '#lesson-board-actions-move');
    await slide(app);
    expect(isDisabled(app, 'lesson-move-submit')).toBe(true);
    // Today at the same hour.
    await tap(app, '#lesson-move-value');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await app.settle();
    const value = textAt(app, 'lesson-move-value');
    expect(isDisabled(app, 'lesson-move-submit')).toBe(false);
    for (const size of [HALF, LYING]) {
      await become(app, size);
      expect(textAt(app, 'lesson-move-value')).toBe(value);
      expect(isDisabled(app, 'lesson-move-submit')).toBe(false);
    }
  });

  it('a draft of several students: the same', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_conflict', arrange: inWindow(UPRIGHT) });
    const artem = 'lp_hp_conflict_artem';
    await tap(app, `#draft-participant-toggle-${artem}`);
    await slide(app);
    const last = idsOf(app, /^draft-tile-/).at(-1)!;
    await tap(app, `#${last}`);
    await become(app, HALF);
    expect(hasTestId(app, 'draft-participant-sheet')).toBe(true);
    expect(hasTestId(app, `draft-participant-${artem}`)).toBe(true);
    expect(picked(app)).toEqual([textAt(app, last)]);
    await tap(app, 'button:Закрыть');
    await slide(app);
    await become(app, UPRIGHT);
    expect(hasTestId(app, `draft-participant-${artem}`)).toBe(true);
    await become(app, HALF);
    expect(hasTestId(app, 'draft-participant-sheet')).toBe(false);
  });
});

describe('what the row says while the lesson runs', () => {
  it('«1 новое решение»: a red number is handed in again, and the AI has made it red once more', async () => {
    const app = await visit({ as: ANNA, url: LIVE, arrange: nothingWaits });
    const signal = `lesson-participant-signal-${POLINA}`;
    const RED = 'li_les_live_polina_010205';
    const said = () => (hasTestId(app, signal) ? textAt(app, signal) : '');
    // The first red of the AI is not raised.
    expect(said()).not.toContain('новое решение');
    await openStudent(app, POLINA);
    await tap(app, `#lesson-tile-${RED}`);
    await tap(app, 'button:Закрыть');
    await slide(app);
    handInAgain(app, RED);
    await wait(app, 20_000);
    expect(said()).toBe('1 новое решение');
    expect(labelOf(app, `lesson-participant-toggle-${POLINA}`)).toContain('1 новое решение');

    // The press opens that number, outlined; marked again, it is an old one at once.
    await openStudent(app, POLINA);
    expect(picked(app)).toEqual(['010205']);
    expect(labelOf(app, `lesson-tile-${RED}`)).toContain('новое решение');
    await tap(app, `#lesson-item-result-${RED}-SOLVED`);
    await app.settle();
    await tap(app, `#lesson-item-result-${RED}-NOT_SOLVED`);
    await app.settle();
    expect(labelOf(app, `lesson-tile-${RED}`)).not.toContain('новое решение');
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(said()).not.toContain('новое решение');
  });

  it('who was let in and has not come has no numbers either: both are said, each once', async () => {
    const app = await visit({
      as: ANNA,
      url: LIVE,
      arrange: ({ mock }) => {
        for (const item of mock.backend.store.lessonItems.by('participantId', KIRILL)) mock.backend.store.lessonItems.delete(item.id);
      },
    });
    expect(textAt(app, `lesson-participant-no-numbers-${KIRILL}`)).toBe('номеров пока нет');
    expect(textAt(app, `lesson-participant-signal-${KIRILL}`)).toMatch(/^не в классе \d+ мин$/);
    const label = labelOf(app, `lesson-participant-toggle-${KIRILL}`);
    expect(label.split('номеров пока нет')).toHaveLength(2);
    expect(label.split('не в классе')).toHaveLength(2);
  });
});

describe('the panel beside a list shows the thing itself', () => {
  it('«Занятия»: the class in the rows of its page; a row leads to that student, a press on the chosen lesson opens it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons', arrange: inWindow(LYING) });
    await wait(app, 2_000);
    expect(hasTestId(app, 'lesson-detail-les_live')).toBe(true);
    const row = byTestId(app, 'lesson-preview-class')!;
    expect(plain(textOf(row))).toContain('Полина Морозова');
    expect(plain(textOf(row))).toContain('3 сдачи ждут отметки');

    // Of one student — his numbers.
    await tap(app, '#lesson-open-les_ilya_tomorrow');
    await wait(app, 2_000);
    expect(app.path()).toBe('/teacher/lessons');
    // The AI is at work on them; they come into the panel by themselves, with the row of the list.
    expect(hasTestId(app, 'lesson-preview-selecting')).toBe(true);
    await wait(app, 20_000);
    expect(labelOf(app, 'lesson-preview-numbers')).toContain('Илья Смирнов');
    // «⋯» says which lesson it is: under the dimmed page nothing else does.
    await tap(app, '#lesson-detail-menu');
    await slide(app);
    expect(plain(visibleText(app))).toContain('Илья Смирнов');
    await tap(app, 'button:Закрыть');
    await slide(app);
    await tap(app, '#lesson-open-les_ilya_tomorrow');
    await slide(app);
    expect(app.path()).toBe('/teacher/lessons/les_ilya_tomorrow');

    await app.open('/teacher/lessons');
    await tap(app, '#lesson-open-les_live');
    await wait(app, 2_000);
    await tap(app, `#lesson-participant-toggle-${ARTEM}`);
    await slide(app);
    expect(app.path()).toContain('/teacher/lessons/les_live');
    expect(inPanel(app)).toContain(ARTEM);
  });

  it('«Черновики ДЗ»: for whom and which numbers', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans', arrange: inWindow(LYING) });
    await tap(app, '#draft-card-hp_ready');
    await wait(app, 2_000);
    expect(idsOf(app, /^draft-participant-toggle-/).length).toBeGreaterThan(1);
    await tap(app, '#draft-card-hp_solo');
    await wait(app, 2_000);
    expect(labelOf(app, 'draft-preview-numbers')).toContain('Илья Смирнов');
    await tap(app, '#draft-preview-numbers');
    await slide(app);
    expect(app.path()).toBe('/teacher/homework-plans/hp_solo');
  });
});

describe('the ways in', () => {
  it('a link with the number opens «Решение и ответ» on it; his sheet is under it', async () => {
    const app = await visit({ as: ANNA, url: `${LIVE}?studentId=usr_polina&homeworkNumberId=num_010207`, expectPath: LIVE });
    await slide(app);
    // Followed once: neither «back» nor a new read opens it again.
    expect(app.path()).not.toMatch(/usr_polina|num_/);
    expect(plain(textOf(byTestId(app, 'lesson-review-sheet')!))).toContain('№ 010207 · Полина Морозова');
    await tap(app, 'button:Закрыть');
    await slide(app);
    expect(inSheet(app)).toBe(POLINA);
    expect(picked(app)).toEqual(['010207']);
  });

  it('the microphone of the call is in the sheets that cover its window', async () => {
    const app = await visit({ as: ANNA, url: LIVE, device: (state) => void (state.picker.cameraPermission = true) });
    await openStudent(app, POLINA);
    expect(hasTestId(app, 'lesson-call-mic')).toBe(false);
    await tap(app, 'button:Закрыть');
    await slide(app);
    await touch(app, 'lesson-call', 2_000);
    await touch(app, 'call-join', 5_000);
    await touch(app, 'call-minimize');
    await touch(app, `lesson-participant-toggle-${POLINA}`);
    expect(labelOf(app, 'lesson-call-mic')).toBe('Выключить микрофон');
    await touch(app, 'lesson-call-mic');
    expect(labelOf(app, 'lesson-call-mic')).toBe('Включить микрофон');
    // It is the microphone of the call itself: its window under the sheet says the same.
    expect(labelOf(app, 'call-mic')).toBe('Включить микрофон');
    // «Решение и ответ» covers the window too.
    await touch(app, idsOf(app, /^lesson-item-submission-.*-review$/)[0]!);
    expect(hasTestId(app, 'lesson-review-sheet')).toBe(true);
    expect(labelOf(app, 'lesson-call-mic')).toBe('Включить микрофон');
  });
});

/** A press without the look at the whole tree after it: the numbers of this layout give the window of the call no height. */
async function touch(app: AppHandle, testID: string, ms = 1_000): Promise<void> {
  const node = byTestId(app, testID);
  if (!node) throw new Error(`no «${testID}» on ${app.path()}`);
  await app.rntl.fireEvent.press(node as never);
  for (let left = ms; left > 0; left -= 500) await app.advance(Math.min(left, 500));
}

async function wait(app: AppHandle, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 500) await app.advance(Math.min(left, 500));
  await app.settle();
}

/** Whatever Полина has handed in is marked. */
const nothingWaits: NonNullable<LaunchOptions['arrange']> = ({ mock }) => {
  const { store } = mock.backend;
  for (const item of store.lessonItems.by('participantId', POLINA)) {
    if (item.result === null && store.submissions.by('itemId', item.id).length > 0) store.lessonItems.update(item.id, { result: 'SOLVED' });
  }
};

/** From her own phone; the AI has read it and found a mistake again. */
function handInAgain(app: AppHandle, itemId: string): void {
  const { store } = app.mock.backend;
  const last = store.submissions.by('itemId', itemId).at(-1)!;
  store.submissions.insert({ ...last, id: `${last.id}_again`, submittedAt: new Date(Date.now()).toISOString(), checkedAt: new Date(Date.now()).toISOString() });
}
