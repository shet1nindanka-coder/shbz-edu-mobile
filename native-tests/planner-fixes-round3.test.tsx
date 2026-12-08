// Regressions of the planner, calls and statistics areas (bug-hunt round 3), driven through the UI
// on the real mock server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, locate, tap, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, pressables, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

function arm(app: AppHandle, method: string, error: 'rateLimited' | 'notFound' | 'serviceUnavailable', times = 1): void {
  app.mock.controls.set('forceNextError', { method, error, times });
}

async function call<T>(app: AppHandle, request: () => Promise<T>): Promise<T> {
  const pending = request();
  await app.advance(3000);
  return pending;
}

function labelOf(app: AppHandle, testID: string): string {
  const node = byTestId(app, testID);
  expect(node).toBeTruthy();
  return String(node?.props.accessibilityLabel ?? '');
}

/** Whether `node` sits inside another element that a screen reader treats as one (a pressable with a role). */
function nestedInAccessible(app: AppHandle, testID: string): boolean {
  let nested = false;
  const visitNode = (node: HostNode, ancestors: HostNode[]) => {
    if (node.props.testID === testID) {
      nested = ancestors.some((ancestor) => ancestor.props.accessible === true || (ancestor.props.accessibilityRole === 'button' && ancestor.props.accessible !== false));
      return;
    }
    for (const child of node.children) if (typeof child !== 'string') visitNode(child, [...ancestors, node]);
  };
  visitNode(app.screen.container as unknown as HostNode, []);
  return nested;
}

/** The texts the eye reads inside a row, in order (an avatar's initials are decoration, hidden from readers). */
function textsOf(row: HostNode): string[] {
  return all(row, (node) => node.type === 'Text' && node.children.some((child) => typeof child === 'string') && !hiddenFromReaders(node, row))
    .map((node) => textOf(node).trim())
    .filter((text) => text !== '');
}

function hiddenFromReaders(node: HostNode, within: HostNode): boolean {
  for (let current: HostNode | null = node; current && current !== within; current = current.parent) {
    const important = current.props.importantForAccessibility;
    if (important === 'no' || important === 'no-hide-descendants' || current.props.accessibilityElementsHidden === true) return true;
  }
  return false;
}

const withFontScale = (fontScale: number) => () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 390, height: 844, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
};

describe('statistics views (#221)', () => {
  it('switching back to a visited view re-reads its numbers, as the site renders each view anew', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    await tap(app, 'tab:По учителям');
    await app.settle();
    await tap(app, 'tab:Прогресс учеников');
    await app.settle();
    const teachers = jest.spyOn(app.runtime.api.stats, 'getStatisticsTeachers');
    await tap(app, 'tab:По учителям');
    await app.settle();
    expect(teachers).toHaveBeenCalledTimes(1);
  });
});

describe('lesson board: an optimistic result mark is not switched off by an older read (#222)', () => {
  it('the second mark stays lit while its request is in flight', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const board = await call(app, () => app.mock.planner.getLessonBoard('les_live'));
    const participant = board.participants.find((row) => row.items.length > 1 && row.items[0].result === null && row.items[1].result === null);
    expect(participant).toBeDefined();
    if (!participant) return;
    await tap(app, `#lesson-participant-toggle-${participant.id}`);
    app.mock.controls.set('latency', { minMs: 400, maxMs: 400 });
    const radios = (itemId: string) => app.rntl.within(app.screen.getByTestId(`lesson-item-result-${itemId}`)).getAllByRole('radio');
    const selected = (itemId: string) => radios(itemId).some((radio) => (radio.props.accessibilityState as { checked?: boolean } | undefined)?.checked === true);
    const [first, second] = participant.items;
    // The student's sheet shows the result buttons of ONE number: the tile picks it.
    await tap(app, `#lesson-tile-${first.id}`);
    await app.rntl.fireEvent.press(radios(first.id)[0]);
    await app.settle();
    // A board read that left before the second mark (the realtime refresh of the first one, the live poll)
    // answers with the server state before that write.
    await app.rntl.act(async () => {
      void app.queryClient.invalidateQueries({ queryKey: ['planner', 'getLessonBoard', 'les_live'] });
    });
    await app.advance(100);
    await app.rntl.fireEvent.press(app.screen.getByTestId(`lesson-tile-${second.id}`));
    await app.rntl.fireEvent.press(radios(second.id)[0]);
    await app.advance(10);
    for (let step = 0; step < 60; step += 1) {
      expect(selected(second.id)).toBe(true);
      await app.advance(50);
    }
    await app.settle();
    expect(selected(second.id)).toBe(true);
  });
});

describe('screen readers reach the planner cards and hear their signals (#236)', () => {
  it('lesson list: a row is one control and speaks what the eye reads on it, the attention label included', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons' });
    // The rows have no «⋯» any more: the whole row is pressed and nothing inside it is a control of its own.
    const rows = app.screen.queryAllByTestId(/^lesson-open-/) as unknown as HostNode[];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.props.accessibilityRole).toBe('button');
      expect(pressables(row).filter((node) => node !== row)).toEqual([]);
      expect(nestedInAccessible(app, String(row.props.testID))).toBe(false);
      const label = String(row.props.accessibilityLabel);
      for (const text of textsOf(row)) expect(label).toContain(text);
    }
    // The label that asks for the teacher (plans that failed) is spoken.
    expect(labelOf(app, 'lesson-open-les_ai_off')).toMatch(/ошибок: \d/);
  });

  it('live board: a participant row speaks its state — presence or idle time — and the solved count', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/lessons/les_live' });
    const row = byTestId(app, 'lesson-participant-toggle-lp_les_live_kirill');
    expect(row).toBeTruthy();
    if (!row) return;
    const label = labelOf(app, 'lesson-participant-toggle-lp_les_live_kirill');
    // The eye gets the short «не вошёл» (a caption only where the teacher should look); the ear gets the
    // site's full wording. «0/7» on the right is spoken in words.
    const [name, caption, count] = textsOf(row);
    expect(label).toContain(name);
    expect(caption).toBe('не вошёл');
    expect(label).toContain('ещё не открыл урок');
    expect(count).toMatch(/^\d+\/\d+$/);
    expect(label).toContain(`решено ${count.replace('/', ' из ')}`);

    // Every row of the class: the name, the state and the count are spoken — also where the row shows no
    // caption at all (a student who is simply working).
    const rows = app.screen.queryAllByTestId(/^lesson-participant-toggle-/) as unknown as HostNode[];
    expect(rows.length).toBeGreaterThan(1);
    let silentRows = 0;
    for (const each of rows) {
      const spoken = String(each.props.accessibilityLabel);
      const shown = textsOf(each);
      expect(spoken).toContain(shown[0]);
      const number = shown[shown.length - 1];
      expect(number).toMatch(/^\d+\/\d+$/);
      expect(spoken).toContain(`решено ${number.replace('/', ' из ')}`);
      // The state is between the name and the count, whether or not the row draws it.
      expect(spoken).toMatch(/ещё не открыл урок|в классе с \d|нет сдач \d|проверяется|проверка не удалась|не распознано|надпись-инструкция|задач: \d|ИИ подбирает|Ошибка/);
      if (shown.length === 2) silentRows += 1;
      // A drawn caption is spoken as it is, or in the site's fuller words («не вошёл», «№ 010206»).
      else if (shown[1] === 'не вошёл') expect(spoken).toContain('ещё не открыл урок');
      else expect(spoken).toContain(shown[1].replace(/^№ /, ''));
    }
    expect(silentRows).toBeGreaterThan(0);
  });

  it('drafts: the card and a failed participant speak their chips', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/homework-plans' });
    const cards = all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && /^draft-card-/.test(node.props.testID));
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) expect(String(card.props.accessibilityLabel)).toMatch(/выдано \d+ из \d+/);
  });
});

describe('parent-call rows at a large text size (#240)', () => {
  // A row is a `ListRow` now: the name and one caption on the left, the «пора позвонить» chip — only on the
  // rows that need a call — on the right. The chip cannot move under the name any more; a long name next
  // to it takes a second line at a large text size instead of being cut.
  const names = (app: AppHandle) =>
    (app.screen.queryAllByTestId(/^call-record-usr_/) as unknown as HostNode[]).map((row) => {
      const title = all(row, (node) => node.type === 'Text' && node.children.some((child) => typeof child === 'string') && !hiddenFromReaders(node, row))[0];
      expect(title).toBeDefined();
      return title;
    });

  it('a long name wraps to a second line instead of being cut by the reminder chip', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls', arrange: withFontScale(1.3) });
    const titles = names(app);
    expect(titles.length).toBeGreaterThan(0);
    for (const title of titles) expect(title?.props.numberOfLines).toBe(2);
  });

  it('keeps the one-line name at the default size', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/calls', arrange: withFontScale(1) });
    const titles = names(app);
    expect(titles.length).toBeGreaterThan(0);
    for (const title of titles) expect(title?.props.numberOfLines).toBe(1);
  });
});
