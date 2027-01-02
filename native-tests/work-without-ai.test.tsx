// The one question about the AI at the places that give it a solution, and the homework of a pupil without it (docs/spec/100-sync-contract.md §5.3 – §5.6):
// a homework, a number of the lesson, the whiteboard. What was pressed goes on by itself after either answer; closed, nothing is sent and nothing is
// lost. Driven through the UI against the in-process mock server with the answers of the demo data.
import { describe, expect, it, jest } from '@jest/globals';

import type { BoardPointer } from '@/screens/board/board-pointer';

import { byTestId, hasTestId, tap, visibleText, visit, wait, type VisitOptions } from './support/drive';
import { passEntry } from './support/entry';
import { device } from './support/fakes';
import { T0, type AppHandle } from './support/launch';
import { keepPickedPhotosWhole, showHomeworkNumber } from './support/student';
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
const labelOf = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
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
/** Кирилл has passed the question at the entry by, his answer could not be recorded (101 §7.3): he is the one who is asked where he hands in. */
const kirill = (url: string, arrange?: VisitOptions['arrange']) =>
  visit({
    as: KIRILL,
    url,
    consents: 'fixtures',
    arrange: async (app) => {
      passEntry('usr_kirill');
      await arrange?.(app);
    },
  });
/** One photo through the button of the page. With the AI it goes up by itself; without it — waits for the press (`handOver`). */
const attach = async (app: AppHandle, index = 1) => {
  await tap(app, '#homework-hand-in');
  expect(textIn(app, 'photo-source-note')).toBe('Фотографируй только решение, без фамилии на листе.');
  device().picker.nextAssets = [shot(index)];
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photo has arrived');
};
/** «Сдать на проверку» of a homework no AI checks: the photos go to the teacher. */
const handOver = async (app: AppHandle) => {
  await tap(app, '#homework-check-start');
  await wait(app, 3_000, 'handed in');
};
const photosOf = (app: AppHandle, id: string) => app.mock.backend.q.homeworkPhotos(id).length;
/** What a screen reader has been told, on either system. */
const listen = () => {
  const { AccessibilityInfo } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const queued = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined);
  const plainly = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  return () => [...queued.mock.calls, ...plainly.mock.calls].map(([text]) => plain(text));
};
const checksOf = (app: AppHandle, id: string) => app.mock.backend.store.homeworkChecks.by('assignmentId', id);

describe('«Сдать на проверку» of one who has not been asked (100 §5.3)', () => {
  it('asks before the check; closed, nothing starts and the photo stays; allowed, the check starts by itself', async () => {
    const app = await kirill(OPEN);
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

  it('«Без нейросети»: no check, the page says that it waits for the teacher; turned on under his photos, it checks them at once', async () => {
    const app = await kirill(OPEN);
    await attach(app);
    await tap(app, '#homework-check-start');
    await answer(app, 'decline');
    expect(checksOf(app, 'hw_kirill_overdue1')).toHaveLength(0);
    // With the photo at the teacher the headline says it all: «Решение проверит учитель» under it went (102 · 10.8). Its words are heard.
    expect(hasTestId(app, 'homework-by-teacher')).toBe(false);
    expect(labelOf(app, 'homework-photos-with-teacher-at')).toMatch(/^Сдано сегодня, \d\d:\d\d\. Фото отправлены, учитель их видит\. Когда проверит, придёт уведомление\.$/);
    expect(textIn(app, 'homework-ai-turn-on')).toBe('Включить и проверить нейросетью');
    expect(textIn(app, 'homework-hand-in')).toBe('Добавить фото');
    // Sent after its deadline: the word, and that it was late — nothing of it is red, and «можно сдать» would call for it again.
    expect(textIn(app, 'homework-overview-left')).toBe('Сдано, ждёт проверки');
    expect(textIn(app, 'homework-overview')).toContain('после срока');
    expect(textIn(app, 'homework-overview')).not.toContain('просрочено');
    expect(textIn(app, 'homework-hint')).toBe('Отметки прежние');

    await tap(app, '#homework-ai-turn-on');
    await answer(app, 'allow');
    // «Нейросеть находит ошибки за минуту»: he has pressed it for these photos, and nothing had started (the review of the sync 100).
    expect([hasTestId(app, 'homework-by-teacher'), checksOf(app, 'hw_kirill_overdue1').length]).toEqual([false, 1]);
    expect(textIn(app, 'homework-check-start')).toBe('Проверяется…');
  });

  it('where nothing is attached there is no link: it would do nothing now, and the profile has it', async () => {
    const app = await visit({ as: 'nikita@example.com', url: '/student/homeworks', consents: 'fixtures' });
    const own = app.mock.backend.store.homeworks.by('studentId', 'usr_nikita').find((row) => photosOf(app, row.id) === 0)!;
    await app.open(`/student/homeworks/${own.id}`);
    expect(textIn(app, 'homework-by-teacher')).toBe('Решение проверит учительПрикрепи фото, он получит уведомление.');
    expect([hasTestId(app, 'homework-ai-turn-on'), textIn(app, 'homework-hand-in')]).toEqual([false, 'Сдать фото']);
  });

  it('without the internet he is not asked: the press is answered as ever', async () => {
    const app = await kirill(OPEN);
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
    const app = await kirill(OPEN, ({ mock }) => mock.controls.set('forceNextError', { method: 'studentWork.startHomeworkCheck', error: 'serviceUnavailable', times: 1 }));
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
  // Six pupils of round 9: «Готово» of the crop was the hand-in, and nothing said so.
  it('a shot waits for «Сдать на проверку»; the press hands it in and starts nothing', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks/hw_orphan_1', consents: 'fixtures' });
    // The card under the numbers says who checks.
    expect(hasTestId(app, 'homework-hint')).toBe(false);
    expect(textIn(app, 'homework-by-teacher')).toContain('Прикрепи фото, он получит уведомление.');
    expect(textIn(app, 'homework-ai-off')).toBe('Проверка нейросетью — с 14 лет. Исполнится — скажи учителю.');
    expect(hasTestId(app, 'homework-ai-turn-on')).toBe(false);
    expect(textIn(app, 'homework-hand-in')).toBe('Сдать фото');
    const said = listen();
    await attach(app);
    expect(said()).toContain('Фото добавлены');
    expect([asked(app), photosOf(app, 'hw_orphan_1')]).toEqual([false, 0]);
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');
    expect(textIn(app, 'homework-overview-left')).toBe('Осталось 2 из 2');
    // Nothing has failed: neither «1 фото не загружено» nor «Загрузить», and the ✕ is there.
    expect([hasTestId(app, 'homework-photos-waiting'), hasTestId(app, 'homework-photos-with-teacher-at')]).toEqual([false, false]);
    expect(app.screen.getAllByLabelText(/^Удалить фото 1 из 1/)).toHaveLength(1);
    // Left and come back, it is where it was, and the row says that it has not gone.
    await app.open('/student/homeworks');
    expect(textIn(app, 'homework-card-hw_orphan_1')).toContain('фото не сдано');
    await app.open('/student/homeworks/hw_orphan_1');
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');

    await handOver(app);
    expect(said().filter((text) => /Сдано|Фото/.test(text))).toEqual(['Фото добавлены', 'Сдано']);
    expect([photosOf(app, 'hw_orphan_1'), checksOf(app, 'hw_orphan_1').length]).toEqual([1, 0]);
    expect(textIn(app, 'homework-hand-in')).toBe('Добавить фото');
    expect(textIn(app, 'homework-overview-left')).toBe('Сдано, ждёт проверки');
    expect(hasTestId(app, 'homework-by-teacher')).toBe(false);
    expect(textIn(app, 'homework-photos-with-teacher-at')).toMatch(/^Сдано сегодня, \d\d:\d\d$/);
    await app.open('/student/homeworks');
    expect(textIn(app, 'homework-card-hw_orphan_1')).toContain('сдано, ждёт проверки');
  });

  // Лев, Кирилл, round 9: the photo he had sent had the ✕ of a draft, and «вернуть не получится» did not say that the hand-in goes with it.
  it('what the teacher has: no ✕ on its tile, and the question in the open photo says what it means', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks/hw_orphan_1', consents: 'fixtures' });
    await attach(app);
    await handOver(app);
    expect(app.screen.queryAllByLabelText(/^Удалить фото/)).toHaveLength(0);
    await attach(app, 2);
    // Over it, under «Ещё не сдано», what waits for the press; that one has its ✕, and the question that says what it costs (round 10).
    expect(textIn(app, 'homework-photos-not-sent')).toBe('Ещё не сдано');
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');
    await app.rntl.fireEvent.press(app.screen.getAllByLabelText(/^Удалить фото 1 из 1/)[0]!);
    await app.settle();
    expect(textIn(app, 'homework-photo-delete')).toContain('Вернуть его не получится');
    await tap(app, 'button:Убрать');
    await wait(app, 1_000, 'the question has gone');
    expect([hasTestId(app, 'homework-photo-delete'), hasTestId(app, 'homework-photos-not-sent')]).toEqual([false, false]);

    await app.rntl.fireEvent.press(app.screen.getAllByLabelText(/^Открыть фото 1 из 1/)[0]!);
    await app.settle();
    await app.rntl.fireEvent.press(app.screen.getAllByLabelText(/^Удалить фото 1 из 1/)[0]!);
    await app.settle();
    expect(seen(app)).toContain('Учитель его уже видит. Без него ДЗ снова будет не сдано');
  });

  // Даша, Кирилл, round 9: «Включить и проверить нейросетью · 3 фото» right over «Сдать на проверку · 1 фото».
  it('with a shot under photos the teacher has, there is one way to hand it in; then the link is there again', async () => {
    const app = await visit({
      as: KIRILL,
      url: OPEN,
      consents: 'fixtures',
      arrange: ({ mock }) => void mock.backend.consent.record({ studentId: 'usr_kirill', givenBy: 'student', signerName: 'Кирилл Зайцев', aiAllowed: false }),
    });
    await attach(app);
    expect(textIn(app, 'homework-ai-turn-on')).toBe('Включить и проверить нейросетью');
    await handOver(app);
    await attach(app, 2);
    expect([hasTestId(app, 'homework-ai-turn-on'), textIn(app, 'homework-check-start')]).toEqual([false, 'Сдать на проверку · 1 фото']);
    await handOver(app);
    expect(textIn(app, 'homework-ai-turn-on')).toBe('Включить и проверить нейросетью');
  });

  it('photos that lay there unsent when it was switched off are of that day, and nothing is claimed of a hand-in', async () => {
    const off: Parameters<typeof visit>[0]['arrange'] = ({ mock }) => void mock.backend.consent.record({ studentId: 'usr_polina', givenBy: 'student', signerName: 'Полина Морозова', aiAllowed: false });
    const aged: typeof off = (kit) => {
      const { homeworkPhotos } = kit.mock.backend.store;
      for (const photo of homeworkPhotos.by('assignmentId', 'hw_polina_limit')) homeworkPhotos.update(photo.id, { createdAt: new Date(Date.parse(T0) - 2 * 24 * 60 * 60_000).toISOString() });
      off?.(kit);
    };
    const app = await visit({ as: 'polina@example.com', url: '/student/homeworks/hw_polina_limit', consents: 'fixtures', arrange: aged });
    expect(textIn(app, 'homework-photos-with-teacher-at')).toMatch(/^Фото \d+ [а-я]+/);
  });

  // The review of round 9: with the AI on a shot nobody had sent stood like one the server has.
  it('a shot that is on the phone alone says so as soon as it is not held any more', async () => {
    const answerOf = (aiAllowed: boolean) => ({ studentId: 'usr_kirill', givenBy: 'student' as const, signerName: 'Кирилл Зайцев', aiAllowed });
    const app = await kirill(OPEN, ({ mock }) => void mock.backend.consent.record(answerOf(false)));
    await attach(app);
    expect(hasTestId(app, 'homework-photos-waiting')).toBe(false);
    app.mock.backend.consent.record(answerOf(true));
    await app.open('/student/homeworks');
    await app.open(OPEN);
    await wait(app, 2_000, 'read again');
    expect(textIn(app, 'homework-photos-waiting')).toBe('1 фото не загруженоЗагрузить');
  });

  it('closed in the crop window, the whole shot waits on the phone: it is not handed in behind his back', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks', consents: 'fixtures' });
    await app.open('/student/homeworks/hw_orphan_1');
    await tap(app, '#homework-hand-in');
    device().picker.nextAssets = [shot(1)];
    await tap(app, '#photo-source-library');
    for (let step = 0; step < 12 && !hasTestId(app, 'photo-crop-done'); step += 1) await app.advance(250);
    await app.rntl.act(async () => app.router.back());
    await wait(app, 3_000, 'the page has gone');
    expect(photosOf(app, 'hw_orphan_1')).toBe(0);
    await app.open('/student/homeworks/hw_orphan_1');
    expect(textIn(app, 'homework-check-start')).toBe('Сдать на проверку · 1 фото');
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
    // The first thing on the page; «решение проверит учитель» does not stand under it (round 10).
    expect(textIn(app, 'homework-reviewed')).toBe('Учитель проверил решениеПеререшать: 120');
    expect([hasTestId(app, 'homework-by-teacher'), hasTestId(app, 'homework-check-result')]).toEqual([false, false]);
    // The line opens the number, and under its statement stands «Спросить учителя». The page has opened it itself: the press was answered by nothing.
    const parts = () => (byTestId(app, 'number-card-120') as HostNode).children.length;
    const before = parts();
    await tap(app, '#homework-reviewed-redo');
    expect(parts()).toBe(before + 1);
    await wait(app, 2_000, 'the ring has gone');
    expect(parts()).toBe(before);
    await showHomeworkNumber(app, '118');
    await tap(app, '#homework-reviewed-redo');
    expect(hasTestId(app, 'number-ask-120')).toBe(true);
    expect(textIn(app, 'homework-hand-in')).toBe('Сдать фото');
    expect(seen(app)).not.toContain('ждёт проверки');
  });

  // Даша, round 9: over the same two photos the page said «Сдать на проверку · 2 фото» with the AI on.
  it('… and the page is the same with the AI on; his word stands until the new photo is handed in', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks/hw_orphan_checked', consents: 'all' });
    expect(textIn(app, 'homework-reviewed')).toBe('Учитель проверил решениеПеререшать: 120');
    expect([hasTestId(app, 'homework-check-start'), textIn(app, 'homework-hand-in')]).toEqual([false, 'Сдать фото']);
    // Артём, round 10: with the first shot what was to be solved again was gone.
    await attach(app);
    expect([textIn(app, 'homework-reviewed'), textIn(app, 'homework-check-start')]).toEqual(['Учитель проверил решениеПеререшать: 120', 'Сдать на проверку · 3 фото']);
    await tap(app, '#homework-check-start');
    await app.advance(1_500);
    expect(hasTestId(app, 'homework-reviewed')).toBe(false);
  });

  it('switched off while the page was open: said once and quietly, not «ДЗ не сдано»', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/homeworks/hw_artem_sent', consents: 'fixtures' });
    // Under «сдано, ждёт проверки» the button does not say that it is still to be handed in.
    expect(textIn(app, 'homework-check-start')).toBe('Проверить нейросетью');
    // In time, and its deadline is over: not a word of red.
    expect(textIn(app, 'homework-overview-left')).toBe('Сдано, ждёт проверки');
    // The square of the outlined tiles stands only where a tile is outlined: here it read as a box nobody had ticked.
    expect(hasTestId(app, 'waiting-glyph')).toBe(false);
    expect(seen(app)).not.toContain('просрочено');
    app.mock.backend.consent.record({ studentId: 'usr_artem', givenBy: 'school', signerName: 'Анна Петрова', aiAllowed: false, reason: 'under-age' });
    await tap(app, '#homework-check-start');
    await wait(app, 2_000, 'refused');
    expect(textIn(app, 'homework-check-refused')).toContain('решение проверит учитель');
    expect(hasTestId(app, 'homework-check-start-error')).toBe(false);
    // His photos are with the teacher: who looks at them is said by the headline and by the refusal.
    expect(hasTestId(app, 'homework-by-teacher')).toBe(false);
    expect(textIn(app, 'homework-hand-in')).toBe('Добавить фото');
  });
});

describe('handed in stays handed in (100 §3.1, CORRECTION)', () => {
  const SASHA = 'sasha@example.com';
  const HW = 'hw_sasha_open';

  it('the AI turned on in the profile takes nothing back: the row, the page and what its button does', async () => {
    const app = await visit({ as: SASHA, url: `/student/homeworks/${HW}`, consents: 'fixtures' });
    await attach(app);
    await handOver(app);
    expect(textIn(app, 'homework-overview-left')).toBe('Сдано, ждёт проверки');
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
    expect(textIn(app, 'homework-overview-left')).toBe('Сдано, ждёт проверки');
    expect(textIn(app, 'homework-check-start')).toBe('Проверить нейросетью');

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
    await handOver(app);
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
    const app = await kirill('/student/lesson');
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
    const app = await kirill('/student/lesson');
    await takeShot(app);
    await tap(app, '#lesson-preview-send');
    await answer(app, 'allow');
    expect(seen(app)).toContain('Проверяется…');
    expect(submissions(app)).toHaveLength(1);
  });

  it('«Отправить ещё раз» asks beside the page, and the same shots go', async () => {
    const app = await kirill('/student/lesson');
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
    const app = await visit({ as: KIRILL, url: '/student/lesson', consents, arrange: () => passEntry('usr_kirill') });
    const lesson = await lessonOf(app);
    // Nobody else draws: the tree settles at once, and the line that goes by itself is still there to be read.
    app.mock.controls.set('boardScript', false);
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
