// The student's own word about the AI in his profile (docs/spec/100-sync-contract.md §5.7, the table of §4.1): one sentence, one button while nobody but
// himself is against it, the window before it is turned on and the question before it is turned off.
import { describe, expect, it } from '@jest/globals';

import { ApiError } from '@/api/errors';
import { ru } from '@/lib/i18n/dictionaries/ru';
import { CONSENT_VERSION } from '@/lib/legal/documents/consent';

import { byTestId, hasTestId, tap, visibleText, visit } from './support/drive';
import type { AppHandle, PersonaLogin } from './support/launch';
import { textOf } from './support/tree';

const t = ru.consent.student;
const set = ru.consent.settings;

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const slide = async (app: AppHandle) => {
  await app.advance(600);
  await app.settle();
};
const profile = (as: PersonaLogin) => visit({ as, url: '/settings', consents: 'fixtures' });
/** The sentence with any day in the place of `{date}`. */
const sentence = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{date\\}', '\\d+ \\S+')}$`);
const button = (app: AppHandle) => (hasTestId(app, 'settings-ai-on') ? 'on' : hasTestId(app, 'settings-ai-off') ? 'off' : null);
const own = (app: AppHandle, login: string) => {
  const { store } = app.mock.backend;
  const user = store.users.filter((entry) => entry.email === login)[0]!;
  return store.consentAnswers.by('studentId', user.id).filter((row) => row.givenBy === 'student' && row.endedAt === null);
};

describe('the sentence and its button', () => {
  it.each([
    ['kirill@example.com', set.ask, 'on'],
    ['maria@example.com', set.ownYes, 'off'],
    ['ilya@example.com', set.parentYes, 'off'],
    ['sasha@example.com', set.ownNo, 'on'],
    ['nikita@example.com', set.ownNo, 'on'],
    // Of the parent and of the school he reads the decision alone, and there is nothing to press.
    ['sofia@example.com', set.parentNo, null],
    ['egor@example.com', set.parentNo, null],
    ['lev@example.com', set.underAge, null],
  ] as const)('%s', async (as, text, press) => {
    const app = await profile(as);
    expect(textAt(app, 'settings-ai-state')).toMatch(sentence(text));
    expect(button(app)).toBe(press);
    for (const name of ['Орлова Анна', 'Анна Орлова', 'Ирина Лебедева', 'Игорь']) expect(textAt(app, 'settings-ai')).not.toContain(name);
  });

  it('is not there for the staff, nor when it could not be read', async () => {
    for (const as of ['teacher@example.com', 'dev@example.com'] as const) expect(hasTestId(await profile(as), 'settings-ai')).toBe(false);
    const app = await visit({
      as: 'maria@example.com',
      url: '/settings',
      arrange: ({ mock }) => mock.controls.set('forceNextError', { method: 'consent.getAiConsent', error: 'notFound', times: 5 }),
    });
    expect([hasTestId(app, 'settings-screen'), hasTestId(app, 'settings-ai'), hasTestId(app, 'settings-ai-loading')]).toEqual([true, false, false]);
  });
});

describe('he changes his mind', () => {
  it('allows it in the window, turns it off after a question, and the button is right each time', async () => {
    const app = await profile('kirill@example.com');
    await tap(app, '#settings-ai-on');
    await slide(app);
    expect(plain(visibleText(app))).toContain(t.what);
    await tap(app, '#ai-consent-allow');
    await slide(app);
    expect([hasTestId(app, 'ai-consent'), button(app)]).toEqual([false, 'off']);
    expect(textAt(app, 'settings-ai-state')).toMatch(sentence(set.ownYes));
    expect(own(app, 'kirill@example.com')).toMatchObject([{ aiAllowed: true, version: CONSENT_VERSION }]);

    await tap(app, '#settings-ai-off');
    await slide(app);
    const asked = plain(textOf(byTestId(app, 'settings-ai-off-confirm')!));
    for (const text of [t.turnOffTitle, t.turnOffEffect, t.turnOffErased, t.turnOffSent, t.turnOff, t.turnOffKeep]) expect(asked).toContain(text);
    await tap(app, '#settings-ai-keep');
    await slide(app);
    expect(own(app, 'kirill@example.com')).toMatchObject([{ aiAllowed: true }]);
    await tap(app, '#settings-ai-off');
    await slide(app);
    await tap(app, '#settings-ai-off-confirmed');
    await slide(app);
    expect(textAt(app, 'settings-ai-state')).toMatch(sentence(set.ownNo));
    expect(button(app)).toBe('on');
    expect(own(app, 'kirill@example.com')).toMatchObject([{ aiAllowed: false }]);
  });

  it('closed without an answer nothing has changed', async () => {
    const app = await profile('kirill@example.com');
    await tap(app, '#settings-ai-on');
    await slide(app);
    await tap(app, `button:${t.close}`);
    await slide(app);
    expect(hasTestId(app, 'ai-consent')).toBe(false);
    expect([textAt(app, 'settings-ai-state'), own(app, 'kirill@example.com')]).toEqual([set.ask, []]);
  });

  it('a «no» that was not taken is said; one whose answer alone was lost is found on the server', async () => {
    const app = await profile('maria@example.com');
    const turnOff = async () => {
      await tap(app, '#settings-ai-off');
      await slide(app);
      await tap(app, '#settings-ai-off-confirmed');
      await slide(app);
    };
    app.mock.controls.set('forceNextError', { method: 'consent.setAiConsent', error: 'network', times: 1 });
    await turnOff();
    expect([textAt(app, 'settings-ai-error'), button(app)]).toEqual([t.failed, 'off']);

    const { consent } = app.runtime.api;
    const send = consent.setAiConsent;
    consent.setAiConsent = async (input) => {
      await send(input);
      throw new ApiError({ code: 'network', message: 'no answer', status: 0 });
    };
    await turnOff();
    expect([hasTestId(app, 'settings-ai-error'), button(app)]).toEqual([false, 'on']);
    expect(own(app, 'maria@example.com')).toMatchObject([{ aiAllowed: false }]);
  });
});
