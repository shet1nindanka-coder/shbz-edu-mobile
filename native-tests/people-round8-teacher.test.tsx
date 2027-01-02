// What the teachers met on the eighth walk of the test people (docs/qa/round-08.md): the first day of a teacher and of a pupil — what the
// pages say while there is nothing to say —, a password that is passed on, a homework that is half sent. Driven through the UI on the mock
// server. It is Monday, 16 November 2026, noon in Moscow.
import { describe, expect, it, jest } from '@jest/globals';

import { ApiError } from '@/api/errors';

import { byTestId, fill, hasTestId, press, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ANNA = 'teacher@example.com';
const OLGA = 'teacher3@example.com';
const DEV = 'dev@example.com';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const isDisabled = (node: HostNode | null): boolean => (node?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true;
const valueOf = (app: AppHandle, id: string): string => String(byTestId(app, id)?.props.value ?? '');
const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(rootOf(app), (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

const setWindow = (width: number, height: number) => {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
const upright: NonNullable<LaunchOptions['arrange']> = () => setWindow(820, 1180);

const HOME = /^teacher-home-(pulse-empty|lesson-none|lesson|attention|pulse)$/;

/** An answer of the mock server, which comes with its delay. */
async function ask<T>(app: AppHandle, answer: Promise<T>): Promise<T> {
  await app.advance(3000);
  return answer;
}

/** Through «Добавить», as a teacher does it; the card with the password is left open. */
async function addPupil(app: AppHandle, first: string, last: string): Promise<void> {
  await tap(app, '#students-add');
  await slide(app);
  await fill(app, '#create-student-first-name', first);
  await fill(app, '#create-student-last-name', last);
  await tap(app, '#create-student-submit');
  await slide(app);
  await slide(app);
}

describe('the first day of a teacher', () => {
  it('«Обзор» begins with the pupils; a quiet «Составить занятие» stands under them, and nobody is told that everything is checked', async () => {
    for (const arrange of [undefined, upright]) {
      const app = await visit({ as: OLGA, url: '/teacher', arrange });
      expect(idsOf(app, HOME)).toEqual(['teacher-home-pulse-empty', 'teacher-home-lesson-none']);
      expect(textAt(app, 'teacher-home-pulse-empty')).toBe('Здесь будут ваши ученикиНайти или добавить ученика');
      // The ear has the whole of the site's words.
      expect(all(rootOf(app), (node) => /Созданные вами ученики попадают в избранное сами/.test(String(node.props.accessibilityLabel ?? '')))).not.toHaveLength(0);
      expect(visibleText(app)).not.toContain('Всё проверено');
      await tap(app, '#teacher-home-pulse-add');
      expect(app.path()).toBe('/teacher/students');
    }
  });

  it('with the first pupil the order is the usual one; still nothing could have been checked', async () => {
    const app = await visit({ as: OLGA, url: '/teacher/students' });
    await addPupil(app, 'Глеб', 'Орлов');
    expect(textAt(app, 'credentials-sheet')).toContain('Аккаунт создан: Глеб Орлов');
    await tap(app, '#credentials-done');
    await slide(app);
    expect(textAt(app, 'students-notice')).toContain('Ученик добавлен: Глеб Орлов');
    await app.rntl.act(async () => app.router.navigate('/teacher'));
    await slide(app);
    expect(idsOf(app, HOME)).toEqual(['teacher-home-lesson-none', 'teacher-home-pulse']);
  });

  it('a teacher whose pupils work reads «Всё проверено» or her queue, and «Составить занятие» is not in it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    expect(idsOf(app, HOME)).toEqual(['teacher-home-lesson', 'teacher-home-attention', 'teacher-home-pulse']);
    expect(textAt(app, 'teacher-home-attention')).not.toContain('Составить занятие');
  });

  it('a lesson of another teacher in «Все ученики» is «не у вас», one’s own is not', async () => {
    const olga = await visit({ as: OLGA, url: '/teacher/students' });
    const rows = () => idsOf(olga, /^student-open-usr_/).map((id) => [textAt(olga, id), labelOf(olga, id)] as const);
    const withLesson = rows().filter(([text]) => /занятие /.test(text));
    expect(withLesson.length).toBeGreaterThan(2);
    for (const [text, label] of withLesson) {
      expect(text).toMatch(/занятие .+ в \d\d:\d\d, не у вас$/);
      expect(label).toMatch(/занятие .+ в \d\d:\d\d, с другим учителем/);
    }
    const anna = await visit({ as: ANNA, url: '/teacher/students' });
    expect(textAt(anna, 'student-open-usr_ilya')).toMatch(/занятие .+ в \d\d:\d\d$/);
  });

  it('«Звонки» say whose they are: in the row, in the sheet, in the panel of a tablet', async () => {
    const app = await visit({ as: OLGA, url: '/teacher/students' });
    await addPupil(app, 'Глеб', 'Орлов');
    await tap(app, '#credentials-done');
    await slide(app);
    await app.rntl.act(async () => app.router.navigate('/teacher/calls'));
    await slide(app);
    const [row] = idsOf(app, /^call-record-/);
    expect(textAt(app, row!)).toContain('родителям не звонили');
    await tap(app, `#${row}`);
    await slide(app);
    expect(textAt(app, 'call-person-line')).toBe('Звонок родителям');

    const tablet = await visit({ as: ANNA, url: '/teacher/calls', arrange: upright });
    expect(textAt(tablet, 'call-record-panel')).toMatch(/^.+Звонок родителямДозвонились/);
    // The developer reads the journal.
    const dev = await visit({ as: DEV, url: '/developer/calls', arrange: upright });
    expect(textAt(dev, 'call-person-line')).toMatch(/^Звонки родителям/);
  });
});

describe('a password', () => {
  it('has its three rules in one line, which stays until they are kept', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await tap(app, '#students-add');
    await slide(app);
    await fill(app, '#create-student-first-name', 'Марк');
    await fill(app, '#create-student-last-name', 'Власов');
    const said = async (password: string) => {
      await fill(app, '#create-student-password', password);
      return hasTestId(app, 'create-student-password-feedback') ? textAt(app, 'create-student-password-feedback') : null;
    };
    for (const password of ['123', 'kofe', '12345678', 'kofeutrom']) expect(await said(password)).toBe('От 8 символов, буквы и цифры');
    expect(await said('mark2026')).toBe('В пароле есть имя или логин, нужен другой');
    expect(await said('kofe-utrom-9')).toBeNull();
  });

  it('a new one is offered at once: one press, and the card shows the very same', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_kirill' });
    // The device of the tests draws nothing but zeros.
    const Crypto = require('expo-crypto') as typeof import('expo-crypto');
    let drawn = 0;
    jest.spyOn(Crypto, 'getRandomValues').mockImplementation((buffer) => {
      (buffer as Uint32Array)[0] = drawn++;
      return buffer;
    });
    const open = async () => {
      await tap(app, '#student-card-menu');
      await slide(app);
      await tap(app, '#student-menu-reset');
      await slide(app);
    };
    await open();
    expect(textAt(app, 'reset-password-sheet')).toContain('Новый пароль: Кирилл Зайцев');
    const first = valueOf(app, 'reset-password-input');
    // Two syllables and four digits, without his surname (102 · 8.1).
    expect(first).toMatch(/^[a-z]{4}[2-9]{4}$/);
    expect(byTestId(app, 'reset-password-input')?.props.selectTextOnFocus).toBe(true);
    await tap(app, '#reset-password-another');
    const second = valueOf(app, 'reset-password-input');
    expect(second).not.toBe(first);
    // «Отмена» keeps nothing.
    await tap(app, '#reset-password-cancel');
    await slide(app);
    await open();
    const third = valueOf(app, 'reset-password-input');
    expect(third).not.toBe(second);
    expect(isDisabled(byTestId(app, 'reset-password-submit'))).toBe(false);
    await tap(app, '#reset-password-submit');
    await slide(app);
    await slide(app);
    expect(textAt(app, 'credentials-sheet')).toContain('Новый пароль: Кирилл Зайцев');
    expect(textAt(app, 'credentials-line-password')).toContain(third);
  });

  it('what is copied can be sent to a mother as it is', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await addPupil(app, 'Глеб', 'Орлов');
    const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
    const clipboard = jest.spyOn(Clipboard, 'setStringAsync').mockResolvedValue(true);
    await tap(app, '#credentials-copy');
    await app.settle();
    expect(String(clipboard.mock.calls.at(-1)?.[0]).split('\n')).toEqual([
      'ШБЗ Школа, приложение и сайт. Вход: Глеб Орлов',
      'Сайт: shbz-edu.ru',
      expect.stringMatching(/^Логин: orlov\.gleb/),
      expect.stringMatching(/^Пароль: [a-z]{4}[2-9]{4}$/),
    ]);
  });
});

describe('a homework that is half sent', () => {
  it('what may still be sent is called so, and nothing leads to it; after the deadline it is as before', async () => {
    const review = '/teacher/students/usr_ilya/review?assignmentId=hw_ilya_overdue';
    const over = await visit({ as: ANNA, url: review });
    expect(textAt(over, 'review-number-open-num_124')).toBe('124на фото не нашли');
    expect(textAt(over, 'review-unmarked-hw_ilya_overdue')).toBe('без отметки · 2 номера');

    const app = await visit({ as: ANNA, url: review, arrange: ({ mock }) => void mock.backend.store.homeworks.update('hw_ilya_overdue', { deadlineAt: '2026-11-18T17:00:00.000Z' }) });
    // Since round 9 a tile of its own group: of a homework of forty numbers they were thirty rows.
    expect(hasTestId(app, 'review-number-open-num_124')).toBe(false);
    expect(textAt(app, 'review-not-sent-hw_ilya_overdue')).toMatch(/^Ещё не сдано · \d$/);
    expect(labelOf(app, 'review-tile-num_124')).toContain('ещё не сдано');
    expect(hasTestId(app, 'review-unmarked-hw_ilya_overdue')).toBe(false);
    expect(textAt(app, 'review-photos-state-hw_ilya_overdue')).toMatch(/^фото /);
    await tap(app, '#review-tile-num_124');
    await slide(app);
    expect(textAt(app, 'review-number-missing-num_124')).toBe('Ещё не сдано');
    expect(hasTestId(app, 'review-number-footer-next')).toBe(false);
    expect(textAt(app, 'review-number-footer-done')).toBe('Готово');
  });
});

describe('a pupil who has just come', () => {
  it('keeps the short page with his homework, and what is still missing is the main button', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await addPupil(app, 'Глеб', 'Орлов');
    await tap(app, '#credentials-done');
    await slide(app);
    const row = idsOf(app, /^student-open-/).find((id) => textAt(app, id).includes('Глеб Орлов'))!;
    const url = `/teacher/students/${row.replace('student-open-', '')}`;
    await app.rntl.act(async () => app.router.navigate(url as never));
    await slide(app);
    expect(textAt(app, 'about-empty')).toMatch(/Выдать ДЗСоставить занятие$/);
    await app.rntl.act(async () => app.router.navigate(`${url}/assign` as never));
    await slide(app);

    // «Выдать»: a topic says how many numbers it has; with nothing chosen the button leads to them and says what is missing.
    await tap(app, '#assign-topic');
    await slide(app);
    const topics = all(rootOf(app), (node) => node.props.accessibilityRole === 'menuitem');
    for (const topic of topics) expect(plain(String(topic.props.accessibilityLabel))).toMatch(/ · \d+ номер(|а|ов)$/);
    await press(app, topics[1]!, 'the second topic');
    await slide(app);
    expect(textAt(app, 'assign-submit')).toBe('Выбрать номера');
    expect(isDisabled(byTestId(app, 'assign-submit'))).toBe(false);
    await tap(app, '#assign-submit');
    expect(textAt(app, 'assign-notice')).toBe('Отметьте номера галочкой');
    await tap(app, `#${idsOf(app, /^assign-number-\d+$/)[0]}`);
    expect(hasTestId(app, 'assign-notice')).toBe(false);
    expect(textAt(app, 'assign-submit')).toBe('Поставить срок');

    const studentId = url.split('/').at(-1)!;
    const board = await ask(app, app.mock.teacherStudents.getAssignBoard(studentId));
    const homeworkNumberIds = board.topics[0]!.numbers.slice(0, 3).map(({ id }) => id);
    await ask(app, app.mock.teacherStudents.issueHomework({ studentId, homeworkNumberIds, deadlineAt: '2026-11-18T17:00:00.000Z' }));
    await app.rntl.act(async () => void app.queryClient.invalidateQueries());
    await app.rntl.act(async () => app.router.navigate(url as never));
    await slide(app);
    expect(hasTestId(app, 'about-facts')).toBe(false);
    const [homework] = idsOf(app, /^about-first-homework-/);
    expect(textAt(app, homework!)).toMatch(/^ДЗ · .+до 18 нояб\.фото нет$/);
    // The lesson is what is missing.
    expect(textAt(app, 'about-empty')).toMatch(/Составить занятиеЕщё ДЗ$/);
    await tap(app, `#${homework}`);
    expect(app.path()).toMatch(/\/review/);
  });

  it('once he has begun, the full page counts his days and not a month, and names the lesson that is set', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    const board = await ask(app, app.mock.teacherStudents.getAssignBoard('usr_vera'));
    await ask(app, app.mock.teacherStudents.setNumberStatus('usr_vera', board.topics[0]!.numbers[0]!.id, 'GREEN'));
    await app.rntl.act(async () => app.router.navigate('/teacher/students/usr_vera'));
    await slide(app);
    expect(hasTestId(app, 'about-facts')).toBe(true);
    expect(textAt(app, 'about-active-days')).toMatch(/^дней с активностью: 1 из ([1-9]|1\d|2\d)$/);
    expect(textAt(app, 'about-counted')).toBe('1');
    expect(textAt(app, 'about-first-lesson')).toMatch(/^Первое занятиечт, 19 ноября, \d\d:\d\dс другим учителем$/);
    expect(textAt(app, 'about-current')).not.toContain('Занятий пока не было');
  });

  it('is starred from his own card, and the menu says it the next time; a developer has no such row', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_vera' });
    const menu = async () => {
      await tap(app, '#student-card-menu');
      await slide(app);
      return textAt(app, 'student-menu-star');
    };
    expect(await menu()).toBe('В избранные');
    await tap(app, '#student-menu-star');
    await slide(app);
    await slide(app);
    expect(textAt(app, 'student-card-notice')).toContain('В избранных: Вера Гришина');
    expect(await menu()).toBe('Убрать из избранных');
    await tap(app, '#student-menu-star');
    await slide(app);
    await slide(app);
    expect(textAt(app, 'student-card-notice')).toContain('Убрали из избранных: Вера Гришина');

    const dev = await visit({ as: DEV, url: '/developer/students/usr_vera' });
    await tap(dev, '#student-card-menu');
    await slide(dev);
    expect(hasTestId(dev, 'student-menu-call')).toBe(true);
    expect(hasTestId(dev, 'student-menu-star')).toBe(false);
  });

  it('the speed says what it is for by its name', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_vera' });
    expect(textAt(app, 'about-profile')).toMatch(/^Скорость решения, для подбора ИИ/);
  });
});

// Said again after the round had been built (docs/qa/round-08.md): what the new pages did while an answer was on its way, or never came.
describe('while an answer is on its way', () => {
  it('«Обзор» of a teacher without pupils waits for her lessons: the main button is one from the first frame', async () => {
    const app = await visit({ as: OLGA, url: '/teacher' });
    const { planner } = app.runtime.api;
    const read = planner.listLessons.bind(planner);
    jest.spyOn(planner, 'listLessons').mockImplementation(async (...given) => {
      await new Promise((done) => setTimeout(done, 5_000));
      return read(...given);
    });
    // As at a cold start: neither is known.
    await app.rntl.act(async () => {
      for (const key of [['planner', 'listLessons'], ['teacherStudents', 'getTeacherHome']]) void app.queryClient.resetQueries({ queryKey: key });
    });
    await app.advance(3_000);
    // The overview has come, the lessons have not.
    expect(app.queryClient.getQueryState(['teacherStudents', 'getTeacherHome'])?.status).toBe('success');
    expect(idsOf(app, HOME)).toEqual([]);
    expect(hasTestId(app, 'teacher-home-loading')).toBe(true);
    await app.advance(4_000);
    expect(idsOf(app, HOME)).toEqual(['teacher-home-pulse-empty', 'teacher-home-lesson-none']);
  });

  it('a pupil without a lesson is told so when the schedule does not come', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/students',
      arrange: ({ runtime }) => {
        jest.spyOn(runtime.api.planner, 'getSchedule').mockRejectedValue(new ApiError({ code: 'internalError', status: 500, message: 'Ошибка' }));
      },
    });
    const board = await ask(app, app.mock.teacherStudents.getAssignBoard('usr_timur'));
    await ask(app, app.mock.teacherStudents.setNumberStatus('usr_timur', board.topics[0]!.numbers[0]!.id, 'GREEN'));
    await app.rntl.act(async () => app.router.navigate('/teacher/students/usr_timur'));
    await slide(app);
    await app.advance(20_000);
    expect(hasTestId(app, 'about-facts')).toBe(true);
    expect(textAt(app, 'about-current')).toMatch(/Последние занятияЗанятий пока не было/);
  });

  it('«Звонки» of a teacher whose first pupil has just come show him, and not everybody under «★ и занятия» (Ольга)', async () => {
    const app = await visit({ as: OLGA, url: '/teacher/calls' });
    expect(idsOf(app, /^call-record-/).length).toBeGreaterThan(5);
    await app.rntl.act(async () => app.router.navigate('/teacher/students'));
    await slide(app);
    await addPupil(app, 'Лиза', 'Громова');
    await tap(app, '#credentials-done');
    await slide(app);
    await app.rntl.act(async () => app.router.navigate('/teacher/calls'));
    await slide(app);
    await app.advance(3_000);
    const rows = idsOf(app, /^call-record-/);
    expect(rows).not.toHaveLength(0);
    for (const id of rows) expect(textAt(app, id)).toContain('Лиза Громова');
  });
});
