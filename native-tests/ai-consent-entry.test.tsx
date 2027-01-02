// The question about the AI as a pupil comes in (owner 01.01.2027, docs/spec/101-sync-contract.md §7): over whatever page of his he has opened, once the
// launch picture has left; only an answer closes it, and a way out comes only when the answer could not be recorded. In the demo data Кирилл alone is
// asked. Driven through the real app against the in-process mock server.
import { describe, expect, it } from '@jest/globals';

import { ApiError } from '@/api';
import { ru } from '@/lib/i18n/dictionaries/ru';

import { byTestId, hasTestId, pressTestId, root, tap, typeTestId, visibleText, visit, wait } from './support/drive';
import { passEntry } from './support/entry';
import { device, setAppState } from './support/fakes';
import { passwordFor, type AppHandle, type PersonaLogin } from './support/launch';
import { all, describe as describeNode, textOf, type HostNode } from './support/tree';

const t = ru.consent.student;
const KIRILL = 'kirill@example.com';
const POLINA = 'polina@example.com';
const HOMEWORK = '/student/homeworks/hw_kirill_overdue1';
/** Longer than the launch picture and the pause after it. */
const COMES = 2_500;
const PAST_DOUBLE_TAP = 500;

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const textAt = (app: AppHandle, testID: string) => plain(textOf(byTestId(app, testID) as HostNode));
const entry = (app: AppHandle) => hasTestId(app, 'ai-consent-entry');
const pageAsks = (app: AppHandle) => hasTestId(app, 'ai-consent');
const answers = (app: AppHandle, studentId = 'usr_kirill') =>
  app.mock.backend.store.consentAnswers.by('studentId', studentId).map((row) => [row.givenBy, row.aiAllowed, row.version]);
const come = (url: string, more: Partial<Parameters<typeof visit>[0]> = {}) => visit({ as: KIRILL, url, consents: 'fixtures', ...more });
/** The window has come and its buttons answer. */
const asked = async (app: AppHandle) => {
  await wait(app, COMES, 'the entry');
  expect(entry(app)).toBe(true);
  await app.advance(PAST_DOUBLE_TAP);
};
const press = async (app: AppHandle, choice: 'allow' | 'decline') => {
  await pressTestId(app, `ai-consent-${choice}`);
  await wait(app, 2_000, choice);
};
const net = async (app: AppHandle, on: boolean) => {
  const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
  await app.rntl.act(async () => setSimulatedOffline(!on));
  await app.settle();
};
const settings = (app: AppHandle, patch: Parameters<AppHandle['mock']['backend']['store']['patchSettings']>[0]) =>
  app.mock.backend.store.patchSettings(patch);
const readAgain = async (app: AppHandle) => {
  await app.rntl.act(async () => void app.queryClient.invalidateQueries({ queryKey: ['consent'] }));
  await wait(app, 1_000, 'read again');
};
/** The window of its own the sheet is drawn in, asked to close by the system (the back button of Android). */
const systemBack = async (app: AppHandle) => {
  const modal = all(root(app), (node) => typeof node.props.onRequestClose === 'function').at(-1);
  await app.rntl.act(async () => (modal?.props.onRequestClose as (() => void) | undefined)?.());
  await app.advance(500);
};
const closers = (app: AppHandle) =>
  all(root(app), (node) => node.props.accessibilityLabel === t.close && node.props.importantForAccessibility !== 'no-hide-descendants').map(describeNode);

describe('the question at the entry', () => {
  it('comes after the launch picture, over the page he has opened; only an answer closes it', async () => {
    const app = await come(HOMEWORK, { noSettle: true });
    // Nothing over the launch picture, however fast the phone is: 1460 ms of it and the pause of 400.
    let passed = 0;
    for (; passed < 4_000 && !entry(app); passed += 50) await app.advance(50);
    expect(entry(app)).toBe(true);
    expect(passed).toBeGreaterThanOrEqual(1_860);
    expect(passed).toBeLessThan(2_300);
    expect(hasTestId(app, 'launch-curtain')).toBe(false);
    await app.settle();
    expect(app.path()).toBe(HOMEWORK);
    expect(hasTestId(app, 'homework-hand-in')).toBe(true);
    for (const words of [t.title, t.what, t.data, t.allow, t.decline]) expect(plain(visibleText(app))).toContain(plain(words));

    // No way out: neither a cross nor a word «Закрыть» for a screen reader, and the system's own back does nothing.
    expect(closers(app)).toEqual([]);
    await systemBack(app);
    expect([entry(app), answers(app)]).toEqual([true, []]);

    // Another page under it does not take it down.
    await app.open('/student/lesson');
    expect([app.path().split('?')[0], entry(app)]).toEqual(['/student/lesson', true]);
  });

  it('«Разрешаю»: written with the edition of the day, the page is read again, and he is not asked where he hands in', async () => {
    const app = await come('/student');
    await asked(app);
    await press(app, 'allow');
    expect(entry(app)).toBe(false);
    expect(answers(app)).toEqual([['student', true, '2027-01-01']]);
    await app.open('/settings');
    expect(hasTestId(app, 'settings-ai-off')).toBe(true);
    await wait(app, COMES, 'nothing more');
    expect(entry(app)).toBe(false);
  });

  it('«Без нейросети» lets him in the same way', async () => {
    const app = await come('/settings');
    await asked(app);
    await press(app, 'decline');
    expect(entry(app)).toBe(false);
    expect(answers(app)).toEqual([['student', false, '2027-01-01']]);
    // The profile under it says so at once.
    expect(hasTestId(app, 'settings-ai-on')).toBe(true);
    await app.open(HOMEWORK);
    expect(textAt(app, 'homework-by-teacher')).toContain('Решение проверит учитель');
  });

  it('an answer that could not be recorded gives the ✕; closed, a hand-in and the profile ask, and the next sign-in asks again', async () => {
    const app = await come('/student');
    await asked(app);
    await net(app, false);
    await press(app, 'allow');
    expect(textAt(app, 'ai-consent-error')).toBe(t.failed);
    expect(closers(app)).not.toEqual([]);
    // Once more: the way out stays.
    await press(app, 'decline');
    expect([textAt(app, 'ai-consent-error'), closers(app).length > 0]).toEqual([t.failed, true]);
    await tap(app, `button:${t.close}`);
    await wait(app, 1_000, 'closed');
    expect([entry(app), answers(app)]).toEqual([false, []]);
    await net(app, true);
    await wait(app, COMES, 'nothing');
    expect(entry(app)).toBe(false);

    await app.open('/settings');
    await tap(app, '#settings-ai-on');
    await app.advance(PAST_DOUBLE_TAP);
    expect([pageAsks(app), closers(app).length > 0]).toEqual([true, true]);
    await tap(app, `button:${t.close}`);
    await wait(app, 1_000, 'closed');

    await logout(app);
    await signIn(app, KIRILL);
    await asked(app);
    await press(app, 'allow');
    expect([entry(app), answers(app).length]).toEqual([false, 1]);
  });

  it('only the answer was lost: closed as answered', async () => {
    const app = await come('/student');
    await asked(app);
    const { consent } = app.runtime.api;
    const send = consent.setAiConsent;
    consent.setAiConsent = async (input) => {
      await send(input);
      throw new ApiError({ code: 'network', message: 'no answer', status: 0 });
    };
    await press(app, 'allow');
    await wait(app, 2_000, 'read');
    expect([entry(app), answers(app).length]).toEqual([false, 1]);
  });

  it('a parent has said «no» while it stood: refused, and then it goes by itself', async () => {
    const app = await come('/student');
    await asked(app);
    const { consent } = app.runtime.api;
    const send = consent.setAiConsent;
    // The word of the parent is there before the event of it is.
    consent.setAiConsent = async (input) => {
      app.mock.backend.consent.answerAsParent('usr_kirill', 'withoutAi');
      return send(input);
    };
    await press(app, 'allow');
    await wait(app, 2_000, 'read');
    expect(entry(app)).toBe(false);
    expect(answers(app).filter(([by]) => by === 'student')).toEqual([]);
  });
});

describe('where it does not stand', () => {
  it('nobody else is asked: one who has answered, one a parent has allowed it for, a teacher', async () => {
    for (const as of ['timur@example.com', POLINA, 'teacher@example.com'] as const) {
      const app = await visit({ as, url: as === 'teacher@example.com' ? '/teacher' : '/student', consents: 'fixtures' });
      await wait(app, COMES, as);
      expect([as, entry(app)]).toEqual([as, false]);
    }
  });

  it.each(['/board/les_live', '/call/les_live'])('not over %s; on the page he comes back to it does', async (url) => {
    const app = await come(url);
    app.mock.controls.set('boardScript', false);
    await wait(app, COMES, url);
    expect([app.path(), entry(app)]).toEqual([url, false]);
    await app.open('/student/lesson');
    await asked(app);
  });

  it('without a connection nobody knows whether he was asked: no window; it comes with the connection', async () => {
    const offline = () => (require('@/services/network') as typeof import('@/services/network')).setSimulatedOffline(true); // eslint-disable-line @typescript-eslint/no-require-imports
    const app = await come('/student', {
      // The session of his last visit is on the phone.
      arrange: async ({ mock, runtime }) => {
        const user = mock.backend.store.users.get('usr_kirill')!;
        await runtime.sessionCache.write({ id: user.id, name: user.name, login: user.email, role: 'STUDENT' } as never, { gate: 'ok', termsAcceptedAt: null });
        offline();
      },
    });
    await wait(app, COMES, 'offline');
    expect([app.path(), entry(app)]).toEqual(['/student', false]);
    await net(app, true);
    await asked(app);
  });

  it('a sheet that is open is let go first', async () => {
    const app = await come('/settings', { arrange: ({ mock }) => mock.controls.set('forceNextError', { method: 'consent.getAiConsent', error: 'serviceUnavailable', times: 2 }) });
    await wait(app, COMES, 'not read');
    expect(entry(app)).toBe(false);
    await tap(app, '#settings-account');
    await readAgain(app);
    await wait(app, COMES, 'the sheet is open');
    expect([hasTestId(app, 'settings-account-sheet'), entry(app)]).toEqual([true, false]);
    await tap(app, 'button:Закрыть');
    await asked(app);
  });

  it('the AI is off for everybody: nobody is asked; switched on, he is', async () => {
    const app = await come('/student', { arrange: ({ mock }) => void mock.backend.store.patchSettings({ aiEnabled: false }) });
    await wait(app, COMES, 'off');
    expect(entry(app)).toBe(false);
    settings(app, { aiEnabled: true });
    await readAgain(app);
    await asked(app);
    // … and off again while it stands: it goes.
    settings(app, { aiEnabled: false });
    await readAgain(app);
    expect(entry(app)).toBe(false);
  });

  it('`passEntry` of the other tests: as after a failure that was closed', async () => {
    const app = await come('/settings', { arrange: () => passEntry('usr_kirill') });
    await wait(app, COMES, 'nothing');
    expect(entry(app)).toBe(false);
    await tap(app, '#settings-ai-on');
    expect(pageAsks(app)).toBe(true);
  });
});

describe('what happens around it', () => {
  it('the parent answers while it stands: it goes by itself', async () => {
    const app = await come('/student');
    await asked(app);
    await app.rntl.act(async () => void app.mock.backend.consent.answerAsParent('usr_kirill', 'withAi'));
    await wait(app, 4_000, 'the event');
    expect(entry(app)).toBe(false);
  });

  it('a teacher cancels the only permission: it comes on the open page, and over an open sheet only when that is closed', async () => {
    const app = await visit({ as: POLINA, url: '/settings', consents: 'fixtures' });
    await wait(app, COMES, 'allowed');
    expect(entry(app)).toBe(false);
    await tap(app, '#settings-account');
    const [allowed] = app.mock.backend.store.consentAnswers.by('studentId', 'usr_polina').filter((row) => row.endedAt === null);
    await app.rntl.act(async () => void app.mock.backend.consent.cancel('usr_polina', allowed!.id, 'Анна Петрова'));
    await wait(app, 5_000, 'the event');
    expect(entry(app)).toBe(false);
    await tap(app, 'button:Закрыть');
    await asked(app);
  });

  it('with the lock of the app: the lock first, then the question; locked again over it, it is there afterwards', async () => {
    const app = await come('/student', {
      storage: { 'shbz-app-device': JSON.stringify({ biometricLock: true }) },
      device: (state) => {
        state.biometrics.nextResult = { success: false, error: 'user_cancel' };
      },
    });
    await wait(app, COMES, 'locked');
    expect([hasTestId(app, 'lock-screen'), entry(app)]).toEqual([true, false]);
    device().biometrics.nextResult = { success: true };
    await pressTestId(app, 'lock-unlock');
    await asked(app);

    device().biometrics.nextResult = { success: false, error: 'user_cancel' };
    await app.rntl.act(async () => {
      setAppState('inactive');
      setAppState('background');
    });
    await app.advance(120_000);
    await app.rntl.act(async () => setAppState('active'));
    await app.settle();
    // In the window of the question too: a modal lies over the root.
    const windowOf = all(root(app), (node) => typeof node.props.onRequestClose === 'function').at(-1)!;
    expect(all(windowOf, (node) => node.props.testID === 'lock-screen')).toHaveLength(1);
    device().biometrics.nextResult = { success: true };
    await pressTestId(app, 'lock-unlock');
    expect([hasTestId(app, 'lock-screen'), entry(app)]).toEqual([false, true]);
    await app.advance(PAST_DOUBLE_TAP);
    await press(app, 'allow');
    expect(entry(app)).toBe(false);
  });

  it('it goes with the session, and another pupil on this phone is not asked his question', async () => {
    const app = await come('/student');
    await asked(app);
    await app.rntl.act(async () => void app.runtime.api.shell.logout().catch(() => undefined));
    await readAgain(app);
    expect([app.path().startsWith('/login'), entry(app), answers(app)]).toEqual([true, false, []]);
    await signIn(app, POLINA);
    await wait(app, COMES, 'Полина');
    expect(entry(app)).toBe(false);
  });
});

async function signIn(app: AppHandle, login: PersonaLogin): Promise<void> {
  await typeTestId(app, 'login-input', login);
  await typeTestId(app, 'password-input', passwordFor(login));
  await pressTestId(app, 'login-submit');
  await wait(app, 1_000, 'signed in');
}

async function logout(app: AppHandle): Promise<void> {
  await pressTestId(app, 'settings-logout');
  const buttons = app.screen.getAllByRole('button', { name: 'Выйти' });
  await app.rntl.fireEvent.press(buttons.at(-1)!);
  await app.settle();
  expect(app.path()).toMatch(/^\/login/);
}
