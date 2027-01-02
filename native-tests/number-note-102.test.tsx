// The owner's list of 02.01.2027 on the page of a number and on the overview (docs/spec/102-owner-list.md §3.2, §3.3): the question that goes when it is
// finished (5.7), a number without a statement (1.7), who sets the marks (9.12), the sum of «Мой прогресс» (7.16), the words of the flame (5.6). Driven
// through the UI against the in-process mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visit, wait } from './support/drive';
import { setAppState } from './support/fakes';
import type { AppHandle } from './support/launch';
import { openQuestion, showHomeworkNumber } from './support/student';
import { textOf, type HostNode } from './support/tree';

const ILYA = 'ilya@example.com';
const SOFIA = 'sofia@example.com';

const plain = (text: string) => text.replaceAll('\u00a0', ' ').replaceAll('\u2060', '');
const textIn = (app: AppHandle, testID: string) => {
  const node = byTestId(app, testID);
  return node ? plain(textOf(node as HostNode)).trim() : null;
};
const network = () => require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports

/** A key after another: no focus is lost. */
const type = (app: AppHandle, testID: string, text: string) => app.rntl.fireEvent.changeText(byTestId(app, testID) as never, text);
const blur = (app: AppHandle, testID: string) => app.rntl.fireEvent(byTestId(app, testID) as never, 'blur', { nativeEvent: {} });
const words = (app: AppHandle, line = 'number-note-status') => [textIn(app, `${line}-owner`), textIn(app, line)];
/** What the teacher reads: the row of the server. */
const onServer = (app: AppHandle, number: string, studentId = 'usr_ilya') =>
  app.mock.backend.store.statuses.findUnique('studentNumber', `${studentId}|num_${number}`)?.note ?? null;
const onDisk = async (app: AppHandle): Promise<{ held?: boolean; payload: { note: string } }[]> => JSON.parse((await app.runtime.storage.getItem('shbz-pending-writes')) ?? '[]');
const saves = (app: AppHandle) => jest.spyOn(app.runtime.api.studentStudy, 'saveNumberNote');

const DRAFT = 'Учитель увидит, когда допишешь';
const SEEN = 'Учитель видит этот вопрос';

describe('5.7 · the question goes when it is finished', () => {
  async function write(text = 'почему минус?', url = '/student/numbers/120') {
    const app = await visit({ as: ILYA, url });
    const sent = saves(app);
    await openQuestion(app, '120');
    await type(app, 'number-note-input', text.slice(0, 6));
    await app.advance(700);
    await type(app, 'number-note-input', text);
    await app.advance(5_000);
    return { app, sent };
  }

  it('after every pause it lies on the phone alone, and the line under it says so; leaving the field sends it once', async () => {
    const { app, sent } = await write();
    expect(sent).not.toHaveBeenCalled();
    expect(words(app)).toEqual([DRAFT, null]);
    expect(await onDisk(app)).toMatchObject([{ held: true, payload: { note: 'почему минус?' } }]);
    await blur(app, 'number-note-input');
    expect(textIn(app, 'number-note-status')).toBe('Сохраняем…');
    await wait(app, 2_000, 'it has gone');
    expect(sent.mock.calls.map((call) => call[1])).toEqual(['почему минус?']);
    expect(onServer(app, '120')).toBe('почему минус?');
    expect(words(app)).toEqual([SEEN, 'Сохранено']);
    expect(await onDisk(app)).toEqual([]);

    // Changed: the teacher keeps the finished one until the new one is.
    await type(app, 'number-note-input', 'почему минус? и ещё');
    await app.advance(5_000);
    expect(words(app)).toEqual([DRAFT, null]);
    expect(onServer(app, '120')).toBe('почему минус?');
    // Put back as it was, nothing is left to send.
    await type(app, 'number-note-input', 'почему минус?');
    await app.advance(1_000);
    expect(words(app)).toEqual([SEEN, 'Сохранено']);
    expect(await onDisk(app)).toEqual([]);
    await blur(app, 'number-note-input');
    await wait(app, 1_000, 'nothing');
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('a page that is pushed over it ends it too, without a blur', async () => {
    const { app, sent } = await write();
    await app.rntl.act(async () => app.router.push('/settings'));
    await wait(app, 2_000, 'it has gone');
    expect(sent).toHaveBeenCalledTimes(1);
    expect(onServer(app, '120')).toBe('почему минус?');
  });

  it('the background ends it, a banner over the app does not', async () => {
    const { app, sent } = await write();
    await type(app, 'number-note-input', 'почему минус? три');
    await app.rntl.act(async () => setAppState('inactive'));
    await app.advance(1_000);
    expect(sent).not.toHaveBeenCalled();
    // … but what was typed is on the phone.
    expect(await onDisk(app)).toMatchObject([{ held: true, payload: { note: 'почему минус? три' } }]);
    await app.rntl.act(async () => setAppState('active'));
    await app.advance(1_000);
    expect(sent).not.toHaveBeenCalled();
    await app.rntl.act(async () => setAppState('background'));
    await app.advance(1_500);
    expect(onServer(app, '120')).toBe('почему минус? три');
    await app.rntl.act(async () => setAppState('active'));
    await app.settle();
  });

  it('a minute without a key ends it, for the focus may stay: a hardware keyboard, a browser', async () => {
    const { app, sent } = await write();
    await app.advance(50_000);
    expect(sent).not.toHaveBeenCalled();
    await app.advance(10_000);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(onServer(app, '120')).toBe('почему минус?');
  });

  it('killed in the middle, it goes by itself at the next start', async () => {
    const draft = [{ kind: 'studentStudy.saveNumberNote', id: 'num_120', userId: 'usr_ilya', createdAt: 1, updatedAt: 1, attempts: 0, held: true, payload: { note: 'почему ми' } }];
    const app = await visit({ as: ILYA, url: '/student', storage: { 'shbz-pending-writes': JSON.stringify(draft) } });
    await wait(app, 2_000, 'the start');
    expect(onServer(app, '120')).toBe('почему ми');
    expect(await onDisk(app)).toEqual([]);
  });

  it('without a connection it waits for one once it is finished; emptied, it is deleted when he leaves, and can be brought back', async () => {
    const { app } = await write();
    await app.rntl.act(async () => network().setSimulatedOffline(true));
    expect(words(app)).toEqual([DRAFT, null]);
    await blur(app, 'number-note-input');
    await app.advance(1_000);
    expect(words(app)).toEqual(['', 'Сохраним при подключении']);
    await app.rntl.act(async () => network().setSimulatedOffline(false));
    await wait(app, 2_000, 'it has gone');
    expect(words(app)).toEqual([SEEN, 'Сохранено']);

    await type(app, 'number-note-input', '');
    await app.advance(2_000);
    expect(onServer(app, '120')).toBe('почему минус?');
    expect(words(app)).toEqual(['', null]);
    await blur(app, 'number-note-input');
    await wait(app, 2_000, 'deleted');
    expect(onServer(app, '120')).toBeNull();
    expect(textIn(app, 'number-note-status')).toBe('Вопрос удалён');
    await tap(app, '#number-note-status-undo');
    await wait(app, 2_000, 'back');
    expect(onServer(app, '120')).toBe('почему минус?');
  });

  it('the card of the homework follows the draft of the page over it, and the page that is closed sends it', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_overdue' });
    await showHomeworkNumber(app, '120');
    await openQuestion(app, '120');
    await type(app, 'number-note-120', 'с карточки');
    await app.advance(1_000);
    expect(words(app, 'number-note-status-120')).toEqual([DRAFT, null]);
    await app.rntl.act(async () => app.router.push('/student/numbers/120'));
    await wait(app, 2_000, 'the page of the number');
    // Covered, the card has finished its text.
    expect(onServer(app, '120')).toBe('с карточки');
    const sent = saves(app);
    await type(app, 'number-note-input', 'с карточки и ещё');
    await app.advance(1_000);
    expect(sent).not.toHaveBeenCalled();
    await app.rntl.act(async () => app.router.back());
    await wait(app, 2_000, 'the homework');
    expect(onServer(app, '120')).toBe('с карточки и ещё');
    expect(byTestId(app, 'number-note-120')?.props.value).toBe('с карточки и ещё');
    expect(words(app, 'number-note-status-120')).toEqual([SEEN, 'Сохранено']);
  });

  it('a note to oneself is saved at a pause, as it was', async () => {
    const app = await visit({ as: SOFIA, url: '/student/numbers/118' });
    await type(app, 'number-note-input', 'повторить');
    await app.advance(700);
    await app.settle();
    expect(onServer(app, '118', 'usr_sofia')).toBe('повторить');
    expect(words(app)).toEqual(['Учитель это не увидит: спроси на занятии', 'Сохранено']);
  });
});

describe('1.7 · the page of a number without a statement', () => {
  it('says so where the statement would stand, over «Спросить учителя»', async () => {
    const app = await visit({ as: ILYA, url: '/student/numbers/310' });
    expect(textIn(app, 'number-no-condition')).toBe('Условия пока нет, спроси учителя');
    expect([hasTestId(app, 'number-condition-pdf'), hasTestId(app, 'number-ask-310')]).toEqual([false, true]);
  });

  it('calls for nobody where nobody hears him, nor of a number that is counted', async () => {
    const nowhere = await visit({ as: 'timur@example.com', url: '/student/numbers/310' });
    expect([textIn(nowhere, 'number-no-condition'), textIn(nowhere, 'number-nowhere')]).toEqual(['Условия пока нет', 'Сейчас не задан: в твоих ДЗ его нет']);
    const counted = await visit({
      as: ILYA,
      url: '/student/numbers/310',
      arrange: ({ mock }) => {
        const { statuses } = mock.backend.store;
        statuses.update(statuses.findUnique('studentNumber', 'usr_ilya|num_310')!.id, { status: 'GREEN' });
      },
    });
    expect(textIn(counted, 'number-no-condition')).toBe('Условия пока нет');
  });

  it('with the PDF of its topic the way to it stays', async () => {
    const app = await visit({ as: ILYA, url: '/student/numbers/124' });
    expect([hasTestId(app, 'number-condition-pdf'), hasTestId(app, 'number-no-condition')]).toEqual([true, false]);
  });
});

describe('9.12 · who sets the marks, on the page of a number', () => {
  it('is said to one who has handed in nothing, at a number of his homework; not at one that nobody has set', async () => {
    const app = await visit({ as: SOFIA, url: '/student/numbers/308', hints: false });
    expect(textIn(app, 'number-card-hint')).toBe('Отметки ставит автопроверка по фото, учитель может их поправить.');
    await app.open('/student/numbers/118');
    expect([hasTestId(app, 'number-card-hint'), textIn(app, 'number-nowhere')]).toEqual([false, 'Сейчас не задан: в твоих ДЗ его нет']);
  });

  it('is said to nobody who has: not at an unmarked number, a counted one or one of a homework that is done', async () => {
    const app = await visit({ as: ILYA, url: '/student/numbers/211' });
    expect(hasTestId(app, 'number-card-hint')).toBe(false);
    await app.open('/student/numbers/112');
    expect([hasTestId(app, 'number-card'), hasTestId(app, 'number-card-hint')]).toEqual([true, false]);
  });
});

describe('the overview', () => {
  it('7.16 · «засчитано 10» over the column of «Мой прогресс»: the sum of all topics, spoken as it stands', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/student' });
    expect(textIn(app, 'home-progress-column')).toBe('засчитано 10');
    expect(byTestId(app, 'home-progress-column')?.props).toMatchObject({ importantForAccessibility: 'auto', accessibilityElementsHidden: false });
    const read = app.mock.studentStudy.getProgressTopics();
    await app.advance(1_500);
    const { topics } = await read;
    expect(topics.reduce((sum, { counts }) => sum + counts.green + counts.yellow, 0)).toBe(10);
  });

  it('7.16 · with red marks alone the word stands without a zero, for the eye only', async () => {
    const app = await visit({
      as: 'kirill@example.com',
      url: '/student',
      arrange: ({ mock }) => {
        for (const row of mock.backend.store.statuses.all()) if (row.studentId === 'usr_kirill' && row.status !== null) mock.backend.store.statuses.update(row.id, { status: 'RED' } as never);
      },
    });
    expect(textIn(app, 'home-progress-column')).toBe('засчитано');
    expect(byTestId(app, 'home-progress-column')?.props.importantForAccessibility).toBe('no');
  });

  it('5.6 · the flame asks for a new number, and the hint says what a day is', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/student', hints: true });
    expect(textIn(app, 'streak-today-action')).toMatch(/^Реши новый номер — огонёк (загорится|не погаснет)$/);
    expect(textIn(app, 'home-streak')).toContain('Огонёк — дни подряд, когда засчитан новый номер');
  });
});
