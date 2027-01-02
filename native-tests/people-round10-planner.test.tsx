// What two teachers said about lessons, homework drafts and «Расписание» on the tenth walk of the test people (docs/qa/round-10.md).
// Driven through the UI on the mock server; it is Monday, 16 November 2026, noon in Moscow.
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const LIVE = '/teacher/lessons/les_live';
const KIRILL = 'lp_les_live_kirill';
const POLINA = 'lp_les_live_polina';
const DRAFT = '/teacher/homework-plans/hp_ready';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ').replace(/\u2060/g, '');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const isDisabled = (app: AppHandle, id: string): boolean => ((byTestId(app, id)?.props.accessibilityState ?? {}) as { disabled?: boolean }).disabled === true;
const isSelected = (app: AppHandle, id: string): boolean => ((byTestId(app, id)?.props.accessibilityState ?? {}) as { selected?: boolean }).selected === true;
const idsIn = (node: HostNode, pattern: RegExp): string[] =>
  all(node, (entry) => typeof entry.props.testID === 'string' && pattern.test(entry.props.testID)).map((entry) => String(entry.props.testID));
const idsOf = (app: AppHandle, pattern: RegExp): string[] => idsIn(app.screen.container as unknown as HostNode, pattern);
const tileOf = (app: AppHandle, number: string): string => idsOf(app, /^(lesson|draft)-tile-/).find((id) => textAt(app, id) === number)!;

const PHONE = { width: 402, height: 874 };
const LYING = { width: 1180, height: 820 };

function setWindow(size: { width: number; height: number }): void {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { ...size, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}
const onTablet: NonNullable<LaunchOptions['arrange']> = () => setWindow(LYING);

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

async function wait(app: AppHandle, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 500) await app.advance(Math.min(left, 500));
  await app.settle();
}

async function openStudent(app: AppHandle, id: string): Promise<void> {
  await tap(app, `#lesson-participant-toggle-${id}`);
  await slide(app);
}

async function closeSheet(app: AppHandle): Promise<void> {
  await tap(app, 'button:Закрыть');
  await slide(app);
}

afterEach(() => {
  setWindow(PHONE);
  jest.restoreAllMocks();
});

describe('«ДЗ выдано» of a draft for several (Анна, Игорь)', () => {
  const toggles = (app: AppHandle) => idsOf(app, /^draft-participant-toggle-/);
  const idOf = (toggle: string) => toggle.replace('draft-participant-toggle-', '');

  it('a tablet: the answer stands under the last row, so no row moves, and so does «Выдача отменена»', async () => {
    const app = await visit({ as: ANNA, url: DRAFT, arrange: onTablet });
    const order = () => idsOf(app, /^(draft-participant-toggle-.*|draft-notice)$/);
    const rows = toggles(app);
    expect(rows.length).toBeGreaterThan(1);
    const [first = ''] = rows;
    await tap(app, `#${first}`);
    await tap(app, `#draft-participant-issue-${idOf(first)}`);
    await app.settle();
    expect(textAt(app, 'draft-notice')).toMatch(/^ДЗ выдано: /);
    expect(order()).toEqual([...rows, 'draft-notice']);
    // … in the panel of the rows and not under both.
    await tap(app, '#draft-notice-undo');
    await app.settle();
    expect(textAt(app, 'draft-notice')).toMatch(/^Выдача отменена/);
    expect(order()).toEqual([...rows, 'draft-notice']);
  });

  it('a phone: it is said in the sheet of the student it is about, and waits under the list for the others', async () => {
    const app = await visit({ as: ANNA, url: DRAFT });
    const [first = '', second = ''] = toggles(app);
    await tap(app, `#${first}`);
    await slide(app);
    await tap(app, `#draft-participant-issue-${idOf(first)}`);
    await app.settle();
    expect(textAt(app, 'draft-sheet-notice')).toMatch(/^ДЗ выдано: /);
    await closeSheet(app);
    expect(hasTestId(app, 'draft-notice')).toBe(true);

    await tap(app, `#${second}`);
    await slide(app);
    expect(hasTestId(app, 'draft-participant-sheet')).toBe(true);
    expect(hasTestId(app, 'draft-sheet-notice')).toBe(false);
    await closeSheet(app);
    expect(textAt(app, 'draft-notice')).toMatch(/^ДЗ выдано: /);
    expect(idsOf(app, /^(draft-participant-toggle-.*|draft-notice)$/).at(-1)).toBe('draft-notice');
  });
});

describe('a new solution of a number the teacher has marked (приёмка)', () => {
  /** From her own phone; the AI has counted it. */
  function handInAgain(app: AppHandle, itemId: string): void {
    const { store } = app.mock.backend;
    const last = store.submissions.by('itemId', itemId).at(-1)!;
    const now = new Date(Date.now()).toISOString();
    store.submissions.insert({ ...last, id: `${last.id}_again`, verdict: 'CORRECT', status: 'DONE', submittedAt: now, checkedAt: now });
    store.lessonItems.update(itemId, { result: 'SOLVED' });
  }

  it('the AI has counted it: the row says so beside what waits, a press opens what waits, and a look puts it out', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, POLINA);
    // The red one of the AI: he looks at it and leaves.
    const red = app.mock.backend.store.lessonItems.by('participantId', POLINA).find((item) => item.result === 'NOT_SOLVED')!;
    await tap(app, `#lesson-tile-${red.id}`);
    await closeSheet(app);
    const before = textAt(app, `lesson-participant-signal-${POLINA}`);
    expect(before).toMatch(/^\d+ сдач\S+ жд\S+ отметки$/);

    await app.advance(61_000);
    handInAgain(app, red.id);
    await wait(app, 31_000);
    await app.rntl.act(async () => void app.queryClient.refetchQueries({ queryKey: ['planner', 'getLessonBoard', 'les_live'] }));
    await app.settle();
    expect(textAt(app, `lesson-participant-signal-${POLINA}`)).toMatch(/^\d+ сдач\S+ жд\S+ отметки1 новое решение$/);
    expect(labelOf(app, `lesson-participant-toggle-${POLINA}`)).toMatch(/отметки · 1 новое решение/);

    await openStudent(app, POLINA);
    expect(labelOf(app, `lesson-participant-state-${POLINA}`)).toMatch(/отметки · 1 новое решение$/);
    expect(isSelected(app, `lesson-tile-${red.id}`)).toBe(false);
    expect(labelOf(app, `lesson-tile-${red.id}`)).toContain('новое решение');
    await tap(app, `#lesson-tile-${red.id}`);
    await closeSheet(app);
    expect(textAt(app, `lesson-participant-signal-${POLINA}`)).toBe(before);
  });
});

describe('«ИИ не изменил набор», closed by the teacher (Анна)', () => {
  const DASHA = '/teacher/lessons/les_dasha_soon';

  it('does not come back with a mark of attendance, and the answer to a new wish is shown', async () => {
    const app = await visit({ as: ANNA, url: DASHA });
    const [answer = ''] = idsOf(app, /^lesson-plan-.*-answer$/);
    // What was asked the app does not know after a restart.
    expect(textAt(app, answer)).toBe('ИИ не изменил наборПоследняя просьба к ИИ ничего не изменила. Номера можно убрать и добавить вручную.');
    await tap(app, 'button:Закрыть');
    expect(hasTestId(app, answer)).toBe(false);

    const [participant] = app.mock.backend.store.participants.by('lessonId', 'les_dasha_soon');
    // A mark of attendance, here or on another device: the server writes the participant.
    app.mock.backend.store.participants.update(participant!.id, { updatedAt: new Date(Date.now() + 1_000).toISOString() });
    await app.rntl.act(async () => void app.queryClient.refetchQueries({ queryKey: ['planner', 'getLessonBoard', 'les_dasha_soon'] }));
    await app.settle();
    expect(hasTestId(app, answer)).toBe(false);

    await tap(app, `#lesson-participant-ai-${participant!.id}`);
    await slide(app);
    await tap(app, 'radio:Изменить');
    await fill(app, '#lesson-ai-pick-note', 'убери 999999');
    await tap(app, '#lesson-ai-pick-submit');
    await slide(app);
    await wait(app, 12_000);
    expect(textAt(app, answer)).toContain('По просьбе «убери 999999» ничего не изменилось');
  });

  it('«уже максимум номеров» is not said of a set that has room', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_manual' });
    expect(app.mock.backend.store.participants.by('lessonId', 'les_manual')[0]?.planError).toBe('plan-error:setFull');
    expect(idsOf(app, /^lesson-tile-/).length).toBeGreaterThan(0);
    expect(idsOf(app, /^lesson-plan-.*-answer$/)).toEqual([]);
    expect(visibleText(app)).not.toContain('максимум номеров');
  });
});

describe('who has no numbers, seen from the lists (Анна, Игорь)', () => {
  it('«Занятия»: one of three without numbers is said in the row, and is right at once when he has got them', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/lessons',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        const [, second] = store.participants.by('lessonId', 'les_tomorrow_group');
        for (const item of store.lessonItems.by('participantId', second!.id)) store.lessonItems.delete(item.id);
      },
    });
    await app.settle();
    expect(textAt(app, 'lesson-open-les_tomorrow_group')).toContain('у 1 нет номеров');
    expect(labelOf(app, 'lesson-open-les_tomorrow_group')).toContain('у 1 нет номеров');
  });

  it('«Расписание»: a lesson of his own says that it has none, somebody else’s does not', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/schedule?day=2026-11-17' });
    await slide(app);
    expect(textAt(app, 'staff-schedule-lesson-les_open_mine')).toContain('номеров пока нет');
    expect(labelOf(app, 'staff-schedule-lesson-les_open_mine')).toContain('номеров пока нет');
    expect(textAt(app, 'staff-schedule-lesson-les_tomorrow_group')).not.toContain('номеров пока нет');
  });

  it('«Расписание» says of a pick what «Занятия» say: it is running, it has failed', async () => {
    const own = (app: AppHandle) => app.mock.backend.store.participants.by('lessonId', 'les_open_mine');
    const rowWith = async (patch: (now: string) => object) => {
      const app = await visit({
        as: ANNA,
        url: '/teacher/schedule?day=2026-11-17',
        arrange: ({ mock }) => {
          const { store } = mock.backend;
          for (const participant of store.participants.by('lessonId', 'les_open_mine')) store.participants.update(participant.id, patch(new Date(Date.now()).toISOString()));
        },
      });
      await slide(app);
      expect(own(app).length).toBeGreaterThan(0);
      return [textAt(app, 'staff-schedule-lesson-les_open_mine'), labelOf(app, 'staff-schedule-lesson-les_open_mine')];
    };
    for (const said of await rowWith((now) => ({ planError: null, planGeneratedAt: null, createdAt: now, updatedAt: now }))) {
      expect(said).toContain('ИИ подбирает…');
      expect(said).not.toContain('номеров пока нет');
    }
    for (const said of await rowWith((now) => ({ planError: 'plan-error:failed', planGeneratedAt: null, updatedAt: now }))) {
      expect(said).toContain('ИИ не подобрал номера');
      expect(said).not.toContain('номеров пока нет');
    }
  });
});

describe('the sheets «Добавить номер» (приёмка)', () => {
  it('a draft: the button names the missing step, a press says how, the first tick makes it «Добавить»', async () => {
    const app = await visit({ as: ANNA, url: DRAFT });
    const [row = ''] = idsOf(app, /^draft-participant-toggle-/);
    await tap(app, `#${row}`);
    await slide(app);
    await tap(app, `#draft-participant-add-${row.replace('draft-participant-toggle-', '')}`);
    await slide(app);
    expect(textAt(app, 'draft-add-pick')).toBe('Выбрать номера');
    expect(isDisabled(app, 'draft-add-pick')).toBe(false);
    await tap(app, '#draft-add-pick');
    expect(textAt(app, 'draft-add-ask')).toBe('Отметьте номера галочкой');
    const free = idsOf(app, /^draft-add-number-/).find((id) => !isDisabled(app, id))!;
    await tap(app, `#${free}`);
    expect(hasTestId(app, 'draft-add-ask')).toBe(false);
    expect(hasTestId(app, 'draft-add-pick')).toBe(false);
    expect(textAt(app, 'draft-add-submit')).toBe('Добавить');
  });

  it('a lesson: one button in the place of «В основную» and «В доп.»', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, POLINA);
    await tap(app, `#lesson-participant-add-${POLINA}`);
    await slide(app);
    expect(hasTestId(app, 'lesson-add-to-main')).toBe(false);
    await tap(app, '#lesson-add-pick');
    expect(textAt(app, 'lesson-add-ask')).toBe('Отметьте номера галочкой');
    const free = idsOf(app, /^lesson-add-number-/).find((id) => !isDisabled(app, id))!;
    await tap(app, `#${free}`);
    expect(hasTestId(app, 'lesson-add-ask')).toBe(false);
    expect([textAt(app, 'lesson-add-to-main'), textAt(app, 'lesson-add-to-extra')]).toEqual(['В основную', 'В доп.']);
  });
});

describe('a deleted lesson (Игорь)', () => {
  it('leads back where it was opened from, and there it is said which one it was — once', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/schedule' });
    const own = app.mock.backend.store.lessons.get('les_igor_1')!;
    expect(own).toBeDefined();
    await app.rntl.act(async () => {
      (require('expo-router') as typeof import('expo-router')).router.push('/teacher/lessons/les_igor_1');
    });
    await slide(app);
    await tap(app, '#lesson-board-menu');
    await slide(app);
    await tap(app, '#lesson-board-actions-delete');
    await slide(app);
    await tap(app, 'button:Да, удалить');
    await slide(app);
    expect(app.path()).toContain('/teacher/schedule');
    expect(textAt(app, 'lesson-deleted')).toMatch(/^Занятие удалено: [А-ЯЁ].+, .+\d\d:\d\d$/);
    await wait(app, 9_000);
    expect(hasTestId(app, 'lesson-deleted')).toBe(false);
  });
});

describe('a lesson deleted from the card of its student (Игорь)', () => {
  it('is gone from the card at once, and the card says which one it was', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_dasha/lessons' });
    await slide(app);
    const row = 'student-lesson-toggle-les_dasha_soon';
    expect(hasTestId(app, row)).toBe(true);
    await app.rntl.act(async () => {
      (require('expo-router') as typeof import('expo-router')).router.push('/teacher/lessons/les_dasha_soon');
    });
    await slide(app);
    await tap(app, '#lesson-board-menu');
    await slide(app);
    await tap(app, '#lesson-board-actions-delete');
    await slide(app);
    await tap(app, 'button:Да, удалить');
    await slide(app);
    expect(app.path()).toContain('/teacher/students/usr_dasha');
    expect(textAt(app, 'lesson-deleted')).toMatch(/^Занятие удалено: Даша Белова, .+\d\d:\d\d$/);
    expect(hasTestId(app, row)).toBe(false);
  });
});

describe('the class of a running lesson', () => {
  it('a mark «не был» is under his name at once, and is spoken once', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, KIRILL);
    await tap(app, `#lesson-attendance-${KIRILL}`);
    await slide(app);
    await tap(app, '#lesson-attendance-ABSENT');
    await slide(app);
    await closeSheet(app);
    expect(textAt(app, `lesson-participant-facts-${KIRILL}`)).toMatch(/^не был/);
    expect(labelOf(app, `lesson-participant-toggle-${KIRILL}`).match(/не был/g)).toHaveLength(1);
    expect(hasTestId(app, `lesson-participant-signal-${KIRILL}`)).toBe(false);
  });

  it('a number that waits is opened on its solution, and keeps its place once it is marked; another one has it after the statement', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, POLINA);
    // What the student has sent, and the statement with «Показать ответ».
    const order = () => idsOf(app, /^lesson-item-(submission|answer-toggle)-[a-zA-Z0-9_]+$/);
    await tap(app, `#${tileOf(app, '010206')}`);
    const waiting = order();
    expect(waiting).toHaveLength(2);
    expect(waiting[0]).toMatch(/^lesson-item-submission-/);
    await tap(app, `#lesson-item-result-${waiting[0]!.replace('lesson-item-submission-', '')}-SOLVED`);
    await app.settle();
    expect(order()).toEqual(waiting);
    await tap(app, `#${tileOf(app, '010203')}`);
    expect(order().at(-1)).toMatch(/^lesson-item-submission-/);
  });

  it('… also when it was marked in «Решение и ответ»: the sheet comes back as it was', async () => {
    const app = await visit({ as: ANNA, url: LIVE });
    await openStudent(app, POLINA);
    const order = () => idsOf(app, /^lesson-item-(submission|answer-toggle)-[a-zA-Z0-9_]+$/);
    await tap(app, `#${tileOf(app, '010206')}`);
    const waiting = order();
    const item = waiting[0]!.replace('lesson-item-submission-', '');
    await tap(app, `#lesson-item-submission-${item}-review`);
    await slide(app);
    await tap(app, `#lesson-item-result-${item}-SOLVED`);
    await app.settle();
    await closeSheet(app);
    await slide(app);
    expect(app.mock.backend.store.lessonItems.get(item)?.result).toBe('SOLVED');
    expect(order()).toEqual(waiting);
    // His numbers are closed and opened again: now it is one of the marked.
    await closeSheet(app);
    await openStudent(app, POLINA);
    await tap(app, `#${tileOf(app, '010206')}`);
    expect(order()).toEqual([...waiting].reverse());
  });
});

describe('a lesson that is over', () => {
  it('has no «ИИ не изменил набор»: its set is not prepared any more', async () => {
    const answers = async (finishedAt: string | null) => {
      const app = await visit({
        as: ANNA,
        url: '/teacher/lessons/les_dasha_soon',
        arrange: ({ mock }) => {
          if (finishedAt) mock.backend.store.lessons.update('les_dasha_soon', { startsAt: '2026-11-16T07:00:00.000Z', finishedAt });
        },
      });
      await slide(app);
      expect(idsOf(app, /^lesson-tile-/).length).toBeGreaterThan(0);
      return idsOf(app, /^lesson-plan-.*-answer$/).length;
    };
    expect(await answers(null)).toBe(1);
    expect(await answers('2026-11-16T08:00:00.000Z')).toBe(0);
  });
});

describe('a lesson that is over and had nobody (приёмка)', () => {
  it('says so in one line, without the button that led to «Некому выдавать» and without its row', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/lessons/les_open_empty' });
    expect(textAt(app, 'lesson-board-nobody')).toBe('Никто не записался');
    expect(hasTestId(app, 'lesson-issue-homework')).toBe(false);
    await tap(app, '#lesson-board-menu');
    await slide(app);
    expect(hasTestId(app, 'lesson-board-actions-delete')).toBe(true);
    expect(hasTestId(app, 'lesson-board-actions-homework')).toBe(false);
  });
});

describe('the forms (Анна, Игорь)', () => {
  it('a look at «Открытое» and back: the student is still chosen', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/new?studentId=usr_polina' });
    await tap(app, 'Открытое, с записью');
    await app.settle();
    expect(app.path()).toContain('kind=open');
    expect(hasTestId(app, 'lesson-new-student')).toBe(false);
    await tap(app, 'Одному ученику');
    await app.settle();
    expect(hasTestId(app, 'lesson-targets')).toBe(false);
    expect(textAt(app, 'lesson-new-student')).toContain('Полина');
  });

  it('a begun homework is the first thing on «Черновики ДЗ», in place of the words about the empty page', async () => {
    const app = await visit({
      as: IGOR,
      url: '/teacher/homework-plans',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        for (const plan of store.lessons.all()) if (plan.kind === 'HOMEWORK' && plan.teacherId === 'usr_igor') store.lessons.delete(plan.id);
      },
    });
    expect(hasTestId(app, 'drafts-empty')).toBe(true);
    await tap(app, '#drafts-new');
    await app.settle();
    await tap(app, '#draft-targets-student-usr_sofia');
    await app.settle();
    await fill(app, '#draft-new-note', 'логарифмы, 2 уровень');
    await app.rntl.act(async () => (require('expo-router') as typeof import('expo-router')).router.back());
    await slide(app);
    expect(textAt(app, 'drafts-begun')).toMatch(/^.*Продолжить: Софья Орловалогарифмы, 2 уровень$/);
    expect(hasTestId(app, 'drafts-empty')).toBe(false);
    await tap(app, '#drafts-begun');
    await app.settle();
    expect(app.path()).toContain('studentId=usr_sofia');
    expect(byTestId(app, 'draft-new-note')?.props.value).toBe('логарифмы, 2 уровень');
  });

  it('the minutes of the last homework are the start of the next form', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/new?studentId=usr_ilya' });
    // Half an hour is what the form offers; the hour of the site came to forty numbers a week (102 · 10.6).
    expect(textAt(app, 'draft-new-daily-minutes-value')).toBe('30 мин');
    for (let press = 0; press < 2; press += 1) await tap(app, '#draft-new-daily-minutes-minus');
    await tap(app, '#draft-new-set-deadline');
    await tap(app, 'button:Сегодня');
    await tap(app, 'button:Готово');
    await slide(app);
    await tap(app, '#draft-new-submit');
    await slide(app);
    expect(app.path()).toMatch(/^\/teacher\/homework-plans\/[^n]/);
    await app.rntl.act(async () => (require('expo-router') as typeof import('expo-router')).router.push('/teacher/homework-plans/new?studentId=usr_polina'));
    await slide(app);
    expect(textAt(app, 'draft-new-daily-minutes-value')).toBe('20 мин');
  });
});
