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
    const target = before === 'Решил сам' ? 'Нужна помощь' : 'Решил сам';

    const api = app.runtime.api.teacherStudents;
    jest.spyOn(api, 'setNumberStatus').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      throw new ApiError({ code: 'serviceUnavailable', status: 503, message: 'Сервис временно недоступен (тест)' });
    });
    const eventsBefore = app.mock.backend.store.progressEvents.count();

    // Pressed without settling: the request must stay in flight.
    await app.rntl.fireEvent.press(app.screen.getByTestId(`${GROUP}-${target === 'Решил сам' ? 'GREEN' : 'RED'}`));
    await app.advance(300);
    expect(radios(app)).toEqual({ checked: target, disabled: true });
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
    type Board = { topics: { id: string; title: string; numbers: { id: string; number: string }[] }[] };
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
    const picked = second.numbers[0];
    expect(await pressTestId(app, `assign-number-${picked.number}`)).toBe(true);
    await app.settle();
    const barBefore = textOf(byTestId(app, 'assign-bar')!);
    expect(barBefore).toContain('1');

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

    expect(await pressTestId(app, 'student-lesson-add-number')).toBe(true);
    await app.settle();
    const option = all(rootOf(app), (node) => node.props.accessibilityRole === 'menuitem' && typeof node.props.accessibilityLabel === 'string')[0];
    expect(option).toBeTruthy();
    await press(app, option, 'first number');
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

  // The line «Страница 1 из 2» is gone from the eye: where the list is lives in the accessible name of
  // «Показать ещё», and a loaded page is seen by its rows.
  const pageOf = (app: AppHandle) => String(byTestId(app, 'journal-more')?.props.accessibilityLabel ?? '');
  // The list is virtualised: a page is counted in the query's cache, not by the rows on screen.
  const loadedPages = (app: AppHandle) =>
    app.queryClient
      .getQueriesData<{ pages: unknown[] }>({ queryKey: ['developer', 'getJournal'] })
      .map(([, data]) => data?.pages.length ?? 0)
      .reduce((max, n) => Math.max(max, n), 0);

  it('«Показать ещё» offline shows the network notice; the end-of-list load does not re-fire; the page comes online', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/journal?days=90' });
    expect(pageOf(app)).toBe('Показать ещё. Страница 1 из 2');
    expect(loadedPages(app)).toBe(1);
    expect(hasTestId(app, 'journal-more-error')).toBe(false);

    const api = app.runtime.api.developer;
    const reads = jest.spyOn(api, 'getJournal');
    await app.rntl.act(async () => network().setSimulatedOffline(true));
    expect(await pressTestId(app, 'journal-more')).toBe(true);
    for (let i = 0; i < 4; i += 1) await app.advance(1000);
    await app.settle();
    expect(pageOf(app)).toBe('Показать ещё. Страница 1 из 2');
    expect(loadedPages(app)).toBe(1);
    expect(textOf(byTestId(app, 'journal-more-error')!)).toContain('Нет связи с сервером');
    // One notice: the filter-switch one is not shown with it.
    expect(hasTestId(app, 'journal-offline-notice')).toBe(false);
    expect(hasTestId(app, 'journal-refresh-error')).toBe(false);

    // Scrolling to the end does not start another silent attempt while the read is parked.
    const list = byTestId(app, 'journal-list');
    const onEndReached = list?.props.onEndReached as (() => void) | undefined;
    const before = reads.mock.calls.length;
    if (onEndReached) await app.rntl.act(async () => onEndReached());
    await app.advance(1000);
    expect(reads.mock.calls.length).toBe(before);

    await app.rntl.act(async () => network().setSimulatedOffline(false));
    for (let i = 0; i < 4; i += 1) await app.advance(1000);
    await app.settle();
    // The second page of two is in: nothing more to show, and the notice is gone.
    expect(loadedPages(app)).toBe(2);
    expect(hasTestId(app, 'journal-more')).toBe(false);
    expect(hasTestId(app, 'journal-more-error')).toBe(false);
  });
});
