// What the pupils of the eighth walk of the test people stumbled over on the overview, in «Расписание», on the page of a number, in the
// profile and at the sign-in (docs/qa/round-08.md). Driven through the UI against the in-process mock server.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import type { ScheduleLessonDto } from '@/api/types';

import { byTestId, hasTestId, keyOf, root, tap, typeTestId, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

const MINUTE = 60_000;
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const spoken = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const idsOf = (app: AppHandle, inside: string, pattern: RegExp): string[] =>
  all(byTestId(app, inside) as HostNode, (node) => pattern.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.testID));

/** The one of the app that is on: every launch has its own modules. */
const native = () => require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports

const setWindow = (width: number, height: number) => {
  const window = { width, height, scale: 2, fontScale: 1 };
  native().Dimensions.set({ window, screen: window });
};
afterEach(() => setWindow(402, 874));

/** What a screen reader is told from now on. VoiceOver is spoken to by one call, TalkBack by another; asked of the app that is on. */
function listen(): () => string[] {
  const { AccessibilityInfo } = native();
  const told: string[] = [];
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation((text) => void told.push(plain(text)));
  jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation((text) => void told.push(plain(text)));
  return () => told;
}

/** The last button of that name: of a question, not the one it was asked from. */
async function answer(app: AppHandle, label: string): Promise<void> {
  const buttons = pressables(root(app)).filter((node) => keyOf(node) === `button:${label}` && !isHidden(node));
  await app.rntl.fireEvent.press(buttons.at(-1) as never);
}

const scheduleOf = async (app: AppHandle): Promise<readonly ScheduleLessonDto[]> => {
  const read = app.mock.studentStudy.getSchedule();
  await app.advance(1_500);
  return (await read).lessons;
};
const openWindow = async (app: AppHandle, lesson: ScheduleLessonDto) => {
  await app.open(`/student/deadlines?lesson=${lesson.id}`);
  await wait(app, 1_000, 'its window');
};
const closeWindow = async (app: AppHandle) => {
  await answer(app, 'Закрыть');
  await wait(app, 1_000, 'closed');
};
const at = (minutes: number) => new Date(Date.now() + minutes * MINUTE).toISOString();

describe('the window of a lesson (Даша, Алиса, Марк, Глеб, Софья, Тимур)', () => {
  it('says where a lesson takes place before the sign-up, and where to come in after it', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/deadlines' });
    const lessons = await scheduleOf(app);
    const free = lessons.find((lesson) => lesson.signup === 'available');
    const running = lessons.find((lesson) => lesson.signup === 'request');
    if (!free || !running) throw new Error('a lesson to sign up for and a running one of others are needed');
    await openWindow(app, free);
    expect(textIn(app, 'schedule-sheet-entry')).toBe('Пройдёт в приложении, во вкладке «Занятие»');
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 2_000, 'signed up');
    expect(textIn(app, 'schedule-sheet-entry')).toMatch(/^Вход — во вкладке «Занятие», /);
    await closeWindow(app);
    // One that is on: he is not in it, and it opens for him only when he is let in — before the request as after it.
    await openWindow(app, running);
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Идёт сейчас · тебя в списке нет');
    expect(textIn(app, 'schedule-sheet-entry')).toBe('Пустят — откроется во вкладке «Занятие»');
    await tap(app, '#schedule-sheet-request');
    await wait(app, 2_000, 'asked');
    expect(textIn(app, 'schedule-sheet-entry')).toBe('Пустят — откроется во вкладке «Занятие»');
  });

  it('beside his own lesson at that hour says what becomes of it, before the request and while it waits', async () => {
    let ids = { running: '', own: '' };
    const app = await visit({
      as: 'dasha@example.com',
      url: '/student/deadlines',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const [running] = store.lessons.filter((row) => row.isOpen && row.startsAt !== null && Date.parse(row.startsAt) < Date.now() && Date.parse(row.startsAt) + row.durationMinutes * MINUTE > Date.now());
        if (!running) throw new Error('a running open lesson is needed');
        store.participants.deleteWhere((row) => row.studentId === 'usr_dasha');
        store.lessons.update(running.id, { startsAt: at(-10), durationMinutes: 90 });
        const [own] = store.lessons.filter((row) => !row.isOpen && row.startsAt !== null && Date.parse(row.startsAt) > Date.now());
        if (!own) throw new Error('a lesson ahead is needed');
        store.lessons.update(own.id, { startsAt: at(20), durationMinutes: 45 });
        ids = { running: running.id, own: own.id };
        store.participants.insert({ ...(store.participants.all()[0] as never as object), id: 'prt_dasha_own', lessonId: own.id, studentId: 'usr_dasha' } as never);
      },
    });
    const lessons = await scheduleOf(app);
    const running = lessons.find((lesson) => lesson.id === ids.running);
    const own = lessons.find((lesson) => lesson.id === ids.own);
    if (!running || !own) throw new Error('the arranged lessons are needed');
    await openWindow(app, running);
    // Nothing is lost by it any more: he chooses (102 · 4.14).
    const says = /^В это время у тебя уже:[\s\S]+\nЕсли пустят, выберешь, какое открыть\.$/;
    expect(textIn(app, 'schedule-sheet-clash')).toMatch(says);
    // The warning says where: no second line about the same.
    expect(hasTestId(app, 'schedule-sheet-entry')).toBe(false);
    await tap(app, '#schedule-sheet-request');
    await wait(app, 2_000, 'asked');
    expect(textIn(app, 'schedule-sheet-clash')).toMatch(says);
    // Let in, he has two: each window says from when one goes in, its own five minutes, and where he chooses.
    app.mock.backend.store.participants.insert({ ...(app.mock.backend.store.participants.all()[0] as never as object), id: 'prt_dasha_in', lessonId: running.id, studentId: 'usr_dasha' } as never);
    await app.rntl.act(async () => void app.queryClient.refetchQueries({ queryKey: ['studentStudy', 'getSchedule'] }));
    await wait(app, 2_000, 'let in');
    await closeWindow(app);
    await openWindow(app, own);
    expect(textIn(app, 'schedule-sheet-entry')).toMatch(/^Вход — во вкладке «Занятие», с \d\d:\d5$/);
    expect(textIn(app, 'schedule-sheet-clash')).toMatch(/\nКакое открыть, выберешь во вкладке «Занятие»\.$/);
  });

  it('of a lesson that is over the board opens until it closes, and the window says when the PDF comes', async () => {
    const app = await visit({
      as: 'sofia@example.com',
      url: '/student/deadlines',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const over = store.participants.filter((row) => row.studentId === 'usr_sofia').map((row) => store.lessons.get(row.lessonId)).find((row) => row && row.startsAt !== null && Date.parse(row.startsAt) + row.durationMinutes * MINUTE < Date.now());
        if (!over) throw new Error('a lesson of hers that is over is needed');
        store.lessons.update(over.id, { startsAt: at(-90), durationMinutes: 60 });
      },
    });
    const over = (await scheduleOf(app)).find((lesson) => lesson.enrolled && lesson.status === 'FINISHED' && Math.abs(Date.parse(lesson.startsAt) - Date.now() + 90 * MINUTE) < 5 * MINUTE);
    if (!over) throw new Error('the arranged lesson is needed');
    await openWindow(app, over);
    const [, until] = /^Доска · до (\d\d:\d\d)$/.exec(textIn(app, 'schedule-sheet-board')) ?? [];
    expect(until).toBeDefined();
    expect(textIn(app, 'schedule-sheet-pdf-note')).toBe(`PDF доски будет здесь после ${until}`);
    await tap(app, '#schedule-sheet-board');
    await wait(app, 1_500, 'the board');
    expect(app.path()).toBe(`/board/${over.id}`);
  });

  it('stands at its height from the start: the theory of its topics keeps its place while it is read', async () => {
    let give: () => void = () => undefined;
    const app = await visit({
      as: 'vera.g@example.com',
      url: '/student',
      arrange: ({ runtime }) => {
        const read = runtime.api.studentStudy.getTheoryLibrary.bind(runtime.api.studentStudy);
        jest.spyOn(runtime.api.studentStudy, 'getTheoryLibrary').mockImplementation(async () => {
          await new Promise<void>((done) => (give = done));
          return read();
        });
      },
    });
    // The read goes on: nothing settles until it is given.
    await app.rntl.fireEvent.press(byTestId(app, 'schedule-next-lesson-card') as never);
    await app.advance(500);
    expect(idsOf(app, 'schedule-lesson-sheet', /^schedule-sheet-theory-reading$/)).toHaveLength(1);
    expect(hasTestId(app, 'schedule-sheet-topics')).toBe(false);
    give();
    await wait(app, 2_000, 'the theory');
    expect(hasTestId(app, 'schedule-sheet-theory-reading')).toBe(false);
    expect(idsOf(app, 'schedule-lesson-sheet', /^schedule-sheet-theory-/)).toHaveLength(1);
  });
});

describe('«Расписание» (Софья, Марк, Тимур)', () => {
  it('a one-to-one lesson ahead is «Твоё занятие» in its row and «Назначено учителем» in its window', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student/deadlines' });
    const own = (await scheduleOf(app)).find((lesson) => lesson.enrolled && !lesson.isOpen && lesson.status === 'PLANNED');
    if (!own) throw new Error('a lesson the teacher has set is needed');
    await openWindow(app, own);
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Назначено учителем');
    await closeWindow(app);
    expect(textIn(app, `schedule-lesson-state-${own.id}`)).toBe('Твоё занятие');
    expect(spoken(app, `schedule-lesson-${own.id}`)).toContain('Твоё занятие');
  });

  it('his own lessons of today that are over stand unfolded in the day, and among his past ones as well', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student/deadlines' });
    const today = new Date().toDateString();
    const own = (await scheduleOf(app)).filter((lesson) => lesson.enrolled && lesson.status === 'FINISHED' && new Date(lesson.startsAt).toDateString() === today);
    expect(own.length).toBeGreaterThan(0);
    const rows = () => idsOf(app, 'schedule-day-panel', /^schedule-lesson-les_/);
    for (const lesson of own) expect(rows()).toContain(`schedule-lesson-${lesson.id}`);
    await tap(app, '#schedule-past-toggle');
    // The last one first (102 · 1.9: «Сегодня — под календарём · 2» stood in their place).
    expect(idsOf(app, 'schedule-past', /^schedule-lesson-les_/).slice(0, own.length)).toEqual(own.map((lesson) => `schedule-lesson-${lesson.id}`).reverse());
  });
});

describe('«Обзор» (Глеб, Алиса, Марк, Вера)', () => {
  const NOBODY = { as: 'timur@example.com', url: '/student' } as const;

  it('a newcomer has one line and the step itself; how many lessons there are is said with the button', async () => {
    const app = await visit(NOBODY);
    expect(textIn(app, 'home-starter')).toBe('С чего начатьЗдесь будет ДЗ от учителяЗаписаться на занятиеТеория');
    expect(spoken(app, 'home-starter-sign-up')).toMatch(/^Записаться на занятие\. Можно записаться на открытое занятие: в расписании \d+ заняти[еяй]\.$/);
    expect(hasTestId(app, 'home-ignite')).toBe(false);
  });

  it('with a homework and no mark there is one card in the place of two cards of zeros; the first mark brings them', async () => {
    const app = await visit({
      ...NOBODY,
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const homework = store.homeworks.get('hw_dasha_first');
        const [number] = store.homeworkNumbers.filter((row) => row.assignmentId === 'hw_dasha_first' && row.homeworkNumberId === 'num_112');
        if (!homework || !number) throw new Error('the first homework of Dasha is needed');
        store.homeworks.insert({ ...homework, id: 'hw_timur', studentId: 'usr_timur', deadlineAt: at(2 * 24 * 60) });
        store.homeworkNumbers.insert({ ...number, id: 'hwn_timur', assignmentId: 'hw_timur' });
      },
    });
    expect(hasTestId(app, 'home-upcoming') && !hasTestId(app, 'home-starter')).toBe(true);
    expect(textIn(app, 'home-ignite')).toBe('Реши новый номер — огонёк загорится');
    expect(hasTestId(app, 'home-streak') || hasTestId(app, 'home-progress')).toBe(false);
    const { store } = app.mock.backend;
    const [mark] = store.statuses.all();
    store.statuses.insert({ ...mark, id: 'st_timur', studentId: 'usr_timur', homeworkNumberId: 'num_112', status: 'GREEN' } as never);
    await app.rntl.act(async () => void app.queryClient.refetchQueries({ queryKey: ['studentStudy', 'getProgressTopics'] }));
    await wait(app, 2_000, 'the mark');
    expect(hasTestId(app, 'home-ignite')).toBe(false);
    expect(hasTestId(app, 'home-streak') && hasTestId(app, 'home-progress')).toBe(true);
  });

  it('with a mark and no homework yet the line is the one of «дз», and the step to a lesson is still there (Тимур)', async () => {
    const app = await visit({
      ...NOBODY,
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const [mark] = store.statuses.all();
        store.statuses.insert({ ...mark, id: 'st_timur', studentId: 'usr_timur', homeworkNumberId: 'num_112', status: 'GREEN' } as never);
      },
    });
    expect(hasTestId(app, 'home-starter')).toBe(false);
    expect(textIn(app, 'home-upcoming-none')).toBe('Здесь будет ДЗ от учителяЗаписаться на занятие');
    await tap(app, '#home-sign-up');
    expect(app.path().split('?')[0]).toBe('/student/deadlines');
  });

  it('the next lesson says with whom it is, after its time', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student' });
    const own = (await scheduleOf(app)).find((lesson) => lesson.enrolled && lesson.status === 'PLANNED');
    expect(textIn(app, 'schedule-next-lesson-when').endsWith(String(own?.teacherNames[0]))).toBe(true);
  });

  it('«Все ДЗ выполнены» leads to the homeworks', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/student' });
    expect(textIn(app, 'home-upcoming-empty')).toMatch(/^Все ДЗ выполнены/);
    await tap(app, '#home-upcoming-empty');
    expect(app.path().split('?')[0]).toBe('/student/homeworks');
  });
});

describe('the profile (Марк, Полина, Мария)', () => {
  it('a student finds his teacher’s contact and copies it with one press; a teacher has no such row', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/settings' });
    const heard = listen();
    const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard'); // eslint-disable-line @typescript-eslint/no-require-imports
    const taken = jest.spyOn(Clipboard, 'setStringAsync').mockResolvedValue(true);
    expect(textIn(app, 'teacher-contact')).toBe('Контакт учителя@shbz_teacher');
    expect(spoken(app, 'teacher-contact')).toBe('Контакт учителя: @shbz_teacher');
    await tap(app, '#teacher-contact');
    // Вера, Софья, round 10: the word went in a second, and nobody had seen what was copied.
    await app.advance(2_000);
    expect(textIn(app, 'teacher-contact')).toBe('Контакт учителяСкопировано: @shbz_teacher');
    expect(spoken(app, 'teacher-contact')).toBe('Скопировано: @shbz_teacher');
    expect(taken).toHaveBeenCalledWith('@shbz_teacher');
    expect(heard()).toEqual(['Скопировано: @shbz_teacher']);
    await wait(app, 4_000, 'the contact again');
    expect(textIn(app, 'teacher-contact')).toBe('Контакт учителя@shbz_teacher');

    const teacher = await visit({ as: 'teacher@example.com', url: '/settings' });
    expect(hasTestId(teacher, 'teacher-contact')).toBe(false);
  });

  it('the switch says of what the hints are; «Освободить память» names what stays, and of the staff no photos', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/settings' });
    expect(textIn(app, 'settings-interface')).toContain('Подсказки на страницах');
    await tap(app, '#settings-clear-cache');
    expect(textIn(app, 'settings-clear-cache-confirm')).toContain('Скачанные файлы и сохранённые страницы загрузятся снова. Фото к ДЗ и заметки останутся.');
    const teacher = await visit({ as: 'teacher@example.com', url: '/settings' });
    await tap(teacher, '#settings-clear-cache');
    expect(textIn(teacher, 'settings-clear-cache-confirm')).toContain('загрузятся снова. Заметки останутся.');
  });

  it('a password with a space at its end and the current one again are refused; too many changes count down in one line', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/settings' });
    const change = jest.spyOn(app.runtime.api.shell, 'changePassword');
    await tap(app, '#settings-account');
    const send = async (current: string, next: string) => {
      await typeTestId(app, 'settings-current-password', current);
      await typeTestId(app, 'settings-new-password', next);
      await typeTestId(app, 'settings-repeat-password', next);
      await tap(app, '#settings-update-password');
      await wait(app, 1_000, 'the answer');
      return textIn(app, 'settings-password-notice');
    };
    expect(await send('student123', 'luna7kotik ')).toBe('В начале или в конце пароля пробел, он лишний');
    expect(await send('student123', 'student123')).toMatch(/слишком простой|совпадает с текущим/);
    expect(change).not.toHaveBeenCalled();
    expect(await send('student123', 'orlik2011x')).toBe('Пароль обновлён');
    expect(await send('orlik2011x', 'orlik2011x')).toBe('Новый пароль совпадает с текущим, нужен другой');
    const heard = listen();
    let said = '';
    for (let round = 0; round < 12 && !said.startsWith('Слишком много'); round += 1) said = await send('wrong-one-1', `orlik2011${round}x`);
    expect(said).toMatch(/^Слишком много попыток\. Сменить пароль можно через \d+ минут[уы]?$/);
    expect((byTestId(app, 'settings-update-password')?.props.accessibilityState as { disabled?: boolean }).disabled).toBe(true);
    const minutes = () => Number(/через (\d+)/.exec(textIn(app, 'settings-password-notice'))?.[1]);
    const first = minutes();
    await wait(app, 3 * MINUTE, 'three minutes');
    expect(minutes()).toBe(first - 3);
    expect(heard().filter((text) => text.startsWith('Слишком много'))).toHaveLength(1);
    await wait(app, first * MINUTE, 'the wait is over');
    expect(hasTestId(app, 'settings-password-notice')).toBe(false);
    expect((byTestId(app, 'settings-update-password')?.props.accessibilityState as { disabled?: boolean }).disabled).not.toBe(true);
  });
});

describe('the sign-in (Алиса, Мария, Марк)', () => {
  it('says under the refusal where to look, warns before the lock, and keeps the button where it is', async () => {
    const app = await visit({ url: '/login', expectPath: null });
    const attempt = async (login: string, password: string) => {
      await typeTestId(app, 'login-input', login);
      await typeTestId(app, 'password-input', password);
      await tap(app, '#login-submit');
      await wait(app, 1_500, 'the answer');
      return textIn(app, 'login-error');
    };
    expect(await attempt('alica', 'kotik555')).toBe('Неверный логин или пароль.\nЛогин был «alica».');
    expect(await attempt('maria', 'student123 ')).toBe('Неверный логин или пароль.\nВ пароле был пробел в начале или в конце.');
    expect(await attempt('mark', 'синус2026')).toBe('Неверный логин или пароль.\nПароль был набран русскими буквами.');
    // Another login begins its row anew.
    for (let round = 1; round <= 4; round += 1) expect(await attempt('maria', 'zebra-77')).toContain('Логин был «maria».');
    expect(await attempt('maria', 'zebra-77')).toContain('Ещё несколько ошибок — и вход закроется на 10 минут.');
  });
});

describe('the number of a problem (Алиса, Полина, Тимур)', () => {
  it('the search of a student names what the number is of; the staff has the words of the site', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/number-search' });
    expect(byTestId(app, 'number-search-input')?.props.placeholder).toBe('Номер задачи');
    await typeTestId(app, 'number-search-input', 'велосипед');
    expect(textIn(app, 'number-search-letters')).toBe('Только цифры: ищем по номеру задачи');
    const teacher = await visit({ as: 'teacher@example.com', url: '/number-search' });
    expect(byTestId(teacher, 'number-search-input')?.props.placeholder).toBe('Найти номер');
  });

  it('a mark the phone has seen the lesson give is of the lesson; of one it knows nothing of it does not guess', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student/numbers/207' });
    if (hasTestId(app, 'number-homework')) throw new Error('207 stands in a homework now: take another number of the lesson');
    const change = async (key: readonly string[], patch: (data: never) => unknown) => {
      await app.rntl.act(async () => void app.queryClient.setQueryData(key, patch));
      await app.advance(100);
    };
    const submission = { id: 'sub', itemId: 'li', status: 'DONE', verdict: 'CORRECT', comment: null, errorCode: null, submittedAt: new Date().toISOString(), checkedAt: null, checkSkipped: false };
    await change(['studentWork', 'getLiveLesson'], (data: { active: { items: { number: string }[] } }) => ({
      ...data,
      active: { ...data.active, items: data.active.items.map((entry) => (entry.number === '207' ? { ...entry, result: 'SOLVED', submission } : entry)) },
    }));
    await change(['studentStudy', 'getNumberDetail', '207'], (data: { number: object }) => ({ ...data, number: { ...data.number, status: 'GREEN' } }));
    // The lesson is over.
    await change(['studentWork', 'getLiveLesson'], (data: object) => ({ ...data, active: null }));
    expect(textIn(app, 'number-nowhere')).toBe('Отметка — с занятия');
    const other = await visit({ as: 'sasha@example.com', url: '/student/numbers/022001' });
    expect(textIn(other, 'number-nowhere')).toBe('Отметка — с занятия или от учителя');
  });

  it('the question to the teacher is a row here as well, not an empty box under the statement (Глеб)', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/numbers/204' });
    expect(hasTestId(app, 'number-note-input')).toBe(false);
    await tap(app, '#number-ask-204');
    expect(byTestId(app, 'number-note-input')?.props.autoFocus).toBe(true);
    // A note nobody reads says so itself.
    const own = await visit({ as: 'polina@example.com', url: '/student/numbers/211' });
    expect(byTestId(own, 'number-note-input')?.props.placeholder).toBe('Заметка для себя — учитель её не увидит');
    // One line about the mark, at the mark.
    expect(hasTestId(own, 'number-card-hint')).toBe(false);
    expect(textIn(own, 'number-nowhere')).toBe('Отметка — с занятия или от учителя');
  });

  it('a mark of a homework whose photos were never handed in may be the teacher’s; of one without photos it is of earlier work', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/numbers/204' });
    expect(textIn(app, 'number-card-hint')).toBe('Отметка — с прошлой работы или от учителя');
    app.mock.backend.store.homeworkPhotos.deleteWhere((row) => row.assignmentId === 'hw_polina_limit');
    await app.rntl.act(async () => void app.queryClient.refetchQueries({ queryKey: ['studentWork', 'listHomeworks'] }));
    await wait(app, 2_000, 'the homeworks');
    expect(textIn(app, 'number-card-hint')).toBe('Отметка — с прошлой работы');
  });
});
