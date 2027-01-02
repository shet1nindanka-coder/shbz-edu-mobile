// What the pupils of the fourth walk of the test people stumbled over on the overview, in the schedule, in the bell, in the profile and
// at the sign-in, driven through the UI against the in-process mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, keyOf, root, tap, typeTestId, visibleText, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

const DAY = 86_400_000;
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const spoken = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const inside = (app: AppHandle, scope: string, testID: string) =>
  all(byTestId(app, scope) as HostNode, (node) => node.props.testID === testID && !isHidden(node))[0] ?? null;
const idsOf = (app: AppHandle, scope: string, name: RegExp) =>
  all(byTestId(app, scope) as HostNode, (node) => name.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.testID));

/** What a screen reader is told from now on. VoiceOver is spoken to by one call, TalkBack by another; asked of the app that is on. */
function listen(): () => string[] {
  const { AccessibilityInfo } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const told: string[] = [];
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation((text) => void told.push(plain(text)));
  jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation((text) => void told.push(plain(text)));
  return () => told;
}

function dayKeyOf(iso: string): string {
  const at = new Date(iso);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
}

/** Today in the calendar — Monday, 16 November — and another day of this week: on a phone the month begins with it (102 · 4.10). */
const today = () => dayKeyOf(new Date().toISOString());
const otherDay = () => dayKeyOf(new Date(Date.now() + DAY).toISOString());

/** The last «Выйти», «Отменить запись»: of a question, not the button it was asked from. */
async function confirm(app: AppHandle, label: string): Promise<void> {
  const buttons = pressables(root(app)).filter((node) => keyOf(node) === `button:${label}` && !isHidden(node));
  await app.rntl.fireEvent.press(buttons.at(-1) as never);
}

async function reread(app: AppHandle, ...key: string[]): Promise<void> {
  await app.rntl.act(async () => {
    void app.queryClient.refetchQueries({ queryKey: key });
  });
  await app.advance(2_000);
}

describe('the bell (Кирилл, Саша, Артём)', () => {
  it('an old «Назначено занятие» leads to the lesson where it stands now; the row of the move is read with it', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student' });
    const { store } = app.mock.backend;
    const lesson = store.participants.filter((row) => row.studentId === 'usr_vera').map((row) => store.lessons.get(row.lessonId)).find((row) => row && !row.isOpen && Date.parse(row.startsAt ?? '') > Date.now());
    if (!lesson?.startsAt) throw new Error('Vera has no lesson of her own ahead');
    const set = store.notifications.filter((row) => row.userId === 'usr_vera' && row.type === 'lesson-scheduled')[0];
    if (!set) throw new Error('Vera was not told of it');
    const from = lesson.startsAt;
    const to = new Date(Date.parse(from) + 3 * DAY + 3_600_000).toISOString();
    // The teacher moves it: the phone reads the new schedule, and the bell has a second row.
    store.lessons.update(lesson.id, { startsAt: to });
    const moved = store.notifications.insert({ ...set, id: store.nextId('ntf'), params: { ...set.params, startsAt: to, variant: 'moved' } as never, readAt: null, createdAt: new Date().toISOString() });
    store.notifications.update(set.id, { readAt: null });
    await reread(app, 'studentStudy', 'getSchedule');
    await reread(app, 'shell', 'listNotifications');
    // «Обзор» says it too, until the lesson begins.
    expect(textIn(app, 'schedule-next-lesson-when')).toMatch(/^перенесено/);
    expect(spoken(app, 'schedule-next-lesson-card')).toContain(', перенесено, ');

    await tap(app, '#app-bar-bell');
    await wait(app, 1_000, 'the bell');
    expect(spoken(app, `notification-${set.id}`)).toMatch(/^Новое\. Назначено занятие: Индивидуальное · .+\. Перенесено на [а-я]{2}, \d+ [а-я]+, \d\d:\d\d · Игорь Соколов/);
    expect(spoken(app, `notification-${moved.id}`)).toMatch(/^Новое\. Перенесено: Индивидуальное · .+\. Было: [а-я]{2}, \d+ [а-я]+, \d\d:\d\d · Стало: [а-я]{2}, \d+ [а-я]+, \d\d:\d\d–\d\d:\d\d · Игорь Соколов/);
    await tap(app, `#notification-${set.id}`);
    await wait(app, 2_000, 'the lesson');
    expect(textIn(app, 'schedule-sheet-moved')).toMatch(/^Перенесено: было /);
    expect([set.id, moved.id].map((id) => store.notifications.get(id)?.readAt === null)).toEqual([false, false]);
    expect(byTestId(app, `calendar-day-${dayKeyOf(to)}`)?.props.accessibilityState).toMatchObject({ selected: true });
  });

  it('a cancelled open lesson leads to those one can sign up for, on today', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/deadlines' });
    const heard = listen();
    const { store } = app.mock.backend;
    const row = store.notifications.insert({
      id: store.nextId('ntf'),
      userId: 'usr_artem',
      type: 'lesson-cancelled',
      title: 'Занятие отменено',
      body: null,
      params: { title: 'Математика', autoTitle: true, subject: 'MATH', startsAt: new Date(Date.now() + 2 * DAY).toISOString() } as never,
      href: '/student/deadlines',
      readAt: null,
      createdAt: new Date().toISOString(),
    });
    await tap(app, '#calendar-next');
    expect(hasTestId(app, 'calendar-today')).toBe(true);
    await reread(app, 'shell', 'listNotifications');
    await tap(app, '#app-bar-bell');
    await wait(app, 1_000, 'the bell');
    expect(spoken(app, `notification-${row.id}`)).toMatch(/^Новое\. Отменено: Математика\. Было: .+ · Выбери другое занятие$/);
    await tap(app, `#notification-${row.id}`);
    await wait(app, 2_000, 'the page');
    expect(hasTestId(app, 'calendar-today')).toBe(false);
    expect(heard()).toContain('Можно записаться');
    expect(app.path()).toMatch(/^\/student\/deadlines/);
  });
});

describe('the month and its day (Полина, Кирилл, Саша, Артём)', () => {
  it('under another month no day hangs; back in its month it is there again', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    const listed = () => idsOf(app, 'schedule-list', /^schedule-(lesson|deadline)-(les|hw)_[a-z_\d]+$/);
    const before = listed();
    expect(hasTestId(app, 'schedule-day-panel')).toBe(true);
    await tap(app, '#calendar-next');
    expect(hasTestId(app, 'schedule-day-panel')).toBe(false);
    // The list is whole in every case (102 · 1.9).
    expect(listed()).toEqual(before);
    await tap(app, '#calendar-prev');
    expect(hasTestId(app, 'schedule-day-panel')).toBe(true);
    await tap(app, '#calendar-next');
    await tap(app, '#calendar-today');
    expect(textIn(app, 'schedule-day-panel')).toMatch(/^Сегодня/);
    // «расписание» once more: today, whatever month or day is open.
    await tap(app, `#calendar-day-${otherDay()}`);
    await tap(app, '#calendar-next');
    expect(hasTestId(app, 'schedule-day-panel')).toBe(false);
    await tap(app, '#dock-deadlines');
    expect(textIn(app, 'schedule-day-panel')).toMatch(/^Сегодня/);
    expect(hasTestId(app, 'calendar-today')).toBe(false);
  });

  it('a day with nothing on it says so without «дедлайн», and leads to the nearest one from it', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/deadlines' });
    const heard = listen();
    const rows = app.mock.studentStudy.getSchedule();
    await app.advance(1_500);
    const last = (await rows).lessons.at(-1);
    const empty = dayKeyOf(new Date(Date.parse(last?.startsAt ?? '') + 40 * DAY).toISOString());
    await app.open(`/student/deadlines?day=${empty}`);
    await wait(app, 1_000, 'an empty day');
    expect(textIn(app, 'schedule-day-empty')).toBe('В этот день ничего нет');
    expect(textIn(app, 'schedule-day-jump')).toMatch(/^(Твоё занятие|Срок ДЗ) — /);
    expect(heard().at(-1)).toMatch(/^Выбрано: /);
    await tap(app, '#schedule-day-jump');
    expect(hasTestId(app, 'schedule-day-empty')).toBe(false);
  });

  it('today begins with what is on, his own first; what is over of others is folded at its end', async () => {
    const app = await visit({ as: 'artem@example.com', url: '/student/deadlines' });
    const order = idsOf(app, 'schedule-day-panel', /^schedule-(lesson-les_[a-z_]+|deadline-hw_[a-z_]+|day-over-toggle)$/);
    expect(order[0]).toBe('schedule-lesson-les_live');
    expect(order.at(-1)).toBe('schedule-day-over-toggle');
    expect(spoken(app, 'schedule-day-over-toggle')).toMatch(/^Другие прошедшие занятия \(\d+\)$/);
    const rows = () => idsOf(app, 'schedule-day-panel', /^schedule-lesson-les_[a-z_]+$/).length;
    const before = rows();
    await tap(app, '#schedule-day-over-toggle');
    expect(rows()).toBeGreaterThan(before);
    // Another day and today again: folded again.
    await tap(app, `#calendar-day-${otherDay()}`);
    await tap(app, `#calendar-day-${today()}`);
    expect(rows()).toBe(before);
  });
});

describe('the window of a lesson before the press (Даша, Вера, Полина)', () => {
  const open = async (app: AppHandle, id: string) => {
    await app.open(`/student/deadlines?lesson=${id}`);
    await wait(app, 1_000, 'the window');
  };

  it('says that a sign-up can be cancelled, and the question names the lesson and what goes with it', async () => {
    const app = await visit({ as: 'polina@example.com', url: '/student/deadlines' });
    const heard = listen();
    const rows = app.mock.studentStudy.getSchedule();
    await app.advance(1_500);
    const { lessons } = await rows;
    const withSet = lessons.find((lesson) => lesson.signup === 'enrolled' && lesson.topicTitles.length > 0);
    const free = lessons.find((lesson) => lesson.signup === 'available' && lesson.capacity !== null);
    if (!withSet || !free) throw new Error('Polina needs a lesson with a set and one to sign up for');

    await open(app, free.id);
    expect(textIn(app, 'schedule-sheet-note')).toBe('Запись можно отменить до начала');
    expect(textIn(app, 'schedule-sheet-meta')).toContain(`Занято ${free.taken} из ${String(free.capacity)}`);
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 2_000, 'signed up');
    expect(hasTestId(app, 'schedule-sheet-note')).toBe(false);
    await tap(app, '#schedule-sheet-cancel');
    await wait(app, 1_000, 'the question');
    expect(textIn(app, 'schedule-cancel-dialog')).toMatch(/, \d\d:\d\d–\d\d:\d\d\.\nВед[ёу]т:? .+\.\nМесто может занять другой ученик\./);
    expect(textIn(app, 'schedule-cancel-dialog')).not.toContain('пропадут');
    await tap(app, 'button:Не отменять');
    await wait(app, 1_000, 'kept');
    await tap(app, 'button:Закрыть');
    await wait(app, 1_000, 'closed');

    await open(app, withSet.id);
    await tap(app, '#schedule-sheet-cancel');
    await wait(app, 1_000, 'the question');
    expect(textIn(app, 'schedule-cancel-dialog')).toContain('Номера, которые подобрал тебе учитель, пропадут.');
    // While it runs the button says so.
    await confirm(app, 'Отменить запись');
    await app.advance(50);
    expect(textIn(app, 'schedule-cancel-dialog')).toContain('Отменяем…');
    await wait(app, 3_000, 'cancelled');
    expect(heard()).toContain('Запись отменена');
  });

  it('a full lesson says when its button comes; one over is called his own', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student/deadlines' });
    const rows = app.mock.studentStudy.getSchedule();
    await app.advance(1_500);
    const { lessons } = await rows;
    const full = lessons.find((lesson) => lesson.signup === 'full' && lesson.status === 'PLANNED');
    const over = lessons.find((lesson) => lesson.enrolled && lesson.status === 'FINISHED');
    if (!full || !over) throw new Error('Dasha needs a full lesson and one of her own that is over');
    await open(app, full.id);
    expect(textIn(app, 'schedule-sheet-note')).toBe('Освободится место — здесь появится «Записаться»');
    await tap(app, 'button:Закрыть');
    await wait(app, 1_000, 'closed');
    await open(app, over.id);
    expect(textIn(app, 'schedule-lesson-sheet')).toContain('Твоё занятие · прошло');
  });

  it('two requests for one hour are told apart; before the second it says that he will choose', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student/deadlines' });
    const rows = app.mock.studentStudy.getSchedule();
    await app.advance(1_500);
    const [first, second] = (await rows).lessons.filter((lesson) => lesson.signup === 'request');
    if (!first || !second) throw new Error('two running open lessons are needed');
    await open(app, first.id);
    await tap(app, '#schedule-sheet-request');
    await wait(app, 2_000, 'asked');
    await tap(app, 'button:Закрыть');
    await wait(app, 1_000, 'closed');
    await open(app, second.id);
    expect(textIn(app, 'schedule-sheet-clash')).toMatch(/^Ты уже ждёшь ответа:[\s\S]+\.\nЕсли пустят, выберешь, какое открыть\.$/);
    await tap(app, '#schedule-sheet-request');
    await wait(app, 2_000, 'asked again');
    // … and goes on saying it while he waits: with the press the answer to «which of them» was gone (Даша, round 8).
    expect(textIn(app, 'schedule-sheet-clash')).toMatch(/^В это же время у тебя есть ещё просьба:[\s\S]+\.\nЕсли пустят, выберешь, какое открыть\.$/);
  });

  it('offers the reminder where one has signed up: asks the phone, then says it; refused for good it leads to the profile', async () => {
    const app = await visit({ as: 'vera.g@example.com', url: '/student', device: (state) => (state.notifications.status = 'undetermined') as never });
    const heard = listen();
    await tap(app, '#schedule-next-lesson-card');
    await wait(app, 1_000, 'the window');
    expect(textIn(app, 'schedule-sheet-reminder-ask')).toBe('Напоминать о занятиях за 10 минут');
    await tap(app, '#schedule-sheet-reminder-ask');
    await wait(app, 2_000, 'asked');
    expect(textIn(app, 'schedule-sheet-reminder')).toBe('Напомним за 10 минут');
    expect(heard()).toContain('Напомним за 10 минут');
    expect(await app.runtime.storage.getItem('shbz-app-device')).toContain('"lessonStart":true');

    const refused = await visit({
      as: 'vera.g@example.com',
      url: '/student',
      device: (state) => {
        state.notifications.status = 'denied';
        state.notifications.canAskAgain = false;
      },
    });
    await tap(refused, '#schedule-next-lesson-card');
    await wait(refused, 1_000, 'the window');
    await tap(refused, '#schedule-sheet-reminder-ask');
    await wait(refused, 1_500, 'the profile');
    expect(refused.path()).toBe('/settings');
    expect(hasTestId(refused, 'settings-reminders-denied')).toBe(true);
  });
});

describe('a newcomer (Тимур)', () => {
  it('is told that he has no lessons; after a sign-up «С чего начать» does not call to sign up again', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/student' });
    const heard = listen();
    await tap(app, '#home-starter-sign-up');
    await wait(app, 2_000, 'the schedule');
    expect(app.path()).toMatch(/^\/student\/deadlines/);
    expect(textIn(app, 'schedule-none-own')).toBe('Твоих занятий впереди нет');
    expect(heard()).toContain('Можно записаться');
    const free = app.mock.studentStudy.getSchedule();
    await app.advance(1_500);
    const id = (await free).lessons.find((lesson) => lesson.signup === 'available')?.id;
    await app.rntl.fireEvent.press(inside(app, 'schedule-list', `schedule-lesson-${String(id)}`) as never);
    await wait(app, 1_000, 'the window');
    await tap(app, '#schedule-sheet-signup');
    await wait(app, 2_000, 'signed up');
    await tap(app, 'button:Закрыть');
    await wait(app, 1_000, 'closed');
    expect(hasTestId(app, 'schedule-none-own')).toBe(false);
    await app.open('/student');
    await wait(app, 1_000, 'the overview');
    expect(hasTestId(app, 'home-starter')).toBe(true);
    // The step is done: neither the sign-up nor the schedule is called to, the theory is.
    expect(hasTestId(app, 'home-starter-sign-up') || hasTestId(app, 'home-starter-schedule')).toBe(false);
    expect(hasTestId(app, 'home-starter-homework') && hasTestId(app, 'home-starter-theory')).toBe(true);
  });

  it('«Выйти» asks and names the login; «Освободить память» answers in its own place', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/settings' });
    const heard = listen();
    await tap(app, '#settings-clear-cache');
    await confirm(app, 'Освободить');
    await wait(app, 500, 'cleared');
    expect(textIn(app, 'settings-cache-cleared')).toBe('Готово, память освобождена');
    expect(hasTestId(app, 'settings-clear-cache')).toBe(false);
    expect(heard()).toContain('Готово, память освобождена');
    await tap(app, '#settings-logout');
    await wait(app, 500, 'the question');
    expect(app.path()).toBe('/settings');
    expect(textIn(app, 'settings-logout-confirm')).toContain('Чтобы войти снова, понадобятся логин timur@example.com и пароль.');
    await tap(app, 'button:Отмена');
    await wait(app, 500, 'stays');
    expect(app.path()).toBe('/settings');
    await tap(app, '#settings-logout');
    await wait(app, 500, 'the question');
    await confirm(app, 'Выйти');
    await wait(app, 2_000, 'out');
    expect(app.path()).toBe('/login');
  });

  it('«Освободить память» takes only what the server can give again', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/settings' });
    // What this device alone knows: from when a lesson was moved, which numbers a check has counted.
    const own = [
      ['studentStudy', 'lessonMoves'],
      ['studentWork', 'checkRecords', 'hw_1'],
    ];
    await app.rntl.act(async () => own.forEach((key) => app.queryClient.setQueryData(key, [])));
    await app.rntl.act(async () => void app.queryClient.setQueryData(['studentStudy', 'getTheoryLibrary'], { topics: [] }));
    await tap(app, '#settings-clear-cache');
    await confirm(app, 'Освободить');
    await wait(app, 500, 'cleared');
    expect(app.queryClient.getQueryData(['studentStudy', 'getTheoryLibrary'])).toBeUndefined();
    for (const key of own) expect(app.queryClient.getQueryData(key)).toEqual([]);
  });

  it('a weak password that has been changed is not called weak again', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/settings?passwordWeak=1' });
    await wait(app, 500, 'the sheet');
    expect(hasTestId(app, 'settings-password-weak')).toBe(true);
    await typeTestId(app, 'settings-current-password', 'student123');
    await typeTestId(app, 'settings-new-password', 'zebra-orbit-77');
    await typeTestId(app, 'settings-repeat-password', 'zebra-orbit-77');
    // A refusal is no reason to stop asking; a letter typed is not either.
    expect(hasTestId(app, 'settings-password-weak')).toBe(true);
    await tap(app, '#settings-update-password');
    await wait(app, 2_000, 'changed');
    expect(hasTestId(app, 'settings-password-notice')).toBe(true);
    expect(hasTestId(app, 'settings-password-weak')).toBe(false);
    await typeTestId(app, 'settings-current-password', 'z');
    expect(hasTestId(app, 'settings-password-notice')).toBe(false);
    expect(hasTestId(app, 'settings-password-weak')).toBe(false);
  });

  it('a new password: the rules are there before it, the refusal goes with the next letter, his name is called his name', async () => {
    const app = await visit({ as: 'timur@example.com', url: '/settings' });
    await tap(app, '#settings-account');
    await wait(app, 500, 'the sheet');
    expect(plain(visibleText(app))).toContain('От 8 символов, буквы и цифры, без имени и простых слов');
    const change = async (password: string) => {
      await typeTestId(app, 'settings-current-password', 'student123');
      await typeTestId(app, 'settings-new-password', password);
      await typeTestId(app, 'settings-repeat-password', password);
      await tap(app, '#settings-update-password');
    };
    await change('12345');
    expect(textIn(app, 'settings-password-notice')).toContain('не короче 8 символов');
    // Over the button, under the last field.
    const order = idsOf(app, 'settings-account-sheet', /^settings-(repeat-password|password-notice|update-password)$/);
    expect(order).toEqual(['settings-repeat-password', 'settings-password-notice', 'settings-update-password']);
    // The form does not get shorter under his finger: the place of the answer is kept.
    await app.rntl.fireEvent(byTestId(app, 'settings-password-notice')!.parent as never, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 56 } } });
    await typeTestId(app, 'settings-new-password', 'barsik7777');
    expect(hasTestId(app, 'settings-password-notice')).toBe(false);
    expect((byTestId(app, 'settings-password-notice-place')?.props.style as { height?: number }).height).toBe(56);
    await change('timur2013');
    expect(textIn(app, 'settings-password-notice')).toContain('В пароле есть имя или логин, нужен другой');
    // Every field has its own eye.
    expect(byTestId(app, 'settings-new-password')?.props.secureTextEntry).toBe(true);
    await tap(app, 'button:Показать: Новый пароль');
    expect(byTestId(app, 'settings-new-password')?.props.secureTextEntry).toBe(false);
    expect(byTestId(app, 'settings-current-password')?.props.secureTextEntry).toBe(true);
  });

  it('the sign-in names the empty field and copies the contact of the teacher', async () => {
    const app = await visit({ url: '/login' });
    const heard = listen();
    await typeTestId(app, 'login-input', 'timur@example.com');
    await tap(app, '#login-submit');
    expect(textIn(app, 'login-error')).toContain('Введите пароль');
    await typeTestId(app, 'login-input', '');
    await typeTestId(app, 'password-input', 'student123');
    await tap(app, '#login-submit');
    expect(textIn(app, 'login-error')).toContain('Введите логин');
    expect(visibleText(app)).toContain('Не получается войти? Напишите учителю:');
    expect(visibleText(app)).not.toContain('преподавател');
    const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard'); // eslint-disable-line @typescript-eslint/no-require-imports
    const copied = jest.spyOn(Clipboard, 'setStringAsync').mockResolvedValue(true);
    await tap(app, '#login-help-contact');
    expect(copied).toHaveBeenCalledTimes(1);
    expect(textIn(app, 'login-help-contact')).toBe('Скопировано');
    expect(heard()).toContain('Скопировано');
  });
});
