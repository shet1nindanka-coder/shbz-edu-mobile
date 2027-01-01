// The review of the sync of 23.12.2026, evening, in the planner's area: where an answer appears on a long set, what a draft says
// after its deadline or its homework has changed, the two halves of a tablet draft, the lists that wait for the AI. Driven
// through the UI on the mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
/** What the parts of it are called for a screen reader: a line of facts («Черновик · ученик его не видит») draws its dots, they are no text. */
const saidIn = (app: AppHandle, id: string): string =>
  plain(all(byTestId(app, id)!, (node) => typeof node.props.accessibilityLabel === 'string').map((node) => String(node.props.accessibilityLabel)).join(' | '));
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const isDisabled = (app: AppHandle, id: string): boolean => ((byTestId(app, id)?.props.accessibilityState ?? {}) as { disabled?: boolean }).disabled === true;
/** The test ids of the screen in the order they are drawn. */
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

async function wait(app: AppHandle, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1000) await app.advance(Math.min(left, 1000));
  await app.settle();
}

/** A request made past the screen (another device); the latency of the mock server runs on the fake clock. */
async function elsewhere(app: AppHandle, request: () => Promise<unknown>): Promise<void> {
  const answer = request();
  await app.advance(1000);
  await app.advance(1000);
  await answer;
}

const onTablet: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 1024, height: 768, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

/** Every ScrollView of the jest preset shares one `scrollTo`. */
const scrollTo = (): jest.Mock => (require('react-native') as unknown as { ScrollView: { prototype: { scrollTo: jest.Mock } } }).ScrollView.prototype.scrollTo; // eslint-disable-line @typescript-eslint/no-require-imports

const SOLO = 'lp_hp_solo_ilya';

describe('the answer stands where the finger is', () => {
  it('a draft: the removed number under its bin, the AI pick and its answer over the numbers', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_solo' });
    const order = /^(draft-tile-num_010208|draft-item-num_|draft-removed|draft-item-remove-|draft-plan-lp_.*-(pending|answer)|draft-participant-(ai|add)-)/;
    await tap(app, '#draft-item-remove-num_010206');
    await app.settle();
    expect(textAt(app, 'draft-removed')).toContain('№ 010206 убран из набора');
    expect(idsOf(app, order)).toEqual([
      'draft-tile-num_010208',
      'draft-item-num_010208',
      'draft-item-remove-num_010208',
      'draft-removed',
      `draft-participant-ai-${SOLO}`,
      `draft-participant-add-${SOLO}`,
    ]);

    await tap(app, `#draft-participant-ai-${SOLO}`);
    await wait(app, 400);
    await fill(app, '#lesson-ai-pick-note', 'убери 999999');
    await tap(app, '#lesson-ai-pick-submit');
    await app.advance(1000);
    // While the AI selects there is nothing to ask it for: its button is away, as on the lesson board.
    expect(idsOf(app, order)).toEqual([
      `draft-plan-${SOLO}-pending`,
      'draft-tile-num_010208',
      'draft-item-num_010208',
      'draft-item-remove-num_010208',
      `draft-participant-add-${SOLO}`,
    ]);
    await wait(app, 9000);
    expect(textAt(app, `draft-plan-${SOLO}-answer`)).toContain('По просьбе «убери 999999» ничего не изменилось');
    expect(idsOf(app, order)).toEqual([
      `draft-plan-${SOLO}-answer`,
      'draft-tile-num_010208',
      'draft-item-num_010208',
      'draft-item-remove-num_010208',
      `draft-participant-ai-${SOLO}`,
      `draft-participant-add-${SOLO}`,
    ]);
  });

  it('the last number of a set: the undo stays, without a card', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/homework-plans/hp_solo',
      arrange: ({ mock }) => {
        const { store } = mock.backend;
        for (const item of store.lessonItems.by('participantId', SOLO)) if (item.homeworkNumberId !== 'num_010208') store.lessonItems.delete(item.id);
      },
    });
    await tap(app, '#draft-item-remove-num_010208');
    await app.settle();
    expect(hasTestId(app, `draft-participant-empty-${SOLO}`)).toBe(true);
    await tap(app, '#draft-undo-remove');
    await app.settle();
    expect(hasTestId(app, 'draft-tile-num_010208')).toBe(true);
  });

  it('a lesson for one student: the removed number under its bin', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_dasha_soon' });
    const first = idsOf(app, /^lesson-item-remove-/)[0]!;
    await tap(app, `#${first}`);
    await app.settle();
    const drawn = idsOf(app, /^(lesson-item-remove-|lesson-undo-toast$|lesson-participant-(ai|add)-)/).map((id) => id.replace(/lp_.*$|(?<=remove-).*$/, ''));
    expect(drawn).toEqual(['lesson-item-remove-', 'lesson-undo-toast', 'lesson-participant-ai-', 'lesson-participant-add-']);
  });
});

describe('a draft after its deadline or its homework has changed', () => {
  it('a new deadline: nothing says any more that it has passed, and the AI may be asked', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_past' });
    const passed = 'Срок уже прошёл';
    expect(textAt(app, 'draft-deadline-passed')).toContain(passed);
    expect(isDisabled(app, 'draft-participant-ai-lp_hp_past_ilya')).toBe(true);
    // One look of «off» on the page: not a faded slab of ink beside the neutral «Выдать ДЗ».
    const look = (id: string) => {
      const { backgroundColor, opacity } = flattenStyle(byTestId(app, id)!.props.style);
      return { backgroundColor, opacity };
    };
    expect(look('draft-participant-ai-lp_hp_past_ilya')).toEqual(look('draft-issue-all'));
    await elsewhere(app, () => app.runtime.api.planner.setHomeworkPlanDeadline('hp_past', new Date(Date.now() + 5 * 86_400_000).toISOString()));
    await app.open('/teacher/homework-plans');
    await app.open('/teacher/homework-plans/hp_past');
    expect(plain(visibleText(app))).not.toContain(passed);
    expect(hasTestId(app, 'draft-participant-empty-lp_hp_past_ilya')).toBe(true);
    expect(isDisabled(app, 'draft-participant-ai-lp_hp_past_ilya')).toBe(false);
  });

  it('after 20 seconds only «Отменить» leaves: the page does not move', async () => {
    const app = await visit({
      as: ANNA,
      url: '/teacher/homework-plans/hp_solo',
      arrange: ({ mock }) => void mock.backend.store.lessonItems.by('participantId', SOLO).filter((item) => item.homeworkNumberId === 'num_010206').forEach((item) => mock.backend.store.lessonItems.delete(item.id)),
    });
    const scrolled = scrollTo();
    scrolled.mockClear();
    await tap(app, '#draft-issue-all');
    await app.settle();
    expect(hasTestId(app, 'draft-notice-undo')).toBe(true);
    // The answer itself is brought into view, once.
    expect(scrolled).toHaveBeenCalledTimes(1);
    await wait(app, 21_000);
    expect(hasTestId(app, 'draft-notice-undo')).toBe(false);
    expect(textAt(app, 'draft-notice')).toMatch(/^ДЗ выдано: Илья \S+, \d+ номер[а-я]*, до \S+, \d+ \S+, \d\d:\d\d$/);
    expect(scrolled).toHaveBeenCalledTimes(1);
  });

  it('a homework cancelled on the student\'s card: «ДЗ выдано» goes with it', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_manual' });
    await tap(app, '#draft-issue-all');
    await app.settle();
    expect(textAt(app, 'draft-notice')).toMatch(/^ДЗ выдано: Мария /);
    const homework = app.mock.backend.store.homeworks.by('studentId', 'usr_maria').at(-1)!;
    await tap(app, '#draft-participant-homework-lp_hp_manual_maria');
    await app.settle();
    expect(app.path()).toContain('/teacher/students/usr_maria/review');
    await elsewhere(app, () => app.runtime.api.teacherStudents.cancelHomework(homework.id));
    await app.rntl.act(async () => app.router.back());
    await app.settle();
    expect(saidIn(app, 'draft-board-app-bar')).toContain('Черновик · ученик его не видит');
    expect(hasTestId(app, 'draft-notice')).toBe(false);
  });

  it('a student whose set is empty is named so: «Выдать всем» leaves him out', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_conflict' });
    expect(textAt(app, 'draft-issue-all')).toBe('Выдать всем (2)');
    expect(textAt(app, 'draft-participant-toggle-lp_hp_conflict_polina')).toContain('номеров пока нет');
    expect(textAt(app, 'draft-participant-toggle-lp_hp_conflict_artem')).not.toContain('номеров пока нет');
  });
});

describe('the tablet', () => {
  it('a draft for one student has its two halves before there is a number', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_past', arrange: onTablet });
    const panels = () => all(byTestId(app, 'draft-board-list')!, (node) => node.type === 'RCTScrollView').length;
    expect(panels()).toBe(2);
    // The word about the empty set stands once, in the half of the number.
    expect(idsOf(app, /^draft-participant-empty-/)).toHaveLength(1);
    expect(plain(visibleText(app))).toContain('Номеров пока нет');
  });

  it('the picked lesson names who leads it, for the developer always', async () => {
    // The panel opens on the lesson that runs: a press on the row that is shown already would open it (docs/qa/round-06.md).
    const pickLesson = async (at: AppHandle, id: string) => {
      if (!hasTestId(at, `lesson-detail-${id}`)) await tap(at, `#lesson-open-${id}`);
      await at.settle();
    };
    const app = await visit({ as: DEV, url: '/developer/lessons', arrange: onTablet });
    await pickLesson(app, 'les_live');
    expect(textAt(app, 'lesson-detail-les_live')).toContain('Ведут: Анна Петрова, Игорь Соколов');
    const anna = await visit({ as: ANNA, url: '/teacher/lessons', arrange: onTablet });
    await pickLesson(anna, 'les_live');
    expect(textAt(anna, 'lesson-detail-les_live')).toContain('Ведут: вы, Игорь Соколов');
    // She leads this one alone, and knows.
    await pickLesson(anna, 'les_dasha_soon');
    expect(textAt(anna, 'lesson-detail-les_dasha_soon')).not.toMatch(/Веду?т/);
  });
});

describe('a list with the spinner of an AI pick', () => {
  it('«Черновики ДЗ» shows the set as soon as it is there, and does not ask for ever', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans' });
    await elsewhere(app, () => app.runtime.api.planner.regenerateParticipant('hp_solo', SOLO, { teacherNote: 'линейные уравнения' }));
    await app.open('/teacher/homework-plans/hp_manual');
    await app.open('/teacher/homework-plans');
    expect(textAt(app, 'draft-card-hp_solo')).not.toMatch(/\d$/);
    const list = jest.spyOn(app.runtime.api.planner, 'listHomeworkPlans');
    await wait(app, 12_000);
    expect(textAt(app, 'draft-card-hp_solo')).toMatch(/Линейные уравнения.+\d номер\S*$/);
    // A pick that never ends (`hp_generating`) stops being asked about.
    await wait(app, 240_000);
    const asked = list.mock.calls.length;
    await wait(app, 30_000);
    expect(list.mock.calls.length).toBe(asked);
  });

  it('«Занятия» too', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    const spoken = () => String(byTestId(app, 'lesson-open-les_dasha_soon')?.props.accessibilityLabel);
    await elsewhere(app, () => app.runtime.api.planner.regenerateParticipant('les_dasha_soon', 'lp_les_dasha_soon_dasha', { teacherNote: 'линейные уравнения' }));
    await app.open('/teacher/homework-plans');
    await app.open('/teacher/lessons');
    expect(spoken()).toContain('подбор');
    await wait(app, 12_000);
    expect(spoken()).not.toContain('подбор');
  });
});
