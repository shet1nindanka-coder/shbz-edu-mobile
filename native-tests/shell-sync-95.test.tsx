// The shell of the sync of 23.12.2026 (95-sync-shell §2.3 – §2.6, §2.9): what opens after a sign-in, the login form
// without a connection, the name rules of the profile, the words of a failed search, the second crash of a screen.
import { describe, expect, it, jest } from '@jest/globals';

import { byTestId, checkScreen, hasTestId, press, pressTestId, typeTestId, visibleText, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

async function signIn(app: AppHandle, login: string, password: string): Promise<void> {
  await typeTestId(app, 'login-input', login);
  await typeTestId(app, 'password-input', password);
  await pressTestId(app, 'login-submit');
  await app.settle();
}

const isDisabled = (node: HostNode | null): boolean =>
  (node?.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled === true || node?.props['aria-disabled'] === true;

function buttonWithText(app: AppHandle, label: string): HostNode {
  const node = all(app.screen.container as unknown as HostNode, (entry) => entry.props.accessibilityRole === 'button' && textOf(entry).includes(label))[0];
  if (!node) throw new Error(`no button "${label}"`);
  return node;
}

const WEAK = 'Текущий пароль легко подобрать';

describe('after a sign-in', () => {
  it('a password made from the login: the settings lie over the home with the sheet open and the request in it, once', async () => {
    const app = await visit({ url: '/login' });
    await signIn(app, 'lev@example.com', 'lev-2026');
    checkScreen(app, 'weak password: the settings');
    expect(app.path()).toBe('/settings?passwordWeak=1');
    expect(hasTestId(app, 'settings-account-sheet')).toBe(true);
    expect(visibleText(app)).toContain(WEAK);

    // Nothing is forced: the sheet closes, and opened again it is the ordinary one.
    await closeSheet(app);
    expect(hasTestId(app, 'settings-account-sheet')).toBe(false);
    await pressTestId(app, 'settings-account');
    expect(hasTestId(app, 'settings-account-sheet')).toBe(true);
    expect(visibleText(app)).not.toContain(WEAK);
    await closeSheet(app);

    await app.rntl.act(async () => app.router.back());
    await app.settle();
    expect(app.path()).toBe('/student');
    expect(hasTestId(app, 'settings-screen')).toBe(false);
  });

  it('a new password made from the own name is refused in the form, a good one ends the request', async () => {
    const app = await visit({ url: '/login' });
    await signIn(app, 'lev@example.com', 'lev-2026');
    const change = async (password: string) => {
      await typeTestId(app, 'settings-current-password', 'lev-2026');
      await typeTestId(app, 'settings-new-password', password);
      await typeTestId(app, 'settings-repeat-password', password);
      await pressTestId(app, 'settings-update-password');
      await app.settle();
    };
    await change('Lev-2027');
    expect(textOf(byTestId(app, 'settings-password-notice') as HostNode)).toContain('В пароле есть имя или логин, нужен другой');
    expect(app.mock.backend.store.users.get('usr_orphan')?.password).toBe('lev-2026');
    await change('Gorod-zima-81');
    expect(textOf(byTestId(app, 'settings-password-notice') as HostNode)).toContain('Пароль успешно обновлен');
  });

  it('a call link the person came by wins over the settings and leads back to the home', async () => {
    const app = await visit({
      url: '/login',
      arrange: () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { Linking } = require('react-native') as typeof import('react-native');
        Linking.getInitialURL = async () => 'shbz://call/les_live';
      },
    });
    await signIn(app, 'lev@example.com', 'lev-2026');
    expect(app.path()).toBe('/call/les_live');
    expect(hasTestId(app, 'settings-account-sheet')).toBe(false);
    await app.rntl.act(async () => app.router.back());
    await app.settle();
    expect(app.path()).toBe('/student');
  });

  it('an ordinary sign-in opens the home and nothing over it; a restored session too', async () => {
    const app = await visit({ url: '/login' });
    await signIn(app, 'teacher@example.com', 'teacher123');
    expect(app.path()).toBe('/teacher');
    await visit({ as: 'ilya@example.com', url: '/', expectPath: '/student' });
  });
});

describe('login without a connection', () => {
  it('keeps the password when the server did not answer, clears it after an answer', async () => {
    const app = await visit({ url: '/login' });
    app.mock.controls.set('forceNextError', { method: 'shell.login', error: 'network', times: 1 });
    await signIn(app, 'ilya@example.com', 'student123');
    checkScreen(app, 'login: no connection');
    expect(textOf(byTestId(app, 'login-error') as HostNode)).toContain('Нет связи с сервером — нужно проверить интернет и повторить.');
    expect(byTestId(app, 'password-input')?.props.value).toBe('student123');

    await typeTestId(app, 'password-input', 'wrong-password');
    await pressTestId(app, 'login-submit');
    await app.settle();
    expect(byTestId(app, 'login-input')?.props.value).toBe('ilya@example.com');
    expect(byTestId(app, 'password-input')?.props.value).toBe('');
  });
});

describe('the name in the profile', () => {
  it("refuses a teacher's name and waits after too many changes", async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/settings' });
    await pressTestId(app, 'settings-account');
    const save = async (name: string) => {
      await typeTestId(app, 'settings-name', name);
      await pressTestId(app, 'settings-save-name');
      await app.settle();
    };
    await save(app.mock.backend.store.users.get('usr_anna')?.name ?? '');
    checkScreen(app, "profile: a teacher's name");
    expect(textOf(byTestId(app, 'settings-profile-notice') as HostNode)).toContain('Так зовут учителя школы');
    expect(isDisabled(byTestId(app, 'settings-save-name'))).toBe(false);

    app.mock.controls.exhaust('profile:name-update', 'usr_ilya');
    await save('Илья С.');
    expect(textOf(byTestId(app, 'settings-profile-notice') as HostNode)).toContain('Имя меняли слишком часто');
    expect(isDisabled(byTestId(app, 'settings-save-name'))).toBe(true);
    await app.advance(10 * 60_000);
    expect(isDisabled(byTestId(app, 'settings-save-name'))).toBe(false);
  });
});

describe('number search', () => {
  it('a failure of the server does not read as «no such number»', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/number-search' });
    app.mock.controls.set('forceNextError', { method: 'shell.suggestNumbers', error: 'network', times: 1 });
    await typeTestId(app, 'number-search-input', '118');
    expect(visibleText(app)).toContain('Нет связи с сервером');
    expect(visibleText(app)).not.toContain('Номеров, которые начинаются на');
    expect(app.path()).toBe('/number-search');
    // «Найти» asks again (99 §7.1).
    await app.rntl.fireEvent(byTestId(app, 'number-search-input') as never, 'submitEditing', { nativeEvent: { text: '118' } });
    await app.settle();
    expect(app.path()).toBe('/student/numbers/118');
  });
});

describe('a crashed screen', () => {
  const KEY = ['studentStudy', 'getNumberDetail', '118'];

  /** An answer the screen cannot be drawn from, kept as fresh: only without it the screen opens. */
  async function openBroken(): Promise<AppHandle> {
    const app = await visit({ as: 'ilya@example.com', url: '/student' });
    const spy = console.error as unknown as jest.Mock<(...args: unknown[]) => void>;
    spy.mockImplementation(() => undefined);
    app.queryClient.setQueryData(KEY, { number: null });
    await app.open('/student/numbers/118');
    expect(hasTestId(app, 'route-error')).toBe(true);
    return app;
  }

  it('crashing again within a minute drops the cached answers, and the screen opens', async () => {
    const app = await openBroken();
    await press(app, buttonWithText(app, 'Попробовать снова'), 'the first try');
    expect(hasTestId(app, 'route-error')).toBe(true);
    expect(app.queryClient.getQueryData(KEY)).toEqual({ number: null });
    await press(app, buttonWithText(app, 'Попробовать снова'), 'the second try');
    await app.settle();
    expect(hasTestId(app, 'route-error')).toBe(false);
    expect(app.path()).toBe('/student/numbers/118');
    expect(hasTestId(app, 'number-note-input')).toBe(true);
  });

  it('offline the answers are kept and the reason stands under the buttons', async () => {
    const app = await openBroken();
    await press(app, buttonWithText(app, 'Попробовать снова'), 'the first try');
    await app.rntl.act(async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('@/services/network') as typeof import('@/services/network')).setSimulatedOffline(true);
    });
    await press(app, buttonWithText(app, 'Попробовать снова'), 'offline');
    expect(textOf(byTestId(app, 'route-error') as HostNode)).toContain('Нет связи с сервером — нужно проверить интернет и повторить.');
    expect(app.queryClient.getQueryData(KEY)).toEqual({ number: null });
  });
});

async function closeSheet(app: AppHandle): Promise<void> {
  const sheet = byTestId(app, 'settings-account-sheet');
  if (!sheet) return;
  const close = all(sheet, (node) => node.props.accessibilityRole === 'button' && node.props.accessibilityLabel === 'Закрыть')[0];
  if (!close) throw new Error('the sheet has no close button');
  await press(app, close, 'close the sheet');
  await app.settle();
}
