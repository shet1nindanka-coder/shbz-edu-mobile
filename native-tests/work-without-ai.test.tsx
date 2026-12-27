// The one question about the AI at the places that give it a solution, and the homework of a pupil without it (docs/spec/100-sync-contract.md §5.3 – §5.6):
// a homework, a number of the lesson, the whiteboard. What was pressed goes on by itself after either answer; closed, nothing is sent and nothing is
// lost. Driven through the UI against the in-process mock server with the answers of the demo data.
import { describe, expect, it, jest } from '@jest/globals';

import type { BoardPointer } from '@/screens/board/board-pointer';

import { byTestId, hasTestId, tap, visibleText, visit, wait } from './support/drive';
import { device } from './support/fakes';
import { T0, type AppHandle } from './support/launch';
import { keepPickedPhotosWhole } from './support/student';
import { textOf, type HostNode } from './support/tree';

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

const KIRILL = 'kirill@example.com';
const LEV = 'lev@example.com';
const OPEN = '/student/homeworks/hw_kirill_overdue1';
const PAST_DOUBLE_TAP = 500;
const shot = (index: number) => ({ uri: `file:///data/user/0/cache/ImagePicker/solution-${index}.jpg`, name: `solution-${index}.jpg`, mimeType: 'image/jpeg' as const, size: 240_000 });

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const seen = (app: AppHandle) => plain(visibleText(app));
const asked = (app: AppHandle) => hasTestId(app, 'ai-consent-allow');
const now = async <T,>(app: AppHandle, pending: Promise<T>): Promise<T> => {
  await app.advance(1_500);
  return pending;
};
const net = async (app: AppHandle, on: boolean) => {
  const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
  await app.rntl.act(async () => setSimulatedOffline(!on));
  await app.settle();
};
const answer = async (app: AppHandle, choice: 'allow' | 'decline') => {
  await app.advance(PAST_DOUBLE_TAP);
  await tap(app, `#ai-consent-${choice}`);
  await wait(app, 2_000, 'the window has gone');
};
const dismiss = async (app: AppHandle) => {
  await app.advance(PAST_DOUBLE_TAP);
  // The ✕ of the window on top.
  const close = app.screen.getAllByLabelText('Закрыть').at(-1)!;
  await app.rntl.fireEvent.press(close);
  await wait(app, 1_000, 'the window has gone');
};
/** One photo through the button of the page; it goes up by itself. */
const attach = async (app: AppHandle, index = 1) => {
  await tap(app, '#homework-hand-in');
  expect(textIn(app, 'photo-source-note')).toBe('Фотографируй только решение, без фамилии на листе.');
  device().picker.nextAssets = [shot(index)];
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photo has arrived');
};
const checksOf = (app: AppHandle, id: string) => app.mock.backend.store.homeworkChecks.by('assignmentId', id);

describe('«Сдать на проверку» of one who has not been asked (100 §5.3)', () => {
  it('asks before the check; closed, nothing starts and the photo stays; allowed, the check starts by itself', async () => {
    const app = await visit({ as: KIRILL, url: OPEN, consents: 'fixtures' });
    await attach(app);
    expect(asked(app)).toBe(false);
    await tap(app, '#homework-check-start');
    expect(asked(app)).toBe(true);
    await dismiss(app);
    expect([asked(app), checksOf(app, 'hw_kirill_overdue1').length]).toEqual([false, 0]);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');

    await tap(app, '#homework-check-start');
    await answer(app, 'allow');
    expect(checksOf(app, 'hw_kirill_overdue1')).toHaveLength(1);
    expect(textIn(app, 'homework-check-start')).toBe('Проверяется…');
    expect(app.mock.backend.store.consentAnswers.by('studentId', 'usr_kirill').map((row) => [row.givenBy, row.aiAllowed])).toEqual([['student', true]]);
  });

  it('«Без нейросети»: no check, the page says who checks and why; turned on under his photos, it checks them at once', async () => {
    const app = await visit({ as: KIRILL, url: OPEN, consents: 'fixtures' });
    await attach(app);
    await tap(app, '#homework-check-start');
    await answer(app, 'decline');
    expect(checksOf(app, 'hw_kirill_overdue1')).toHaveLength(0);
    expect(textIn(app, 'homework-by-teacher')).toContain('Решение проверит учительФото отправлены, учитель их видит.');
    expect(textIn(app, 'homework-ai-off')).toBe('Нейросеть находит ошибки за минуту. Передумаешь — включи её.');
    expect(textIn(app, 'homework-hand-in')).toBe('Добавить фото');
    // Sent after its deadline: the word, and the red deadline (R4); «можно сдать» would call for it again.
    expect(textIn(app, 'homework-overview-caption')).toBe('сдано, ждёт проверки');
    expect(seen(app)).toContain('просрочено');
    expect(textIn(app, 'homework-hint')).not.toContain('Срок прошёл');

    await tap(app, '#homework-ai-turn-on');
    await answer(app, 'allow');
    // «Нейросеть находит ошибки за минуту»: he has pressed it for these photos, and nothing had started (the review of the sync 100).
    expect([hasTestId(app, 'homework-by-teacher'), checksOf(app, 'hw_kirill_overdue1').length]).toEqual([false, 1]);
    expect(textIn(app, 'homework-check-start')).toBe('Проверяется…');
  });

  it('turned on where nothing is attached, it starts nothing', async () => {
    const app = await visit({ as: 'nikita@example.com', url: '/student/homeworks', consents: 'fixtures' });
    const own = app.mock.backend.store.homeworks.by('studentId', 'usr_nikita').find((row) => app.mock.backend.q.homeworkPhotos(row.id).length === 0)!;
    await app.open(`/student/homeworks/${own.id}`);
    await tap(app, '#homework-ai-turn-on');
    await answer(app, 'allow');
    expect([hasTestId(app, 'homework-by-teacher'), hasTestId(app, 'homework-check-start-error'), checksOf(app, own.id).length]).toEqual([false, false, 0]);
    expect(textIn(app, 'homework-hand-in')).toBe('Сдать фото');
  });

  it('without the internet he is not asked: the press is answered as ever', async () => {
    const app = await visit({ as: KIRILL, url: OPEN, consents: 'fixtures' });
    await attach(app);
    await net(app, false);
    await tap(app, '#homework-check-start');
    expect(asked(app)).toBe(false);
    expect(textIn(app, 'homework-check-start-error')).toContain('ДЗ не сдано, фото на месте');
    await net(app, true);
    await tap(app, '#homework-check-start');
    expect(asked(app)).toBe(true);
  });

  it('closed after «Разрешаю», before the check: the answer is there, and nothing starts by itself', async () => {
    const app = await visit({ as: KIRILL, url: OPEN, consents: 'fixtures', arrange: ({ mock }) => mock.controls.set('forceNextError', { method: 'studentWork.startHomeworkCheck', error: 'serviceUnavailable', times: 1 }) });
    await attach(app);
    await tap(app, '#homework-check-start');
    await answer(app, 'allow');
    expect(checksOf(app, 'hw_kirill_overdue1')).toHaveLength(0);
    await app.open('/student');
    await app.open(OPEN);
    expect([asked(app), checksOf(app, 'hw_kirill_overdue1').length]).toEqual([false, 0]);
    await tap(app, '#homework-check-start');
    expect([asked(app), checksOf(app, 'hw_kirill_overdue1').length]).toEqual([false, 1]);
  });
});

describe('a homework without the AI (100 §5.6)', () => {
  it('an attached photo is handed in: it goes up by itself and starts nothing', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks/hw_orphan_1', consents: 'fixtures' });
    expect(textIn(app, 'homework-hint')).toBe('Отметки ставит учитель.');
    expect(textIn(app, 'homework-by-teacher')).toContain('Прикрепи фото, он получит уведомление.');
    expect(textIn(app, 'homework-ai-off')).toBe('Проверка нейросетью — с 14 лет. Исполнится — скажи учителю.');
    expect(hasTestId(app, 'homework-ai-turn-on')).toBe(false);
    expect(textIn(app, 'homework-hand-in')).toBe('Сдать фото');
    await attach(app);
    expect([asked(app), checksOf(app, 'hw_orphan_1').length]).toEqual([false, 0]);
    expect(textIn(app, 'homework-hand-in')).toBe('Добавить фото');
    expect(textIn(app, 'homework-overview-caption')).toBe('сдано, ждёт проверки');
  });

  it('with the hints off it still says who checks and why; he has handed in before, and is not taught how it is done', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks/hw_orphan_1', consents: 'fixtures', hints: false });
    expect(textIn(app, 'homework-by-teacher')).toBe('Решение проверит учительПроверка нейросетью — с 14 лет. Исполнится — скажи учителю.');
    // No homework of his has ever had a check: by that alone he was a newcomer for good.
    expect(hasTestId(app, 'number-notebook-112')).toBe(false);
  });

  it('a photo that has not gone up is handed in by the same button as ever', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks/hw_orphan_1', consents: 'fixtures' });
    await net(app, false);
    await attach(app);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');
    // It is on the phone alone: nothing of it is «сдано».
    expect(hasTestId(app, 'homework-overview-caption')).toBe(false);
    await tap(app, '#homework-check-start');
    expect(textIn(app, 'homework-check-start-error')).toContain('ДЗ не сдано');
    await net(app, true);
    await tap(app, '#homework-check-start');
    await wait(app, 3_000, 'it is up');
    expect(hasTestId(app, 'homework-check-start-error')).toBe(false);
    expect([textIn(app, 'homework-hand-in'), checksOf(app, 'hw_orphan_1').length]).toEqual(['Добавить фото', 0]);
  });

  it('reviewed by the teacher with a red number: his move again', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks/hw_orphan_checked', consents: 'fixtures' });
    expect(textIn(app, 'homework-by-teacher')).toContain('Учитель проверил решениеИсправишь ошибки — сдай новые фото');
    expect(textIn(app, 'homework-hand-in')).toBe('Сдать фото');
    expect(seen(app)).not.toContain('ждёт проверки');
  });

  it('switched off while the page was open: said once and quietly, not «ДЗ не сдано»', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/homeworks/hw_artem_sent', consents: 'fixtures' });
    // Under «сдано, ждёт проверки» the button does not say that it is still to be handed in.
    expect(textIn(app, 'homework-check-start')).toBe('Проверить решение');
    // In time, and its deadline is over: not a word of red.
    expect(seen(app)).toContain('сдано, ждёт проверки');
    // The square of the outlined tiles stands only where a tile is outlined: here it read as a box nobody had ticked.
    expect(hasTestId(app, 'waiting-glyph')).toBe(false);
    expect(seen(app)).not.toContain('просрочено');
    app.mock.backend.consent.record({ studentId: 'usr_artem', givenBy: 'school', signerName: 'Анна Петрова', aiAllowed: false, reason: 'under-age' });
    await tap(app, '#homework-check-start');
    await wait(app, 2_000, 'refused');
    expect(textIn(app, 'homework-check-refused')).toContain('решение проверит учитель');
    expect(hasTestId(app, 'homework-check-start-error')).toBe(false);
    expect(hasTestId(app, 'homework-by-teacher')).toBe(true);
    expect(textIn(app, 'homework-hand-in')).toBe('Добавить фото');
  });
});

describe('handed in stays handed in (100 §3.1, CORRECTION)', () => {
  const SASHA = 'sasha@example.com';
  const HW = 'hw_sasha_open';

  it('the AI turned on in the profile takes nothing back: the row, the page and what its button does', async () => {
    const app = await visit({ as: SASHA, url: `/student/homeworks/${HW}`, consents: 'fixtures' });
    await attach(app);
    expect(textIn(app, 'homework-overview-caption')).toBe('сдано, ждёт проверки');
    await app.open('/settings');
    await tap(app, '#settings-ai-on');
    await answer(app, 'allow');

    await app.open('/student/homeworks');
    expect(textIn(app, `homework-card-${HW}`)).toContain('сдано, ждёт проверки');
    expect(seen(app)).not.toContain('фото не сдано');
    await app.open('/student');
    expect(seen(app)).not.toContain('фото не сдано');
    await app.open(`/student/homeworks/${HW}`);
    // The one check of before is of other photos: nothing has started.
    expect(checksOf(app, HW)).toHaveLength(1);
    expect(textIn(app, 'homework-overview-caption')).toBe('сдано, ждёт проверки');
    expect(textIn(app, 'homework-check-start')).toBe('Проверить решение');

    // Without a connection only the check has not begun: the work is where it was.
    await net(app, false);
    await tap(app, '#homework-check-start');
    expect(textIn(app, 'homework-check-start-error')).toContain('Не удалось запустить проверку');
    expect(textIn(app, 'homework-check-start-error')).not.toContain('не сдано');
    await net(app, true);
    await tap(app, '#homework-check-start');
    await wait(app, 2_000, 'begun');
    expect([checksOf(app, HW).length, textIn(app, 'homework-check-start')]).toEqual([2, 'Проверяется…']);
  });

  it('one more photo with the AI on is his to hand in: the word goes until it is', async () => {
    const app = await visit({ as: SASHA, url: `/student/homeworks/${HW}`, consents: 'fixtures' });
    await attach(app);
    await app.open('/settings');
    await tap(app, '#settings-ai-on');
    await answer(app, 'allow');
    await app.open(`/student/homeworks/${HW}`);
    await tap(app, '#homework-photos-grid-add');
    device().picker.nextAssets = [shot(2)];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    await wait(app, 3_000, 'the photo has arrived');
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 2 фото');
    expect(seen(app)).not.toContain('сдано, ждёт проверки');
  });
});

describe('a number of the lesson (100 §5.2)', () => {
  const openNumber = async (app: AppHandle) => (await now(app, app.mock.studentWork.getLiveLesson())).active!.items.find((item) => item.canSubmit)!.number;
  const takeShot = async (app: AppHandle, known?: string) => {
    const number = known ?? (await openNumber(app));
    await tap(app, `#lesson-tile-${number}`);
    await tap(app, `#lesson-submit-${number}`);
    expect(textIn(app, 'photo-source-note')).toContain('без фамилии');
    device().picker.nextAssets = [shot(1)];
    await tap(app, '#photo-source-library');
    await keepPickedPhotosWhole(app);
    return number;
  };
  const submissions = (app: AppHandle) => {
    const { store } = app.mock.backend;
    const items = new Set(store.participants.by('studentId', 'usr_kirill').flatMap((row) => store.lessonItems.by('participantId', row.id).map((item) => item.id)));
    return store.submissions.all().filter((row) => items.has(row.itemId) && Date.parse(row.submittedAt) > Date.parse(T0));
  };

  it('asks over the open window with the shots; closed, they stay there; without the AI the solution waits for the teacher at once', async () => {
    const app = await visit({ as: KIRILL, url: '/student/lesson', consents: 'fixtures' });
    const number = await takeShot(app);
    await tap(app, '#lesson-preview-send');
    expect(asked(app)).toBe(true);
    await dismiss(app);
    expect([asked(app), hasTestId(app, 'lesson-preview-send'), submissions(app).length]).toEqual([false, true, 0]);
    await tap(app, '#lesson-preview-send');
    await answer(app, 'decline');
    expect(hasTestId(app, 'lesson-preview-send')).toBe(false);
    expect(textIn(app, `lesson-outcome-${number}`)).toBe('Проверит учитель');
    expect(seen(app)).not.toContain('Проверяется…');
    expect(submissions(app)).toHaveLength(1);
  });

  it('allowed, the solution goes to the check by itself', async () => {
    const app = await visit({ as: KIRILL, url: '/student/lesson', consents: 'fixtures' });
    await takeShot(app);
    await tap(app, '#lesson-preview-send');
    await answer(app, 'allow');
    expect(seen(app)).toContain('Проверяется…');
    expect(submissions(app)).toHaveLength(1);
  });

  it('«Отправить ещё раз» asks beside the page, and the same shots go', async () => {
    const app = await visit({ as: KIRILL, url: '/student/lesson', consents: 'fixtures' });
    const number = await openNumber(app);
    await net(app, false);
    await takeShot(app, number);
    // Without the internet nobody asks him: the hand-in fails as ever.
    await tap(app, '#lesson-preview-send');
    await wait(app, 1_000, 'failed');
    expect(asked(app)).toBe(false);
    await net(app, true);
    expect(textIn(app, `lesson-submit-${number}`)).toBe('Отправить ещё раз · 1 фото');
    await tap(app, `#lesson-submit-${number}`);
    expect(asked(app)).toBe(true);
    await answer(app, 'decline');
    expect(textIn(app, `lesson-outcome-${number}`)).toBe('Проверит учитель');
  });
});

describe('the whiteboard (100 §5.2, §5.3)', () => {
  const pointer = () => (globalThis as unknown as { boardPointer: BoardPointer }).boardPointer;
  const lessonOf = async (app: AppHandle) => (await now(app, app.mock.studentWork.getLiveLesson())).active!;
  const openBoard = async (consents: 'fixtures' | 'all' = 'fixtures') => {
    const app = await visit({ as: KIRILL, url: '/student/lesson', consents });
    const lesson = await lessonOf(app);
    await app.open(`/board/${lesson.lessonId}`);
    return { app, lesson };
  };
  /** «Сдать» in the hand, and a frame over what stands on the lower half of the sheet: no card of a number is in it. */
  const frame = async (app: AppHandle) => {
    await tap(app, '#board-tool-pen');
    await app.rntl.act(async () => {
      pointer().down(1, 60, 420, 'touch');
      pointer().move(1, 120, 440, 'touch');
      pointer().move(1, 180, 420, 'touch');
      pointer().end(1, false);
    });
    await wait(app, 2_000, 'the line is saved');
    await tap(app, '#board-tool-submit');
    expect(textIn(app, 'board-tool-hint')).toBe('Обведи решение рамкой');
    await app.rntl.act(async () => {
      pointer().down(1, 50, 400, 'touch');
      pointer().move(1, 120, 440, 'touch');
      pointer().move(1, 200, 460, 'touch');
      pointer().end(1, false);
    });
    await app.settle();
    expect(textIn(app, 'board-submit-question')).toBe('Сдать обведённое?');
  };

  it('asks before the sheet of the numbers; closed, the frame stays; without the AI he names the number himself, and it is taken', async () => {
    const { app, lesson } = await openBoard();
    await frame(app);
    await tap(app, '#board-submit-send');
    expect(asked(app)).toBe(true);
    await dismiss(app);
    expect([asked(app), hasTestId(app, 'board-submit-send')]).toEqual([false, true]);
    await tap(app, '#board-submit-send');
    await answer(app, 'decline');
    const open = lesson.items.find((item) => item.canSubmit)!;
    expect(hasTestId(app, `board-submit-number-${open.number}`)).toBe(true);
    // Nobody has tried to find it.
    expect(hasTestId(app, 'board-submit-choose-hint')).toBe(false);
    await app.advance(500);
    await tap(app, `#board-submit-number-${open.number}`);
    await wait(app, 2_000, 'handed in');
    expect(textIn(app, 'board-toast')).toContain('Его посмотрит учитель');
    const after = await lessonOf(app);
    expect(after.items.find((item) => item.id === open.id)?.submission).toMatchObject({ status: 'DONE', checkSkipped: true });
  });

  it('allowed, the server looks for the number', async () => {
    const { app } = await openBoard('all');
    await frame(app);
    await tap(app, '#board-submit-send');
    expect(asked(app)).toBe(false);
  });
});
