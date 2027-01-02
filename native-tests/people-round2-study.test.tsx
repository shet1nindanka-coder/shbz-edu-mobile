// What the pupils of the second walk of the test people stumbled over on the overview, on the page of a number, in the bell and in
// the schedule, driven through the UI against the in-process mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, root, tap, visit, wait } from './support/drive';
import type { AppHandle, PersonaLogin } from './support/launch';
import { openQuestion, showHomeworkNumber } from './support/student';
import { all, isHidden, pressables, textOf, type HostNode } from './support/tree';

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const prop = (app: AppHandle, testID: string, name: string) => plain(String(byTestId(app, testID)?.props[name] ?? ''));

/** What the rows of homeworks say to a screen reader and to the eye, by the id of the homework. */
function rows(app: AppHandle, prefix: string): Map<string, string[]> {
  const found = all(root(app), (node) => String(node.props.testID ?? '').startsWith(prefix) && !isHidden(node));
  return new Map(found.map((node) => [String(node.props.testID).slice(prefix.length), [plain(String(node.props.accessibilityLabel)), plain(textOf(node))]]));
}

describe('the overview says of a homework what «дз» says (Артём, Илья, Полина)', () => {
  it.each<PersonaLogin>(['artem@example.com', 'ilya@example.com', 'kirill@example.com'])('%s: the same rows, words and figures', async (login) => {
    const app = await visit({ as: login, url: '/student' });
    const home = rows(app, 'home-upcoming-card-');
    expect(home.size).toBeGreaterThan(0);
    await app.open('/student/homeworks');
    const list = rows(app, 'homework-card-');
    for (const [id, said] of home) expect([id, ...said]).toEqual([id, ...(list.get(id) ?? [])]);
    // … and in the same order.
    expect([...home.keys()]).toEqual([...list.keys()].slice(0, home.size));
  });

  it('a running check is seen on it, and so is its end', async () => {
    // The clock of a seeded check starts when its homework is read.
    const app = await visit({ as: 'artem@example.com', url: '/student/homeworks/hw_artem_running', noSettle: true, expectPath: null });
    await app.advance(2_000);
    await app.rntl.act(async () => app.router.navigate('/student'));
    await app.advance(1_000);
    expect(textIn(app, 'home-upcoming-card-hw_artem_running')).toContain('Проверяется');
    await wait(app, 30_000, 'the check has ended');
    expect(textIn(app, 'home-upcoming-card-hw_artem_running')).not.toContain('Проверяется');
  });

  it('nothing is drawn under the only line «Все ДЗ выполнены»', async () => {
    const app = await visit({ as: 'maria@example.com', url: '/student' });
    expect(textIn(app, 'home-upcoming-empty')).toContain('Все ДЗ выполнены');
    expect(JSON.stringify(byTestId(app, 'home-upcoming-empty')?.props.style)).not.toContain('borderBottomWidth');
  });
});

describe('the page of a number (Полина, Даша, Саша, Софья)', () => {
  it('names the homework that is done, says what the check has said, and leads to it with the number open', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student/numbers/112' });
    expect(textIn(app, 'number-homework')).toBe('Был в ДЗ «Повторение перед контрольной»');
    expect(textIn(app, 'check-result-112')).toMatch(/^Автопроверка: верно/);
    await tap(app, '#number-homework');
    expect(app.path()).toMatch(/^\/student\/homeworks\/hw_ilya_done/);
    expect(hasTestId(app, 'number-card-112')).toBe(true);
  });

  it('a red one of an open homework has its deadline and its verdict', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student/numbers/113' });
    expect(textIn(app, 'number-homework')).toMatch(/^Задан в ДЗ «Линейные уравнения»\s*(до|завтра|сегодня)/);
    expect(textIn(app, 'check-result-113')).toMatch(/^Автопроверка: перерешай/);
    // What only the teacher is told stays with him.
    expect(textIn(app, 'check-result-113')).not.toMatch(/единица перенесена|правильный ответ/);
  });

  it('an unsolved one that is set nowhere is told so', async () => {
    const app = await visit({ as: 'dasha@example.com', url: '/student/numbers/127' });
    expect(hasTestId(app, 'number-homework')).toBe(false);
    expect(textIn(app, 'number-nowhere')).toBe('Сейчас не задан: отметка с занятия или от учителя');
  });

  it('one of the lesson that is on leads to the lesson', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student/lesson' });
    const lesson = app.mock.studentWork.getLiveLesson();
    await app.advance(1_500);
    const number = (await lesson).active?.items.find((item) => !item.isExtra)?.number;
    expect(number).toBeDefined();
    await app.open(`/student/numbers/${number}`);
    expect(textIn(app, 'number-lesson')).toMatch(/^Задан на занятии/);
    expect(hasTestId(app, 'number-nowhere')).toBe(false);
    await tap(app, '#number-lesson');
    expect(app.path()).toMatch(/^\/student\/lesson(?!.*number=\d)/);
  });

  it('… also before «занятие» has ever been opened, and to that very number (Софья, Полина)', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student/numbers/207' });
    expect(textIn(app, 'number-lesson')).toMatch(/^Задан на занятии/);
    expect(hasTestId(app, 'number-nowhere')).toBe(false);
    await app.open('/student/lesson');
    await tap(app, '#lesson-tile-204');
    expect(hasTestId(app, 'lesson-item-204')).toBe(true);
    await app.open('/student/numbers/207');
    await tap(app, '#number-lesson');
    expect(hasTestId(app, 'lesson-item-207')).toBe(true);
    // The link has been followed: the next tile is his own.
    expect(app.path()).toMatch(/^\/student\/lesson(?!.*number=\d)/);
    await tap(app, '#lesson-tile-204');
    expect(hasTestId(app, 'lesson-item-204')).toBe(true);
  });

  it('promises that the teacher sees the question only where he does (Игорь)', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student/numbers/118' });
    expect(prop(app, 'number-note-input', 'placeholder')).toBe('Заметка для себя — учитель её не увидит');
    expect(prop(app, 'number-note-input', 'accessibilityLabel')).toBe('Заметка для себя, № 118. Учитель её не увидит');
    await app.rntl.fireEvent.changeText(byTestId(app, 'number-note-input') as never, 'повторить');
    await wait(app, 3_000, 'saved');
    expect(textIn(app, 'number-note-status')).toBe('Сохранено');
    expect(textIn(app, 'number-note-status-owner')).toBe('Учитель это не увидит: спроси на занятии');

    await app.open('/student/numbers/310');
    await openQuestion(app, '310');
    expect(prop(app, 'number-note-input', 'placeholder')).toBe('Вопрос учителю: что непонятно?');
    await app.rntl.fireEvent.changeText(byTestId(app, 'number-note-input') as never, 'откуда корень?');
    await wait(app, 3_000, 'written');
    // Not before it is finished (102 · 5.7).
    expect(textIn(app, 'number-note-status-owner')).toBe('Учитель увидит, когда допишешь');
    await app.rntl.fireEvent(byTestId(app, 'number-note-input') as never, 'blur', { nativeEvent: {} });
    await wait(app, 3_000, 'saved');
    expect(textIn(app, 'number-note-status-owner')).toBe('Учитель видит этот вопрос');
  });
});

describe('a question to the teacher (Софья)', () => {
  it('is in its field from the first frame, when the homework is opened again', async () => {
    const app = await visit({ as: 'sofia@example.com', url: '/student/homeworks' });
    await tap(app, '#homework-card-hw_sofia_1');
    await showHomeworkNumber(app, '310');
    await openQuestion(app, '310');
    // Gone at once, before the typing pause is over: the save ends when the page is no more.
    await app.rntl.fireEvent.changeText(byTestId(app, 'number-note-310') as never, 'откуда корень?');
    await app.rntl.act(async () => app.router.back());
    await wait(app, 3_000, 'the note is saved');
    expect(hasTestId(app, 'number-note-310')).toBe(false);

    // No answer comes any more: what is shown is what the phone has kept.
    const asked = jest.spyOn(app.runtime.api.studentWork, 'getHomework').mockImplementation(() => new Promise(() => undefined));
    for (const pressed of ['homework-card-hw_sofia_1', 'homework-overview-tile-310']) {
      await app.rntl.fireEvent.press(byTestId(app, pressed) as never);
      await app.advance(500);
    }
    expect(asked).toHaveBeenCalled();
    expect(prop(app, 'number-note-310', 'value')).toBe('откуда корень?');
  });
});

describe('the bell (Кирилл, Даша, Вера, Саша, Софья)', () => {
  const rowOf = (app: AppHandle, name: RegExp) =>
    pressables(root(app))
      .filter((node) => /^notification-/.test(String(node.props.testID)) && !isHidden(node))
      .map((node) => plain(String(node.props.accessibilityLabel)))
      .find((label) => name.test(label));

  it('names the numbers of the last check on a phone that has not opened the homework yet', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student' });
    await tap(app, '#app-bar-bell');
    expect(rowOf(app, /Верно: \d.+ · Проверит учитель: \d+$/)).toBeDefined();
    expect(rowOf(app, /3 номера верно/)).toBeUndefined();
  });

  it('says what has been changed in a homework, without a deadline that is the same', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/student' });
    expect(textIn(app, 'home-upcoming')).toContain('изменено');
    await tap(app, '#app-bar-bell');
    expect(rowOf(app, /Изменено: ДЗ/)).toMatch(/^(Новое\. )?Изменено: ДЗ 3 · Квадратные функции, Производная и исследование функций\. Добавлены № 308, 310 · убран № 211$/);
  });
});

describe('the deadline in the schedule (Полина, Артём)', () => {
  it.each<PersonaLogin>(['polina@example.com', 'ilya@example.com'])('%s: the words of the page of the homework', async (login) => {
    const app = await visit({ as: login, url: '/student/deadlines' });
    const said = textIn(app, 'schedule-next-deadline-due');
    // Before it stands what waits in the homework, as in its row on «Обзор»; after it how many more are due that day.
    const due = said.replace(/^(фото не сдано|проверено|новое|изменено)/, '').replace(/и ещё \d+ (ДЗ в этот день|просрочено)$/, '');
    // Round 5: «осталось …» is only spoken, and not beside «завтра» and «сегодня», where it would be the same word twice.
    expect(said).not.toContain('осталось');
    const spoken = plain(String(byTestId(app, 'schedule-next-deadline')?.props.accessibilityLabel));
    expect(/осталось \d+ д/.test(spoken)).toBe(!/^(сегодня|завтра)/.test(due));
    await tap(app, '#schedule-next-deadline');
    expect(textIn(app, 'homework-numbers')).toContain(due);
  });
});
