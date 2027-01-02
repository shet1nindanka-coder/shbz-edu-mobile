// Regressions of the planner area (bug-hunt round 5), driven through the UI on the real mock server: the
// lesson board's «add a problem» sheet pins its fallback topic (#414), and the board says when the lesson is
// (or how much of it is left) in its body, not only in the one-line app bar (#417).
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

/** The site keeps a number with its unit by a no-break space; the words are what is compared here. */
const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
/** What the parts of it are called for a screen reader: a line of facts («Черновик · ученик его не видит») draws its dots, they are no text. */
const saidIn = (app: AppHandle, id: string): string =>
  plain(all(byTestId(app, id)!, (node) => typeof node.props.accessibilityLabel === 'string').map((node) => String(node.props.accessibilityLabel)).join(' | '));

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
    const topicSelect = () => String((byTestId(app, 'lesson-add-topic')?.props.accessibilityValue as { text?: string } | undefined)?.text ?? '').replace(/\u00a0/g, ' ').split(' · ')[0];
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

    // Every number of it may be one he has already: then the cards are behind the fold.
    if (app.screen.queryAllByTestId(/^lesson-add-number-/).length === 0) await app.rntl.fireEvent.press(app.screen.getAllByTestId(/^lesson-add-(given|counted)-toggle$/)[0]);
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
  // One line above the class while it runs (95-sync-lessons §2.4.1): one phrase about the time and one figure about the
  // class on the right, which is spoken in words. When the lesson is stands in the header (98 R27).
  const spoken = (app: Awaited<ReturnType<typeof visit>>): string => {
    const line = byTestId(app, 'lesson-board-kicker')?.parent;
    return plain(String(line?.props.accessibilityLabel));
  };

  it('ru, live: the minutes left of the whole lesson, the submissions that wait and the time bar', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const kicker = byTestId(app, 'lesson-board-kicker');
    expect(kicker).toBeTruthy();
    expect(plain(textOf(kicker!))).toMatch(/^Осталось \d+ из 90 мин$/);
    expect(plain(textOf(byTestId(app, 'lesson-board-figure')!))).toMatch(/^(ждёт отметки: 1|ждут отметки: \d+)$/);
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

  it('before the lesson: its day, both its times and places are in the header, and nothing stands above the class', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_tomorrow_group' });
    // «завтра, 17:00–18:00 · занято 3 из 10» (98 R27; 102 · 3.3): the clock of the device zone, without a «МСК» suffix.
    const header = saidIn(app, 'lesson-board-app-bar');
    expect(header).toMatch(/завтра, \d{2}:\d{2}–\d{2}:\d{2} · занято \d+ из \d+/);
    expect(header).not.toContain('МСК');
    expect(hasTestId(app, 'lesson-board-clock')).toBe(false);
  });

  it('after it: the state in a word, the day is in the header', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_held_anna' });
    expect(plain(textOf(byTestId(app, 'lesson-board-kicker')!))).toBe('Завершено');
    // One fact is a plain text and speaks for itself.
    expect(plain(textOf(byTestId(app, 'lesson-board-app-bar')!))).toMatch(/(сегодня|вчера), \d{2}:00–\d{2}:30/);
  });

  it('an open lesson without a leader and a limit: who has signed up and the missing leader stand in the header', async () => {
    const app = await visit({ as: DEV, url: '/developer/lessons/les_open_free' });
    const header = plain(textOf(byTestId(app, 'lesson-board-app-bar')!));
    expect(header).toContain('записано: 2');
    expect(header).toContain('Ведущий пока не назначен');
    expect(header).not.toMatch(/\d+\/\d+/);
  });
});

describe('homework-draft board: the deadline is in the header and changes in place (98 §3.7)', () => {
  it('one button says the deadline; a passed one blocks the issue and is said in red with the way to a new one', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_ready' });
    const deadline = byTestId(app, 'draft-deadline');
    expect(plain(textOf(deadline!))).toMatch(/^Срок: \d+ \S+, \d{2}:00$/);
    expect(String(deadline!.props.accessibilityLabel)).toMatch(/^Изменить срок\. Сейчас: .+, через 4 дня$/);
    expect(hasTestId(app, 'draft-deadline-passed')).toBe(false);

    const past = await visit({ as: ANNA, url: '/teacher/homework-plans/hp_past' });
    expect(hasTestId(past, 'draft-deadline-passed')).toBe(true);
    expect(((byTestId(past, 'draft-issue-all')?.props.accessibilityState ?? {}) as { disabled?: boolean }).disabled).toBe(true);
    // Said once: the student's own «Срок уже прошёл — поменяйте его…» waits until there is a new deadline.
    expect(visibleText(past).split('Срок уже прошёл')).toHaveLength(2);
  });
});
