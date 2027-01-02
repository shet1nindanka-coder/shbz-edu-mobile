// Regressions of the teacher, content and developer areas, round 3: what VoiceOver hears on the student
// card and the journal, buttons that stay readable at a large OS text size, an iOS paste refusal, and the
// "plan lost" rule of the student card on a device clock that runs behind the server.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visibleText, visit, wait } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

const isIos = () => (require('react-native') as typeof import('react-native')).Platform.OS === 'ios'; // eslint-disable-line @typescript-eslint/no-require-imports

function labelOf(app: AppHandle, testID: string): string {
  const node = byTestId(app, testID);
  expect(node).toBeTruthy();
  return String(node?.props.accessibilityLabel ?? '');
}

/** The OS text size the app starts with (390 pt phone); the next launch loads a fresh `Dimensions`. */
const withFontScale = (fontScale: number) => () => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width: 390, height: 844, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
};

describe('student card headers name what tells them apart (#235)', () => {
  // The folded card reads like the site's head: «ДЗ N · Тема», the topics and the issue date, then the deadline
  // with how much is left in its tone («до 6 декабря, 20:00 · просрочено на 2 дня», «… · сегодня»).
  it('a homework header carries its overdue caption, topic and deadline', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    const overdue = labelOf(app, 'review-assignment-toggle-hw_ilya_overdue');
    expect(overdue).toMatch(/просрочено на \d+ (день|дня|дней)/);
    expect(overdue).toContain('Линейные уравнения');
    // Everything the eye reads on the folded head is in the name.
    const head = byTestId(app, 'review-assignment-toggle-hw_ilya_overdue')!;
    for (const text of all(head, (node) => node.type === 'Text' && node.children.every((child) => typeof child === 'string')).map((node) => textOf(node).trim())) {
      // (On the screen the words of a fact are held together by no-break spaces.)
      if (text !== '') expect(overdue.replace(/\u00a0/g, ' ')).toContain(text.replace(/\u00a0/g, ' '));
    }
    const today = labelOf(app, 'review-assignment-toggle-hw_ilya_today');
    expect(today).not.toBe(overdue);
    expect(today).not.toContain('просрочено');
    // Sent before its deadline: it is late for nobody, so how much is left is not said (100-sync-staff §2.1).
    expect(today).not.toContain('сегодня');
    expect(today).toMatch(/до \d+ .+, \d\d:\d\d$/);
    expect(byTestId(app, 'review-assignment-toggle-hw_ilya_overdue')?.props.accessibilityState).toMatchObject({ expanded: false });
  });

  it('a lesson header carries its date, both its times and status', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/lessons' });
    const planned = labelOf(app, 'student-lesson-toggle-les_budget');
    // What is over is hidden under «Прошедшие занятия (N)» (owner 23.12.2026).
    expect(byTestId(app, 'student-lesson-toggle-les_d2')).toBeNull();
    await tap(app, '#student-lessons-past');
    const finished = labelOf(app, 'student-lesson-toggle-les_d2');
    expect(planned).not.toBe(finished);
    // The status is said of «занятие» (owner 09.12.2026); «Запланировано» is not: a date ahead says it already (98 O2).
    expect(planned).toMatch(/(сегодня|завтра|[а-я]{2}, \d{1,2} [а-я]+), \d\d:\d\d · до \d\d:\d\d$/);
    expect(finished).toContain('Завершено');
  });
});

describe('the journal row names everything it shows', () => {
  // A row is «action — who · time»; the name speaks them with the category in between, so each fact of the
  // caption is looked up on its own. The time is the clock of the device zone (site 01.12.2026: shown in the
  // user's zone, never with a «МСК» suffix); the day is the row's section. The category is in the detail the
  // row opens.
  it('the action, who and the device-zone time are part of the row button; the category is in its detail', async () => {
    // A device in Yekaterinburg (UTC+5) — two hours from Moscow, so the two clocks cannot be confused. The
    // engine's own Date prototype is patched: the fake clock's Date class inherits from it.
    let nativeDate = Date.prototype as object;
    while (Object.getPrototypeOf(nativeDate) !== Object.prototype) nativeDate = Object.getPrototypeOf(nativeDate) as object;
    const offset = jest.spyOn(nativeDate as Date, 'getTimezoneOffset').mockReturnValue(-5 * 60);
    try {
      const app = await visit({ as: DEV, url: '/developer/panel/journal' });
      const open = all(app.screen.container as unknown as HostNode, (node) => typeof node.props.testID === 'string' && /^journal-entry-.+-open$/.test(node.props.testID)).at(0);
      expect(open).toBeTruthy();
      const label = String(open?.props.accessibilityLabel ?? '');
      expect(label).not.toMatch(/МСК/);
      const id = /^journal-entry-(.+)-open$/.exec(String(open?.props.testID))?.[1];
      const feeds = app.queryClient.getQueriesData<{ entries: { id: string; createdAt: string }[] }>({ queryKey: ['developer', 'getJournal'] });
      const entry = feeds.flatMap(([, feed]) => feed?.entries ?? []).find((row) => row.id === id);
      expect(entry).toBeDefined();
      const clock = (offsetMinutes: number) => {
        const shifted = new Date(Date.parse(entry!.createdAt) + offsetMinutes * 60_000);
        return `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`;
      };
      expect(label).toContain(clock(5 * 60));
      expect(label).not.toContain(clock(3 * 60));
      const shown = all(open!, (node) => node.type === 'Text' && node.children.every((child) => typeof child === 'string')).map((node) => textOf(node).trim()).filter((text) => text !== '');
      expect(shown.length).toBeGreaterThanOrEqual(2);
      // The last words of a wrapped title are held together with no-break spaces; the ear gets the plain text.
      const facts = shown.flatMap((text) => text.replace(/\u00a0/g, ' ').split(' · '));
      expect(facts.length).toBeGreaterThanOrEqual(3);
      for (const fact of facts) expect(label).toContain(fact);

      expect(await tap(app, `#${String(open?.props.testID)}`)).toBe(true);
      expect(hasTestId(app, 'journal-detail-action')).toBe(true);
      expect(visibleText(app)).toContain('Категория');
    } finally {
      offset.mockRestore();
    }
  });
});

describe('buttons stay readable at a large OS text size (#241, #242)', () => {
  it('assign: the default «Название» button is not capped at 45 % of the footer', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/assign', arrange: withFontScale(1.3) });
    const button = byTestId(app, 'assign-title-open');
    expect(button).toBeTruthy();
    expect(flattenStyle(button!.props.style).maxWidth).toBeUndefined();
  });

  // The header's aside row has ONE labelled action now — «Новая тема», sized by its label (no fixed basis,
  // no `flex: 1`, no cap) — and «Порядок тем» is an icon button with a spoken name: a square that neither
  // grows nor takes width from the label, so nothing is cut at a large text size («Новая те…») and the row
  // has nothing to wrap.
  it.each([1, 1.3] as const)('developer topics: at font scale %s «Новая тема» keeps its label width next to the order icon button', async (fontScale) => {
    const app = await visit({ as: DEV, url: '/developer/topics', arrange: withFontScale(fontScale) });
    const create = byTestId(app, 'topics-create');
    expect(create).toBeTruthy();
    const style = flattenStyle(create!.props.style);
    expect(style.flexGrow).toBe(1);
    expect([undefined, 'auto']).toContain(style.flexBasis);
    expect(style.flex).toBeUndefined();
    expect(style.flexShrink).toBeUndefined();
    expect(style.maxWidth).toBeUndefined();
    expect(style.width).toBeUndefined();
    expect(textOf(create!).trim()).toBe('Новая тема');

    const reorder = byTestId(app, 'topics-reorder');
    expect(reorder).toBeTruthy();
    expect(reorder!.props.accessibilityRole).toBe('button');
    expect(reorder!.props.accessibilityLabel).toBe('Порядок тем');
    expect(all(reorder!, (node) => node.type === 'Text' && textOf(node).trim() !== '')).toEqual([]);
    const square = flattenStyle(reorder!.props.style);
    expect(square.width).toBeGreaterThanOrEqual(44);
    expect(square.height).toBe(square.width);
    expect(square.flex).toBeUndefined();
    expect(square.flexGrow).toBeUndefined();
    expect(square.flexShrink).toBeUndefined();

    // The same row holds both.
    const rowOf = (node: HostNode) => {
      let row = node.parent;
      while (row && flattenStyle(row.props.style).flexDirection !== 'row') row = row.parent;
      return row;
    };
    expect(rowOf(create!)).toBeTruthy();
    expect(rowOf(reorder!)).toBe(rowOf(create!));
  });
});

describe('import panel: an iOS paste refusal is not "the clipboard is empty" (#252)', () => {
  it('says the paste was not allowed when the clipboard holds text but the read came back empty', async () => {
    const calls = { read: 0, has: 0 };
    // Inside the app's module registry (each launch has its own): the clipboard holds text, the read is "".
    const arrange = () => {
      const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard'); // eslint-disable-line @typescript-eslint/no-require-imports
      jest.spyOn(Clipboard, 'getStringAsync').mockImplementation(async () => {
        calls.read += 1;
        return '';
      });
      jest.spyOn(Clipboard, 'hasStringAsync').mockImplementation(async () => {
        calls.has += 1;
        return true;
      });
    };
    const app = await visit({ as: DEV, url: '/developer/topics/top_linear/edit', arrange });
    expect(await tap(app, 'tab:Импорт')).toBe(true);
    expect(await tap(app, '#import-paste')).toBe(true);
    await app.settle();
    expect(calls.read).toBe(1);
    const text = visibleText(app);
    if (isIos()) {
      expect(text).toContain('Если система спрашивает разрешение — разрешите вставку');
      expect(text).not.toContain('В буфере обмена нет текста');
    } else {
      // Android has no paste prompt: an empty read is an empty clipboard.
      expect(text).toContain('В буфере обмена нет текста');
      expect(calls.has).toBe(0);
    }
  });
});

describe('student card: "plan lost" on a device clock behind the server (#212)', () => {
  it('turns stale 15 minutes after an accepted Retry, as the lesson board does', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_dasha/lessons' });
    // The server clock runs 30 minutes ahead of the device: its `planRequestedAt` is 30 minutes "later".
    // Accepted without building anything: the plan stays pending on the server, as a lost job would.
    const regenerate = jest
      .spyOn(app.runtime.api.planner, 'regenerateParticipant')
      .mockImplementation(async () => ({ ok: true, planRequestedAt: new Date(Date.now() + 30 * 60_000).toISOString() }));
    await tap(app, '#student-lesson-toggle-les_stale');
    await wait(app, 16 * 60_000, 'student lessons: the plan is lost');
    expect(hasTestId(app, 'student-lesson-stale-les_stale')).toBe(true);
    expect(await tap(app, '#student-lesson-retry-les_stale')).toBe(true);
    await app.settle();
    expect(regenerate).toHaveBeenCalledTimes(1);
    expect(hasTestId(app, 'student-lesson-pending-les_stale')).toBe(true);
    await wait(app, 10 * 60_000, 'student lessons: 10 minutes after the retry');
    expect(hasTestId(app, 'student-lesson-pending-les_stale')).toBe(true);
    await wait(app, 6 * 60_000, 'student lessons: 16 minutes after the retry');
    expect(hasTestId(app, 'student-lesson-stale-les_stale')).toBe(true);
  });
});
