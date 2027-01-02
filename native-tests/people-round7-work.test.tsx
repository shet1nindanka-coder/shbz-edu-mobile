// What the pupils of the seventh walk of the test people stumbled over between a lesson and a homework: a number counted in one and silent
// in the other, a red mark nobody explained, a mistake that was gone with the next photo, a homework that forgot the number he was at.
// Driven through the UI against the in-process mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, tap, visibleText, visit, wait } from './support/drive';
import { device } from './support/fakes';
import type { AppHandle, LaunchOptions } from './support/launch';
import { keepPickedPhotosWhole, showHomeworkNumber } from './support/student';
import { all, isHidden, textOf, type HostNode } from './support/tree';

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
// A phone, not a simulator: that one has no camera at all.
jest.mock('expo-device', () => ({ ...(jest.requireActual('expo-device') as object), isDevice: true }));

const DASHA = 'dasha@example.com';
const SOFIA = 'sofia@example.com';
const MINUTE = 60_000;
const photo = { uri: 'file:///data/user/0/cache/ImagePicker/solution-1.jpg', name: 'solution-1.jpg', mimeType: 'image/jpeg' as const, size: 240_000 };

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const go = async (app: AppHandle, url: string) => {
  await app.rntl.act(async () => app.router.navigate(url as never));
  await app.settle();
};
/** One photo through the sheet that is open, and the hand-in; the check has ended after it. */
const handIn = async (app: AppHandle, after = 60_000) => {
  await tap(app, '#homework-hand-in');
  device().picker.nextAssets = [photo];
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photo has arrived');
  await tap(app, '#homework-check-start');
  if (after > 0) await wait(app, after, 'the check has ended');
};

type Arrange = NonNullable<LaunchOptions['arrange']>;
type Store = Parameters<Arrange>[0]['mock']['backend']['store'];
const numberId = (store: Store, label: string) => store.numbers.all().find((row) => row.number === label)!.id;
/** The mark of a number, as a teacher or a homework sets it. */
const mark = (store: Store, studentId: string, label: string, status: 'RED' | 'GREEN' | 'YELLOW' | null, ago = 25 * MINUTE) => {
  const homeworkNumberId = numberId(store, label);
  const at = new Date(Date.now() - ago).toISOString();
  const row = store.statuses.by('studentId', studentId).find((entry) => entry.homeworkNumberId === homeworkNumberId);
  if (row) store.statuses.update(row.id, { status, statusChangedAt: at, updatedAt: at });
  else store.statuses.insert({ id: `st_${studentId}_${label}`, studentId, homeworkNumberId, status, note: null, deadlineAt: null, createdAt: at, statusChangedAt: at, updatedAt: at });
};
/** One more number of a homework. */
const add = (store: Store, assignmentId: string, label: string) => {
  const [first] = store.homeworkNumbers.by('assignmentId', assignmentId);
  store.homeworkNumbers.insert({ ...first!, id: `ai_${assignmentId}_${label}`, assignmentId, homeworkNumberId: numberId(store, label) });
};
const latestSubmission = (store: Store, itemLabel: string, studentId: string) => {
  const participants = new Set(store.participants.all().filter((row) => row.studentId === studentId).map((row) => row.id));
  const item = store.lessonItems.all().filter((row) => participants.has(row.participantId) && row.homeworkNumberId === numberId(store, itemLabel)).at(-1)!;
  return [...store.submissions.by('itemId', item.id)].sort((left, right) => left.submittedAt.localeCompare(right.submittedAt)).at(-1)!;
};
const isRedChip = (app: AppHandle, label: string) => all(byTestId(app, `number-card-${label}`) as HostNode, (node) => node.type === 'Text' && textOf(node) === 'не решено').length > 0;

describe('a number counted in a homework and handed in on the lesson (Софья)', () => {
  const ofBoth: Arrange = ({ mock }) => add(mock.backend.store, 'hw_sofia_1', '204');

  it('its homework says so without «Занятие» having been opened, and names the lesson', async () => {
    const app = await visit({ as: SOFIA, url: '/student/homeworks/hw_sofia_1', arrange: ofBoth });
    await showHomeworkNumber(app, '204');
    expect(textIn(app, 'number-lesson-word-204')).toMatch(/^Сдано на занятии сегодня в \d\d:\d\d, решение не разобрали: проверит учитель$/);
  });

  it('a check that runs on the lesson is «Проверяется…» there, and its end is followed', async () => {
    const app = await visit({
      as: SOFIA,
      url: '/student/homeworks/hw_sofia_1',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        add(store, 'hw_sofia_1', '204');
        store.submissions.update(latestSubmission(store, '204', 'usr_sofia').id, { status: 'CHECKING', verdict: null, submittedAt: new Date(Date.now() - 5_000).toISOString() });
      },
    });
    await showHomeworkNumber(app, '204');
    expect(textIn(app, 'number-lesson-word-204')).toBe('Проверяется…');
    const { store } = app.mock.backend;
    const { id } = latestSubmission(store, '204', 'usr_sofia');
    store.submissions.update(id, { status: 'DONE', verdict: 'INCORRECT', comment: 'Знак перед дробью.' });
    await wait(app, 12_000, 'the lesson has been asked');
    expect(textIn(app, 'number-lesson-word-204')).toBe('На занятии: перерешай');
    expect(plain(visibleText(app))).toContain('Знак перед дробью.');
    // One «перерешай» in red is enough.
    expect(isRedChip(app, '204')).toBe(false);
  });

  it('the lesson says that the homework has it, over the button that asks for another photo', async () => {
    const app = await visit({
      as: SOFIA,
      url: '/student/lesson',
      arrange: ({ mock }) => {
        add(mock.backend.store, 'hw_sofia_1', '204');
        mark(mock.backend.store, 'usr_sofia', '204', 'YELLOW', MINUTE);
      },
    });
    await tap(app, '#lesson-tile-204');
    expect(textIn(app, 'lesson-submit-204')).toBe('Сдать другое фото');
    expect(textIn(app, 'lesson-solved-in-homework-204')).toBe('В ДЗ уже засчитан. Отметку за занятие поставит учитель');
    await tap(app, '#lesson-tile-312');
    expect(hasTestId(app, 'lesson-solved-in-homework-312')).toBe(false);
    // Taken without a check: who looks at it, and not a word of the checks — of «закончились на сегодня» she thought there was no use to hand the
    // homework in; the reason may be any of three by now (100 §3.1).
    expect(textIn(app, 'lesson-outcome-312')).toBe('Проверит учитель');
    expect(hasTestId(app, 'lesson-comment-312')).toBe(false);
    await go(app, '/student/numbers/312');
    expect(plain(visibleText(app))).not.toContain('закончились');
  });
});

describe('a check that broke off on the lesson (Полина)', () => {
  it('says what can be done there, on the card and on the page of the number; the homework is silent about it', async () => {
    const app = await visit({
      as: SOFIA,
      url: '/student/lesson',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        add(store, 'hw_sofia_1', '204');
        store.submissions.update(latestSubmission(store, '204', 'usr_sofia').id, { status: 'FAILED', verdict: null, error: 'timeout' });
      },
    });
    await tap(app, '#lesson-tile-204');
    expect(textIn(app, 'lesson-check-error-204')).toBe('Проверка не закончилась. Сдай фото ещё раз');
    expect(textIn(app, 'lesson-submit-204')).toBe('Пересдать');
    await go(app, '/student/numbers/204');
    expect(textIn(app, 'number-lesson-word')).toBe('Проверка не закончилась. Сдай фото ещё раз');
    await go(app, '/student/homeworks/hw_sofia_1');
    await showHomeworkNumber(app, '204');
    expect(hasTestId(app, 'number-lesson-word-204')).toBe(false);
  });
});

describe('red that is of earlier work (Кирилл, Даша)', () => {
  it('is explained in an overdue homework too', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/student/homeworks/hw_kirill_overdue1', arrange: ({ mock }) => mark(mock.backend.store, 'usr_kirill', '204', 'RED', 12 * 24 * 60 * MINUTE) });
    const hint = textIn(app, 'homework-hint');
    expect(hint).toMatch(/^Ещё можно сдать, учитель увидит, что позже/);
    expect(hint).toMatch(/Отметки — с прошлых работ$/);
  });

  // The homework was given two days ago.
  it.each([
    ['is not shown when it is older than the homework (102 · 2.9)', 3, false],
    ['is told of a number another work has judged since, when the last photo did not hold it', 1, true],
  ])('%s', async (_, days, isShown) => {
    const app = await visit({
      as: SOFIA,
      url: '/student/homeworks/hw_sofia_1',
      arrange: ({ mock }) => {
        mark(mock.backend.store, 'usr_sofia', '310', 'RED', days * 24 * 60 * MINUTE);
        mock.controls.set('nextCheckOutcome', { kind: 'verdicts', verdicts: ['CORRECT'] });
      },
    });
    await showHomeworkNumber(app, '308');
    await handIn(app);
    const [left] = ['308', '310'].filter((label) => new RegExp(`Ещё сдать: .*${label}`).test(textIn(app, 'homework-check-result')));
    expect(left).toBe('310');
    await showHomeworkNumber(app, '310');
    // One line (round 10): two grey ones under a red tile were a paragraph.
    expect(textIn(app, 'number-left-310')).toBe(isShown ? 'Ещё не сдан. Отметка — с прошлой работы' : 'Ещё не сдан');
    expect(isRedChip(app, '310')).toBe(isShown);
    // There is nothing to be done again in it: the list said «перерешать», and inside stood «Ещё сдать: 310» (Даша, the last look).
    await go(app, '/student');
    expect(textIn(app, 'home-upcoming-card-hw_sofia_1')).not.toContain('перерешать');
    // Marked by the teacher since: that is of this homework.
    mark(app.mock.backend.store, 'usr_sofia', '310', null, 0);
    await app.rntl.act(async () => void app.queryClient.invalidateQueries());
    await go(app, '/student/homeworks/hw_sofia_1');
    mark(app.mock.backend.store, 'usr_sofia', '310', 'RED', 0);
    await app.rntl.act(async () => void app.queryClient.invalidateQueries());
    await app.settle();
    await showHomeworkNumber(app, '310');
    expect(textIn(app, 'number-card-310')).not.toContain('с прошлой работы');
    await go(app, '/student');
    expect(textIn(app, 'home-upcoming-card-hw_sofia_1')).toContain('перерешать');
  });
});

describe('a number that is solved after all (Артём)', () => {
  const solve = async (answer: string | null, comment: string) => {
    const app = await visit({
      as: DASHA,
      url: '/student/homeworks/hw_dasha_first',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const [check] = store.homeworkChecks.by('assignmentId', 'hw_dasha_first');
        const row = store.homeworkCheckResults.all().find((entry) => entry.checkId === check!.id && entry.homeworkNumberId === numberId(store, '113'))!;
        store.homeworkCheckResults.update(row.id, { recognizedAnswer: answer, comment });
        mark(store, 'usr_dasha', '112', 'GREEN');
        mock.controls.set('nextCheckOutcome', { kind: 'verdicts', verdicts: ['CORRECT'] });
      },
    });
    await showHomeworkNumber(app, '113');
    const before = textIn(app, 'check-result-113');
    await handIn(app);
    return { app, before, after: textIn(app, 'check-result-113') };
  };

  it('keeps what was wrong the time before: the answer he had given and the remark', async () => {
    const { before, after } = await solve('x = -2; x = 6', 'Пересчитай внимательнее.');
    expect(before).toBe('Автопроверка: перерешайТвой ответ на фото: x = -2; x = 6Пересчитай внимательнее.');
    expect(after).toBe('Автопроверка: верно, но не с первого разаВ прошлый раз — твой ответ: x = -2; x = 6Пересчитай внимательнее.');
  });

  it('has no dot without a word beside it: it was taken for something not read yet (Мария)', async () => {
    const hasMark = (app: AppHandle, label: string) => all(byTestId(app, `number-card-${label}`) as HostNode, (node) => node.props.testID === 'number-status-mark').length > 0;
    const app = await visit({ as: 'maria@example.com', url: '/student/numbers/302' });
    await tap(app, '#number-homework');
    await showHomeworkNumber(app, '302');
    expect(textIn(app, 'check-result-302')).toMatch(/^Автопроверка: верно, но не с первого раза/);
    expect(hasMark(app, '302')).toBe(false);
    // Said by the line under the statement, it is not said beside the number as well (round 10).
    await showHomeworkNumber(app, '301');
    expect(textIn(app, 'check-result-301')).toBe('Автопроверка: верно');
    expect([hasMark(app, '301'), hasTestId(app, 'number-status-301')]).toEqual([false, false]);
  });

  it('without an answer the remark says when it was', async () => {
    const { after } = await solve(null, 'Пересчитай внимательнее.');
    expect(after).toBe('Автопроверка: верно, но не с первого разаВ прошлый раз: Пересчитай внимательнее.');
  });

  it('one red number says «перерешай» once in red: the label beside it is left to its name (Даша)', async () => {
    const app = await visit({ as: DASHA, url: '/student/homeworks/hw_dasha_first' });
    await showHomeworkNumber(app, '113');
    expect(isRedChip(app, '113')).toBe(false);
    expect(all(byTestId(app, 'number-card-113') as HostNode, (node) => /113.*не решено/i.test(String(node.props.accessibilityLabel ?? ''))).length).toBeGreaterThan(0);
  });
});

describe('a number the teacher has looked at (Саша)', () => {
  it('says so, and what he wants', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/homeworks/hw_ilya_uncertain', arrange: ({ mock }) => mark(mock.backend.store, 'usr_ilya', '211', 'RED') });
    await showHomeworkNumber(app, '211');
    expect(textIn(app, 'check-result-211')).toBe('Учитель посмотрел: перерешай');
    expect(isRedChip(app, '211')).toBe(false);
  });

  it('on a phone that sees the check for the first time the page is drawn once, with what he has marked', async () => {
    const said: string[] = [];
    const app = await visit({
      as: 'ilya@example.com',
      url: '/student/lesson',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        mark(store, 'usr_ilya', '211', 'RED');
        // The bell of another phone has not told of that check: nothing of it is kept here.
        store.notifications.deleteWhere((row) => row.userId === 'usr_ilya');
      },
    });
    await app.rntl.act(async () => app.router.navigate('/student/homeworks/hw_ilya_uncertain' as never));
    for (let step = 0; step < 200; step++) {
      await app.advance(20);
      const line = hasTestId(app, 'homework-check-result') ? textIn(app, 'homework-check-result') : hasTestId(app, 'homework-numbers') ? 'the page without it' : null;
      if (line !== null && line !== said.at(-1)) said.push(line);
    }
    expect(said).toHaveLength(1);
    expect(said[0]).toContain('Перерешать: 211');
  });
});

describe('the list of homeworks', () => {
  it('tells the one to be redone from the one not begun, before it is opened and after (Даша, Артём)', async () => {
    const app = await visit({ as: DASHA, url: '/student' });
    expect(textIn(app, 'home-upcoming-card-hw_dasha_first')).toContain('перерешать');
    await go(app, '/student/homeworks');
    expect(textIn(app, 'homework-card-hw_dasha_first')).toMatch(/перерешать.*до /);
    await tap(app, '#homework-card-hw_dasha_first');
    await tap(app, '#detail-app-bar-back');
    expect(textIn(app, 'homework-card-hw_dasha_first')).toContain('перерешать');
  });

  it('left on «Выполненные», it is on «Активные» after a homework of those was opened over it; a done one leaves him there (Кирилл)', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/homeworks' });
    const isShown = (id: string) => hasTestId(app, `homework-card-${id}`);
    await tap(app, '#homework-card-hw_ilya_today');
    await tap(app, '#detail-app-bar-back');
    const done = app.mock.backend.store.homeworks.all().find((row) => row.studentId === 'usr_ilya' && row.id === 'hw_ilya_done')!;
    await tap(app, 'Выполненные');
    expect(isShown(done.id)).toBe(true);
    await tap(app, `#homework-card-${done.id}`);
    await tap(app, '#detail-app-bar-back');
    expect(isShown(done.id)).toBe(true);
    // From the bell: over the tabs, on top of this page.
    await app.rntl.act(async () => app.router.push('/student/homeworks/hw_ilya_today' as never));
    await app.settle();
    await tap(app, '#detail-app-bar-back');
    expect(isShown('hw_ilya_today')).toBe(true);
    expect(isShown(done.id)).toBe(false);
  });
});

describe('a homework remembers the number he has stopped at (Даша)', () => {
  it('whichever way it is opened again, until another homework is; a result he comes for wins', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/homeworks/hw_ilya_open' });
    const labels = all(root(app), (node) => /^homework-overview-tile-/.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.testID).replace('homework-overview-tile-', ''));
    const shown = () => labels.filter((label) => hasTestId(app, `number-card-${label}`));
    const [usual] = shown();
    const other = labels.filter((label) => label !== usual).at(-1)!;
    await tap(app, `#homework-overview-tile-${other}`);
    expect(shown()).toEqual([other]);
    await tap(app, '#dock-theory');
    await tap(app, '#dock-homeworks');
    await tap(app, '#homework-card-hw_ilya_open');
    expect(shown()).toEqual([other]);
    // From the calendar, too.
    await go(app, '/student');
    await go(app, '/student/homeworks/hw_ilya_open');
    expect(shown()).toEqual([other]);
    // The number of a link counts for more.
    await go(app, '/student');
    await go(app, `/student/homeworks/hw_ilya_open?number=${usual}`);
    expect(shown()).toEqual([usual]);
    // Another homework in between: this one opens at its usual number.
    await tap(app, `#homework-overview-tile-${other}`);
    await go(app, '/student/homeworks/hw_ilya_today');
    await go(app, '/student/homeworks/hw_ilya_open');
    expect(shown()).toEqual([usual]);
  });
});
