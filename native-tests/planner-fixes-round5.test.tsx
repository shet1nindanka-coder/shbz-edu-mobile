// Regressions of the planner area (bug-hunt round 5), driven through the UI on the real mock server: the
// lesson board's «add a problem» sheet pins its fallback topic (#414), and the board says when the lesson is
// (or how much of it is left) in its body, not only in the one-line app bar (#417).
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, visibleText, visit } from './support/drive';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

/** The site keeps a number with its unit by a no-break space; the words are what is compared here. */
const plain = (text: string): string => text.replace(/\u00a0/g, ' ');

/** Whether `node` is rendered inside `ancestor`. */
function within(ancestor: HostNode, node: HostNode): boolean {
  for (let current: HostNode | null = node; current; current = current.parent) if (current === ancestor) return true;
  return false;
}

describe('lesson board «add a problem»: the fallback topic is pinned once the pinned one is deleted (#414)', () => {
  it('deleting the shown topic, then reordering, keeps the fallback topic and the picked number', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_d2' });
    const add = app.screen.queryAllByTestId(/^lesson-participant-add-/)[0];
    expect(add).toBeDefined();
    await app.rntl.fireEvent.press(add);
    await app.settle();
    const { qk } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    type Bank = { topics: { topicId: string; topicTitle: string; numbers: { id: string }[] }[] };
    const key = qk('planner', 'getNumberBank');
    const bank = app.queryClient.getQueryData<Bank>(key);
    const withNumbers = bank?.topics.filter((topic) => topic.numbers.length > 1) ?? [];
    expect(withNumbers.length).toBeGreaterThan(2);
    const [first, second, third] = withNumbers;
    // The topic select shows «Тема · N номеров» (the one number grid of the platform, 94 R18).
    const topicSelect = () => String((byTestId(app, 'lesson-add-topic')?.props.accessibilityValue as { text?: string } | undefined)?.text ?? '').split(' · ')[0];
    // A number is picked by its card; the picked one is the card that says so.
    const pickedCards = () =>
      app.screen
        .queryAllByTestId(/^lesson-add-number-/)
        .filter((node) => ((node.props.accessibilityState ?? {}) as { selected?: boolean }).selected === true)
        .map((node) => String(node.props.testID));
    const addMainDisabled = () => ((byTestId(app, 'lesson-add-to-main')?.props.accessibilityState ?? {}) as { disabled?: boolean }).disabled === true;

    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Bank>(key, { topics: [first, second, third] });
    });
    await app.settle();
    expect(topicSelect()).toBe(first.topicTitle);

    // The developer deleted the pinned topic: the sheet falls back to the next one.
    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Bank>(key, { topics: [second, third] });
    });
    await app.settle();
    expect(topicSelect()).toBe(second.topicTitle);

    await app.rntl.fireEvent.press(app.screen.getAllByTestId(/^lesson-add-number-/)[0]);
    await app.settle();
    const pickedBefore = pickedCards();
    expect(pickedBefore).toHaveLength(1);
    expect(addMainDisabled()).toBe(false);

    // Then the developer moved another topic to the top: the fallback stays, and so does the number.
    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Bank>(key, { topics: [third, second] });
    });
    await app.settle();
    expect(topicSelect()).toBe(second.topicTitle);
    expect(pickedCards()).toEqual(pickedBefore);
    expect(addMainDisabled()).toBe(false);
  });
});

describe('lesson board: when the lesson is and how much of it is left are in the body (#417)', () => {
  // One line above the class (95-sync-lessons §2.4.1): one phrase about the time — how much of the lesson is left
  // while it runs, the short date and the time in the device zone before and after — and one figure about the class on
  // the right. What the figure means is spoken in words.
  const spoken = (app: Awaited<ReturnType<typeof visit>>): string => {
    const line = byTestId(app, 'lesson-board-kicker')?.parent;
    return plain(String(line?.props.accessibilityLabel));
  };

  it('ru, live: the minutes left of the whole lesson, the submissions that wait and the time bar', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const kicker = byTestId(app, 'lesson-board-kicker');
    expect(kicker).toBeTruthy();
    expect(plain(textOf(kicker!))).toMatch(/^Осталось \d+ из 90 мин$/);
    expect(plain(textOf(byTestId(app, 'lesson-board-figure')!))).toMatch(/^ждёт отметки \d+$/);
    expect(spoken(app)).toContain(plain(textOf(kicker!)));
    expect(spoken(app)).toMatch(/\d+ из \d+/);
    const bar = all(byTestId(app, 'lesson-board-clock')!, (node) => node.props.accessibilityRole === 'progressbar');
    expect(bar).toHaveLength(1);
    // Not a part of the header, whose title would push it away.
    expect(byTestId(app, 'lesson-board-app-bar')).toBeTruthy();
    expect(within(byTestId(app, 'lesson-board-app-bar')!, kicker!)).toBe(false);
  });

  it('en, live: the same line in English', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live', locale: 'en' });
    const kicker = byTestId(app, 'lesson-board-kicker');
    expect(kicker).toBeTruthy();
    expect(plain(textOf(kicker!))).toMatch(/^\d+ of 90 min left$/);
    expect(within(byTestId(app, 'lesson-board-app-bar')!, kicker!)).toBe(false);
  });

  it('not running: the day and the time of the lesson instead of the minutes left, and the places', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_tomorrow_group' });
    const kicker = byTestId(app, 'lesson-board-kicker');
    expect(kicker).toBeTruthy();
    const text = plain(textOf(kicker!));
    // «9 дек., 17:00» — the clock of the device zone, without a «МСК» suffix; «3/10» beside it.
    expect(text).toMatch(/^[^·]+, \d{2}:\d{2}$/);
    expect(text).not.toMatch(/осталось/i);
    expect(text).not.toContain('МСК');
    expect(plain(textOf(byTestId(app, 'lesson-board-figure')!))).toMatch(/^\d+\/\d+$/);
    expect(spoken(app)).toMatch(/Занято \d+ из \d+/);
    expect(within(byTestId(app, 'lesson-board-app-bar')!, kicker!)).toBe(false);
  });

  // The missing leader is said by the leaders line (the site's «Ведущий пока не назначен»), not by the clock line.
  it('an open lesson without a leader and a limit: the enrolled are spoken, the missing leader is in the leaders line', async () => {
    const app = await visit({ as: DEV, url: '/developer/lessons/les_open_free' });
    expect(byTestId(app, 'lesson-board-kicker')).toBeTruthy();
    expect(hasTestId(app, 'lesson-board-figure')).toBe(false);
    expect(spoken(app)).toContain('Записано: 2');
    expect(visibleText(app)).toContain('Ведущий пока не назначен');
  });
});

describe('homework-draft board: the topic and the deadline are in the body too (#417, sibling)', () => {
  // One caption line above the students: the topic (unless the draft's title already names it) and the
  // deadline worded like a homework row's — the separate deadline line is merged into it.
  it('shows the kicker line with the topic and the deadline below the app bar', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_ready' });
    const kicker = byTestId(app, 'draft-board-kicker');
    expect(kicker).toBeTruthy();
    const { qk } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    const plan = app.queryClient.getQueryData<{ title: string; topicTitle: string; deadlineAt: string | null }>(qk('planner', 'getHomeworkPlanBoard', 'hp_ready'));
    expect(plan).toBeTruthy();
    expect(plan!.title).not.toContain(plan!.topicTitle);
    expect(plan!.deadlineAt).not.toBeNull();
    const text = textOf(kicker!);
    expect(text.startsWith(`${plan!.topicTitle} · `)).toBe(true);
    // «до субботы» / «сегодня, 20:00» / «завтра, 20:00» / «до 24 ноября» / «просрочено 2 дня».
    expect(text.slice(plan!.topicTitle.length + 3)).toMatch(/^(до \S+( \S+)?|сегодня, \d{2}:\d{2}|завтра, \d{2}:\d{2}|просрочено .+)$/);
    expect(hasTestId(app, 'draft-board-deadline')).toBe(false);
    expect(visibleText(app)).toContain(text);
    expect(byTestId(app, 'draft-board-app-bar')).toBeTruthy();
    expect(within(byTestId(app, 'draft-board-app-bar')!, kicker!)).toBe(false);
  });
});
