// What the staff met on the ninth walk of the test people (docs/qa/round-09.md): who waits for a mark on «Обзор», a mark under the photo it is made by,
// the order of the topics and their search, the school year of the statistics, the panel on a phone. Driven through the UI on the mock server. It is
// Monday, 16 November 2026, noon in Moscow.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, press, tap, typeTestId, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const IGOR = 'teacher2@example.com';
const DEV = 'dev@example.com';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const valueOf = (app: AppHandle, id: string): string => String(byTestId(app, id)?.props.value ?? '');
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

describe('«Обзор»: who waits for a mark', () => {
  it('one press leaves them alone, another brings everybody back; their own chip stands first', async () => {
    const app = await visit({ as: ANNA, url: '/teacher' });
    const rows = () => idsOf(app, /^teacher-home-attention-(student|usr)/);
    const everybody = rows();
    expect(textAt(app, 'teacher-home-review-only')).toBe('На проверку');
    expect(labelOf(app, 'teacher-home-review-only')).toMatch(/^На проверку\. Только те, кто ждёт: \d+ учени(к|ка|ков), \d+ номер(|а|ов)$/);
    await tap(app, '#teacher-home-review-only');
    expect(rows().length).toBeGreaterThan(0);
    expect(rows().length).toBeLessThan(everybody.length);
    for (const row of rows()) expect(textAt(app, row)).toContain('на проверку · ');
    expect(byTestId(app, 'teacher-home-review-only')!.props.accessibilityState).toMatchObject({ selected: true });
    await tap(app, '#teacher-home-review-only');
    expect(rows()).toEqual(everybody);
  });
});

describe('a homework without the AI', () => {
  it('is marked under the photo: the answer and the marks are there, and «Дальше» leaves the sheet where it is', async () => {
    const app = await visit({ as: IGOR, url: '/teacher/students/usr_orphan/review?assignmentId=hw_orphan_sent', consents: 'fixtures' });
    const [first, second] = idsOf(app, /^review-number-open-/);
    await tap(app, `#${first}`);
    await slide(app);
    const photos = all(byTestId(app, `review-number-photos-${first!.replace('review-number-open-', '')}`)!, (node) => node.props.accessibilityRole === 'imagebutton');
    expect(photos.length).toBeGreaterThan(0);
    await press(app, photos.at(-1)!, 'the last photo');
    await slide(app);
    expect(textAt(app, 'review-number-photo-answer')).toMatch(/^Ответ/);
    const id = first!.replace('review-number-open-', '');
    expect(hasTestId(app, `review-number-photo-sheet-status-${id}`)).toBe(true);
    const place = /\d+ из \d+/.exec(plain(visibleText(app)))?.[0];
    await tap(app, '#review-number-photo-footer-next');
    await slide(app);
    expect(hasTestId(app, `review-number-photo-sheet-status-${second!.replace('review-number-open-', '')}`)).toBe(true);
    expect(/\d+ из \d+/.exec(plain(visibleText(app)))?.[0]).toBe(place);
  });
});

describe('the topics', () => {
  it('are found by a part of the title', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/topics' });
    const all = idsOf(app, /^topic-card-/).length;
    await typeTestId(app, 'topics-search', 'лог');
    await app.settle();
    expect(idsOf(app, /^topic-card-/).length).toBeLessThan(all);
    expect(textAt(app, 'topics-list')).toContain('Логарифмические уравнения');
    await typeTestId(app, 'topics-search', 'щщщ');
    await app.settle();
    expect(textAt(app, 'topics-nothing-found')).toBe('Ничего не нашлось');
    // One press wipes it, as in every other search.
    await tap(app, '#topics-search-clear');
    expect([valueOf(app, 'topics-search'), idsOf(app, /^topic-card-/).length]).toEqual(['', all]);
    expect(hasTestId(app, 'topics-search-clear')).toBe(false);
  });

  // An iPhone's number pad has no key to confirm with, and a press on «Сохранить» does not take the focus from the field (the review of round 9).
  it('«Сохранить» takes the place that is still being typed', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics' });
    const saved = jest.spyOn(app.runtime.api.content, 'reorderTopics');
    await tap(app, '#topics-reorder');
    await slide(app);
    const { act, fireEvent } = app.rntl;
    const [first, second, third] = idsOf(app, /^reorder-row-/).map((id) => id.replace('reorder-row-', ''));
    expect(byTestId(app, 'reorder-save')?.props.accessibilityState).toMatchObject({ disabled: true });
    await act(async () => void fireEvent.changeText(byTestId(app, `reorder-place-${third}`) as never, '1'));
    expect(byTestId(app, 'reorder-save')?.props.accessibilityState).not.toMatchObject({ disabled: true });
    await tap(app, '#reorder-save');
    await slide(app);
    expect(saved.mock.calls.map(([ids]) => ids.slice(0, 3))).toEqual([[third, first, second]]);
  });

  it('a place is typed; out of range it is the end, and an arrow pressed in the same moment does not take the neighbour', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics' });
    await tap(app, '#topics-reorder');
    await slide(app);
    const order = () => idsOf(app, /^reorder-row-/).map((id) => id.replace('reorder-row-', ''));
    const [first, second, third] = order();
    await typeTestId(app, `reorder-place-${first}`, '99');
    // The field was left: that is an answer too.
    expect(order().at(-1)).toBe(first);
    expect(valueOf(app, `reorder-place-${second}`)).toBe('1');
    const { act, fireEvent } = app.rntl;
    const down = (id: string | undefined) => act(async () => void fireEvent.press(byTestId(app, `reorder-down-${id}`) as never));
    await down(second);
    expect(order().slice(0, 2)).toEqual([third, second]);
    // The second half of a double press lands on the neighbour that came under the finger: nothing moves.
    await down(third);
    expect(order().slice(0, 2)).toEqual([third, second]);
    // … and the same topic goes on at once.
    await down(second);
    expect(order().indexOf(second!)).toBe(2);
    await slide(app);
    await down(third);
    expect(order().indexOf(third!)).toBe(1);
  });
});

describe('the developer', () => {
  it('has the school year in one press: called by its name, compared with nothing', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    expect(textAt(app, 'stats-range')).toContain('сравнение с');
    await tap(app, '#stats-period');
    await slide(app);
    await tap(app, '#stats-period-school-year');
    await slide(app);
    expect(textAt(app, 'stats-period')).toBe('Учебный год');
    expect(textAt(app, 'stats-range')).toMatch(/^1 сент\. – 16 нояб\.$/);
    expect(textAt(app, 'stats-topics-head')).toContain('Сейчас, за 30 дней');
    await tap(app, '#stats-period');
    await slide(app);
    expect(labelOf(app, 'stats-period-school-year')).toMatch(/: Учебный год$/);
    expect(labelOf(app, 'stats-period-custom')).toBe('Свои даты');
  });

  it('reads the cost before the charts on a phone: they are folded while nothing is wrong', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel' });
    expect(textAt(app, 'server-charts-toggle')).toBe('Процессор, память, диск');
    expect(hasTestId(app, 'server-charts')).toBe(false);
    await tap(app, '#server-charts-toggle');
    expect(hasTestId(app, 'server-charts')).toBe(true);
  });
});
