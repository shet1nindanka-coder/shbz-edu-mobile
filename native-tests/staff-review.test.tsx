// The review of the sync of 23.12.2026 in the staff areas (teacher, calls, content, statistics, developer, shell): what
// only rendering shows. The pure parts are in tests/content-edit.test.ts and tests/stats-logic.test.ts.
import { afterEach, describe, expect, it } from '@jest/globals';
import type { ViewStyle } from 'react-native';

import { byTestId, fill, hasTestId, tap, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, flattenStyle, isHidden, textOf, walk, type HostNode } from './support/tree';

const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

/** The window the app starts with; `Dimensions` of the module registry the launch loads. */
const setWindow = (width: number, height: number) => {
  const { Dimensions } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
const tablet = () => setWindow(1024, 1366);
/** An iPad held upright: the narrowest window with the tablet layout. */
const upright = () => setWindow(820, 1180);
afterEach(() => setWindow(390, 844));

const styleOf = (node: HostNode): ViewStyle => flattenStyle(node.props.style) as ViewStyle;
const node = (app: AppHandle, testID: string): HostNode => {
  const found = byTestId(app, testID);
  if (!found) throw new Error(`no #${testID} at ${app.path()}`);
  return found;
};
/** The narrowest `maxWidth` among a node and everything around it: the column the screen gives it. */
function columnOf(found: HostNode): number {
  let width = Infinity;
  for (let current: HostNode | null = found; current; current = current.parent) {
    const own = styleOf(current).maxWidth;
    if (typeof own === 'number') width = Math.min(width, own);
  }
  return width;
}
/** Ids and lines of an action sheet, from the top. */
const menuOf = (app: AppHandle, sheet: string): string[] =>
  all(node(app, sheet), (candidate) => candidate.props.accessibilityRole === 'menuitem' && !isHidden(candidate)).map((row) => textOf(row).trim());

describe('sign-out', () => {
  it('takes the exported files with it: the journal, the hours of the teachers', async () => {
    const app = await visit({ as: DEV, url: '/settings' });
    // The registry of the launched app: the same in-memory file system the app writes to.
    const { downloadedFileUri } = require('@/services/files') as typeof import('@/services/files'); // eslint-disable-line @typescript-eslint/no-require-imports
    const { File, Paths, Directory } = require('expo-file-system') as typeof import('expo-file-system'); // eslint-disable-line @typescript-eslint/no-require-imports
    const journal = await downloadedFileUri({ uri: 'data:text/csv;charset=utf-8,%D0%90%D0%BD%D0%BD%D0%B0', fileName: 'journal.csv', mimeType: 'text/csv' } as Parameters<typeof downloadedFileUri>[0]);
    const cached = new Directory(Paths.cache, 'shbz-files', 'file_1');
    cached.create({ intermediates: true });
    expect(new File(journal).exists).toBe(true);
    await tap(app, '#settings-logout');
    await tap(app, 'button:Выйти');
    await app.settle();
    expect(app.path()).toMatch(/^\/login/);
    expect(new File(journal).exists).toBe(false);
    expect(cached.exists).toBe(false);
  });
});

describe('the «⋯» of a student (glass-over-paper §7)', () => {
  it('has the rows of every other menu; the deletion is last, red and under the one line', async () => {
    const app = await visit({ as: DEV, url: '/developer/students/usr_ilya' });
    await tap(app, '#student-card-menu');
    await app.settle();
    expect(menuOf(app, 'student-menu-sheet')).toEqual([
      'Звонок родителям',
      'Выключить нейросеть',
      'Отчёт: 7 дней',
      'Отчёт: 30 дней',
      'Отчёт: учебный год',
      'Сменить пароль',
      // Two alike rows side by side were one miss apart (round 9).
      'Отменить ответ родителя',
      'Удалить ученика',
    ]);
    const { lightTheme } = require('@/theme') as typeof import('@/theme'); // eslint-disable-line @typescript-eslint/no-require-imports
    const colours: unknown[] = [];
    walk(node(app, 'student-menu-delete'), (candidate) => {
      const colour = (styleOf(candidate) as { color?: unknown }).color;
      if (colour) colours.push(colour);
    });
    expect(colours).toContain(lightTheme.colors.dangerText);
  });

  it('on a tablet has no way to the card: «Открыть» stands beside it, before the «⋯» at the right edge', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students', arrange: tablet });
    const ids = all(node(app, 'students-summary'), (candidate) => /^student-(summary-open|actions)-usr_/.test(String(candidate.props.testID))).map((candidate) =>
      String(candidate.props.testID).replace(/-usr_.*/, ''),
    );
    expect(ids).toEqual(['student-summary-open', 'student-actions']);
    const more = all(node(app, 'students-summary'), (candidate) => /^student-actions-usr_/.test(String(candidate.props.testID)))[0];
    await tap(app, `#${String(more.props.testID)}`);
    await app.settle();
    expect(menuOf(app, 'student-actions-sheet')).toEqual(['Выдать ДЗ', 'Звонок родителям', 'Сменить пароль']);
  });
});

describe('a tablet: nothing moves while a list comes', () => {
  it.each([
    ['/teacher/calls', 'calls-loading'],
    ['/teacher/students', 'students-loading'],
    ['/teacher/students/usr_ilya', 'student-card-loading'],
  ])('%s: the header is as wide while loading as it is afterwards', async (url, loading) => {
    const app = await visit({
      as: ANNA,
      url,
      noSettle: true,
      expectPath: null,
      arrange: ({ mock }) => {
        tablet();
        mock.controls.set('latency', { minMs: 6000, maxMs: 6000 });
      },
    });
    for (let look = 0; look < 40 && !hasTestId(app, loading); look += 1) await app.advance(250);
    expect(hasTestId(app, loading)).toBe(true);
    expect(columnOf(node(app, 'app-bar-bell'))).toBe(Infinity);
    app.mock.controls.set('latency', { minMs: 0, maxMs: 0 });
    await app.settle();
    expect(hasTestId(app, loading)).toBe(false);
    expect(columnOf(node(app, 'app-bar-bell'))).toBe(Infinity);
  });

  it.each([
    ['/teacher/calls', 'calls', 'call-record-panel'],
    ['/teacher/students', 'students', 'students-summary'],
  ])('%s: a search that finds nobody leaves the field and the second panel where they are', async (url, area, beside) => {
    const app = await visit({ as: ANNA, url, arrange: tablet });
    const field = node(app, `${area}-toolbar-search`);
    // The toolbar is inside the panel of the list, as on every page of the section.
    expect(all(node(app, `${area}-list`), (candidate) => candidate.props.testID === `${area}-toolbar-search`)).toHaveLength(1);
    expect(hasTestId(app, beside)).toBe(true);
    await fill(app, `#${area}-toolbar-search`, 'ъъъ');
    await app.advance(1000);
    await app.settle();
    expect(hasTestId(app, `${area}-no-matches`)).toBe(true);
    // The very same field: a new one would have lost the keyboard in the middle of a word.
    expect(node(app, `${area}-toolbar-search`)).toBe(field);
    expect(hasTestId(app, beside)).toBe(true);
  });
});

describe('an upright iPad', () => {
  it('puts the four tabs of a student under his name', async () => {
    const inHeaderRow = (app: AppHandle) => {
      const heading = all(node(app, 'student-card-app-bar'), (candidate) => candidate.props.accessibilityRole === 'header')[0];
      const row = heading.parent!.parent!;
      return all(row, (candidate) => candidate.props.testID === 'student-card-segments').length > 0;
    };
    const narrow = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review', arrange: upright });
    expect(textOf(node(narrow, 'student-card-app-bar'))).toContain('Илья Смирнов');
    expect(inHeaderRow(narrow)).toBe(false);
    await narrow.unmount();
    expect(inHeaderRow(await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review', arrange: tablet }))).toBe(true);
  });

  it('keeps the title of the statistics on one line: the period stands beside its dates', async () => {
    const inHeader = (app: AppHandle) => all(node(app, 'shell-app-bar'), (candidate) => candidate.props.testID === 'stats-period').length > 0;
    const narrow = await visit({ as: DEV, url: '/developer/panel/statistics', arrange: upright });
    expect(hasTestId(narrow, 'stats-period')).toBe(true);
    expect(inHeader(narrow)).toBe(false);
    await narrow.unmount();
    expect(inHeader(await visit({ as: DEV, url: '/developer/panel/statistics', arrange: tablet }))).toBe(true);
  });
});

describe('a homework of «Проверка ДЗ»', () => {
  it('draws the bar under its figures and before the buttons, which are of one height', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_ilya/review' });
    const more = all(app.screen.container as unknown as HostNode, (candidate) => /^review-more-actions-/.test(String(candidate.props.testID)))[0];
    const id = String(more.props.testID).slice('review-more-actions-'.length);
    const order = all(
      node(app, `review-assignment-${id}`),
      (candidate) => candidate.props.accessibilityRole === 'progressbar' || [`review-stats-${id}`, `review-ai-edit-${id}`, `review-more-actions-${id}`].includes(String(candidate.props.testID)),
    ).map((candidate) => (candidate.props.accessibilityRole === 'progressbar' ? 'bar' : String(candidate.props.testID).replace(`-${id}`, '')));
    expect(order).toEqual(['review-stats', 'bar', 'review-ai-edit', 'review-more-actions']);
    const heightOf = (testID: string) => {
      const style = styleOf(node(app, testID));
      return style.height ?? style.minHeight;
    };
    expect(heightOf(`review-ai-edit-${id}`)).toBe(heightOf(`review-more-actions-${id}`));
  });
});

describe('one way back, named after where it leads', () => {
  it('a number opened from its topic has no «← К теме»; opened by a link it has', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/topics/top_quadratic' });
    await tap(app, '#topic-number-220');
    await app.settle();
    expect(app.path()).toBe('/teacher/topics/top_quadratic/numbers/220');
    expect(hasTestId(app, 'number-open-topic')).toBe(false);
    expect(textOf(node(app, 'detail-app-bar-back')).trim()).toBe('Назад');
    // Said once: «Назад, вернуться назад» only repeated it.
    expect(node(app, 'detail-app-bar-back').props.accessibilityLabel).toBe('Назад');
    await tap(app, '#detail-app-bar-back');
    await app.settle();
    expect(app.path()).toBe('/teacher/topics/top_quadratic');
    expect(node(app, 'detail-app-bar-back').props.accessibilityLabel).toBe('Темы, Вернуться назад');
    await app.unmount();
    const linked = await visit({ as: ANNA, url: '/teacher/topics/top_quadratic/numbers/220' });
    await tap(linked, '#number-open-topic');
    await linked.settle();
    expect(linked.path().split('?')[0]).toBe('/teacher/topics/top_quadratic');
  });

  it('the developer goes to the editor of the topic from the «⋯» of the number', async () => {
    const app = await visit({ as: DEV, url: '/developer/topics/top_quadratic/numbers/220' });
    expect(hasTestId(app, 'number-open-topic')).toBe(false);
    await tap(app, '#number-actions');
    await app.settle();
    expect(menuOf(app, 'number-actions-sheet')).toEqual(['Редактирование темы', 'Удалить условие', 'Удалить ответ']);
    await tap(app, '#number-actions-sheet-edit-topic');
    await app.settle();
    expect(app.path().split('?')[0]).toBe('/developer/topics/top_quadratic/edit');
    // The screen below the editor is the number now, not the list «Темы».
    expect(textOf(node(app, 'detail-app-bar-back')).trim()).toBe('Назад');
  });

  it('the profile leads back to the screen it was opened over and names no section', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    await tap(app, '#app-bar-settings');
    await app.settle();
    expect(app.path()).toBe('/settings');
    expect(textOf(node(app, 'detail-app-bar-back')).trim()).toBe('Назад');
    await tap(app, '#detail-app-bar-back');
    await app.settle();
    expect(app.path()).toBe('/teacher/students');
  });
});

describe('the profile of a tablet', () => {
  it('has «Напоминания» inside its card, on the edge of the switches it names (98 §3.2)', async () => {
    const app = await visit({ as: DEV, url: '/settings', arrange: tablet });
    const isTitle = (candidate: HostNode) => candidate.props.testID === 'settings-reminders-title';
    const isSwitch = (candidate: HostNode) => /^settings-reminder-/.test(String(candidate.props.testID));
    // The smallest surface that holds both the title and a switch is the card, and the title brings no padding of its own.
    const card = all(node(app, 'settings-panel-device'), (candidate) => all(candidate, isTitle).length > 0 && all(candidate, isSwitch).length > 0).at(-1);
    expect(Number(styleOf(card!).borderRadius)).toBeGreaterThan(0);
    const title = all(card!, isTitle)[0];
    expect(textOf(title!).trim()).toBe('Напоминания');
    expect(styleOf(title).paddingHorizontal).toBeUndefined();
  });
});
