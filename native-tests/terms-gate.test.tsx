// The rules of the platform a teacher and the developer accept once (docs/spec/100-sync-contract.md §8.1): the page itself — its words, its tick, what a
// lost answer and a refusal do. The guards around it: `session-gate.test.tsx`. The documents are read from the sign-in and the profile too (§8.2).
import { describe, expect, it, jest } from '@jest/globals';

import { ru } from '@/lib/i18n/dictionaries/ru';
import { RECOMMENDATION_NOTICE } from '@/lib/legal/documents/recommendations';
import { TERMS_VERSION } from '@/lib/legal/documents/terms';

import { byTestId, fill, hasTestId, root, tap, visibleText, visit } from './support/drive';
import { secureStoreFake } from './support/fakes';
import type { AppHandle, LaunchOptions } from './support/launch';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const SVETLANA = 'teacher4@example.com';
const t = ru.legal.gate;

const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
const textAt = (app: AppHandle, id: string): string => plain(textOf(byTestId(app, id)!));
const stateOf = (node: HostNode | null) => (node?.props.accessibilityState ?? {}) as { disabled?: boolean; checked?: boolean };
const ticked = (app: AppHandle) => stateOf(byTestId(app, 'terms-tick')).checked;
const locked = (app: AppHandle) => stateOf(byTestId(app, 'terms-submit')).disabled;
const back = async (app: AppHandle) => {
  await app.rntl.act(async () => app.router.back());
  await app.settle();
};
const fail = (app: AppHandle, error: 'network' | 'serviceUnavailable') =>
  app.mock.controls.set('forceNextError', { method: 'shell.acceptTerms', error, times: 1 });
const upright = () => {
  const { Dimensions } = require('react-native') as typeof import('react-native');
  const window = { width: 820, height: 1180, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};

describe('the rules of the platform', () => {
  it('are whole; the tick is off at the start, and only he sets it — not the link to the document', async () => {
    const app = await visit({ as: SVETLANA, expectPath: '/consent' });
    const said = plain(visibleText(app));
    for (const text of [t.title, t.lead, ...t.points, t.policyNote, t.acceptTerms, t.termsLink, t.pledge, RECOMMENDATION_NOTICE]) expect(said).toContain(text);
    expect(byTestId(app, 'terms-tick')?.props.accessibilityLabel).toBe(`${t.acceptTerms} ${t.termsLink} ${t.pledge}`);
    // Never grey for want of the tick: a press says what is missing (round 9 of the test people).
    expect([ticked(app), locked(app)]).toEqual([false, false]);
    // There is nothing of the role to press.
    for (const id of ['dock', 'app-bar-bell', 'app-bar-search', 'app-bar-settings']) expect(hasTestId(app, id)).toBe(false);

    await tap(app, '#terms-link');
    expect(app.path()).toBe('/legal/terms');
    await back(app);
    expect([app.path(), ticked(app)]).toEqual(['/consent', false]);
    await tap(app, '#terms-tick-text');
    expect([ticked(app), locked(app)]).toEqual([true, false]);
    await tap(app, '#terms-privacy-link');
    expect(app.path()).toBe('/legal/privacy');
    await back(app);
    // The tick is where he left it.
    expect([ticked(app), locked(app)]).toEqual([true, false]);
    await tap(app, '#terms-tick');
    expect([ticked(app), locked(app)]).toEqual([false, false]);
  });

  // Светлана, round 9: a grey «Продолжить», and nothing anywhere that says why.
  it('«Продолжить» without the tick sends nothing and says what is missing, seen, heard and with the focus on the box', async () => {
    const app = await visit({ as: SVETLANA, expectPath: '/consent' });
    const { AccessibilityInfo } = require('react-native') as typeof import('react-native');
    const told: string[] = [];
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation((text) => void told.push(text));
    jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation((text) => void told.push(text));
    const focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => undefined);
    const sent = jest.spyOn(app.runtime.api.shell, 'acceptTerms');
    // No place is kept for it: that was an empty strip between the tick and the button (round 10). On a phone it stands over the button, whose foot
    // grows upwards.
    const order = (handle: AppHandle) => all(root(handle), (node) => /^terms-(tick|missing|submit)$/.test(String(node.props.testID))).map((node) => node.props.testID);
    const ring = () => flattenStyle(byTestId(app, 'terms-tick')?.props.style as never).outlineWidth;
    expect([order(app), ring()]).toEqual([['terms-tick', 'terms-submit'], undefined]);
    await tap(app, '#terms-submit');
    expect(textAt(app, 'terms-missing')).toBe(t.missing);
    expect([order(app), ring(), told, focused.mock.calls.map(([, event]) => event)]).toEqual([['terms-tick', 'terms-missing', 'terms-submit'], 2, [t.missing], ['focus']]);
    expect(app.path()).toBe('/consent');
    await tap(app, '#terms-tick');
    expect([order(app), ring()]).toEqual([['terms-tick', 'terms-submit'], undefined]);
    expect(sent).not.toHaveBeenCalled();
    await tap(app, '#terms-submit');
    expect([sent.mock.calls.length, app.path()]).toEqual([1, '/teacher']);

    // On a tablet the answer stands in the flow of the page: over the button the line would push it down.
    const tablet = await visit({ as: SVETLANA, expectPath: '/consent', device: upright });
    await tap(tablet, '#terms-submit');
    expect(order(tablet)).toEqual(['terms-tick', 'terms-submit', 'terms-missing']);
  });

  it('accepted — his overview, and never again', async () => {
    const app = await visit({ as: SVETLANA, expectPath: '/consent' });
    await tap(app, '#terms-tick');
    await tap(app, '#terms-submit');
    expect([app.path(), hasTestId(app, 'dock')]).toEqual(['/teacher', true]);
    expect(app.mock.backend.store.legalAcceptances.filter((row) => row.userLogin === SVETLANA).map((row) => row.version)).toEqual([TERMS_VERSION]);
    await app.open('/legal');
    // Short for the eye, the site's sentence for the ear. The editions are of two days since 1 January 2027: each row says its own.
    const spoken = (id: string) => String(byTestId(app, id)?.props.accessibilityLabel).replaceAll('\u00a0', ' ');
    expect(textAt(app, 'legal-row-terms')).toMatch(/платформойРедакция от 1 января 2027 г\.приняты \d+ \S+$/);
    expect(spoken('legal-row-terms')).toMatch(/Редакция от \d+ \S+ \d{4} г\. Правила приняты \d+ \S+\.$/);
    expect(textAt(app, 'legal-row-privacy')).toBe('Политика обработки персональных данныхРедакция от 1 января 2027 г.');
    expect(textAt(app, 'legal-row-recommendations')).toBe('Правила применения рекомендательных технологийРедакция от 27 декабря 2026 г.');
    expect(hasTestId(app, 'legal-version')).toBe(false);
  });

  it('one date of all four documents stands once, under the list (round 9)', async () => {
    const app = await visit({
      as: 'ilya@example.com',
      url: '/legal',
      arrange: ({ runtime }) => {
        const { shell } = runtime.api;
        const read = shell.getLegalDocuments;
        shell.getLegalDocuments = async () => {
          const answer = await read();
          return { ...answer, documents: answer.documents.map((document) => ({ ...document, version: TERMS_VERSION })) };
        };
      },
    });
    expect(textAt(app, 'legal-row-terms')).toBe('Правила пользования платформой');
    expect(textAt(app, 'legal-row-recommendations')).toBe('Правила применения рекомендательных технологий');
    expect(textAt(app, 'legal-version')).toBe('Редакция от 1 января 2027 г.');
  });

  it('a refusal says that nothing was saved and keeps the tick; a lost answer that was saved lets him in by itself', async () => {
    const app = await visit({ as: SVETLANA, expectPath: '/consent' });
    await tap(app, '#terms-tick');
    fail(app, 'network');
    await tap(app, '#terms-submit');
    expect([app.path(), ticked(app), locked(app)]).toEqual(['/consent', true, false]);
    expect(textAt(app, 'terms-error')).toBe(t.failed);

    // The server has it; only the answer does not come.
    const saved = app.mock.shell.acceptTerms();
    await app.advance(1500);
    await saved;
    fail(app, 'network');
    await tap(app, '#terms-submit');
    expect(app.path()).toBe('/teacher');
  });

  it('asked in the middle of work he signs nobody out, and what was typed is there after them', async () => {
    const app = await visit({ as: 'dev@example.com', url: '/developer/panel?tab=broadcast' });
    await fill(app, '#broadcast-title', 'Каникулы');
    app.mock.controls.set('forceNextError', { method: '*', error: 'legalRequired', times: 1 });
    await app.open('/developer/schedule');
    expect([app.path(), hasTestId(app, 'dock')]).toEqual(['/consent', false]);
    await tap(app, '#terms-tick');
    await tap(app, '#terms-submit');
    expect(app.path()).toBe('/developer/topics');
    await app.open('/developer/panel?tab=broadcast');
    expect(byTestId(app, 'broadcast-title')?.props.value).toBe('Каникулы');
  });

  it('«Выйти» leads to the sign-in at once', async () => {
    const app = await visit({ as: SVETLANA, expectPath: '/consent' });
    await tap(app, '#terms-logout');
    expect(app.path()).toBe('/login');
    expect(secureStoreFake.get('shbz.session.token')).toBeNull();
  });

  it('on a tablet a document opened from them has no bell and no search over it', async () => {
    const app = await visit({ as: SVETLANA, expectPath: '/consent', arrange: upright });
    await tap(app, '#legal-link-documents');
    expect(app.path()).toBe('/legal');
    for (const id of ['app-bar-bell', 'app-bar-search', 'app-bar-settings']) expect(hasTestId(app, id)).toBe(false);
    // The list with the text of the first document beside it; a row changes the text, not the page.
    expect(hasTestId(app, 'legal-document-privacy')).toBe(true);
    await tap(app, '#legal-row-consent');
    expect([app.path(), hasTestId(app, 'legal-document-consent'), hasTestId(app, 'legal-document-privacy')]).toEqual(['/legal', true, false]);
  });
});

describe('the documents', () => {
  it('open over the form of the sign-in, which keeps what was typed', async () => {
    const app = await visit({ url: '/login' });
    expect(plain(visibleText(app))).toContain(RECOMMENDATION_NOTICE);
    await fill(app, '#login-input', 'anna');
    await tap(app, '#legal-link-privacy');
    expect([app.path(), hasTestId(app, 'legal-document-privacy')]).toEqual(['/legal/privacy', true]);
    await back(app);
    expect([app.path(), byTestId(app, 'login-input')?.props.value]).toEqual(['/login', 'anna']);
  });

  it('lie in the profile of everybody; a pupil accepts nothing', async () => {
    const app = await visit({ as: 'ilya@example.com', url: '/settings' });
    await tap(app, '#settings-documents');
    expect(app.path()).toBe('/legal');
    expect(textAt(app, 'legal-row-terms')).toBe('Правила пользования платформойРедакция от 1 января 2027 г.');
    await tap(app, '#legal-row-consent');
    expect(app.path()).toBe('/legal/consent');
  });

  it('an old address of the site leads to its new document, an unknown one to «not found»', async () => {
    const app = await visit({ url: '/legal/parent-terms' });
    expect(hasTestId(app, 'legal-document-terms')).toBe(true);
    await visit({ url: '/legal/cookies', expectNotFound: true });
  });

  it('without a connection the consent alone is there: it is in the app', async () => {
    const offline: LaunchOptions['device'] = (state) => {
      state.network = { type: 'NONE', isConnected: false, isInternetReachable: false };
    };
    const consent = await visit({ url: '/legal/consent', device: offline });
    expect(hasTestId(consent, 'legal-document-consent')).toBe(true);
    const privacy = await visit({ url: '/legal/privacy', device: offline });
    expect([hasTestId(privacy, 'legal-document-privacy'), hasTestId(privacy, 'legal-document-error')]).toEqual([false, true]);
  });
});
