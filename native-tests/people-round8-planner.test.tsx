// What three teachers said about lessons, homework drafts and «Расписание» on the eighth walk of the test people (docs/qa/round-08.md).
// Driven through the UI on the mock server; it is Monday, 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visit } from './support/drive';
import { launch, type AppHandle, type LaunchOptions } from './support/launch';
import { pickLessonStartToday } from './support/planner';
import { all, isHidden, textOf, walk, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const NEW_TEACHER = 'teacher3@example.com';
const DEV = 'dev@example.com';
const TOMORROW = '/teacher/lessons/les_tomorrow_group';
const lp = (lesson: string, who: string) => `lp_${lesson}_${who}`;

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const storeOf = (app: Pick<AppHandle, 'mock'>) => app.mock.backend.store;
/** The test ids of the page in the order they stand in it, of those asked for. */
const order = (app: AppHandle, ids: readonly string[]): string[] => {
  const seen: string[] = [];
  walk(rootOf(app), (node) => {
    const id = node.props.testID;
    if (typeof id === 'string' && ids.includes(id) && !seen.includes(id)) seen.push(id);
  });
  return seen;
};

const PHONE = { width: 402, height: 874 };
const UPRIGHT = { width: 820, height: 1180 };
function setWindow(size: { width: number; height: number }): void {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { ...size, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}
const onTablet: NonNullable<LaunchOptions['arrange']> = () => setWindow(UPRIGHT);

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

/** His set is taken away: he has signed up by himself. */
const withoutNumbers = (participantId: string) => (app: Pick<AppHandle, 'mock'>) => {
  const { lessonItems } = storeOf(app);
  for (const item of lessonItems.by('participantId', participantId)) lessonItems.delete(item.id);
};

afterEach(() => {
  setWindow(PHONE);
  jest.restoreAllMocks();
});

describe('the page of a lesson the day before (Ольга, Анна, Игорь)', () => {
  it('says when the board, the call and the numbers open, with the hints off too', async () => {
    const app = await visit({ as: ANNA, url: TOMORROW, hints: false });
    expect(labelOf(app, 'lesson-board-opens')).toMatch(/^Доска и видеозвонок с \d{2}:30 · номера у учеников с \d{2}:55$/);
    expect(hasTestId(app, 'lesson-board-starts')).toBe(false);
    expect(hasTestId(app, 'lesson-whiteboard-soon')).toBe(false);
  });

  it('in the panels of a tablet as well; nobody has numbers — nothing is said of them', async () => {
    const app = await visit({
      as: ANNA,
      url: TOMORROW,
      arrange: (handle) => {
        onTablet(handle);
        for (const who of ['artem', 'polina', 'kirill']) withoutNumbers(lp('les_tomorrow_group', who))(handle);
      },
    });
    expect(labelOf(app, 'lesson-board-opens')).toMatch(/^Доска и видеозвонок с \d{2}:30$/);
    expect(textAt(app, 'lesson-board-starts')).toMatch(/^Занятие начнётся само в \d{2}:00$/);
  });

  it('on the day itself the buttons say the first of it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_dasha_soon', hints: false });
    expect(labelOf(app, 'lesson-board-opens')).toMatch(/^Номера у ученика с \d{2}:05$/);
  });

  it('who has no numbers is seen among the others, and heard; his sheet says the same', async () => {
    const kirill = lp('les_tomorrow_group', 'kirill');
    const app = await visit({ as: ANNA, url: TOMORROW, arrange: withoutNumbers(kirill) });
    expect(textAt(app, `lesson-participant-no-numbers-${kirill}`)).toBe('номеров пока нет');
    expect(labelOf(app, `lesson-participant-toggle-${kirill}`)).toBe('Кирилл Зайцев, номеров пока нет');
    expect(textAt(app, `lesson-participant-toggle-${lp('les_tomorrow_group', 'artem')}`)).toContain('7 номеров');
    await tap(app, `#lesson-participant-toggle-${kirill}`);
    await slide(app);
    expect(textAt(app, `lesson-participant-empty-${kirill}`)).toBe('Номеров пока нет');
  });

  it('the extra numbers stand under their word', async () => {
    const artem = lp('les_tomorrow_group', 'artem');
    const app = await visit({ as: ANNA, url: TOMORROW });
    await tap(app, `#lesson-participant-toggle-${artem}`);
    await slide(app);
    expect(textAt(app, `lesson-extra-numbers-${artem}`)).toBe('дополнительные');
  });
});

describe('«Вести тоже» (Ольга)', () => {
  it('says before the press whether it can be undone: a lesson ahead, and one that is on', async () => {
    const app = await visit({ as: NEW_TEACHER, url: '/teacher/schedule', hints: false });
    await tap(app, '#staff-schedule-lesson-les_tomorrow_group');
    await slide(app);
    expect(hasTestId(app, 'schedule-lead-submit')).toBe(true);
    expect(textAt(app, 'schedule-lead-means')).toBe('Занятие будет среди ваших. Отказаться можно до начала');
    await tap(app, 'button:Закрыть');
    await slide(app);
    await tap(app, '#staff-schedule-lesson-les_live');
    await slide(app);
    expect(hasTestId(app, 'schedule-lead-submit')).toBe(true);
    expect(textAt(app, 'schedule-lead-means')).toBe('Занятие уже идёт: отказаться будет нельзя');
  });
});

describe('a new lesson (Игорь, Ольга)', () => {
  const FIELDS = ['lesson-new-student', 'lesson-new-starts-at', 'lesson-new-title', 'lesson-new-mode', 'lesson-new-note', 'lesson-new-speed'];

  it('begins with the day and the time; the speed stands with what it is for', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya', hints: false });
    expect(order(app, FIELDS)).toEqual(FIELDS);
    expect(plain(textOf(byTestId(app, 'lesson-new-solo')!))).toContain('Скорость решения, для подбора ИИ');
    expect(plain(String(byTestId(app, 'lesson-new-note')?.props.placeholder))).toBe('Например: логарифмы, 2 уровень. Пусто — темы выберет ИИ');
    await tap(app, 'radio:Выбрать вручную');
    await app.settle();
    expect(order(app, FIELDS)).toEqual(FIELDS.slice(0, 4));
  });

  it('by hand without a number the main button is «Выбрать номера», with one «Составить занятие»', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_ilya' });
    const create = jest.spyOn(app.runtime.api.planner, 'createLesson');
    await tap(app, 'radio:Выбрать вручную');
    await app.settle();
    expect(textAt(app, 'lesson-new-set-time')).toBe('Поставить время');
    await pickLessonStartToday(app, '#lesson-new-starts-at');
    expect(textAt(app, 'lesson-new-submit')).toBe('Выбрать номера');
    await tap(app, '#lesson-new-submit');
    expect(textAt(app, 'lesson-new-ask')).toBe('Отметьте номера галочкой');
    expect(create).not.toHaveBeenCalled();
    // The first card of his own topic.
    const numbers: string[] = [];
    walk(rootOf(app), (node) => {
      if (/^lesson-new-numbers-number-/.test(String(node.props.testID))) numbers.push(String(node.props.testID));
    });
    await tap(app, `#${numbers[0]}`);
    expect(textAt(app, 'lesson-new-submit')).toBe('Составить занятие');
    expect(hasTestId(app, 'lesson-new-error')).toBe(false);
  });

  it('an open one says who will see it, whatever the hints are', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/lessons/new?kind=open', hints: false });
    expect(textAt(app, 'open-lesson-means')).toBe('Увидят все ученики школы и запишутся сами. Номера — на странице занятия');
    expect(order(app, ['open-lesson-means', 'open-lesson-capacity'])[0]).toBe('open-lesson-means');
  });
});

describe('an empty place of a new teacher (Игорь)', () => {
  it('says what will be here; the whole school of a developer has simply no lessons', async () => {
    const lessons = await visit({ as: NEW_TEACHER, url: '/teacher/lessons', hints: false });
    expect(textAt(lessons, 'lessons-empty')).toBe('Здесь будут ваши занятия');
    const school = await visit({
      as: DEV,
      url: '/developer/lessons',
      arrange: (app) => {
        jest.spyOn(app.runtime.api.planner, 'listLessons').mockResolvedValue({ lessons: [], upcomingTotal: 0, pastTotal: 0, serverNow: '2026-11-16T09:00:00.000Z' } as never);
      },
    });
    expect(textAt(school, 'lessons-empty')).toBe('Занятий пока нет');
  });

  it('with nothing but issued drafts there is their fold, and no word that the place is empty', async () => {
    const app = await visit({
      as: NEW_TEACHER,
      url: '/teacher/homework-plans',
      arrange: (handle) => {
        jest.spyOn(handle.runtime.api.planner, 'listHomeworkPlans').mockResolvedValue({ drafts: [], issued: [], draftsTotal: 0, issuedTotal: 3, serverNow: '2026-11-16T09:00:00.000Z' } as never);
      },
    });
    expect(textAt(app, 'drafts-issued-toggle')).toBe('Выданные (3)');
    expect(hasTestId(app, 'drafts-empty')).toBe(false);
  });
});

describe('a lesson that is over (Игорь)', () => {
  it('counts green and yellow as «засчитано», keeps the mark of the teacher, and has no check before a zero', async () => {
    const lessonId = 'les_tomorrow_group';
    const [artem, polina, kirill] = ['artem', 'polina', 'kirill'].map((who) => lp(lessonId, who)) as [string, string, string];
    const app = await launch({
      as: ANNA,
      url: TOMORROW,
      arrange: (handle) => {
        const { lessons, participants, lessonItems } = storeOf(handle);
        lessons.update(lessonId, { status: 'FINISHED', startsAt: '2026-11-16T06:00:00.000Z', finishedAt: '2026-11-16T07:00:00.000Z' });
        participants.update(artem, { joinedAt: '2026-11-16T06:01:00.000Z', attendance: 'PRESENT' });
        participants.update(polina, { attendance: 'EXCUSED' });
        participants.update(kirill, { attendance: 'ABSENT' });
        const [first, second] = lessonItems.by('participantId', artem);
        lessonItems.update(first!.id, { result: 'SOLVED' });
        lessonItems.update(second!.id, { result: 'PARTIAL' });
      },
    });
    await app.settle();
    expect(textAt(app, 'lesson-board-figure')).toMatch(/^засчитано 2 из \d+$/);
    expect(labelOf(app, `lesson-participant-toggle-${artem}`)).toContain('засчитано 2 из 7');
    expect(hasTestId(app, `lesson-participant-solved-${artem}`)).toBe(true);
    const saysIn = (id: string, words: string) => all(byTestId(app, `lesson-participant-toggle-${id}`)!, (node) => !isHidden(node) && plain(textOf(node)) === words).length > 0;
    expect(saysIn(polina, 'по уважительной')).toBe(true);
    expect(labelOf(app, `lesson-participant-toggle-${polina}`)).toContain('по уважительной');
    expect(saysIn(kirill, 'не был')).toBe(true);
    for (const id of [polina, kirill]) {
      expect(textAt(app, `lesson-participant-toggle-${id}`)).not.toContain('входа не было');
      expect(textAt(app, `lesson-participant-toggle-${id}`)).toContain('0/7');
      expect(hasTestId(app, `lesson-participant-solved-${id}`)).toBe(false);
    }
  });
});
