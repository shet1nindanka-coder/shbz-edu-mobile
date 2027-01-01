// What the developer and the teachers met on the seventh walk of the test people (docs/qa/round-07.md) outside of the students' cards:
// whether the AI works, a new password that is still to be told, a number added from «Задачи», a statement read beside the tiles.
// Driven through the UI on the mock server. It is Monday, 16 November 2026, noon in Moscow.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, fill, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ANNA = 'teacher@example.com';
const DEV = 'dev@example.com';

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
/** The hour of the device («08:20» UTC is 11:20 on a Moscow one): the tests run in both zones. */
const here = (utc: string): string => {
  const at = new Date(`2026-11-16T${utc}:00.000Z`);
  return [at.getHours(), at.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':');
};
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const labelOf = (app: AppHandle, id: string): string => plain(String(byTestId(app, id)?.props.accessibilityLabel ?? ''));
const valueOf = (app: AppHandle, id: string): string => String(byTestId(app, id)?.props.value ?? '');
const isSelected = (app: AppHandle, id: string): boolean => (byTestId(app, id)?.props.accessibilityState as { selected?: boolean } | undefined)?.selected === true;
const rootOf = (app: AppHandle) => app.screen.container as unknown as HostNode;
const idsOf = (app: AppHandle, pattern: RegExp): string[] =>
  all(rootOf(app), (node) => typeof node.props.testID === 'string' && pattern.test(node.props.testID)).map((node) => String(node.props.testID));

async function slide(app: AppHandle): Promise<void> {
  await app.advance(600);
  await app.settle();
}

const onSide: NonNullable<LaunchOptions['arrange']> = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { width: 1180, height: 820, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

describe('the developer’s panel says whether the AI works', () => {
  const panel = (arrange?: LaunchOptions['arrange']) => visit({ as: DEV, url: '/developer/panel', arrange });

  it('failures of the last day: how many, why and when; the row opens them in the journal', async () => {
    const app = await panel();
    expect(textAt(app, 'server-ai')).toBe(`ИИКончилась квота у поставщика ИИ: пополните счётсегодня, ${here('06:00')}Сбоев: 2`);
    await tap(app, '#server-ai');
    await slide(app);
    expect(app.path().split('?')[0]).toBe('/developer/panel/journal');
    expect(idsOf(app, /^journal-entry-/).filter((id) => !/toggle|chip/.test(id)).length).toBeGreaterThanOrEqual(2);
    expect(visibleText(app)).toContain('Кончилась квота');
  });

  it('none — «сбоев нет»; switched off — it says so; not read — it does not say that all is well', async () => {
    const quiet = await panel(({ mock }) => void mock.backend.store.auditLogs.deleteWhere((row) => row.category === 'AI'));
    expect(textAt(quiet, 'server-ai')).toMatch(/Без сбоев за сутки$/);
    expect(textAt(quiet, 'server-ai')).not.toMatch(/Сбоев: \d/);
    const off = await panel(({ mock }) => void Object.assign(mock.backend.store.settings, { aiEnabled: false }));
    expect(textAt(off, 'server-ai')).toMatch(/выключен/i);
    const unread = await panel(({ mock }) => mock.controls.set('forceNextError', { method: 'developer.getJournal', error: 'serviceUnavailable', times: 9 }));
    expect(textAt(unread, 'server-ai')).toMatch(/нет данных/i);
  });
});

describe('a new password is on the screen until it has been told', () => {
  it('a teacher’s: what was typed, once', async () => {
    const app = await visit({ as: DEV, url: '/developer/accounts' });
    await tap(app, '#accounts-toolbar-open');
    await slide(app);
    await tap(app, idsOf(app, /^accounts-toolbar-option-.*teacher/i)[0] ? `#${idsOf(app, /^accounts-toolbar-option-.*teacher/i)[0]}` : 'Учителя');
    await tap(app, '#accounts-toolbar-done');
    await slide(app);
    expect(textAt(app, 'account-teacher-usr_anna')).toMatch(/занятие .+ в \d\d:\d\d$/);
    expect(textAt(app, 'account-teacher-usr_olga')).toMatch(/занятий впереди нет$/);
    await tap(app, '#account-teacher-usr_olga');
    await slide(app);
    await tap(app, '#teacher-actions-reset');
    await slide(app);
    await fill(app, '#reset-teacher-password-input', 'kofe-utrom-9');
    await tap(app, '#reset-teacher-password-submit');
    await slide(app);
    await slide(app);
    expect(textAt(app, 'credentials-sheet')).toContain('kofe-utrom-9');
    expect(textAt(app, 'credentials-sheet')).toContain('teacher3@example.com');
    await tap(app, '#credentials-done');
    await slide(app);
    expect(hasTestId(app, 'credentials-sheet')).toBe(false);
    expect(visibleText(app)).not.toContain('kofe-utrom-9');
  });

  it('a student’s, and it does not wait for the next person', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students/usr_kirill' });
    await tap(app, '#student-card-menu');
    await slide(app);
    await tap(app, '#student-menu-reset');
    await slide(app);
    await fill(app, '#reset-password-input', 'kofe-utrom-9');
    await tap(app, '#reset-password-submit');
    await slide(app);
    await slide(app);
    expect(textAt(app, 'credentials-sheet')).toContain('kofe-utrom-9');
    // Signed out by the server.
    app.mock.controls.set('forceNextError', { method: '*', error: 'sessionExpired', times: 1 });
    await app.rntl.act(async () => void app.queryClient.invalidateQueries());
    await slide(app);
    expect(hasTestId(app, 'credentials-sheet')).toBe(false);
    expect(visibleText(app)).not.toContain('kofe-utrom-9');
  });

  it('left without «Готово» it waits in the list; confirmed once, it is confirmed everywhere; never over the card of another one', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/students' });
    const go = async (url: string) => {
      await app.rntl.act(async () => app.router.navigate(url as never));
      await slide(app);
    };
    const reset = async () => {
      await tap(app, '#student-card-menu');
      await slide(app);
      await tap(app, '#student-menu-reset');
      await slide(app);
      await fill(app, '#reset-password-input', 'kofe-utrom-9');
      await tap(app, '#reset-password-submit');
      await slide(app);
      await slide(app);
    };
    const isShown = () => hasTestId(app, 'credentials-sheet') && textAt(app, 'credentials-sheet').includes('kofe-utrom-9');
    await go('/teacher/students/usr_kirill');
    await reset();
    expect(isShown()).toBe(true);
    // A reminder has taken her away.
    await go('/teacher/students/usr_maria');
    expect(isShown()).toBe(false);
    await go('/teacher/students');
    expect(isShown()).toBe(true);
    await tap(app, '#credentials-done');
    await slide(app);
    expect(isShown()).toBe(false);
    await go('/teacher/students/usr_kirill');
    expect(isShown()).toBe(false);
    // Confirmed on the card, it does not come again in the list that stood under it.
    await reset();
    await tap(app, '#credentials-done');
    await slide(app);
    await go('/teacher/students');
    expect(isShown()).toBe(false);
  });

  it('says what is wrong with a password made of the login', async () => {
    const app = await visit({ as: DEV, url: '/developer/accounts' });
    await tap(app, '#accounts-add');
    await slide(app);
    await fill(app, '#create-account-login', 'roman');
    await fill(app, '#create-account-password', 'roman2026');
    expect(textAt(app, 'create-account-sheet')).toContain('В пароле есть имя или логин, нужен другой');
  });
});

describe('«Добавить номер» of «Задачи»', () => {
  it.each([
    ['a phone', undefined],
    ['a tablet', onSide],
  ])('on %s leads to the field with room for the next one, and the answer back to it', async (_, arrange) => {
    const app = await visit({ as: DEV, url: '/developer/topics/top_systems/edit', arrange });
    if (!hasTestId(app, 'answers-add')) await tap(app, 'tab:Условия и ответы');
    // Where the cursor goes is a command of the native field.
    const { TextInput } = require('react-native') as typeof import('react-native');
    const [focus, setSelection] = [jest.fn(), jest.fn()];
    Object.assign((TextInput as unknown as { prototype: object }).prototype, { focus, setSelection });
    await tap(app, '#answers-add');
    await slide(app);
    expect(focus).toHaveBeenCalled();
    expect(setSelection).toHaveBeenLastCalledWith(25, 25);
    expect(valueOf(app, 'edit-numbers')).toBe('401, 402, 403, 404, 405, ');
    // The comma alone is no change.
    expect((byTestId(app, 'edit-save')?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled ?? true).toBe(true);
    await fill(app, '#edit-numbers', '401, 402, 403, 404, 405, 406');
    await tap(app, '#edit-save');
    await slide(app);
    // «Задачи» beside the form of a tablet show it by themselves: a button that leads there would lead nowhere.
    expect(hasTestId(app, 'edit-notice-answers')).toBe(arrange === undefined);
    if (arrange === undefined) await tap(app, '#edit-notice-answers');
    await slide(app);
    expect(hasTestId(app, 'answers-number-406')).toBe(true);
  });
});

describe('a topic on a tablet', () => {
  it.each([
    [ANNA, '/teacher/topics', '#topic-card-top_quadratic', '/teacher/numbers/'],
    [ANNA, '/teacher/topics/top_quadratic', null, '/teacher/numbers/'],
    [DEV, '/developer/topics', '#topic-card-top_quadratic', '/developer/numbers/'],
  ] as const)('%s, %s: a press on a tile shows its statement and answer, the second opens it', async (as, url, open, page) => {
    const app = await visit({ as, url, arrange: onSide });
    if (open) await tap(app, open);
    await slide(app);
    expect(textAt(app, 'topic-reading')).toMatch(/^№ 204/);
    const path = app.path();
    await tap(app, '#topic-number-211');
    expect(app.path()).toBe(path);
    expect(textAt(app, 'topic-reading')).toMatch(/^№ 211/);
    expect(isSelected(app, 'topic-number-211')).toBe(true);
    expect([labelOf(app, 'topic-number-204'), labelOf(app, 'topic-number-211')]).toEqual(['№ 204', 'Открыть номер 211']);
    await tap(app, '#topic-number-211');
    await slide(app);
    expect(app.path()).not.toBe(path);
    expect(visibleText(app)).toContain('211');
    void page;
  });

  it('«Открыть тему» of a number shows that number, not the answer to the first one of the topic (Анна)', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/topics/top_quadratic/numbers/211', arrange: onSide });
    await tap(app, '#number-open-topic');
    await slide(app);
    expect(app.path().split('?')[0]).toBe('/teacher/topics/top_quadratic');
    expect(textAt(app, 'topic-reading')).toMatch(/^№ 211/);
    // The next one he picks is his choice.
    await tap(app, '#topic-number-204');
    await slide(app);
    expect(textAt(app, 'topic-reading')).toMatch(/^№ 204/);
  });

  it('on a phone the first press opens the page', async () => {
    const app = await visit({ as: ANNA, url: '/teacher/topics/top_quadratic' });
    expect(hasTestId(app, 'topic-reading')).toBe(false);
    await tap(app, '#topic-number-211');
    await slide(app);
    expect(app.path()).not.toBe('/teacher/topics/top_quadratic');
  });
});

describe('«Прогресс учеников»', () => {
  it('the figure over the list of a topic is the number of those who are on it', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics/students?topic=top_quadratic' });
    const figure = textAt(app, 'stats-topic-figure-current');
    expect(figure).toMatch(/^Сейчас, за 30 дней\d+$/);
    const working = idsOf(app, /^stats-student-usr_/).filter((id) => /решает/.test(textAt(app, id)));
    expect(working).toHaveLength(Number(figure.replace('Сейчас, за 30 дней', '')));
  });

  it('a topic says how its numbers stand, and what is hard is one red word', async () => {
    const app = await visit({ as: DEV, url: '/developer/panel/statistics' });
    await tap(app, '#stats-student-usr_kirill');
    await slide(app);
    const steps = idsOf(app, /^stats-step-(?!trouble)/).map((id) => textAt(app, id));
    expect(steps.at(-1)).toMatch(/^Производная и исследование функций.*не решено 1 · из 6$/);
    expect(steps.at(-2)).toMatch(/^Квадратные функции.*трудно/);
    expect(idsOf(app, /^stats-step-trouble-/)).toHaveLength(1);
  });
});
