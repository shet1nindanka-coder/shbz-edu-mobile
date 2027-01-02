// What the pupils of the tenth and last walk of the test people stumbled over in their homeworks and in «Занятие» (docs/qa/round-10.md): the word of the
// check before under photos handed in since, red that came up the second they were sent, a dead end in the middle of a lesson, a photo nobody knew of, an
// answer of the whiteboard that found him gone. Driven through the UI against the in-process mock server.
import { describe, expect, it, jest } from '@jest/globals';

import type { BoardPointer } from '@/screens/board/board-pointer';

import { byTestId, hasTestId, tap, visibleText, visit, wait } from './support/drive';
import { passEntry } from './support/entry';
import { device } from './support/fakes';
import type { AppHandle, LaunchOptions } from './support/launch';
import { keepPickedPhotosWhole, showHomeworkNumber } from './support/student';
import { all, textOf, type HostNode } from './support/tree';

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: {
    manipulate: (uri: string) => ({
      crop: () => undefined,
      rotate: () => undefined,
      resize: () => undefined,
      release: () => undefined,
      renderAsync: async () => ({ saveAsync: async () => ({ uri, width: 1200, height: 1600 }), release: () => undefined }),
    }),
  },
}));
jest.mock('../src/services/photos/file-size', () => ({ getLocalFileSize: async () => 240_000 }));
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));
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

const SASHA = 'sasha@example.com';
const DASHA = 'dasha@example.com';
const KIRILL = 'kirill@example.com';
const MINUTE = 60_000;
type Arrange = NonNullable<LaunchOptions['arrange']>;

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const labelOf = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const seen = (app: AppHandle) => plain(visibleText(app));
const shot = (index: number) => ({ uri: `file:///data/user/0/cache/ImagePicker/solution-${index}.jpg`, name: `solution-${index}.jpg`, mimeType: 'image/jpeg' as const, size: 240_000 });
const now = async <T,>(app: AppHandle, pending: Promise<T>): Promise<T> => {
  await app.advance(1_500);
  return pending;
};
const go = async (app: AppHandle, url: string) => {
  await app.rntl.act(async () => app.router.navigate(url as never));
  await app.settle();
};
/** «не решено» beside the number on the card. */
const hasRedWord = (app: AppHandle, number: string) => all(byTestId(app, `number-card-${number}`) as HostNode, (node) => node.props.testID === 'number-status-mark').length > 0;
const attach = async (app: AppHandle, index = 1) => {
  await tap(app, '#homework-hand-in');
  device().picker.nextAssets = [shot(index)];
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photo has arrived');
};
const withoutAi =
  (studentId: string, signerName: string): Arrange =>
  ({ mock }) =>
    void mock.backend.consent.record({ studentId, givenBy: 'student', signerName, aiAllowed: false });

describe('what the last check says and what it does not (Саша, Даша, Кирилл)', () => {
  it('without the AI it stands until something new lies there; handed in, it is not the answer to that', async () => {
    const app = await visit({ as: SASHA, url: '/student/homeworks/hw_sasha_open', consents: 'fixtures' });
    expect(textIn(app, 'homework-check-result')).toContain('Перерешать: 211, 215');
    expect(textIn(app, 'number-card-211')).toContain('Автопроверка: перерешай');
    await attach(app);
    expect(hasTestId(app, 'homework-check-result')).toBe(false);
    await tap(app, '#homework-check-start');
    await wait(app, 3_000, 'handed in');
    expect(textIn(app, 'homework-overview-left')).toBe('Сдано, ждёт проверки');
    expect(textIn(app, 'number-card-211')).toContain('Прошлая проверка: перерешай');
    expect(textIn(app, 'homework-hint')).toBe('Отметки прежние');
    // The link is the last line before the fold, and promises no figure.
    expect(textIn(app, 'homework-ai-turn-on')).toBe('Включить и проверить нейросетью');
  });

  // The review of round 10: she had come from the bell for a check whose «верно» the teacher has taken back, and nothing on the page said so.
  it('the teacher has looked at a newer photo: his word stands, also for one who comes for the check before it', async () => {
    const app = await visit({
      as: DASHA,
      url: '/student/homeworks/hw_dasha_first',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const number = store.numbers.all().find((row) => row.number === '113')!;
        for (const result of store.homeworkCheckResults.by('homeworkNumberId', number.id)) store.homeworkCheckResults.update(result.id, { verdict: 'CORRECT', errorKind: null, errorNote: null });
        const row = store.statuses.by('homeworkNumberId', number.id).find((entry) => entry.studentId === 'usr_dasha')!;
        store.statuses.update(row.id, { status: 'GREEN' });
      },
    });
    expect(textIn(app, 'homework-check-result')).toContain('Верно: 113');
    await attach(app);
    const { backend } = app.mock;
    const number = backend.store.numbers.all().find((row) => row.number === '113')!;
    await app.advance(1_000);
    await app.rntl.act(async () => {
      backend.progress.write({
        source: 'teacher',
        status: 'RED',
        studentId: 'usr_dasha',
        homeworkNumberId: number.id,
        actor: backend.store.users.get('usr_anna')!,
        references: { assignmentId: 'hw_dasha_first', photosSeenAt: new Date(Date.now()).toISOString() },
      });
      void app.queryClient.invalidateQueries();
    });
    await app.settle();
    await go(app, '/student/homeworks/hw_dasha_first?checked=1');
    await wait(app, 1_000, 'come for the check');
    expect(textIn(app, 'homework-reviewed')).toBe('Учитель проверил решениеПеререшать: 113Ещё сдать: 112');
    expect(hasTestId(app, 'homework-check-result')).toBe(false);
  });

  it('the moment she hands in, no «не решено» comes up in red, and the marks are told to be of before', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first' });
    await showHomeworkNumber(app, '113');
    expect([hasRedWord(app, '113'), textIn(app, 'number-card-113').includes('Автопроверка: перерешай')]).toEqual([false, true]);
    await attach(app);
    await tap(app, '#homework-check-start');
    expect(hasRedWord(app, '113')).toBe(false);
    await app.advance(1_500);
    expect(textIn(app, 'homework-check-start')).toBe('Проверяется…');
    expect([hasRedWord(app, '113'), textIn(app, 'number-card-113').includes('Прошлая проверка: перерешай')]).toEqual([false, true]);
    expect(textIn(app, 'homework-hint')).toBe('Отметки прежние');
    // A screen reader hears the mark all the same.
    expect(all(byTestId(app, 'number-card-113') as HostNode, (node) => /113, не решено/.test(plain(String(node.props.accessibilityLabel ?? '')))).length).toBeGreaterThan(0);
  });

  it('one photo with the teacher and the second on the phone: «не все фото сданы», here and in the list', async () => {
    const app = await visit({ as: KIRILL, url: '/student/homeworks/hw_kirill_overdue1', consents: 'fixtures', arrange: withoutAi('usr_kirill', 'Кирилл Зайцев') });
    await attach(app);
    await tap(app, '#homework-check-start');
    await wait(app, 3_000, 'handed in');
    await attach(app, 2);
    expect([textIn(app, 'homework-overview-left'), textIn(app, 'homework-overview-caption')]).toEqual(['Сдано, ждёт проверки', 'не все фото сданы']);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');
    await go(app, '/student/homeworks');
    expect(textIn(app, 'homework-card-hw_kirill_overdue1')).toContain('не все фото сданы');
  });

  it('too many hand-ins are called that, and what helps is said once', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first' });
    await attach(app);
    app.mock.controls.set('forceNextError', { method: 'studentWork.startHomeworkCheck', error: 'rateLimited', times: 1 });
    await tap(app, '#homework-check-start');
    await wait(app, 1_500, 'refused');
    expect(textIn(app, 'homework-check-start-error')).toBe('ДЗ не сдано, фото на местеСлишком много сдач за час. Сдавай сразу несколько номеров');
    expect(hasTestId(app, 'homework-check-wait')).toBe(true);
  });
});

describe('«Просрочено» of «Обзор» (Илья)', () => {
  it('leads to «Активные»: the overdue ones are its first rows, and lit for a moment', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/homeworks' });
    await tap(app, 'radio:Выполненные');
    await go(app, '/student');
    const { askForOverdue } = require('@/screens/student/work/overdue-ask') as typeof import('@/screens/student/work/overdue-ask'); // eslint-disable-line @typescript-eslint/no-require-imports
    askForOverdue();
    await app.rntl.act(async () => app.router.navigate('/student/homeworks' as never));
    // The list comes in front, turns to its first half, and then goes to the rows: a step of the page each.
    for (let step = 0; step < 3; step += 1) await app.advance(250);
    // One of them is not opened by itself any more: it is before his eyes (102 · 1.8).
    expect(app.path()).toBe('/student/homeworks');
    const lit = () => all(byTestId(app, 'homeworks-list') as HostNode, (node) => String(node.props.testID).startsWith('homework-lit-')).length;
    expect(lit()).toBe(1);
    const [first] = all(byTestId(app, 'homeworks-list') as HostNode, (node) => String(node.props.testID).startsWith('homework-card-'));
    expect(textOf(first!)).toContain('просрочено');
    await wait(app, 3_000, 'the light has gone');
    expect(lit()).toBe(0);
  });
});

describe('«Занятие» (Полина, Софья, Мария, Артём, Кирилл)', () => {
  const lessonOf = async (app: AppHandle) => (await now(app, app.mock.studentWork.getLiveLesson())).active!;
  const takeShot = async (app: AppHandle, number: string) => {
    await tap(app, `#lesson-tile-${number}`);
    await tap(app, `#lesson-submit-${number}`);
    device().picker.nextAssets = [shot(1)];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
  };
  const openNumber = async (app: AppHandle) => (await lessonOf(app)).items.find((item) => item.canSubmit && item.submission === null)!.number;

  it('a number the check had counted and the teacher has not: whom to ask, and no «Перерешай» without a button', async () => {
    const app = await visit({
      as: 'polina@example.com',
      url: '/student/lesson',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const mine = new Set(store.participants.by('studentId', 'usr_polina').flatMap((row) => (row.lessonId === 'les_live' ? [row.id] : [])));
        const green = store.lessonItems.all().find((item) => mine.has(item.participantId) && store.submissions.by('itemId', item.id).some((row) => row.verdict === 'CORRECT'))!;
        store.lessonItems.update(green.id, { result: 'NOT_SOLVED' });
      },
    });
    const returned = (await lessonOf(app)).items.find((item) => item.result === 'NOT_SOLVED' && item.closed)!;
    await tap(app, `#lesson-tile-${returned.number}`);
    expect(textIn(app, `lesson-outcome-${returned.number}`)).toBe('Учитель не засчитал. Спроси его');
    expect(hasTestId(app, `lesson-submit-${returned.number}`)).toBe(false);
  });

  it('handed in again without the AI, it waits for the teacher at once: the old «Перерешай» is not there for a second', async () => {
    const app = await visit({ as: KIRILL, url: '/student/lesson', consents: 'fixtures', arrange: withoutAi('usr_kirill', 'Кирилл Зайцев') });
    const number = await openNumber(app);
    await takeShot(app, number);
    await tap(app, '#lesson-preview-send');
    await wait(app, 2_000, 'handed in');
    const item = (await lessonOf(app)).items.find((entry) => entry.number === number)!;
    app.mock.backend.store.lessonItems.update(item.id, { result: 'NOT_SOLVED' });
    await app.rntl.act(async () => void app.queryClient.invalidateQueries());
    await app.settle();
    expect(textIn(app, `lesson-outcome-${number}`)).toBe('Перерешай');
    await takeShot(app, number);
    // From here on the lesson answers nothing more: what stands there is what the hand-in itself has said.
    const { studentWork } = app.runtime.api;
    jest.spyOn(studentWork, 'getLiveLessonState').mockRejectedValue(new Error('the lesson is silent'));
    await tap(app, '#lesson-preview-send');
    await wait(app, 2_000, 'handed in again');
    expect(textIn(app, `lesson-outcome-${number}`)).toBe('Проверит учитель');
  });

  it('a shot of it goes after the question; kept on the phone it is said over the tiles, on its tile, and its number opens first', async () => {
    const app = await visit({ as: KIRILL, url: '/student/lesson', consents: 'fixtures', arrange: () => passEntry('usr_kirill') });
    const numbers = (await lessonOf(app)).items.filter((item) => item.canSubmit && item.submission === null);
    const { number } = numbers[2];
    await takeShot(app, number);
    // The window is open: the shot is in his hands.
    expect(seen(app)).not.toContain('фото не сдано');
    const bin = app.screen.getAllByLabelText(/^Удалить фото 1 из 1/)[0]!;
    await app.rntl.fireEvent.press(bin);
    await app.settle();
    expect(textIn(app, 'lesson-preview-delete')).toContain('Убрать это фото?');
    await tap(app, 'button:Отмена');
    await wait(app, 1_000, 'kept');
    await app.rntl.fireEvent.press(app.screen.getAllByLabelText('Закрыть').at(-1)!);
    await wait(app, 1_000, 'closed');
    expect(textIn(app, 'lesson-summary')).toContain('фото не сдано: 1');
    expect(labelOf(app, `lesson-tile-${number}`)).toBe(`${number}, фото не сдано`);
    // Another visit begins with it.
    await go(app, '/student');
    await app.open('/student/lesson');
    expect(hasTestId(app, `lesson-item-${number}`)).toBe(true);
  });

  it('a lesson the teacher has finished before its time is not «прошло» with the hour of its end ahead', async () => {
    const app = await visit({
      as: 'sofia@example.com',
      url: '/student/lesson',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const mine = new Set(store.participants.by('studentId', 'usr_sofia').map((row) => row.lessonId));
        const lesson = store.lessons.all().find((row) => mine.has(row.id) && row.startsAt !== null && Date.parse(row.startsAt) < Date.now() && Date.parse(row.startsAt) + row.durationMinutes * MINUTE > Date.now())!;
        store.lessons.update(lesson.id, { status: 'FINISHED', finishedAt: new Date(Date.now() - MINUTE).toISOString() });
      },
    });
    expect(textIn(app, 'lesson-past-when')).toBe('Учитель завершил занятие раньше');
    expect(textIn(app, 'lesson-past-board')).toMatch(/^Доска · до \d\d:\d\d$/);
  });

  it('a frame of the whiteboard whose answer found him gone: «Занятие» says so once, and its button leads to the question', async () => {
    const pointer = () => (globalThis as unknown as { boardPointer: BoardPointer }).boardPointer;
    const app = await visit({ as: KIRILL, url: '/student/lesson', consents: 'all' });
    const lesson = await lessonOf(app);
    // Nobody leads him: under jest the sheet is as low as a row, and the view of a teacher would make it a stamp.
    app.mock.controls.set('boardScript', false);
    await go(app, `/board/${lesson.lessonId}`);
    await wait(app, 2_000, 'the board is open');
    await app.rntl.act(async () => {
      pointer().down(1, 60, 420, 'touch');
      pointer().move(1, 120, 440, 'touch');
      pointer().move(1, 180, 420, 'touch');
      pointer().end(1, false);
    });
    await wait(app, 2_000, 'the line is saved');
    await tap(app, '#board-tool-submit');
    await app.rntl.act(async () => {
      pointer().down(1, 50, 400, 'touch');
      pointer().move(1, 120, 440, 'touch');
      pointer().move(1, 200, 460, 'touch');
      pointer().end(1, false);
    });
    await app.settle();
    const send = byTestId(app, 'board-submit-send');
    await app.rntl.fireEvent.press(send as never);
    await app.rntl.act(async () => app.router.back());
    await wait(app, 20_000, 'the lesson has answered');
    expect(app.path()).toBe('/student/lesson');
    expect(textIn(app, 'lesson-board-answer')).toBe('Решение с доски не сдано: выбери номерК доске');
    await tap(app, '#lesson-board-answer-open');
    await wait(app, 2_000, 'the board is there again');
    const open = lesson.items.find((item) => item.canSubmit)!;
    expect(hasTestId(app, `board-submit-number-${open.number}`)).toBe(true);
    await tap(app, `#board-submit-number-${open.number}`);
    await wait(app, 3_000, 'handed in');
    await app.rntl.act(async () => app.router.back());
    await app.settle();
    expect(hasTestId(app, 'lesson-board-answer')).toBe(false);
  });
});

describe('the whiteboard (Полина, Мария)', () => {
  const net = async (app: AppHandle, on: boolean) => {
    const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
    await app.rntl.act(async () => setSimulatedOffline(!on));
  };

  it('what it has to say stands at the top, on an iPad too: at the bottom the window of a call lay on it', async () => {
    const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
    const resize = (width: number, height: number) => Dimensions.set({ window: { width, height, scale: 2, fontScale: 1 }, screen: { width, height, scale: 2, fontScale: 1 } });
    const app = await visit({ as: 'polina@example.com', url: '/board/les_live', arrange: () => resize(820, 1180) });
    try {
      const ids = all(app.screen.container as unknown as HostNode, (node) => node.props.testID === 'board-toast' || node.props.testID === 'board-tool-pen').map((node) => node.props.testID);
      expect(ids).toEqual(['board-toast', 'board-tool-pen']);
      const styles = [byTestId(app, 'board-toast')!.parent?.parent?.props.style].flat(Infinity) as ({ top?: number } | null)[];
      expect(Object.assign({}, ...styles).top).toBeGreaterThan(0);
    } finally {
      resize(402, 874);
    }
  });

  it('opened without it, the board does not say that everybody sees; that is said once it is back, and nothing turns red then', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/lesson' });
    await app.rntl.act(async () => void app.queryClient.prefetchQuery({ queryKey: ['board', 'getBoard', 'les_live'], queryFn: () => app.runtime.api.board.getBoard('les_live') }));
    await app.advance(2_000);
    await net(app, false);
    await go(app, '/board/les_live');
    await app.advance(3_000);
    expect(hasTestId(app, 'board-screen')).toBe(true);
    expect(hasTestId(app, 'board-toast')).toBe(false);
    await net(app, true);
    const said = new Set<string>();
    for (let i = 0; i < 30; i += 1) {
      await app.advance(200);
      if (hasTestId(app, 'board-toast')) said.add(textIn(app, 'board-toast'));
      if (seen(app).includes('Нет связи с сервером')) said.add('red');
    }
    expect([...said]).toEqual(['Все видят, что ты пишешь']);
  });
});
