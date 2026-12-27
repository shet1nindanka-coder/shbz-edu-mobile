// A legal document in a window over another window (docs/spec/100-sync-contract.md R8, §8.2): the consent is the app's own and opens without a connection,
// every other document is the server's alone — the policy names the settings of the panel, and the copy in the app has the same date with other terms.
import { describe, expect, it } from '@jest/globals';

import { byTestId, hasTestId, tap, visit } from './support/drive';
import type { AppHandle } from './support/launch';
import { textOf } from './support/tree';

const POLICY = 'Политике обработки персональных данных';
const textAt = (app: AppHandle, id: string): string => textOf(byTestId(app, id)!).replaceAll('\u00a0', ' ');
const net = async (app: AppHandle, on: boolean) => {
  const { setSimulatedOffline } = require('@/services/network') as typeof import('@/services/network'); // eslint-disable-line @typescript-eslint/no-require-imports
  await app.rntl.act(async () => setSimulatedOffline(!on));
  await app.settle();
};
const openPolicy = async (app: AppHandle) => {
  await app.rntl.fireEvent.press(app.screen.getAllByText(POLICY)[0]!);
  // The first read and its one retry.
  await app.advance(5_000);
  await app.settle();
};

describe('the full text over the window of the consent', () => {
  it('opens the consent without the server, and the policy only as the server has it', async () => {
    const app = await visit({
      as: 'kirill@example.com',
      url: '/settings',
      consents: 'fixtures',
      arrange: ({ mock }) => void mock.backend.store.patchSettings({ photoRetentionDays: 90 }),
    });
    await tap(app, '#settings-ai-on');
    await app.advance(600);
    await net(app, false);
    await tap(app, '#ai-consent-full-text');
    await app.advance(600);
    expect(hasTestId(app, 'legal-document-consent')).toBe(true);

    await openPolicy(app);
    // It says that it could not be read: the app's own copy would pass for the one in force.
    expect([hasTestId(app, 'legal-document-error'), hasTestId(app, 'legal-document-privacy')]).toEqual([true, false]);
    await tap(app, '#legal-document-back');
    expect(hasTestId(app, 'legal-document-consent')).toBe(true);

    await net(app, true);
    await openPolicy(app);
    expect(hasTestId(app, 'legal-document-error')).toBe(false);
    expect(textAt(app, 'legal-document-privacy')).toContain('Фото и снимки решений — 90 дней после сдачи');
  });
});
