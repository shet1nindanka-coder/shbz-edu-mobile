// The sheets of the whiteboard as they are drawn round it (docs/spec/101-sync-contract.md §4.2, §6): the list with names and who is there, the calls of a leader,
// the notes over the tools, «+» one to one. The sums of the widths are in `tests/board-layout.test.ts`, who follows whom — in `board-follow`.
import { afterEach, describe, expect, it } from '@jest/globals';

import type { BoardStreamEvent } from '@/api/types';

import { byTestId, hasTestId, root, tap, visit, wait, type VisitOptions } from './support/drive';
import { launch, type AppHandle } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const POLINA = 'polina@example.com';
const ANNA = 'teacher@example.com';
const DASHA = 'dasha@example.com';
const LIVE = 'les_live';
const SOLO = 'les_dasha_soon';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const labelOf = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel));
const textAt = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const stateOf = (app: AppHandle, testID: string) => byTestId(app, testID)?.props.accessibilityState;
/** What stands over the tools, as it is read. */
const notes = (app: AppHandle) => ['board-note-watch', 'board-note-mine', 'board-to-teacher'].filter((id) => hasTestId(app, id)).map((id) => textAt(app, id));
const rows = (app: AppHandle) => all(root(app), (node) => /^board-sheet-\d+$/.test(String(node.props.testID)));
const inScroller = (node: HostNode | null): boolean => (node === null ? false : /ScrollView/.test(node.type) || inScroller(node.parent));

const resize = (width: number, height: number) => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  Dimensions.set({ window: { width, height, scale: 2, fontScale: 1 }, screen: { width, height, scale: 2, fontScale: 1 } });
};
const PHONE = [402, 874] as const;
const leaving: (() => void)[] = [];
afterEach(() => {
  leaving.splice(0).forEach((leave) => leave());
  resize(...PHONE);
});

async function openBoard(as: VisitOptions['as'], lessonId: string, [width, height]: readonly [number, number] = PHONE) {
  const app = await visit({
    as,
    url: `/board/${lessonId}`,
    arrange: ({ mock }) => {
      mock.backend.store.patchControls({ boardScript: false });
      resize(width, height);
    },
  });
  await wait(app, 1_500, 'the board is open and its state is known');
  const { board, store } = app.mock.backend;
  /** Somebody else comes to the board of the running lesson from a device of his own, and goes to a sheet. */
  const join = async (userId: string, page: number, heard: (event: BoardStreamEvent) => void = () => undefined) => {
    const user = store.users.get(userId)!;
    const clientId = `c${userId}`;
    await app.rntl.act(async () => {
      leaving.push(board.subscribe(user, lessonId, clientId, heard));
      await Promise.resolve();
      board.sendPresence(user, lessonId, { clientId, page, pointer: { x: 400, y: 900 }, view: null } as never);
    });
    await wait(app, 1_000, 'he is there');
  };
  return { app, join };
}

// 102 · 6.3: three pupils of round 6 had one white screen in a dark app.
describe('the sheet in the evening', () => {
  const shadeIn = (app: AppHandle, place: string) => byTestId(app, place) && all(byTestId(app, place)!, (node) => node.props.testID === 'board-sheet-shade')[0];
  /** What is drawn in the same layer, in its order: the shade has to lie over the ink and under the laser. */
  const layers = (shade: HostNode) => shade.parent!.children.filter((node): node is HostNode => typeof node !== 'string');

  for (const as of [POLINA, ANNA] as const) {
    it(`of ${as} has one flat shade over everything that is on it, and the laser alone over that`, async () => {
      const app = await visit({ as, url: `/board/${LIVE}`, theme: 'dark' });
      const shade = shadeIn(app, 'board-sheet')!;
      expect(flattenStyle(shade.props.style)).toMatchObject({ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.12)' });
      // A finger goes through it.
      expect(shade.props.pointerEvents).toBe('none');
      const inside = layers(shade);
      expect(inside.length - 1 - inside.indexOf(shade)).toBe(1);
      expect(inside.indexOf(shade)).toBeGreaterThanOrEqual(3);
      // The edge of the sheet cuts it.
      expect(flattenStyle(shade.parent!.parent!.props.style).overflow).toBe('hidden');
    });
  }

  it('is there before the board has come, or the white sheet would flash', async () => {
    const app = await launch({ as: POLINA, url: `/board/${LIVE}`, theme: 'dark', noSettle: true });
    for (let step = 0; step < 100 && !hasTestId(app, 'board-loading'); step += 1) await app.advance(20);
    expect(shadeIn(app, 'board-loading')).toBeTruthy();
    await app.settle();
    expect([hasTestId(app, 'board-loading'), Boolean(shadeIn(app, 'board-sheet'))]).toEqual([false, true]);
  });

  it('in the light theme is white as it was', async () => {
    const { app } = await openBoard(POLINA, LIVE);
    expect(hasTestId(app, 'board-sheet')).toBe(true);
    expect(hasTestId(app, 'board-sheet-shade')).toBe(false);
  });
});

describe('the list of sheets', () => {
  it('of a leader: whose each of them is and who is there now, the open one filled; a row turns to it', async () => {
    const { app, join } = await openBoard(ANNA, LIVE);
    await join('usr_artem', 1);
    await join('usr_polina', 1);
    expect(hasTestId(app, 'board-next-page')).toBe(false);
    expect(labelOf(app, 'board-sheets')).toBe('Лист 1 из 6: Общий лист');
    await tap(app, '#board-sheets');
    expect(rows(app).map((row) => plain(String(row.props.accessibilityLabel)))).toEqual([
      'Лист 1 из 6: Общий лист',
      'Лист 2 из 6: Артём К. Сейчас здесь: Артём К., Полина М.',
      'Лист 3 из 6: Кирилл З.',
      'Лист 4 из 6: Полина М.',
      'Лист 5 из 6: Полина М. · 2',
      'Лист 6 из 6: Общий лист · 2',
    ]);
    expect(rows(app).map((row) => (row.props.accessibilityState as { selected: boolean }).selected)).toEqual([true, false, false, false, false, false]);
    expect(textAt(app, 'board-sheet-2')).toBe('2Артём К.АКПМ');
    await tap(app, '#board-sheet-5');
    expect([labelOf(app, 'board-sheets'), hasTestId(app, 'board-sheet-list')]).toEqual(['Лист 5 из 6: Полина М. · 2', false]);
    // Nothing leads a leader, and no sheet is foreign to him.
    expect(notes(app)).toEqual([]);
  });

  it('calls everybody to him, and everybody to his own sheet; a student has no such rows', async () => {
    const { app, join } = await openBoard(ANNA, LIVE);
    const calls: string[] = [];
    await join('usr_artem', 1, (event) => void (event.type === 'call' && calls.push(`${event.to} ${event.page}`)));
    for (const id of ['board-call-me', 'board-call-own']) {
      await tap(app, '#board-sheets');
      await tap(app, `#${id}`);
      await wait(app, 800, 'the call has gone');
    }
    expect(calls).toEqual(['teacher 0', 'own 0']);

    const pupil = (await openBoard(POLINA, LIVE)).app;
    await tap(pupil, '#board-sheets');
    expect([hasTestId(pupil, 'board-add-page'), hasTestId(pupil, 'board-call-me'), hasTestId(pupil, 'board-call-own')]).toEqual([true, false, false]);
  });

  it('at a lesson of thirty scrolls, and what can be done with it does not', async () => {
    const app = await visit({ as: POLINA, url: '/dev-ui?open=board-sheets' });
    expect(rows(app)).toHaveLength(30);
    expect(rows(app).every(inScroller)).toBe(true);
    for (const id of ['board-add-page', 'board-call-me', 'board-call-own']) expect([id, inScroller(byTestId(app, id))]).toEqual([id, false]);
    // Three rounds and the rest as a number.
    expect(textAt(app, 'board-sheet-1')).toMatch(/\+2$/);
  });

  it('on a tablet stands beside the arrows; from 900 points a student has «Мой лист» and a button for a new one', async () => {
    const upright = await openBoard(POLINA, LIVE, [820, 1180]);
    expect(['board-prev-page', 'board-sheets', 'board-next-page', 'board-mine', 'board-add-page'].map((id) => hasTestId(upright.app, id))).toEqual([true, true, true, false, false]);
    const { app } = await openBoard(POLINA, LIVE, [1180, 820]);
    expect(['board-prev-page', 'board-sheets', 'board-next-page', 'board-mine', 'board-add-page'].map((id) => hasTestId(app, id))).toEqual([true, true, true, true, true]);
    expect(stateOf(app, 'board-mine')).toMatchObject({ selected: false, disabled: false });
    await tap(app, '#board-mine');
    expect([labelOf(app, 'board-sheets'), stateOf(app, 'board-mine')]).toEqual(['Лист 4 из 6: Полина М.', { selected: true, disabled: false }]);
  });
});

describe('the notes over the tools of a student', () => {
  it('of a phone: the way to his own sheet, where the teacher is, that a sheet is only looked at', async () => {
    const { app, join } = await openBoard(POLINA, LIVE);
    // He follows: only his own sheet is a press away.
    expect(notes(app)).toEqual(['Мой лист']);
    await join('usr_anna', 0);
    expect(notes(app)).toEqual(['Мой лист']);
    await tap(app, '#board-note-mine');
    expect([labelOf(app, 'board-sheets'), ...notes(app)]).toEqual(['Лист 4 из 6: Полина М.', 'Учитель на листе «Общий лист»']);
    expect(labelOf(app, 'board-to-teacher')).toBe('Учитель на листе «Общий лист». Перейти к учителю');
    await tap(app, '#board-sheets');
    await tap(app, '#board-sheet-2');
    expect(notes(app)).toEqual(['Здесь можно только смотреть', 'Мой лист', 'Учитель на листе «Общий лист»']);
    // Chosen by himself, the teacher's sheet is not followed yet.
    await tap(app, '#board-sheets');
    await tap(app, '#board-sheet-1');
    expect(notes(app)).toEqual(['Мой лист', 'К учителю']);
    await tap(app, '#board-to-teacher');
    expect(notes(app)).toEqual(['Мой лист']);
  });

  it('without the internet nobody is followed; the way to his own sheet stays', async () => {
    const { app, join } = await openBoard(POLINA, LIVE);
    await join('usr_anna', 0);
    await tap(app, '#board-sheets');
    await tap(app, '#board-sheet-2');
    const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
    await app.rntl.act(async () => setSimulatedOffline(true));
    await app.settle();
    expect(notes(app)).toEqual(['Здесь можно только смотреть', 'Мой лист']);
    await app.rntl.act(async () => setSimulatedOffline(false));
  });

  it('of a wide tablet: the button at the top says where the teacher is, over the tools stands only what the sheet is', async () => {
    const { app, join } = await openBoard(POLINA, LIVE, [1180, 820]);
    await join('usr_anna', 0);
    await tap(app, '#board-mine');
    expect([notes(app), textAt(app, 'board-follow')]).toEqual([[], 'Учитель на листе «Общий лист»']);
    await tap(app, '#board-follow');
    expect([labelOf(app, 'board-sheets'), labelOf(app, 'board-follow'), stateOf(app, 'board-follow')]).toEqual(['Лист 1 из 6: Общий лист', 'Следить за учителем, Анна П.', { selected: true, disabled: false }]);
    await tap(app, '#board-sheets');
    await tap(app, '#board-sheet-2');
    expect(notes(app)).toEqual(['Здесь можно только смотреть', 'Мой лист']);
  });
});

describe('the title island of a tablet', () => {
  it('«Отменить» and «Вернуть» stand right after «К занятию»: nothing the other island says moves them', async () => {
    const { app } = await openBoard(POLINA, LIVE, [1180, 820]);
    const said = all(byTestId(app, 'board-island-title')!, (node) => node.props.accessibilityLabel !== undefined || node.props.numberOfLines !== undefined).map((node) => String(node.props.accessibilityLabel ?? textOf(node)));
    expect(said.slice(0, 3)).toEqual(['К занятию', 'Отменить', 'Вернуть']);
    expect(said[3]).toContain('Логарифмические уравнения');
  });
});

describe('one to one', () => {
  it('there are numbers and arrows and no names; «+» stands in the place of «›» on the last sheet, and two presses are one sheet', async () => {
    const { app } = await openBoard(DASHA, SOLO);
    expect([textAt(app, 'board-page'), hasTestId(app, 'board-sheets'), hasTestId(app, 'board-next-page'), notes(app)]).toEqual(['1 / 1', false, false, []]);
    await wait(app, 1_000, 'the second touch of a tap is over');
    const press = () => app.rntl.fireEvent.press(byTestId(app, 'board-add-page') as never);
    await press();
    await app.advance(20);
    expect(stateOf(app, 'board-add-page')).toMatchObject({ busy: true, disabled: true });
    await press();
    await wait(app, 1_500, 'the server has given its number');
    expect([textAt(app, 'board-page'), app.mock.backend.store.boards.get(SOLO)!.pageCount]).toEqual(['2 / 2', 2]);
    await tap(app, '#board-prev-page');
    expect([textAt(app, 'board-page'), hasTestId(app, 'board-next-page'), hasTestId(app, 'board-add-page')]).toEqual(['1 / 2', true, false]);
  });
});
