// The whiteboard with a finger on it while the class is led (docs/spec/101-sync-contract.md §5, §9): the rules are those of `tests/board-follow.test.ts`, here
// they go through the screen — the sheet turned, called away and locked in the middle of a stroke, another student's sheet, the own one after a restart.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import type { WhiteboardCall } from '@/api/types';
import type { WhiteboardView } from '@/domain/whiteboard';
import type { BoardEngine } from '@/screens/board/board-engine';
import type { BoardPointer } from '@/screens/board/board-pointer';

import { byTestId, hasTestId, tap, visibleText, visit, wait, type VisitOptions } from './support/drive';
import { passwordFor, type AppHandle, type PersonaLogin } from './support/launch';
import { textOf, type HostNode } from './support/tree';

// A finger on the sheet: the gesture library gives no touches under jest, the board's own pointer takes them.
jest.mock('../src/screens/board/board-pointer', () => {
  const actual = jest.requireActual('../src/screens/board/board-pointer') as { BoardPointer: new (...args: never[]) => object };
  class Recorded extends actual.BoardPointer {
    constructor(...args: never[]) {
      super(...args);
      (globalThis as { boardPointer?: unknown }).boardPointer = this;
    }
  }
  return { ...actual, BoardPointer: Recorded };
});

// The gallery stands open until the test closes it; what comes out of it can be read.
jest.mock('../src/services/photos', () => ({
  ...(jest.requireActual('../src/services/photos') as object),
  pickFromLibrary: () =>
    new Promise((resolve) => {
      (globalThis as { choosePhoto?: () => void }).choosePhoto = () =>
        resolve({ status: 'picked', files: [{ uri: 'file:///data/user/0/cache/solution.jpg', name: 'solution.jpg', mimeType: 'image/jpeg', size: 240_000 }] });
    }),
}));
jest.mock('../src/screens/board/board-image', () => ({ ...(jest.requireActual('../src/screens/board/board-image') as object), imageSize: async () => ({ width: 1200, height: 1600 }) }));

const POLINA = 'polina@example.com';
const LIVE = 'les_live';
const DEVICE = 'cTEACHER';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const sheetOf = (app: AppHandle) => String(byTestId(app, 'board-sheets')?.props.accessibilityLabel).match(/^Лист (\d+) из/)?.[1];
/** By the list of the sheets: a phone has no arrows at a lesson of several students. */
async function turnTo(app: AppHandle, sheet: number) {
  await tap(app, '#board-sheets');
  await tap(app, `#board-sheet-${sheet}`);
}
const toastOf = (app: AppHandle) => (hasTestId(app, 'board-toast') ? plain(textOf(byTestId(app, 'board-toast') as HostNode)) : null);

/** The board of the running lesson with the demo teacher off, and Анна on it from another device: what she does goes through the rules of the server. */
async function openBoard(options: Partial<VisitOptions> = {}) {
  const app = await visit({ as: POLINA, url: '/student/lesson', ...options });
  const { board, store } = app.mock.backend;
  store.patchControls({ boardScript: false });
  const anna = store.users.get('usr_anna')!;
  const leave = board.subscribe(anna, LIVE, DEVICE, () => undefined);
  leaving.push(leave);
  await app.open(`/board/${LIVE}`);
  await wait(app, 1_500, 'the board is open and its state is known');
  const act = async (work: () => unknown) => {
    await app.rntl.act(async () => void work());
    await app.advance(50);
  };
  return {
    app,
    row: () => store.boards.get(LIVE)!,
    turn: (teacherPage: number) => act(() => board.applyOps(anna, LIVE, { clientId: DEVICE, ops: [{ type: 'state', teacherPage }] })),
    lock: () => act(() => board.applyOps(anna, LIVE, { clientId: DEVICE, ops: [{ type: 'state', studentsLocked: true }] })),
    unlock: () => act(() => board.applyOps(anna, LIVE, { clientId: DEVICE, ops: [{ type: 'state', studentsLocked: false }] })),
    call: (to: WhiteboardCall, page = 0) => act(() => board.callStudents(anna, LIVE, { clientId: DEVICE, to, page })),
  };
}
const leaving: (() => void)[] = [];
afterEach(() => {
  leaving.splice(0).forEach((leave) => leave());
  jest.restoreAllMocks();
});

const pointer = () => (globalThis as unknown as { boardPointer: BoardPointer }).boardPointer;
const begin = (app: AppHandle) =>
  app.rntl.act(async () => {
    pointer().down(1, 60, 440, 'touch');
    pointer().move(1, 120, 460, 'touch');
  });
const finish = (app: AppHandle) =>
  app.rntl.act(async () => {
    pointer().move(1, 180, 440, 'touch');
    pointer().end(1, false);
  });
const own = (app: AppHandle) => app.mock.backend.store.boardItems.filter((item) => item.lessonId === LIVE && item.authorId === 'usr_polina' && item.deletedAt === null);

describe('a stroke in the middle of which', () => {
  it('the teacher turns the sheets: it is finished where it was begun, and he stays there; who does nothing goes along', async () => {
    const { app, turn } = await openBoard();
    expect(sheetOf(app)).toBe('1');
    const before = own(app).length;
    await begin(app);
    await turn(5);
    expect(sheetOf(app)).toBe('1');
    await finish(app);
    await wait(app, 1_000, 'the line is saved');
    expect(sheetOf(app)).toBe('1');
    expect(own(app).slice(before).map((item) => item.page)).toEqual([0]);
    expect(hasTestId(app, 'board-to-teacher')).toBe(true);
    await tap(app, '#board-to-teacher');
    expect(sheetOf(app)).toBe('6');
    await turn(1);
    expect(sheetOf(app)).toBe('2');
  });

  it('he is called to his own sheet: after the line, and he is told', async () => {
    const { app, call } = await openBoard();
    await begin(app);
    await call('own');
    expect(sheetOf(app)).toBe('1');
    await finish(app);
    expect(sheetOf(app)).toBe('4');
    expect(toastOf(app)).toBe('Учитель отправил всех по своим листам.');
    await call('teacher', 5);
    expect([sheetOf(app), toastOf(app)]).toEqual(['6', 'Учитель зовёт всех на свой лист.']);
  });

  it('the drawing is switched off: the line goes, and the board says why', async () => {
    const { app, lock } = await openBoard();
    await begin(app);
    await lock();
    const before = own(app).length;
    await finish(app);
    await wait(app, 1_500, 'the server has answered');
    expect(own(app)).toHaveLength(before);
    expect(toastOf(app)).toBe('Правка не сохранилась: Учитель выключил рисование для учеников.');
    // The pen is the hand now.
    await begin(app);
    await finish(app);
    await wait(app, 1_000, 'nothing is sent');
    expect(own(app)).toHaveLength(before);
  });
});

/** The view of the sheet and the points of a line on it, in the units of the sheet. */
const viewOf = () => (pointer() as unknown as { view: WhiteboardView }).view;
const lastLine = (app: AppHandle) => own(app).filter((item) => item.kind === 'STROKE').at(-1) as unknown as { page: number; data: { points: number[] } };

describe('what comes while he writes waits for the end of the line', () => {
  it('the answer to «Новый лист»: the line stays one line, on its own sheet', async () => {
    const { app } = await openBoard();
    await turnTo(app, 4);
    await wait(app, 1_000, 'the second touch of a tap is over');
    app.mock.controls.set('latency', { minMs: 1_500, maxMs: 1_500 });
    await tap(app, '#board-sheets');
    await app.rntl.fireEvent.press(app.screen.getByTestId('board-add-page'));
    await app.advance(300);
    await begin(app);
    await wait(app, 2_500, 'the server has given the number');
    expect(sheetOf(app)).toBe('4');
    await finish(app);
    expect(sheetOf(app)).toBe('7');
    await wait(app, 2_500, 'the line is saved');
    const line = lastLine(app);
    expect(line.page).toBe(3);
    // Two steps of 60 points each, and no jump across the sheet.
    const scale = 402 / 840;
    const steps = line.data.points.slice(2).map((value, index) => Math.abs(value - line.data.points[index]!) * scale);
    expect(Math.max(...steps)).toBeLessThan(80);
  });
});

describe('a pen in the hand', () => {
  it('a tap on a condition opens it large and draws nothing', async () => {
    const { app } = await openBoard();
    await turnTo(app, 4);
    const { x, y } = app.mock.backend.store.boardItems.find((item) => item.lessonId === LIVE && item.page === 3 && item.kind === 'TEXT')!.data as { x: number; y: number };
    const view = viewOf();
    const before = own(app).length;
    await app.rntl.act(async () => {
      pointer().down(1, view.x + (x + 10) * view.scale, view.y + (y + 10) * view.scale, 'touch');
      pointer().end(1, false);
    });
    await wait(app, 1_000, 'nothing is sent');
    expect(hasTestId(app, 'board-card-sheet')).toBe(true);
    expect(own(app)).toHaveLength(before);
  });

  it('a finger rests on the condition, and the drawing is switched off: led on, it moves the sheet', async () => {
    const { app, lock } = await openBoard();
    await turnTo(app, 4);
    const { x, y } = app.mock.backend.store.boardItems.find((item) => item.lessonId === LIVE && item.page === 3 && item.kind === 'TEXT')!.data as { x: number; y: number };
    const at = () => ({ x: viewOf().x + (x + 10) * viewOf().scale, y: viewOf().y + (y + 10) * viewOf().scale });
    const before = own(app).length;
    const from = at();
    await app.rntl.act(async () => pointer().down(1, from.x, from.y, 'touch'));
    await lock();
    await app.rntl.act(async () => {
      for (let step = 1; step <= 5; step++) pointer().move(1, from.x, from.y - 10 * step, 'touch');
      pointer().end(1, false);
    });
    await wait(app, 1_000, 'nothing is sent');
    expect(own(app)).toHaveLength(before);
    expect(hasTestId(app, 'board-card-sheet')).toBe(false);
  });
});

/** The first line of the sheet in the window, and where the islands end. */
const topOf = () => viewOf().y;
const islandsEnd = () => (pointer() as unknown as { viewStore: { size: { insets: { top: number } } } }).viewStore.size.insets.top;
/** What stands at the top in the middle is laid out: under jest every such view is 56 high, and the gap under it is 8. */
const BAR = 64;
/** … and so is the sheet, each time the app settles: here it fills the window again, one of a small phone, where the first line lies right under the islands. */
const fillWindow = (app: AppHandle) =>
  app.rntl.act(async () => {
    const { onLayout } = byTestId(app, 'board-sheet')!.props as { onLayout: (event: unknown) => void };
    onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 667 } } });
  });

describe('what stands at the top in the middle', () => {
  it('a bar beside a banner has gone: the sheet is back under the islands at once, and does not move when the banner goes', async () => {
    const { app } = await openBoard();
    await turnTo(app, 4);
    const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
    await app.rntl.act(async () => setSimulatedOffline(true));
    await begin(app);
    await finish(app);
    await app.settle();
    expect(plain(visibleText(app))).toContain('Отправим, когда появится связь');
    await tap(app, '#board-tool-select');
    await fillWindow(app);
    const before = topOf();
    const { engine } = pointer() as unknown as { engine: { items: Map<string, { page: number; kind: string; authorId: string; data: { points: number[] } }> } };
    const { points } = [...engine.items.values()].findLast((item) => item.kind === 'STROKE' && item.page === 3 && item.authorId === 'usr_polina')!.data;
    const view = viewOf();
    const at = { x: view.x + points[0]! * view.scale, y: view.y + points[1]! * view.scale };
    // Up to the first lines, where the bar stands.
    await app.rntl.act(async () => {
      pointer().down(1, at.x, at.y, 'touch');
      pointer().move(1, at.x, before + 20, 'touch');
      pointer().end(1, false);
    });
    await app.advance(100);
    expect(topOf()).toBeGreaterThan(before);
    await app.rntl.act(async () => {
      pointer().down(1, 200, 540, 'touch');
      pointer().end(1, false);
    });
    expect(plain(visibleText(app))).toContain('Отправим, когда появится связь');
    expect(topOf()).toBeCloseTo(before, 3);
    await app.rntl.act(async () => setSimulatedOffline(false));
    await app.advance(16_000);
    expect(plain(visibleText(app))).not.toContain('Отправим, когда появится связь');
    expect(topOf()).toBeCloseTo(before, 3);
  });

  it('the drawing is off: every sheet that is opened from the list has its first line under the banner', async () => {
    const { app, lock } = await openBoard();
    await turnTo(app, 4);
    await lock();
    await app.settle();
    await fillWindow(app);
    expect(topOf()).toBeCloseTo(islandsEnd() + BAR, 3);
    for (const sheet of [1, 2]) {
      await tap(app, '#board-sheets');
      await fillWindow(app);
      await app.rntl.fireEvent.press(app.screen.getByTestId(`board-sheet-${sheet}`));
      await app.advance(600);
      expect(sheetOf(app)).toBe(String(sheet));
      expect(topOf()).toBeCloseTo(islandsEnd() + BAR, 3);
    }
  });

  // 101-sync-contract §18.3, 7: the sheet went down by the height of the banner, and at the next point of the finger leapt back.
  const scroll = (app: AppHandle, ...points: number[]) =>
    app.rntl.act(async () => {
      for (const y of points) pointer().move(1, 200, y, 'touch');
    });
  it('the teacher turns while a finger scrolls: the sheet that comes stands under the banner at once, and goes on with the finger', async () => {
    const { app, lock, turn } = await openBoard();
    await lock();
    await app.settle();
    await fillWindow(app);
    await app.rntl.act(async () => pointer().down(1, 200, 400, 'touch'));
    await scroll(app, 390);
    await turn(1);
    expect([sheetOf(app), topOf()]).toEqual(['2', islandsEnd() + BAR]);
    await scroll(app, 385, 380);
    expect(topOf()).toBeCloseTo(islandsEnd() + BAR - 10, 3);
    await app.rntl.act(async () => pointer().end(1, false));
    expect(topOf()).toBeCloseTo(islandsEnd() + BAR - 10, 3);
  });

  it('a banner comes, or goes, while a finger holds the sheet: nothing moves under it, only once it is lifted', async () => {
    const { app, lock, unlock } = await openBoard();
    await tap(app, '#board-tool-hand');
    await fillWindow(app);
    for (const [change, from, to] of [[lock, 0, BAR], [unlock, BAR, 0]] as const) {
      await app.rntl.act(async () => pointer().down(1, 200, 400, 'touch'));
      await scroll(app, 410);
      await change();
      await app.settle();
      await fillWindow(app);
      expect(topOf()).toBeCloseTo(islandsEnd() + from, 3);
      // Ten points past the edge of the sheet: they are not made up for by the room the banner gives.
      await scroll(app, 411);
      expect(topOf()).toBeCloseTo(islandsEnd() + from, 3);
      await app.rntl.act(async () => pointer().end(1, false));
      await fillWindow(app);
      expect(topOf()).toBeCloseTo(islandsEnd() + to, 3);
    }
  });

  it('… the finger is lifted in the same moment as the teacher turns: the first line of the sheet that comes is not left under the banner', async () => {
    const { app, lock } = await openBoard();
    await tap(app, '#board-tool-hand');
    await fillWindow(app);
    await app.rntl.act(async () => pointer().down(1, 200, 400, 'touch'));
    await scroll(app, 410);
    await lock();
    await app.settle();
    await fillWindow(app);
    expect(topOf()).toBeCloseTo(islandsEnd(), 3);
    const { engine } = pointer() as unknown as { engine: BoardEngine };
    await app.rntl.act(async () => {
      engine.handleEvent({ type: 'state', clientId: 'cT', actorId: 'usr_anna', state: { ...engine.state, teacherPage: 1 } });
      pointer().end(1, false);
    });
    expect([sheetOf(app), topOf()]).toEqual(['2', islandsEnd() + BAR]);
  });

  it('a message that goes by itself takes no touch: the condition and the first lines lie under it', async () => {
    const { app, call } = await openBoard();
    await call('own');
    expect(toastOf(app)).not.toBeNull();
    const { StyleSheet } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
    expect(StyleSheet.flatten(byTestId(app, 'board-toast')!.props.style as never)).toMatchObject({ pointerEvents: 'none' });
  });
});

describe('«Сдать»', () => {
  const frame = async (app: AppHandle, bottom = 420) => {
    await tap(app, '#board-tool-submit');
    await app.rntl.act(async () => {
      pointer().down(1, 20, 150, 'touch');
      pointer().move(1, 380, bottom, 'touch');
      pointer().end(1, false);
    });
    await app.settle();
  };

  it('waits for the last line of the solution: the server draws the picture from what it has', async () => {
    const { app } = await openBoard();
    await turnTo(app, 4);
    const { board } = app.runtime.api;
    const before = own(app).length;
    /** How many lines the server had at each hand-in. */
    const had: number[] = [];
    const real = board.submitRegion.bind(board);
    jest.spyOn(board, 'submitRegion').mockImplementation((...input) => {
      had.push(own(app).length);
      return real(...input);
    });
    app.mock.controls.set('forceNextError', { method: 'board.applyOps', error: 'serviceUnavailable', times: 50 });
    await begin(app);
    await finish(app);
    await frame(app);
    app.mock.controls.set('forceNextError', null);
    expect(own(app)).toHaveLength(before);
    await app.rntl.fireEvent.press(app.screen.getByTestId('board-submit-send'));
    await wait(app, 1_500, 'it is handed in');
    expect(had).toEqual([before + 1]);
  });

  it('… and says that nothing was sent when that does not arrive: the frame stays', async () => {
    const { app } = await openBoard();
    await turnTo(app, 4);
    const submit = jest.spyOn(app.runtime.api.board, 'submitRegion');
    app.mock.controls.set('forceNextError', { method: 'board.applyOps', error: 'serviceUnavailable', times: 9 });
    await begin(app);
    await finish(app);
    await frame(app);
    await app.rntl.fireEvent.press(app.screen.getByTestId('board-submit-send'));
    await wait(app, 10_500, 'a save may take so long');
    expect(submit).not.toHaveBeenCalled();
    expect(toastOf(app)).toBe('Решение не отправилось');
    expect(hasTestId(app, 'board-submit-send')).toBe(true);
    app.mock.controls.set('forceNextError', null);
  });

  /** She goes back and signs out, and the next pupil of the lesson signs in on this phone, within a few seconds: a save is waited for no longer than ten. */
  const handOver = async (app: AppHandle, login: PersonaLogin) => {
    const press = async (node: unknown, ms: number) => {
      await app.rntl.act(async () => void app.rntl.fireEvent.press(node as never));
      await app.advance(ms);
    };
    await app.rntl.act(async () => app.router.back());
    await app.advance(50);
    await app.rntl.act(async () => app.router.push('/settings'));
    await app.advance(200);
    await press(byTestId(app, 'settings-logout'), 300);
    await press(app.screen.getAllByRole('button', { name: 'Выйти' }).at(-1), 1_000);
    for (const [field, text] of [['login-input', login], ['password-input', passwordFor(login)]]) {
      await app.rntl.act(async () => void app.rntl.fireEvent.changeText(byTestId(app, field!) as never, text));
    }
    await press(byTestId(app, 'login-submit'), 800);
    expect(app.path()).toBe('/student');
  };
  /** What is kept of a hand-in for «Занятие». */
  const keptAnswer = (app: AppHandle) => app.queryClient.getQueryData(['boardHandIn', { lessonId: LIVE }]) ?? null;

  // 101-sync-contract §18.3, 1: «Решение с доски не сдано: выбери номер» stood before him, with her frame and the button behind it.
  it('… the pupil has signed out before the answer comes: the next one on this phone hears nothing of it', async () => {
    for (const isLost of [false, true]) {
      // On the shared sheet: the server asks which number it is.
      const { app } = await openBoard();
      await begin(app);
      await finish(app);
      await frame(app, 480);
      const { board } = app.runtime.api;
      const { ApiError } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
      const real = board.submitRegion.bind(board);
      const answers: string[] = [];
      jest.spyOn(board, 'submitRegion').mockImplementation(async (...input) => {
        const answer = await real(...input);
        await new Promise((resolve) => setTimeout(resolve, 10_000));
        answers.push(answer.status);
        if (isLost) throw ApiError.network('');
        return answer;
      });
      await app.rntl.fireEvent.press(app.screen.getByTestId('board-submit-send'));
      await app.advance(1_500);
      await handOver(app, 'artem@example.com');
      expect(answers).toEqual([]);
      await app.advance(15_000);
      expect([answers, keptAnswer(app)]).toEqual([['needsChoice'], null]);
      await app.open('/student/lesson');
      expect(hasTestId(app, 'lesson-board-answer')).toBe(false);
      jest.restoreAllMocks();
    }
  });

  it('… or before the last photo has gone: nothing is handed in, in no name', async () => {
    const { app } = await openBoard();
    await turnTo(app, 4);
    const { board } = app.runtime.api;
    const { ApiError } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    await begin(app);
    await finish(app);
    await wait(app, 1_000, 'the line is saved');
    jest.spyOn(board, 'uploadImage').mockImplementation(() => new Promise((_, reject) => setTimeout(() => reject(ApiError.network('')), 9_000)));
    const submit = jest.spyOn(board, 'submitRegion');
    await app.rntl.act(async () => {
      (pointer() as unknown as { engine: BoardEngine }).engine.uploadImage({ uri: 'file:///a.jpg', name: 'a.jpg', mimeType: 'image/jpeg', size: 1_000 }, { x: 100, y: 100, w: 100, h: 100 }, 3);
    });
    await frame(app, 480);
    await app.rntl.fireEvent.press(app.screen.getByTestId('board-submit-send'));
    await app.advance(100);
    await handOver(app, 'artem@example.com');
    await app.advance(15_000);
    expect(submit).not.toHaveBeenCalled();
    expect(keptAnswer(app)).toBeNull();
  });

  // A save takes a second and he goes on writing: there was always one more line on its way, and after ten seconds nothing was handed in.
  it('… and not for what he draws after the press', async () => {
    const { app } = await openBoard();
    await turnTo(app, 4);
    const { board } = app.runtime.api;
    const { engine } = pointer() as unknown as { engine: { unconfirmed: readonly unknown[] } };
    /** How many lines were still on their way as the solution was handed in. */
    const unsent: number[] = [];
    const real = board.submitRegion.bind(board);
    jest.spyOn(board, 'submitRegion').mockImplementation((...input) => {
      unsent.push(engine.unconfirmed.length);
      return real(...input);
    });
    const save = board.applyOps.bind(board);
    jest.spyOn(board, 'applyOps').mockImplementation(async (...input) => {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      return save(...input);
    });
    await begin(app);
    await finish(app);
    await app.rntl.fireEvent.press(app.screen.getByTestId('board-tool-submit'));
    await fillWindow(app);
    await app.rntl.act(async () => {
      pointer().down(1, 20, 150, 'touch');
      pointer().move(1, 360, 420, 'touch');
      pointer().end(1, false);
    });
    await app.rntl.fireEvent.press(app.screen.getByTestId('board-submit-send'));
    await app.rntl.fireEvent.press(app.screen.getByTestId('board-tool-pen'));
    for (let line = 0; line < 12; line++) {
      await begin(app);
      await finish(app);
      await app.advance(400);
    }
    expect(unsent).toHaveLength(1);
    expect(unsent[0]).toBeGreaterThan(0);
    await app.advance(5_000);
  });

  it('the drawing is switched off as he presses it: without the last line nothing is handed in, and the frame stays', async () => {
    const { app, lock } = await openBoard();
    await turnTo(app, 4);
    const { board } = app.runtime.api;
    const submit = jest.spyOn(board, 'submitRegion');
    const real = board.applyOps.bind(board);
    let arrive = () => undefined as void;
    jest.spyOn(board, 'applyOps').mockImplementationOnce((...input) => new Promise((resolve, reject) => (arrive = () => void real(...input).then(resolve, reject))));
    await begin(app);
    await finish(app);
    await frame(app);
    await app.rntl.fireEvent.press(app.screen.getByTestId('board-submit-send'));
    await lock();
    await app.rntl.act(async () => arrive());
    await wait(app, 3_000, 'the line is refused, and the board is read');
    expect(submit).not.toHaveBeenCalled();
    expect(hasTestId(app, 'board-submit-send')).toBe(true);
  });

  it('a framed solution waits on its sheet while he is called away: a touch there scrolls, and the question is back with him', async () => {
    const { app, call } = await openBoard();
    await turnTo(app, 4);
    await frame(app);
    await call('teacher', 0);
    expect(sheetOf(app)).toBe('1');
    expect(byTestId(app, 'board-tool-hand')?.props.accessibilityState).toMatchObject({ selected: true });
    await begin(app);
    await finish(app);
    await app.settle();
    await turnTo(app, 4);
    expect(hasTestId(app, 'board-submit-send')).toBe(true);
    expect(byTestId(app, 'board-tool-submit')?.props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe('the sheet of another student', () => {
  it('is only looked at: the pen moves it, «Сдать» is grey, a tap with the hand opens the condition', async () => {
    const { app } = await openBoard();
    await turnTo(app, 2);
    expect(sheetOf(app)).toBe('2');
    expect(plain(visibleText(app))).toContain('Здесь можно только смотреть');
    const before = own(app).length;
    await begin(app);
    await finish(app);
    await wait(app, 1_000, 'nothing is sent');
    expect(own(app)).toHaveLength(before);
    expect(byTestId(app, 'board-tool-submit')?.props.accessibilityState).toMatchObject({ disabled: true });
    const { x, y } = app.mock.backend.store.boardItems.find((item) => item.lessonId === LIVE && item.page === 1 && item.kind === 'TEXT')!.data as { x: number; y: number };
    const { view } = pointer() as unknown as { view: WhiteboardView };
    await app.rntl.act(async () => {
      pointer().down(1, view.x + (x + 10) * view.scale, view.y + (y + 10) * view.scale, 'touch');
      pointer().end(1, false);
    });
    await app.settle();
    expect(hasTestId(app, 'board-card-sheet')).toBe(true);
  });
});

describe('his own sheet', () => {
  it('is kept on the phone: the next start opens the board there; «К учителю» forgets it', async () => {
    const first = await openBoard();
    await turnTo(first.app, 4);
    await first.app.settle();
    const kept = await first.app.runtime.storage.getItem('shbz-board-page');
    expect(JSON.parse(kept ?? 'null')).toEqual({ lessonId: LIVE, userId: 'usr_polina', page: 3 });

    const { app } = await openBoard({ storage: { 'shbz-board-page': kept! } });
    expect(sheetOf(app)).toBe('4');
    await tap(app, '#board-to-teacher');
    await app.settle();
    expect(sheetOf(app)).toBe('1');
    expect(await app.runtime.storage.getItem('shbz-board-page')).toBeNull();
  });
});

describe('«Фото»', () => {
  it('lies on the sheet it was chosen for, also when the teacher has called him away meanwhile: he comes back to it', async () => {
    const { app, call } = await openBoard();
    await turnTo(app, 4);
    await tap(app, '#board-tool-image');
    await tap(app, 'Выбрать из галереи');
    await call('teacher', 0);
    expect(sheetOf(app)).toBe('1');
    await app.rntl.act(async () => (globalThis as { choosePhoto?: () => void }).choosePhoto?.());
    await wait(app, 2_000, 'the picture is at the server');
    expect(sheetOf(app)).toBe('4');
    const photo = own(app).find((item) => item.kind === 'IMAGE');
    expect(photo?.page).toBe(3);
    const box = photo!.data as { x: number; y: number; w: number; h: number };
    expect([box.x >= 0, box.y >= 0, box.x + box.w <= 840, box.y + box.h <= 1188]).toEqual([true, true, true, true]);
  });
});

describe('a leader who watches a student', () => {
  it('goes on watching when he puts a photo on the sheet they are both on', async () => {
    const { app } = await openBoard({ as: 'teacher@example.com', url: '/teacher/lessons' });
    const { board, store } = app.mock.backend;
    const polina = store.users.get('usr_polina')!;
    const at = (page: number) =>
      app.rntl.act(async () => {
        board.sendPresence(polina, LIVE, { clientId: 'cPOLINA', page, view: { minX: 0, minY: 0, maxX: 840, maxY: 600 } } as never);
      });
    await app.rntl.act(async () => void leaving.push(board.subscribe(polina, LIVE, 'cPOLINA', () => undefined)));
    await at(3);
    await wait(app, 1_000, 'she is there');
    await tap(app, '#board-menu');
    await tap(app, 'Следить за участником (Полина М.): доска покажет ту же часть');
    expect(sheetOf(app)).toBe('4');
    await tap(app, '#board-tool-image');
    await tap(app, 'Выбрать из галереи');
    await app.rntl.act(async () => (globalThis as { choosePhoto?: () => void }).choosePhoto?.());
    await wait(app, 2_000, 'the picture is at the server');
    expect(store.boardItems.filter((item) => item.lessonId === LIVE && item.kind === 'IMAGE' && item.authorId === 'usr_anna' && item.page === 3)).toHaveLength(1);
    await at(4);
    await app.advance(500);
    expect(sheetOf(app)).toBe('5');
  });
});

describe('a photo that comes back to a board on which the drawing was switched off', () => {
  it('is kept and put on its sheet once it is allowed again', async () => {
    const { app, lock, unlock } = await openBoard();
    await turnTo(app, 4);
    await tap(app, '#board-tool-image');
    await tap(app, 'Выбрать из галереи');
    await lock();
    await app.rntl.act(async () => (globalThis as { choosePhoto?: () => void }).choosePhoto?.());
    await app.settle();
    expect(toastOf(app)).toBe('Фото встанет на лист, когда рисование включат');
    const photos = () => own(app).filter((item) => item.kind === 'IMAGE').map((item) => item.page);
    expect(photos()).toEqual([]);
    await unlock();
    await wait(app, 2_000, 'the picture is at the server');
    expect(photos()).toEqual([3]);
  });

  const photosOf = (app: AppHandle) => own(app).filter((item) => item.kind === 'IMAGE').map((item) => item.page);
  const choose = async (app: AppHandle) => {
    await tap(app, '#board-tool-image');
    await tap(app, 'Выбрать из галереи');
    await app.rntl.act(async () => (globalThis as { choosePhoto?: () => void }).choosePhoto?.());
    await app.advance(50);
  };

  it('… switched off while the photo is on its way, or not known yet: the same', async () => {
    const { app, lock, unlock } = await openBoard();
    await turnTo(app, 4);
    app.mock.controls.set('latency', { minMs: 800, maxMs: 800 });
    await choose(app);
    await lock();
    await wait(app, 2_500, 'the server has refused it');
    expect(toastOf(app)).toBe('Фото встанет на лист, когда рисование включат');
    expect(photosOf(app)).toEqual([]);
    await unlock();
    await wait(app, 3_000, 'the picture is at the server');
    expect(photosOf(app)).toEqual([3]);
  });

  it('… he has left the board by then: it is said as he comes back, and the photo is put once it is allowed', async () => {
    const { app, lock, unlock } = await openBoard();
    await turnTo(app, 4);
    app.mock.controls.set('latency', { minMs: 1_500, maxMs: 1_500 });
    await choose(app);
    await lock();
    await app.rntl.fireEvent.press(app.screen.getByTestId('board-back'));
    await wait(app, 4_000, 'the server has refused it');
    app.mock.controls.set('latency', { minMs: 0, maxMs: 0 });
    await app.open(`/board/${LIVE}`);
    await app.advance(500);
    expect(toastOf(app)).toBe('Фото встанет на лист, когда рисование включат');
    expect(photosOf(app)).toEqual([]);
    await unlock();
    await wait(app, 2_000, 'the picture is at the server');
    expect(photosOf(app)).toEqual([3]);
  });

  // 101-sync-contract §18.3, 3: refused by the lock it was held, and stood there twice once the drawing was allowed again.
  it('a photo the server has, only its answer was lost, is there once, whether he waits for the lock to go or has left', async () => {
    for (const isLeft of [false, true]) {
      const { app, lock, unlock } = await openBoard();
      await turnTo(app, 4);
      const { ApiError } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
      const { board } = app.runtime.api;
      const real = board.uploadImage.bind(board);
      jest.spyOn(board, 'uploadImage').mockImplementationOnce(async (...input) => {
        await real(...input);
        throw ApiError.network('');
      });
      await choose(app);
      for (let step = 0; step < 60 && photosOf(app).length === 0; step += 1) await app.advance(50);
      if (isLeft) await app.rntl.fireEvent.press(app.screen.getByTestId('board-back'));
      await lock();
      await wait(app, 4_000, 'it is sent again');
      if (!isLeft) expect(toastOf(app)).toBeNull();
      await unlock();
      if (isLeft) await app.open(`/board/${LIVE}`);
      await wait(app, 3_000, 'nothing more is put');
      expect(photosOf(app)).toEqual([3]);
      jest.restoreAllMocks();
    }
  });

  // The site's server asks for the lock before it recognises the picture (§17): held, it was on the sheet all the same, went to a free place and came back.
  it('… and refused all the same: it stays where it stands on the sheet when it is sent once more', async () => {
    const { app, lock, unlock } = await openBoard();
    await turnTo(app, 4);
    const { ApiError } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    const { board } = app.runtime.api;
    const real = board.uploadImage.bind(board);
    jest
      .spyOn(board, 'uploadImage')
      .mockImplementationOnce(async (...input) => {
        await real(...input);
        throw ApiError.network('');
      })
      .mockImplementationOnce(async () => {
        throw new ApiError({ code: 'boardLocked', message: '', status: 403 });
      });
    await choose(app);
    for (let step = 0; step < 60 && photosOf(app).length === 0; step += 1) await app.advance(50);
    await lock();
    await wait(app, 4_000, 'it is refused, and the board is read');
    expect(toastOf(app)).toBe('Фото встанет на лист, когда рисование включат');
    const { id, data } = own(app).find((item) => item.kind === 'IMAGE')!;
    const { engine } = pointer() as unknown as { engine: BoardEngine };
    expect(engine.items.get(id)?.data).toEqual(data);
    app.mock.controls.set('latency', { minMs: 800, maxMs: 800 });
    await unlock();
    for (let step = 0; step < 30; step += 1) {
      await app.advance(100);
      expect(engine.items.get(id)?.data).toEqual(data);
    }
    expect(photosOf(app)).toEqual([3]);
  });

  it('the sheet is another pupil’s by the time it is allowed: the photo cannot be put, and that is said', async () => {
    const { app, lock, unlock, row } = await openBoard();
    await turnTo(app, 4);
    app.mock.controls.set('latency', { minMs: 800, maxMs: 800 });
    await choose(app);
    await lock();
    await wait(app, 8_000, 'the server has refused it, and the toast has gone');
    expect(toastOf(app)).toBeNull();
    const { sheetOwners } = row();
    app.mock.backend.store.boards.update(LIVE, { sheetOwners: sheetOwners.map((owner, page) => (page === 3 ? sheetOwners[1]! : owner)) });
    await unlock();
    await wait(app, 2_000, 'the answer');
    expect(photosOf(app)).toEqual([]);
    expect(toastOf(app)).toBe('Картинка не загрузилась: Это лист другого ученика: писать можно на своём и на общем.');
  });

  it('a photo whose connection is lost goes by itself once it is back, also when he has left the board', async () => {
    for (const isLeft of [false, true]) {
      const { app } = await openBoard();
      const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
      await turnTo(app, 4);
      await app.rntl.act(async () => setSimulatedOffline(true));
      await choose(app);
      await wait(app, 2_000, 'the upload has failed');
      expect(photosOf(app)).toEqual([]);
      if (isLeft) {
        await app.rntl.fireEvent.press(app.screen.getByTestId('board-back'));
        await wait(app, 1_000, 'he is at the lesson');
      } else expect(plain(visibleText(app))).toContain('Отправим, когда появится связь');
      await app.rntl.act(async () => setSimulatedOffline(false));
      await wait(app, 4_000, 'the picture is at the server');
      expect(photosOf(app)).toEqual([3]);
      if (!isLeft) expect(toastOf(app)).toBeNull();
    }
  });
});

describe('«Новый лист»', () => {
  const add = async (app: AppHandle) => {
    await tap(app, '#board-sheets');
    await tap(app, '#board-add-page');
  };

  it('in the list it is pressed on purpose: also right after the teacher has turned', async () => {
    const { app, turn } = await openBoard();
    await tap(app, '#board-sheets');
    await turn(5);
    await tap(app, '#board-add-page');
    await wait(app, 1_500, 'the server has given its number');
    expect(sheetOf(app)).toBe('7');
  });

  /** He has added a sheet, and the app was closed: the kept answer of the server does not know it yet. The next answer takes `latencyMs`. */
  const openAgain = async (latencyMs: number) => {
    const { app } = await openBoard();
    const answer = ['board', 'getBoard', LIVE];
    const old = app.queryClient.getQueryData(answer);
    const readAt = app.queryClient.getQueryState(answer)!.dataUpdatedAt;
    await add(app);
    await wait(app, 1_500, 'the server has given its number');
    expect(sheetOf(app)).toBe('7');
    await tap(app, '#board-back');
    await app.settle();
    // What a restart finds: the answer of the server as it was read, and the own sheet, both on the disk.
    app.queryClient.setQueryData(answer, old, { updatedAt: readAt - 5 * 60_000 });
    const { forgetBoard } = require('@/screens/board/board-memory') as typeof import('@/screens/board/board-memory'); // eslint-disable-line @typescript-eslint/no-require-imports
    forgetBoard('usr_polina', LIVE);
    app.mock.controls.set('latency', { minMs: latencyMs, maxMs: latencyMs });
    await app.rntl.act(async () => app.router.navigate(`/board/${LIVE}`));
    return app;
  };

  it('the app was closed with the board open: it opens at the new sheet, not first at the one of the teacher', async () => {
    const app = await openAgain(1_500);
    const seen = new Set<string | undefined>();
    for (let step = 0; step < 40; step++) {
      await app.advance(100);
      if (hasTestId(app, 'board-sheets')) seen.add(sheetOf(app));
    }
    expect([...seen]).toEqual(['7']);
  });

  it('… the server is silent: after two seconds the kept board is there, and the sheet comes with the answer; until then there is a way back', async () => {
    const app = await openAgain(8_000);
    await app.advance(1_000);
    expect([hasTestId(app, 'board-loading'), hasTestId(app, 'board-loading-back')]).toEqual([true, true]);
    await app.advance(1_500);
    expect([hasTestId(app, 'board-loading'), sheetOf(app)]).toEqual([false, '1']);
    await app.advance(16_000);
    expect(sheetOf(app)).toBe('7');
  });

  it('of a student is his and last; without an answer it says what was not done', async () => {
    const { app, row } = await openBoard();
    await turnTo(app, 6);
    await wait(app, 1_000, 'the second touch of a tap is over');
    await add(app);
    await wait(app, 1_500, 'the server has given its number');
    expect([sheetOf(app), row().pageCount]).toEqual(['7', 7]);
    expect(row().sheetOwners[6]).toMatchObject({ id: 'usr_polina' });
    expect(byTestId(app, 'board-sheets')?.props.accessibilityLabel).toBe('Лист 7 из 7: Полина М. · 3');
    await wait(app, 1_000, 'the second touch of a tap is over');
    const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
    await app.rntl.act(async () => setSimulatedOffline(true));
    await add(app);
    await wait(app, 1_500, 'no answer');
    expect([sheetOf(app), toastOf(app)]).toEqual(['7', 'Новый лист не добавлен']);
    await app.rntl.act(async () => setSimulatedOffline(false));
  });
});
