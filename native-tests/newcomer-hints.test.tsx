// The hints of a new pupil (102 · 1.4): who has done nothing yet has them on, once, until he puts them away. The rules of the storage —
// tests/hints-offer.test.ts. What is stored is read, and the one line of the settings that is a hint («Часовой пояс») is looked for.
import { describe, expect, it } from '@jest/globals';

import { hasTestId, pressTestId, tap, typeTestId, visit } from './support/drive';
import { passwordFor, type AppHandle, type LaunchOptions, type PersonaLogin } from './support/launch';

const TIMUR = 'timur@example.com';
const VERA = 'vera.g@example.com';

const stored = (app: AppHandle) => app.runtime.storage.getItem('shbz-hints');
const refused = async (app: AppHandle) => JSON.parse((await app.runtime.storage.getItem('shbz-hints-refused')) ?? '[]') as string[];
const hintShown = (app: AppHandle) => hasTestId(app, 'settings-time-zone');

const settingsOf = (as: PersonaLogin, options: LaunchOptions = {}) => visit({ as, url: '/settings', hints: 'unset', ...options });

async function signOut(app: AppHandle): Promise<void> {
  await tap(app, '#settings-logout');
  if (app.path() !== '/login') await tap(app, 'button:Выйти');
  await app.settle();
  expect(app.path()).toBe('/login');
}

/** Signs in and opens the settings. */
async function signIn(app: AppHandle, login: PersonaLogin): Promise<void> {
  await typeTestId(app, 'login-input', login);
  await typeTestId(app, 'password-input', passwordFor(login));
  await pressTestId(app, 'login-submit');
  await app.settle();
  if (app.path() !== '/settings') await app.open('/settings');
}

describe('a pupil who has done nothing yet', () => {
  it('has the hints on, and the switch of the settings stands at «on»', async () => {
    const app = await settingsOf(TIMUR);
    expect([await stored(app), hintShown(app)]).toEqual(['on', true]);
    await pressTestId(app, 'settings-hints');
    await app.settle();
    expect([await stored(app), hintShown(app)]).toEqual(['off', false]);
  });

  it('keeps what was chosen on this phone: nobody changes it behind his back', async () => {
    const app = await settingsOf(TIMUR, { hints: false });
    expect([await stored(app), hintShown(app)]).toEqual(['off', false]);
  });

  it('is not decided about while the server has not answered', async () => {
    const app = await settingsOf(TIMUR, {
      arrange: ({ mock }) => mock.controls.set('forceNextError', { method: 'studentStudy.getProgressTopics', error: 'network', times: 100 }),
    });
    expect([await stored(app), hintShown(app)]).toEqual([null, false]);
  });
});

describe('everybody else', () => {
  it.each(['ilya@example.com', 'polina@example.com', 'teacher@example.com', 'dev@example.com'] as const)('%s has them off, and nothing is written', async (login) => {
    const app = await settingsOf(login);
    expect([await stored(app), hintShown(app)]).toEqual([null, false]);
  });
});

describe('one phone for a brother and a sister', () => {
  it('each new one gets them; the one who has put them away is not offered them again', async () => {
    const app = await settingsOf(TIMUR);
    await pressTestId(app, 'settings-hints');
    await app.settle();
    expect(await refused(app)).toHaveLength(1);

    await signOut(app);
    await signIn(app, VERA);
    expect([await stored(app), hintShown(app)]).toEqual(['on', true]);

    await signOut(app);
    await signIn(app, TIMUR);
    expect([await stored(app), hintShown(app)]).toEqual([null, false]);
    // By hand they come back, and he is like anybody again.
    await pressTestId(app, 'settings-hints');
    await app.settle();
    expect([await stored(app), hintShown(app), await refused(app)]).toEqual(['on', true, []]);
  });
});
