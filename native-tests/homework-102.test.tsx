// The owner's list of 02.01.2027 in the pupil's homework (docs/spec/102-owner-list.md §3.2, §3.3): the overdue ones first, a homework without old red, one
// sheet of forty numbers, the line about who sets the marks, a number without a statement. Driven through the UI against the in-process mock server.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { lightTheme } from '@/theme';

import { byTestId, hasTestId, tap, visibleText, visit, wait, type VisitOptions } from './support/drive';
import { device } from './support/fakes';
import type { AppHandle } from './support/launch';
import { keepPickedPhotosWhole, showHomeworkNumber } from './support/student';
import { all, flattenStyle, isHidden, textOf, type HostNode } from './support/tree';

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

const ILYA = 'ilya@example.com';
const ARTEM = 'artem@example.com';
const SOFIA = 'sofia@example.com';
const SASHA = 'sasha@example.com';
const LEV = 'lev@example.com';
const DAY = 24 * 60 * 60_000;

type Arrange = NonNullable<VisitOptions['arrange']>;
type Store = Parameters<Arrange>[0]['mock']['backend']['store'];

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textIn = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const labelOf = (app: AppHandle, testID: string) => plain(String(byTestId(app, testID)?.props.accessibilityLabel ?? ''));
const seen = (app: AppHandle) => plain(visibleText(app));
const reread = async (app: AppHandle) => {
  await app.rntl.act(async () => void app.queryClient.invalidateQueries());
  await app.settle();
};
const attach = async (app: AppHandle, index = 1) => {
  await tap(app, '#homework-hand-in');
  device().picker.nextAssets = [{ uri: `file:///data/user/0/cache/ImagePicker/solution-${index}.jpg`, name: `solution-${index}.jpg`, mimeType: 'image/jpeg', size: 240_000 }];
  await tap(app, '#photo-source-library');
  await keepPickedPhotosWhole(app);
  await wait(app, 3_000, 'the photo has arrived');
};
const handOver = async (app: AppHandle) => {
  await tap(app, '#homework-check-start');
  await wait(app, 3_000, 'handed in');
};

/** The one of the app that is on: every launch has its own modules. */
const setWindow = (width: number, height: number) => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
const onTablet = () => setWindow(820, 1180);
afterEach(() => setWindow(402, 874));

describe('1.8 · overdue first', () => {
  it('a tablet opens the overdue one, the first of its list; one he has opened stays', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks', device: onTablet });
    const rows = all(byTestId(app, 'homeworks-list') as HostNode, (node) => /^homework-card-/.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.testID));
    expect(rows[0]).toBe('homework-card-hw_ilya_overdue');
    expect(textIn(app, 'homework-numbers')).toContain('просрочено');
    expect(hasTestId(app, 'homeworks-overdue')).toBe(false);
    await tap(app, '#homework-card-hw_ilya_soon');
    // Its deadline passes while he works in it: the row goes up, and the panel is not swapped.
    app.mock.backend.store.homeworks.update('hw_ilya_soon', { deadlineAt: new Date(Date.now() - 60_000).toISOString() });
    await reread(app);
    const after = all(byTestId(app, 'homeworks-list') as HostNode, (node) => /^homework-card-/.test(String(node.props.testID)) && !isHidden(node)).map((node) => String(node.props.testID));
    expect(after.slice(0, 2)).toEqual(['homework-card-hw_ilya_soon', 'homework-card-hw_ilya_overdue']);
    expect(textIn(app, 'homework-numbers')).toContain('130');
  });
});

describe('2.9 · a new homework without old red (Артём)', () => {
  const NEW = '/student/homeworks/hw_artem_issued';

  it.each([['a phone', undefined], ['a tablet', onTablet]] as const)('on %s: grey tiles, no mark on the card, no line about marks; «перерешать» nowhere', async (_, on) => {
    const app = await visit({ as: ARTEM, url: NEW, device: on });
    expect(textIn(app, 'homework-overview-left')).toBe('Осталось 2 из 2');
    expect([labelOf(app, 'homework-overview-tile-220'), labelOf(app, 'homework-overview-tile-226')]).toEqual(['220, не отмечено', '226, не отмечено']);
    await showHomeworkNumber(app, '220');
    expect(textIn(app, 'number-card-220')).not.toContain('не решено');
    expect(hasTestId(app, 'homework-hint')).toBe(false);
    await app.open('/student/homeworks');
    expect(textIn(app, 'homework-card-hw_artem_issued')).not.toContain('перерешать');
    // On the page of the number it is his progress, and stays.
    await app.open('/student/numbers/220');
    expect(seen(app)).toContain('не решено');
  });

  it('comes back red where it is judged: a mark of the teacher by a paper notebook, and only at that number', async () => {
    const app = await visit({ as: ARTEM, url: NEW });
    const { backend } = app.mock;
    const number = backend.store.numbers.all().find((row) => row.number === '220')!;
    await app.advance(1_000);
    await app.rntl.act(async () => {
      backend.progress.write({
        source: 'teacher',
        status: 'RED',
        studentId: 'usr_artem',
        homeworkNumberId: number.id,
        actor: backend.store.users.get('usr_anna')!,
        references: { assignmentId: 'hw_artem_issued' },
      });
    });
    await reread(app);
    expect([labelOf(app, 'homework-overview-tile-220'), labelOf(app, 'homework-overview-tile-226')]).toEqual(['220, не решено', '226, не отмечено']);
    expect(textIn(app, 'homework-overview-left')).toBe('Осталось 2 из 2');
  });
});

describe('9.13 · one sheet of forty numbers is not «сдано»', () => {
  /** The homework has forty numbers he has no mark at; `photos` of them lie with the teacher already. */
  const forty =
    (studentId: string, id: string, deadline: number, photos = 0): Arrange =>
    ({ mock }) => {
      const { store } = mock.backend as { store: Store };
      const [first] = store.homeworkNumbers.by('assignmentId', id);
      for (const row of store.homeworkNumbers.by('assignmentId', id)) store.homeworkNumbers.delete(row.id);
      const marked = new Set(store.statuses.by('studentId', studentId).map((row) => row.homeworkNumberId));
      const free = store.numbers.all().filter((row) => !marked.has(row.id)).slice(0, 40);
      if (!first || free.length < 40) throw new Error('forty numbers without a mark are needed');
      for (const row of free) store.homeworkNumbers.insert({ ...first, id: `ai_forty_${row.id}`, assignmentId: id, homeworkNumberId: row.id });
      store.homeworks.update(id, { deadlineAt: new Date(Date.now() + deadline).toISOString(), createdAt: new Date(Date.now() - 10 * DAY).toISOString() });
      const [photo] = store.homeworkPhotos.all();
      for (let index = 0; index < photos; index += 1) {
        store.homeworkPhotos.insert({ ...photo!, id: `hp_forty_${index}`, assignmentId: id, createdAt: new Date(Date.now() - DAY + index * 1_000).toISOString() });
      }
    };
  /** The ink of its label: of the main button it is the one on the mint. */
  const inkOf = (app: AppHandle, testID: string) => {
    const [label] = all(byTestId(app, testID) as HostNode, (node) => node.type === 'Text');
    return flattenStyle(label?.props.style).color;
  };

  it('the rest keeps its deadline: the headline, «1 фото у учителя», the main button, the row', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks/hw_orphan_1', consents: 'fixtures', arrange: forty('usr_orphan', 'hw_orphan_1', 3 * DAY) });
    const main = inkOf(app, 'homework-hand-in');
    await attach(app);
    await handOver(app);
    expect([textIn(app, 'homework-overview-left'), textIn(app, 'homework-overview-caption')]).toEqual(['Осталось 40 из 40', '1 фото у учителя']);
    expect(textIn(app, 'homework-overview')).toContain('до четверга');
    expect([textIn(app, 'homework-hand-in'), inkOf(app, 'homework-hand-in')]).toEqual(['Добавить фото', main]);
    expect(textIn(app, 'homework-photos-with-teacher-at')).toMatch(/^Сдано сегодня, \d\d:\d\d$/);
    // He has read who looks at them before the hand-in (10.8).
    expect(hasTestId(app, 'homework-by-teacher')).toBe(false);
    await app.open('/student/homeworks');
    expect(textIn(app, 'homework-card-hw_orphan_1')).toMatch(/1 фото у учителя ?до четверга, \d\d:\d\d/);
    expect(labelOf(app, 'homework-card-hw_orphan_1')).toContain('1 фото у учителя, до четверга');
    // The same words, as calm, wherever it is named: over the month, and at each of its numbers.
    const { store } = app.mock.backend;
    // His other homework is due sooner: here the large one is the next.
    for (const row of store.homeworks.by('studentId', 'usr_orphan')) if (row.id !== 'hw_orphan_1') store.homeworks.update(row.id, { deadlineAt: new Date(Date.now() + 9 * DAY).toISOString() });
    await reread(app);
    await app.open('/student/deadlines');
    expect(textIn(app, 'schedule-next-deadline-due')).toMatch(/^1 фото у учителя ?·? ?до четверга, \d\d:\d\d/);
    const [words] = all(byTestId(app, 'schedule-next-deadline-due') as HostNode, (node) => node.type === 'Text' && textOf(node).includes('у учителя'));
    expect(flattenStyle(words?.props.style).color).toBe(lightTheme.colors.textMuted);
    const inIt = store.numbers.all().find((row) => row.id === store.homeworkNumbers.by('assignmentId', 'hw_orphan_1')[0]!.homeworkNumberId)!;
    await app.open(`/student/numbers/${inIt.number}`);
    expect(labelOf(app, 'number-homework')).toMatch(/\. 1 фото у учителя, до четверга/);
    await app.open('/student/homeworks/hw_orphan_1');
    // Taken off, it takes no «сдано» with it: nobody has said that.
    await app.rntl.fireEvent.press(app.screen.getAllByLabelText(/^Открыть фото 1 из 1/)[0]!);
    await app.settle();
    await app.rntl.fireEvent.press(app.screen.getAllByLabelText(/^Удалить фото 1 из 1/)[0]!);
    await app.settle();
    expect(seen(app)).toContain('Учитель его уже видит. Вернуть не получится');
  });

  it('overdue it is overdue: first in the list, and its page says that it can still be handed in', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks', consents: 'fixtures', arrange: forty('usr_orphan', 'hw_orphan_1', -2 * DAY, 1) });
    const [first] = all(byTestId(app, 'homeworks-list') as HostNode, (node) => /^homework-card-/.test(String(node.props.testID)));
    expect(first?.props.testID).toBe('homework-card-hw_orphan_1');
    expect(textIn(app, 'homework-card-hw_orphan_1')).toMatch(/1 фото у учителя ?просрочено 2 дня/);
    await app.open('/student/homeworks/hw_orphan_1');
    expect(textIn(app, 'homework-overview')).toContain('просрочено 2 дня');
    expect(textIn(app, 'homework-hint')).toBe('Ещё можно сдать, учитель увидит, что позже');
  });

  it('with sheets enough for what is open it is «сдано, ждёт проверки», and the button is his own wish', async () => {
    const app = await visit({ as: LEV, url: '/student/homeworks/hw_orphan_1', consents: 'fixtures', arrange: forty('usr_orphan', 'hw_orphan_1', 3 * DAY, 3) });
    const main = inkOf(app, 'homework-hand-in');
    expect(textIn(app, 'homework-overview-caption')).toBe('3 фото у учителя');
    await attach(app);
    // One more on the phone is said first.
    expect(textIn(app, 'homework-overview-caption')).toBe('не все фото сданы');
    await handOver(app);
    expect([textIn(app, 'homework-overview-left'), textIn(app, 'homework-overview-caption')]).toEqual(['Сдано, ждёт проверки', 'без отметки: 40 из 40']);
    expect(inkOf(app, 'homework-hand-in')).not.toBe(main);
  });

  it('the AI allowed since: the same words, and the button does not say that the photo is still to be handed in', async () => {
    const app = await visit({ as: SASHA, url: '/student/homeworks/hw_sasha_open', consents: 'fixtures', arrange: forty('usr_sasha', 'hw_sasha_open', 3 * DAY) });
    await attach(app);
    await handOver(app);
    app.mock.backend.consent.record({ studentId: 'usr_sasha', givenBy: 'student', signerName: 'Саша', aiAllowed: true });
    await reread(app);
    await wait(app, 2_000, 'read again');
    expect([textIn(app, 'homework-overview-left'), textIn(app, 'homework-overview-caption')]).toEqual(['Осталось 40 из 40', '1 фото у учителя']);
    expect(textIn(app, 'homework-check-start')).toBe('Проверить нейросетью');
    await app.open('/student/homeworks');
    expect(textIn(app, 'homework-card-hw_sasha_open')).toContain('1 фото у учителя');
  });
});

describe('9.12 · «Отметки ставит автопроверка…»', () => {
  const WHO_MARKS = 'Отметки ставит автопроверка по фото, учитель может их поправить.';

  it('stands in the first homework of one who has handed in nothing, and goes with the press', async () => {
    const app = await visit({ as: SOFIA, url: '/student/homeworks/hw_sofia_1' });
    expect(textIn(app, 'homework-hint')).toBe(WHO_MARKS);
    await attach(app);
    expect(textIn(app, 'homework-hint')).toBe(WHO_MARKS);
    await tap(app, '#homework-check-start');
    await app.advance(1_500);
    expect([textIn(app, 'homework-check-start'), hasTestId(app, 'homework-hint')]).toEqual(['Проверяется…', false]);
    await wait(app, 60_000, 'the check has ended');
    expect(hasTestId(app, 'homework-hint')).toBe(false);
  });

  it('is not there for one who has had a check, in a homework he has not begun', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_today' });
    expect(hasTestId(app, 'homework-numbers')).toBe(true);
    expect(hasTestId(app, 'homework-hint')).toBe(false);
  });
});

describe('1.7 · a number without a statement (Илья)', () => {
  it('says so in the very place, over «Спросить учителя», and does not send him to the notebook', async () => {
    const app = await visit({ as: ILYA, url: '/student/homeworks/hw_ilya_multi' });
    await showHomeworkNumber(app, '310');
    expect(textIn(app, 'number-no-condition-310')).toBe('Условия пока нет, спроси учителя');
    expect([hasTestId(app, 'number-notebook-310'), hasTestId(app, 'number-ask-310')]).toEqual([false, true]);
    await showHomeworkNumber(app, '308');
    expect([hasTestId(app, 'number-no-condition-308'), hasTestId(app, 'number-notebook-308')]).toEqual([false, true]);
  });

  it('of a counted number there is nothing to ask; a topic with its PDF keeps the way to it', async () => {
    const app = await visit({
      as: ILYA,
      url: '/student/homeworks/hw_ilya_multi',
      arrange: ({ mock }) => {
        const { store } = mock.backend as { store: Store };
        const number = store.numbers.all().find((row) => row.number === '310')!;
        const row = store.statuses.by('studentId', 'usr_ilya').find((entry) => entry.homeworkNumberId === number.id)!;
        store.statuses.update(row.id, { status: 'GREEN', statusChangedAt: new Date(Date.now() - 60_000).toISOString() });
      },
    });
    await showHomeworkNumber(app, '310');
    expect(textIn(app, 'number-no-condition-310')).toBe('Условия пока нет');
    await app.open('/student/homeworks/hw_ilya_overdue');
    await showHomeworkNumber(app, '124');
    expect([hasTestId(app, 'number-condition-pdf-124'), hasTestId(app, 'number-no-condition-124')]).toEqual([true, false]);
  });
});
