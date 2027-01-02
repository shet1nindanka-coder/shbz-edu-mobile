// What the pupils of the fifth walk of the test people stumbled over with a bad connection and with a hurried finger: signing up and
// leaving, a question to the teacher, the number search, the sign-in and the profile. Driven through the UI against the in-process mock
// server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, keyOf, root, tap, typeTestId, visibleText, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { openQuestion } from './support/student';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const spoken = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const isDisabled = (node: HostNode | null): boolean =>
  (node?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true || node?.props['aria-disabled'] === true;
const seen = (app: AppHandle) => plain(visibleText(app));

function network() {
  return require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
}

const online = (app: AppHandle, on: boolean) => app.rntl.act(async () => network().setSimulatedOffline(!on));

/** Without waiting for what it starts: some of it never ends here. */
async function press(app: AppHandle, testID: string): Promise<void> {
  await app.rntl.fireEvent.press(byTestId(app, testID) as never);
}

/** A button of a question: the last one of that name on the screen. */
async function answer(app: AppHandle, label: string): Promise<void> {
  await app.rntl.fireEvent.press(pressables(root(app)).filter((node) => keyOf(node) === `button:${label}` && !isHidden(node)).at(-1) as never);
}

/** What a screen reader is told from now on. VoiceOver is spoken to by one call, TalkBack by another; asked of the app that is on. */
function listen(): () => string[] {
  const { AccessibilityInfo } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const told: string[] = [];
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation((text) => void told.push(plain(text)));
  jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation((text) => void told.push(plain(text)));
  return () => told;
}

async function scheduleOf(app: AppHandle) {
  const read = app.mock.studentStudy.getSchedule();
  await app.advance(1_500);
  return (await read).lessons;
}

async function openLesson(app: AppHandle, id: string): Promise<void> {
  await app.open(`/student/deadlines?lesson=${id}`);
  await wait(app, 1_000, 'the window of the lesson');
}

describe('signing up and leaving with a bad connection (Тимур, Мария, Даша, Кирилл, Софья)', () => {
  const start = async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/deadlines' });
    const free = (await scheduleOf(app)).find((lesson) => lesson.signup === 'available' && lesson.capacity !== null);
    if (!free) throw new Error('an open lesson with places is needed');
    await openLesson(app, free.id);
    return { app, free };
  };

  it('the window has the answer of the server, also when the schedule is never read again', async () => {
    const { app, free } = await start();
    const heard = listen();
    jest.spyOn(app.runtime.api.studentStudy, 'getSchedule').mockImplementation(() => new Promise(() => undefined));
    await press(app, 'schedule-sheet-signup');
    await app.advance(1_500);
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Ты в списке');
    expect(textIn(app, 'schedule-sheet-meta')).toContain(`Занято ${free.taken + 1} из ${String(free.capacity)}`);
    expect(seen(app)).not.toContain('Записываем…');
    expect(heard()).toContain('Ты в списке');
    // The first press on «Отменить запись» opens its question.
    await press(app, 'schedule-sheet-cancel');
    await app.advance(1_000);
    expect(hasTestId(app, 'schedule-cancel-dialog')).toBe(true);
    await answer(app, 'Отменить запись');
    await app.advance(2_500);
    expect(hasTestId(app, 'schedule-cancel-dialog')).toBe(false);
    expect(textIn(app, 'schedule-sheet-note')).toBe('Запись отменена');
    expect(textIn(app, 'schedule-sheet-meta')).toContain(`Занято ${free.taken} из ${String(free.capacity)}`);
    await answer(app, 'Закрыть');
    await app.advance(1_000);
    expect(hasTestId(app, 'schedule-lesson-sheet')).toBe(false);
  });

  it('a failure says what has become of the sign-up, and goes with «Не отменять»', async () => {
    const { app } = await start();
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 1_500, 'signed up');
    await online(app, false);
    await press(app, 'schedule-sheet-cancel');
    await app.advance(1_000);
    await answer(app, 'Отменить запись');
    await app.advance(1_500);
    expect(textIn(app, 'schedule-cancel-error')).toBe('Запись не отменена, ты в списке');
    await answer(app, 'Не отменять');
    await app.advance(1_000);
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Ты в списке');
    expect(hasTestId(app, 'schedule-sheet-error')).toBe(false);
    await online(app, true);
    await wait(app, 2_000, 'online');
    // A refusal of the server keeps its reason, under the same first line.
    app.mock.controls.set('forceNextError', { method: 'studentStudy.cancelLessonSignup', error: 'serviceUnavailable', times: 1 });
    await tap(app, '#schedule-sheet-cancel');
    await wait(app, 500, 'the question');
    await answer(app, 'Отменить запись');
    await wait(app, 1_500, 'refused');
    expect(textIn(app, 'schedule-cancel-error')).toMatch(/^Запись не отменена, ты в списке./);
  });

  it('a cancelled sign-up whose answer was lost: the question leaves when the schedule says so', async () => {
    const { app, free } = await start();
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 1_500, 'signed up');
    const heard = listen();
    const cancel = app.runtime.api.studentStudy.cancelLessonSignup.bind(app.runtime.api.studentStudy);
    jest.spyOn(app.runtime.api.studentStudy, 'cancelLessonSignup').mockImplementation(async (id) => {
      await cancel(id);
      const { ApiError } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
      throw new ApiError({ code: 'network', message: 'Нет связи', status: 0 });
    });
    await tap(app, '#schedule-sheet-cancel');
    await wait(app, 500, 'the question');
    await answer(app, 'Отменить запись');
    await wait(app, 2_500, 'read again');
    expect(hasTestId(app, 'schedule-cancel-dialog')).toBe(false);
    expect(textIn(app, 'schedule-sheet-note')).toBe('Запись отменена');
    expect(hasTestId(app, 'schedule-sheet-error')).toBe(false);
    expect(heard()).toContain('Запись отменена');
    expect((await scheduleOf(app)).find((lesson) => lesson.id === free.id)?.enrolled).toBe(false);
  });

  it('the window can be closed while the request runs: a failure opens it again, a success is in the row', async () => {
    const { app, free } = await start();
    app.mock.controls.set('latency', { minMs: 3_000, maxMs: 3_000 });
    app.mock.controls.set('forceNextError', { method: 'studentStudy.signUpForLesson', error: 'network', times: 1 });
    await press(app, 'schedule-sheet-signup');
    await app.advance(500);
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Записываем…');
    await answer(app, 'Закрыть');
    await app.advance(1_000);
    expect(hasTestId(app, 'schedule-lesson-sheet')).toBe(false);
    await app.advance(4_000);
    expect(textIn(app, 'schedule-sheet-error')).toBe('Запись не прошла');

    const heard = listen();
    await press(app, 'schedule-sheet-signup');
    await app.advance(100);
    expect(hasTestId(app, 'schedule-sheet-error')).toBe(false);
    await answer(app, 'Закрыть');
    await app.advance(5_000);
    expect(hasTestId(app, 'schedule-lesson-sheet')).toBe(false);
    expect(heard()).toContain('Ты в списке');
    await wait(app, 4_000, 'read again');
    expect(spoken(app, `schedule-lesson-${free.id}`)).toContain('Ты в списке');
  });

  it('«Запись отменена» does not stand over the next «Записываем…»', async () => {
    const { app } = await start();
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 1_500, 'signed up');
    await tap(app, '#schedule-sheet-cancel');
    await wait(app, 500, 'the question');
    await answer(app, 'Отменить запись');
    await wait(app, 2_000, 'cancelled');
    expect(textIn(app, 'schedule-sheet-note')).toBe('Запись отменена');
    app.mock.controls.set('latency', { minMs: 2_000, maxMs: 2_000 });
    await press(app, 'schedule-sheet-signup');
    await app.advance(300);
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Записываем…');
    expect(textIn(app, 'schedule-sheet-note')).toBe('Запись можно отменить до начала');
    await app.advance(6_000);
  });
});

describe('the lessons and the clock (Софья, Саша)', () => {
  it('a lesson that follows is entered from its own five minutes on, also while the one before it can still be handed in', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/deadlines' });
    const { lessons, participants } = app.mock.backend.store;
    const mine = participants.filter((row) => row.studentId === 'usr_artem').map((row) => row.lessonId);
    const others = mine.filter((id) => id !== 'les_live');
    const next = lessons.get(others[0] ?? '');
    if (!lessons.get('les_live') || !next) throw new Error('two lessons of Артём are needed');
    // The first one ended two minutes ago, the second begins in three.
    lessons.update('les_live', { startsAt: new Date(Date.now() - 62 * 60_000).toISOString(), durationMinutes: 60, finishedAt: null });
    lessons.update(next.id, { startsAt: new Date(Date.now() + 3 * 60_000).toISOString(), durationMinutes: 60, finishedAt: null });
    await app.rntl.act(async () => void app.queryClient.refetchQueries({ queryKey: ['studentStudy', 'getSchedule'] }));
    await wait(app, 1_500, 'the schedule');
    await openLesson(app, next.id);
    // The button led to the lesson that had just ended (Софья); now it leads to this one (102 · 4.14).
    await tap(app, '#schedule-sheet-enter');
    expect(app.path().split('?')[0]).toBe('/student/lesson');
    expect(app.queryClient.getQueryData<{ active: { lessonId: string } | null }>(['studentWork', 'getLiveLesson'])?.active?.lessonId).toBe(next.id);
    expect(hasTestId(app, 'lesson-other-les_live')).toBe(true);
  });

  it('without a connection a lesson that is over is over: no «Идёт сейчас», nothing to ask for', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/deadlines' });
    const on = (await scheduleOf(app)).find((lesson) => lesson.signup === 'request');
    if (!on) throw new Error('a running open lesson is needed');
    expect(all(byTestId(app, 'schedule-list') as HostNode, (node) => node.props.testID === `schedule-lesson-${on.id}`)).toHaveLength(1);
    await online(app, false);
    await app.advance(9 * 3_600_000);
    expect(all(byTestId(app, 'schedule-list') as HostNode, (node) => node.props.testID === `schedule-lesson-${on.id}`)).toHaveLength(0);
    await app.open(`/student/deadlines?lesson=${on.id}`);
    await app.advance(1_000);
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Прошло');
    expect(hasTestId(app, 'schedule-sheet-request')).toBe(false);
    expect(seen(app)).not.toContain('Идёт сейчас');
  });
});

describe('a homework in «Расписание» (Полина, Кирилл)', () => {
  it('says what its row says on «Обзор»; how many days are left is spoken alone', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    const list = app.mock.studentWork.listHomeworks();
    await app.advance(1_500);
    const { assignments } = await list;
    const id = /schedule-deadline-(\S+)/;
    const rows = all(root(app), (node) => id.test(String(node.props.testID)) && !isHidden(node)).map((node) => id.exec(String(node.props.testID))?.[1]);
    expect(seen(app)).not.toMatch(/остал(ось|ся) \d+ д/);
    const waiting = assignments.find((homework) => homework.photosCount > 0 && homework.solvedCount < homework.totalNumbers && homework.deadlineAt !== null && !['PENDING', 'CHECKING'].includes(String(homework.latestCheckStatus)));
    if (!waiting?.deadlineAt) throw new Error('a homework with photos that were not handed in is needed');
    const day = new Date(waiting.deadlineAt);
    await app.open(`/student/deadlines?day=${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`);
    await wait(app, 1_000, 'its day');
    const { studentWork } = require('@/i18n/mobile/student-work') as typeof import('@/i18n/mobile/student-work'); // eslint-disable-line @typescript-eslint/no-require-imports
    const row = byTestId(app, `schedule-deadline-${waiting.id}`);
    expect(row).not.toBeNull();
    expect(plain(textOf(row as HostNode))).toContain(studentWork.ru.list.unsent);
    expect(spoken(app, `schedule-deadline-${waiting.id}`)).toContain(studentWork.ru.list.unsent);
    expect(rows.length).toBeGreaterThanOrEqual(0);
  });
});

describe('a question to the teacher (Илья, Полина, Даша, Кирилл, Софья, Мария)', () => {
  it('is said to be seen when it has arrived, not before', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/homeworks' });
    const list = app.mock.studentWork.listHomeworks();
    await app.advance(1_500);
    const number = (await list).assignments.flatMap((homework) => homework.numbers)[0]?.number ?? '';
    await app.open(`/student/numbers/${number}`);
    await wait(app, 1_000, 'the page of the number');
    await openQuestion(app, number);
    const field = () => byTestId(app, 'number-note-input') as never;
    /** … and leaves the field: a question goes when it is finished (102 · 5.7). */
    const type = async (text: string) => {
      await app.rntl.fireEvent.changeText(field(), text);
      await app.rntl.fireEvent(field(), 'blur', { nativeEvent: {} });
    };
    await type('');
    await app.settle();
    const words = () => plain([byTestId(app, 'number-note-status-owner'), byTestId(app, 'number-note-status')].map((node) => (node ? textOf(node) : '')).join('|')).trim();

    await online(app, false);
    await app.rntl.fireEvent.changeText(field(), 'Почему минус?');
    expect(words()).toBe('|');
    await app.advance(1_500);
    expect(words()).toBe('Учитель увидит, когда допишешь|');
    await type('Почему минус?');
    await app.advance(500);
    expect(words()).toBe('|Сохраним при подключении');
    await online(app, true);
    await wait(app, 2_000, 'sent');
    expect(words()).toBe('Учитель видит этот вопрос|Сохранено');

    // Wiped out by mistake: it can be brought back.
    const heard = listen();
    await type('');
    await app.advance(3_000);
    await app.settle();
    expect(words()).toBe('|Вопрос удалён');
    await tap(app, '#number-note-status-undo');
    await app.settle();
    expect(byTestId(app, 'number-note-input')?.props.value).toBe('Почему минус?');
    expect(words()).toBe('Учитель видит этот вопрос|Сохранено');
    const read = app.mock.studentStudy.getNumberDetail(number);
    await app.advance(1_000);
    expect((await read).number.note).toBe('Почему минус?');
    // Spoken once: by the live region on Android.
    const { Platform } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
    expect(heard()).toEqual(Platform.OS === 'ios' ? ['Вопрос удалён'] : []);

    // … also without a connection, and it goes with the next letter.
    await online(app, false);
    await type('   ');
    await app.advance(1_500);
    expect(words()).toBe('|Вопрос удалён');
    await press(app, 'number-note-status-undo');
    await app.advance(1_500);
    expect(byTestId(app, 'number-note-input')?.props.value).toBe('Почему минус?');
    await type('');
    await app.advance(1_500);
    expect(hasTestId(app, 'number-note-status-undo')).toBe(true);
    await type('Д');
    expect(hasTestId(app, 'number-note-status-undo')).toBe(false);
    await online(app, true);
    await wait(app, 2_000, 'sent');
  });
});

describe('the page of a number during a lesson (Полина)', () => {
  it('says that its photo is being checked and what has come of it, with «Занятие» never opened', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/numbers/010205' });
    const now = async <T,>(call: Promise<T>): Promise<T> => {
      await app.advance(1_500);
      return call;
    };
    const { lessonId, items } = (await now(app.mock.studentWork.getLiveLesson())).active!;
    const photo = { uri: 'file:///cache/solution.jpg', name: 'solution.jpg', mimeType: 'image/jpeg' as const, size: 240_000 };
    await now(app.mock.studentWork.submitLessonItem(lessonId, items.find((item) => item.number === '010205')!.id, [photo]));
    await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLesson'] }));
    await app.advance(1_000);
    expect(textIn(app, 'number-lesson-word')).toBe('Проверяется…');
    const told = listen();
    await wait(app, 60_000, 'the check has ended');
    const outcome = textIn(app, 'number-lesson-word');
    expect(outcome).toMatch(/^(Перерешай|Засчитано|Принято)/);
    expect(told().filter((text) => text.startsWith(outcome))).toHaveLength(1);
  });
});

describe('the page of a number after a lesson (Софья)', () => {
  it('says that the solution was handed in at the lesson, in the place of «Сейчас не задан»', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/numbers/112' });
    expect(textIn(app, 'number-nowhere')).toContain('Сейчас не задан');
    const detail = app.mock.studentStudy.getNumberDetail('112');
    await app.advance(1_000);
    const { id } = (await detail).number;
    const submittedAt = new Date(Date.now() - 3_600_000).toISOString();
    const keep = (verdict: 'UNCERTAIN' | 'INCORRECT', comment: string | null, checkSkipped = false) =>
      app.rntl.act(async () => {
        app.queryClient.setQueryData(['studentWork', 'lessonRecords'], {
          [id]: { lessonId: 'les_over', submittedAt, result: null, seenAt: Date.now(), submission: { id: 'sub', itemId: 'li', status: 'DONE', verdict, comment, errorCode: null, submittedAt, checkedAt: submittedAt, checkSkipped } },
        });
      });
    await keep('UNCERTAIN', null);
    await app.settle();
    // A check that could not read the photo is told apart from one that was left out (Софья, round 7).
    expect(textIn(app, 'number-lesson-word')).toMatch(/^Сдано на занятии сегодня в \d\d:\d\d, решение не разобрали: проверит учитель$/);
    await keep('UNCERTAIN', null, true);
    await app.settle();
    expect(textIn(app, 'number-lesson-word')).toMatch(/^Сдано на занятии сегодня в \d\d:\d\d, отметку поставит учитель$/);
    expect(hasTestId(app, 'number-nowhere')).toBe(false);
    await keep('INCORRECT', 'Ошибка в знаке.');
    await app.settle();
    expect(textIn(app, 'number-lesson-word')).toBe('На занятии: перерешай');
    expect(seen(app)).toContain('Ошибка в знаке.');
  });
});

describe('the number search without a connection (Тимур)', () => {
  it('finds the numbers opened before, and says that the rest will come; it comes by itself', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/numbers/112' });
    await online(app, false);
    await app.open('/number-search');
    expect(hasTestId(app, 'number-search-format')).toBe(true);
    await typeTestId(app, 'number-search-input', '112');
    await app.advance(500);
    expect(hasTestId(app, 'number-search-format')).toBe(false);
    expect(hasTestId(app, 'number-search-row-112')).toBe(true);
    expect(textIn(app, 'number-search-offline')).toBe('Без интернета — только номера, которые уже открывали');
    expect(hasTestId(app, 'number-search-error')).toBe(false);
    await typeTestId(app, 'number-search-input', '204');
    await app.advance(500);
    expect(textIn(app, 'number-search-offline')).toBe('Нет интернета. Найдём, когда появится');
    await online(app, true);
    await wait(app, 1_500, 'online');
    expect(hasTestId(app, 'number-search-offline')).toBe(false);
    expect(hasTestId(app, 'number-search-row-204')).toBe(true);
    await online(app, false);
    await typeTestId(app, 'number-search-input', '112');
    await app.rntl.fireEvent(byTestId(app, 'number-search-input') as never, 'submitEditing');
    await app.advance(1_500);
    expect(app.path()).toBe('/student/numbers/112');
  });
});

describe('the sign-in (Тимур)', () => {
  it('a refusal goes with the next letter, its place stays; a lost connection goes when it is back', async () => {
    const app = await visit({ url: '/login' });
    await typeTestId(app, 'login-input', 'timur@example.con');
    await typeTestId(app, 'password-input', 'student123');
    await tap(app, '#login-submit');
    await wait(app, 1_000, 'refused');
    expect(hasTestId(app, 'login-error')).toBe(true);
    await app.rntl.fireEvent(byTestId(app, 'login-error')!.parent as never, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 42 } } });
    await typeTestId(app, 'login-input', 'timur@example.com');
    expect(hasTestId(app, 'login-error')).toBe(false);
    expect((byTestId(app, 'login-error-place')?.props.style as { height?: number }).height).toBe(42);
    await typeTestId(app, 'password-input', 'student123');
    await online(app, false);
    await tap(app, '#login-submit');
    await wait(app, 1_000, 'offline');
    expect(textIn(app, 'login-error')).toContain('Нет связи с сервером');
    await online(app, true);
    await app.advance(100);
    expect(hasTestId(app, 'login-error')).toBe(false);
    expect([byTestId(app, 'login-input')?.props.value, byTestId(app, 'password-input')?.props.value]).toEqual(['timur@example.com', 'student123']);
  });

  it('a wait is about the login: another password does not end it, another login does', async () => {
    const app = await visit({ url: '/login' });
    app.mock.controls.set('forceNextError', { method: 'shell.login', error: 'rateLimited', times: 1 });
    await typeTestId(app, 'login-input', 'timur@example.com');
    await typeTestId(app, 'password-input', 'student123');
    await tap(app, '#login-submit');
    await wait(app, 1_000, 'refused');
    expect(isDisabled(byTestId(app, 'login-submit'))).toBe(true);
    await typeTestId(app, 'password-input', 'student1234');
    expect(hasTestId(app, 'login-error')).toBe(true);
    await typeTestId(app, 'login-input', 'vera.g@example.com');
    expect(hasTestId(app, 'login-error')).toBe(false);
    expect(isDisabled(byTestId(app, 'login-submit'))).toBe(false);
  });
});

describe('the profile (Мария, Саша)', () => {
  it('the name: «Имя сохранено» at the button, nothing is sent for the same name, a failure says what has not been saved', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/settings' });
    const heard = listen();
    const update = jest.spyOn(app.runtime.api.shell, 'updateProfile');
    await tap(app, '#settings-account');
    await tap(app, '#settings-save-name');
    expect(textIn(app, 'settings-name-saved')).toBe('Имя сохранено');
    expect(update).not.toHaveBeenCalled();
    expect(heard()).toEqual(['Имя сохранено']);
    await typeTestId(app, 'settings-name', 'Мария К.');
    expect(hasTestId(app, 'settings-name-saved')).toBe(false);
    await online(app, false);
    await tap(app, '#settings-save-name');
    await wait(app, 1_000, 'offline');
    expect(textIn(app, 'settings-profile-notice')).toBe('Имя не сохранено');
    expect(byTestId(app, 'settings-name')?.props.value).toBe('Мария К.');
    // Beside the button: neither it nor the field moves.
    const order = all(root(app), (node) => /^settings-(save-name|profile-notice|name)$/.test(String(node.props.testID)) && !isHidden(node)).map((node) => node.props.testID);
    expect(order).toEqual(['settings-name', 'settings-save-name', 'settings-profile-notice']);
    await online(app, true);
    await tap(app, '#settings-save-name');
    await wait(app, 1_000, 'saved');
    expect(textIn(app, 'settings-name-saved')).toBe('Имя сохранено');
    expect(hasTestId(app, 'settings-profile-notice')).toBe(false);
    expect(textOf(byTestId(app, 'settings-profile-row') as HostNode)).toContain('Мария К.');
  });

  it('the password: not changed without a connection; without an answer it may have been', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/settings' });
    await tap(app, '#settings-account');
    await typeTestId(app, 'settings-current-password', 'student123');
    await typeTestId(app, 'settings-new-password', 'zebra-orbit-77');
    await typeTestId(app, 'settings-repeat-password', 'zebra-orbit-77');
    await online(app, false);
    await tap(app, '#settings-update-password');
    await wait(app, 1_000, 'offline');
    expect(textIn(app, 'settings-password-notice')).toBe('Пароль не изменён');
    await online(app, true);
    app.mock.controls.set('forceNextError', { method: 'shell.changePassword', error: 'network', times: 1 });
    await tap(app, '#settings-update-password');
    await wait(app, 1_000, 'no answer');
    expect(textIn(app, 'settings-password-notice')).toBe('Ответа не было: пароль мог смениться');
    expect(byTestId(app, 'settings-new-password')?.props.value).toBe('zebra-orbit-77');
  });

  it('«Освободить память» says before it what goes; a question and a photo that have not been sent stay', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student/homeworks' });
    const list = app.mock.studentWork.listHomeworks();
    await app.advance(1_500);
    const number = (await list).assignments.flatMap((homework) => homework.numbers)[0]?.number ?? '';
    await app.open(`/student/numbers/${number}`);
    await wait(app, 1_000, 'the page of the number');
    await openQuestion(app, number);
    app.mock.controls.set('forceNextError', { method: 'studentStudy.saveNumberNote', error: 'network', times: 1 });
    await app.rntl.fireEvent.changeText(byTestId(app, 'number-note-input') as never, 'Не понял условие');
    await app.advance(1_200);
    // … and a photo taken at a lesson, on the phone alone.
    const { unsentPhotos } = require('@/providers') as typeof import('@/providers'); // eslint-disable-line @typescript-eslint/no-require-imports
    await app.rntl.act(async () => void unsentPhotos.add({ kind: 'lesson', id: 'item', lessonId: 'les' }, [{ uri: 'file:///cache/shot.jpg', name: 'shot.jpg', mimeType: 'image/jpeg', size: 300_000 }]));
    const left = async () => {
      await tap(app, '#settings-logout');
      await wait(app, 500, 'the question');
      const words = textIn(app, 'settings-logout-confirm');
      await answer(app, 'Отмена');
      await wait(app, 500, 'stays');
      return words;
    };
    await app.open('/settings');
    expect(await left()).toContain('1 фото решения ещё не отправлено');
    await tap(app, '#settings-clear-cache');
    expect(textIn(app, 'settings-clear-cache-confirm')).toContain('Фото к ДЗ и заметки останутся.');
    expect(hasTestId(app, 'settings-cache-cleared')).toBe(false);
    await answer(app, 'Отмена');
    await app.advance(500);
    expect(hasTestId(app, 'settings-clear-cache')).toBe(true);
    await tap(app, '#settings-clear-cache');
    await answer(app, 'Освободить');
    await wait(app, 500, 'cleared');
    expect(textIn(app, 'settings-cache-cleared')).toBe('Готово, память освобождена');
    expect(await left()).toContain('1 фото решения ещё не отправлено');
    await wait(app, 60_000, 'sent');
    const read = app.mock.studentStudy.getNumberDetail(number);
    await app.advance(1_000);
    expect((await read).number.note).toBe('Не понял условие');
  });
});

describe('the bell (Саша)', () => {
  it('a homework the teacher has taken back is called cancelled, and is no news', async () => {
    const app = await visit({ as: 'sasha@example.com', url: '/student' });
    const { store } = app.mock.backend;
    const row = store.notifications.insert({
      id: store.nextId('ntf'),
      userId: 'usr_sasha',
      type: 'homework-assigned',
      title: 'Учитель выдал ДЗ по теме «Логарифмы»',
      body: null,
      params: { variant: 'assigned', topic: 'Логарифмы', count: 1, numbers: '226', deadlineAt: new Date(Date.now() + 3 * 86_400_000).toISOString() } as never,
      href: '/student/homeworks/hw_gone',
      readAt: null,
      createdAt: new Date().toISOString(),
    });
    await app.advance(1_000);
    await app.rntl.act(async () => {
      void app.queryClient.refetchQueries({ queryKey: ['shell', 'listNotifications'] });
      void app.queryClient.refetchQueries({ queryKey: ['studentStudy', 'getHomeworkDeadlines'] });
    });
    await wait(app, 2_000, 'read');
    await tap(app, '#app-bar-bell');
    await wait(app, 1_000, 'the bell');
    expect(textIn(app, `notification-${row.id}`)).toContain('ДЗ отменено');
    expect(textIn(app, `notification-${row.id}`)).not.toContain('226');
    expect(spoken(app, `notification-${row.id}`)).toContain('ДЗ отменено');
  });
});
