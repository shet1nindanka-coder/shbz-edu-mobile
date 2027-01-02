// Regressions of the teacher, content and developer areas, round 5: a refused review mark leaves no colour
// and no event behind (#412), the assign board and the lesson
// «add a problem» sheet pin their fallback topic (#413), English accessible names that start with the
// visible label (#415), and the developer journal saying so when its next page is parked offline (#403).
import { describe, expect, it, jest } from '@jest/globals';

import { ApiError } from '@/api/errors';

import { byTestId, hasTestId, press, pressTestId, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;

// ───────────────────────────── #412 ─────────────────────────────

// The site has no «accept the AI verdicts» batch and so no undo of it (the mobile one was removed with the
// sync): what is left of #412 is that a refused write leaves no colour and no event the teacher never made.
describe('review: a refused status mark takes its colour back and writes nothing (#412)', () => {
  const HW = 'hw_ilya_overdue';
  const GROUP = 'review-number-status-num_118';

  function radios(app: AppHandle): { checked: string | null; disabled: boolean } {
    const group = byTestId(app, GROUP);
    expect(group).toBeTruthy();
    const options = all(group!, (node) => node.props.accessibilityRole === 'radio');
    const state = (node: HostNode) => (node.props.accessibilityState ?? {}) as { checked?: boolean; disabled?: boolean };
    const checked = options.find((node) => state(node).checked === true);
    return { checked: checked ? String(checked.props.accessibilityLabel) : null, disabled: options.some((node) => state(node).disabled === true) };
  }

  it('the optimistic colour goes back to the saved one and the reason stays by the number', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    if (!hasTestId(app, GROUP)) {
      expect(await pressTestId(app, `review-assignment-toggle-${HW}`)).toBe(true);
      await app.settle();
    }
    const before = radios(app).checked;
    const target = before === 'Решено' ? 'Не решено' : 'Решено';

    const api = app.runtime.api.teacherStudents;
    jest.spyOn(api, 'setNumberStatus').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      throw new ApiError({ code: 'serviceUnavailable', status: 503, message: 'Сервис временно недоступен (тест)' });
    });
    const eventsBefore = app.mock.backend.store.progressEvents.count();

    // Pressed without settling: the request must stay in flight.
    await app.rntl.fireEvent.press(app.screen.getByTestId(`${GROUP}-${target === 'Решено' ? 'GREEN' : 'RED'}`));
    await app.advance(300);
    // Not switched off meanwhile: a second press waits for the first (101 §10.1).
    expect(radios(app)).toEqual({ checked: target, disabled: false });
    await app.advance(3000);
    await app.settle();

    expect(radios(app)).toEqual({ checked: before, disabled: false });
    expect(app.mock.backend.store.progressEvents.count()).toBe(eventsBefore);
    expect(visibleText(app)).toContain('Сервис временно недоступен (тест)');
  });
});

// ───────────────────────────── #413 ─────────────────────────────

describe('the fallback topic is pinned once the pinned one is deleted (#413)', () => {
  it('assign: deleting the shown topic, then reordering, keeps the fallback topic and its picks', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_maria/assign' });
    const { qk } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    type Board = { topics: { id: string; title: string; numbers: { id: string; number: string; status: string | null }[] }[] };
    const key = qk('teacherStudents', 'getAssignBoard', 'usr_maria');
    const board = app.queryClient.getQueryData<Board>(key);
    expect(board && board.topics.length > 2).toBe(true);
    const [first, second, third] = board!.topics;

    // The developer deleted the pinned (first) topic: the board falls back to the second one.
    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Board>(key, (current) => (current ? { ...current, topics: current.topics.filter((topic) => topic.id !== first.id) } : current));
    });
    await app.settle();
    expect(visibleText(app)).toContain(second.title);
    // A number that already counts as done cannot be picked (98 O4).
    const picked = second.numbers.find((number) => number.status !== 'GREEN' && number.status !== 'YELLOW')!;
    expect(await pressTestId(app, `assign-number-${picked.number}`)).toBe(true);
    await app.settle();
    const barBefore = textOf(byTestId(app, 'assign-bar')!);
    expect(String(byTestId(app, 'assign-submit')!.props.accessibilityLabel)).toContain('Выбрано: 1');

    // Then the developer moved the third topic to the top.
    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Board>(key, (current) =>
        current ? { ...current, topics: [third, ...current.topics.filter((topic) => topic.id !== third.id)] } : current,
      );
    });
    await app.settle();
    expect(visibleText(app)).toContain(second.title);
    expect(hasTestId(app, `assign-number-${picked.number}`)).toBe(true);
    expect(textOf(byTestId(app, 'assign-bar')!)).toBe(barBefore);
  });

  it('lesson «add a problem»: the same for the topic and the picked number of the sheet', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_dasha/lessons' });
    expect(await pressTestId(app, 'student-lesson-toggle-les_stale')).toBe(true);
    await app.settle();
    expect(await pressTestId(app, 'student-lesson-add-les_stale')).toBe(true);
    await app.advance(2000);
    await app.settle();
    const { qk } = require('@/api') as typeof import('@/api'); // eslint-disable-line @typescript-eslint/no-require-imports
    type Bank = { topics: { topicId: string; topicTitle: string; numbers: { id: string; number: string }[] }[] };
    const key = qk('planner', 'getNumberBank');
    const bank = app.queryClient.getQueryData<Bank>(key);
    const withNumbers = bank?.topics.filter((topic) => topic.numbers.length > 0) ?? [];
    expect(withNumbers.length).toBeGreaterThan(2);
    const [first, second, third] = withNumbers;
    // Only topics with numbers, so that the fallback has something to pick.
    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Bank>(key, { topics: [first, second, third] });
    });
    await app.settle();
    const topicText = () => textOf(byTestId(app, 'student-lesson-add-topic')!);
    expect(topicText()).toContain(first.topicTitle);

    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Bank>(key, { topics: [second, third] });
    });
    await app.settle();
    expect(topicText()).toContain(second.topicTitle);

    // The sheet is the one number grid of the platform (94 R18): a number is picked by its card.
    const card = all(rootOf(app), (node) => typeof node.props.testID === 'string' && node.props.testID.startsWith('student-lesson-add-number-') && node.props.accessibilityLabel !== undefined)[0];
    expect(card).toBeTruthy();
    await press(app, card, 'first number');
    await app.settle();
    const addMain = () => (byTestId(app, 'student-lesson-add-main')!.props.accessibilityState ?? {}) as { disabled?: boolean };
    expect(addMain().disabled).not.toBe(true);

    await app.rntl.act(async () => {
      app.queryClient.setQueryData<Bank>(key, { topics: [third, second] });
    });
    await app.settle();
    expect(topicText()).toContain(second.topicTitle);
    expect(addMain().disabled).not.toBe(true);
  });
});

// ───────────────────────────── #415 ─────────────────────────────

/** Buttons whose accessible name does not contain what they show (WCAG 2.5.3, voice control). */
function labelNotInName(app: AppHandle): string[] {
  const nodes = all(
    rootOf(app),
    (node) =>
      (node.props.accessibilityRole === 'button' || node.props.accessibilityRole === 'link') &&
      typeof node.props.accessibilityLabel === 'string' &&
      typeof node.props.testID === 'string',
  );
  // Letters and digits only: the tree's text joins its pieces without spaces, and the name may add «№».
  const normalise = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const bad: string[] = [];
  for (const node of nodes) {
    // A control that shows one caption (a button, a link); composite cards name their title, not all text.
    // Text hidden from accessibility is a picture, not a caption (the initials of the header's avatar).
    const decorative = (child: HostNode) => child.props.importantForAccessibility === 'no' || child.props.accessibilityElementsHidden === true;
    const captions = all(node, (child) => child.type === 'Text' && !decorative(child) && textOf(child).trim() !== '');
    const leaves = captions.filter((caption) => all(caption, (child) => child !== caption && child.type === 'Text').length === 0);
    if (leaves.length !== 1) continue;
    const shown = normalise(textOf(leaves[0]));
    const name = normalise(String(node.props.accessibilityLabel));
    if (shown !== '' && !name.includes(shown)) bad.push(`${String(node.props.testID)}: «${shown}» ∉ «${name}»`);
  }
  return [...new Set(bad)];
}

describe('accessible names contain the visible label (#415)', () => {
  for (const locale of ['en', 'ru'] as const) {
    // The «Показать ответ» toggles are gone: a number is a tile that opens the number's screen.
    it(`${locale}: topic view number tiles`, async () => {
      const app = await visit({ as: ANNA, url: '/teacher/topics/top_linear', locale });
      const tiles = all(rootOf(app), (node) => typeof node.props.testID === 'string' && node.props.testID.startsWith('topic-number-') && node.props.accessibilityRole === 'button');
      expect(tiles.length).toBeGreaterThan(1);
      expect(String(tiles[0].props.accessibilityLabel)).toMatch(locale === 'en' ? /^Open problem / : /^Открыть номер /);
      expect(labelNotInName(app)).toEqual([]);
      // … where the answer is.
      expect(await pressTestId(app, String(tiles[0].props.testID))).toBe(true);
      await app.settle();
      expect(app.path()).toMatch(/^\/teacher\/topics\/top_linear\/numbers\//);
      expect(labelNotInName(app)).toEqual([]);
    });

    // «Открыть занятие» is inside an unfolded lesson card; the review's per-number buttons are in the sheet a
    // number row opens.
    it(`${locale}: student card lessons and review`, async () => {
      const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/lessons', locale });
      expect(await pressTestId(app, 'student-lessons-past')).toBe(true);
      await app.settle();
      for (const id of ['les_budget', 'les_d2']) {
        expect(await pressTestId(app, `student-lesson-toggle-${id}`)).toBe(true);
        await app.settle();
      }
      const open = all(rootOf(app), (node) => typeof node.props.testID === 'string' && node.props.testID.startsWith('student-lesson-open-') && node.props.accessibilityLabel !== undefined);
      expect(open.length).toBeGreaterThan(1);
      expect(String(open[0].props.accessibilityLabel)).toMatch(locale === 'en' ? /^Open lesson: / : /^Открыть занятие: /);
      expect(labelNotInName(app)).toEqual([]);

      await app.open('/teacher/students/usr_ilya/review');
      expect(await pressTestId(app, 'review-assignment-toggle-hw_ilya_overdue')).toBe(true);
      await app.settle();
      expect(labelNotInName(app)).toEqual([]);
      expect(await pressTestId(app, 'review-number-open-num_118')).toBe(true);
      await app.settle();
      expect(hasTestId(app, 'review-number-history-num_118')).toBe(true);
      expect(labelNotInName(app)).toEqual([]);

      await app.open('/teacher/students/usr_maria/assign');
      expect(labelNotInName(app)).toEqual([]);
    });

    it(`${locale}: developer topics, topic, edit and accounts`, async () => {
      const app = await visit({ as: DEV, url: '/developer/topics', locale });
      expect(labelNotInName(app)).toEqual([]);
      await app.open('/developer/topics/top_linear');
      expect(labelNotInName(app)).toEqual([]);
      await app.open('/developer/topics/top_linear/edit');
      expect(labelNotInName(app)).toEqual([]);
      await app.open('/developer/accounts');
      expect(labelNotInName(app)).toEqual([]);
      await app.open('/developer/panel');
      expect(labelNotInName(app)).toEqual([]);
    });
  }
});

// ───────────────────────────── #403 ─────────────────────────────

describe('developer journal: the next page parked offline says so (#403)', () => {
  const network = () => require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports

  // The journal pages like the site: «Показать ещё» asks for the next 50 (up to 500) as a new selection whose
  // rows replace the old ones when they come; «Показано N из M» says where the list is.
  const shownOf = (app: AppHandle) => textOf(byTestId(app, 'journal-shown')!);
  const moreState = (app: AppHandle) => byTestId(app, 'journal-more')?.props.accessibilityState as { busy?: boolean } | undefined;

  it('«Показать ещё» offline keeps the rows and says the app is offline, the read is parked; the next 50 come online', async () => {
    // The seed holds 91 entries over 90 days (fixtures revision 10 and the sign-in): one portion of 50 and the rest.
    const app = await visit({ as: DEV, url: '/developer/panel/journal?days=90' });
    expect(shownOf(app)).toBe('Показано 50 из 91');
    expect(moreState(app)?.busy).toBeFalsy();
    expect(hasTestId(app, 'offline-banner')).toBe(false);

    const reads = jest.spyOn(app.runtime.api.developer, 'getJournal');
    await app.rntl.act(async () => network().setSimulatedOffline(true));
    expect(await pressTestId(app, 'journal-more')).toBe(true);
    for (let i = 0; i < 4; i += 1) await app.advance(1000);
    await app.settle();
    // The 50 rows stay (no error state in their place), the button waits, and the app says why.
    expect(shownOf(app)).toBe('Показано 50 из 91');
    expect(moreState(app)?.busy).toBe(true);
    expect(textOf(byTestId(app, 'offline-banner')!)).toContain('Нет интернета с');
    expect(hasTestId(app, 'journal-error')).toBe(false);
    expect(hasTestId(app, 'journal-refresh-error')).toBe(false);
    // At most one attempt, then the read is parked: no silent retries while the device stays offline.
    const parked = reads.mock.calls.length;
    expect(parked).toBeLessThanOrEqual(1);
    await app.advance(5000);
    expect(reads.mock.calls.length).toBe(parked);

    await app.rntl.act(async () => network().setSimulatedOffline(false));
    for (let i = 0; i < 4; i += 1) await app.advance(1000);
    await app.settle();
    // The rest is in: opened to the end the feed says nothing (97-sync-developer §2.4), and the banner is gone.
    expect(reads.mock.calls.length).toBe(parked + 1);
    expect(reads.mock.calls.at(-1)?.[0]).toMatchObject({ days: 90, show: 100 });
    expect(hasTestId(app, 'journal-shown')).toBe(false);
    expect(hasTestId(app, 'journal-more')).toBe(false);
    expect(hasTestId(app, 'offline-banner')).toBe(false);
  });
});
