// A legal document in a window over another window (docs/spec/100-sync-contract.md R8, §8.2): the consent is the app's own and opens without a connection,
// every other document is the server's alone — the policy names the settings of the panel, and the copy in the app has the same date with other terms.
import { describe, expect, it, type jest } from '@jest/globals';

import { byTestId, hasTestId, tap, visit } from './support/drive';
import { passEntry } from './support/entry';
import type { AppHandle } from './support/launch';
import { all, textOf, type HostNode } from './support/tree';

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
      arrange: ({ mock }) => {
        passEntry('usr_kirill');
        mock.backend.store.patchSettings({ photoRetentionDays: 90 });
      },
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

  // Мария, round 9: «Назад» was grey text at the top of nine screens, and the consent she had half read began anew.
  it('«‹ Назад» is in the head of the window and returns to the place the link was pressed at; so does the back button of Android; ✕ closes all', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/settings', consents: 'fixtures', arrange: () => passEntry('usr_kirill') });
    const { Platform, ScrollView } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
    const { scrollTo } = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype;
    const { fireEvent, act } = app.rntl;
    await tap(app, '#settings-ai-on');
    await app.advance(600);
    await tap(app, '#ai-consent-full-text');
    await app.advance(600);

    const scroller = () => all(byTestId(app, 'legal-document-sheet') as unknown as HostNode, (child) => child.props.onContentSizeChange !== undefined)[0] as never;
    const laidOut = async () => {
      scrollTo.mockClear();
      await fireEvent(scroller(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } } });
      await fireEvent(scroller(), 'contentSizeChange', 390, 5_000);
      return scrollTo.mock.calls.map(([to]) => (to as { y: number }).y);
    };
    const scrollDown = (y: number) =>
      fireEvent.scroll(scroller(), { nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 390, height: 5_000 }, layoutMeasurement: { width: 390, height: 600 } } });
    expect(await laidOut()).toEqual([]);
    await scrollDown(1_200);
    await openPolicy(app);
    // Another document begins at its top.
    expect([hasTestId(app, 'legal-document-privacy'), await laidOut()]).toEqual([true, []]);
    await scrollDown(3_000);
    await tap(app, '#legal-document-back');
    expect([hasTestId(app, 'legal-document-consent'), await laidOut()]).toEqual([true, [1_200]]);
    expect(hasTestId(app, 'legal-document-back')).toBe(false);

    await openPolicy(app);
    // The system's own way back of the window on top: Android alone has it.
    const windows = all(app.screen.container as unknown as HostNode, (child) => typeof child.props.onRequestClose === 'function');
    if (Platform.OS === 'android') {
      await act(async () => (windows.at(-1)!.props.onRequestClose as () => void)());
      await app.settle();
      expect([hasTestId(app, 'legal-document-consent'), hasTestId(app, 'ai-consent')]).toEqual([true, true]);
      await openPolicy(app);
    }
    const close = all(byTestId(app, 'legal-document-sheet') as unknown as HostNode, (child) => child.props.accessibilityLabel === 'Закрыть' && child.props.onClick !== undefined).at(-1);
    await fireEvent.press(close as never);
    await app.advance(600);
    await app.settle();
    expect([hasTestId(app, 'legal-document-sheet'), hasTestId(app, 'ai-consent')]).toEqual([false, true]);
  });

  it('every line of a document can be selected, and its signs are those of the site', async () => {
    const app = await visit({ as: 'kirill@example.com', url: '/legal/privacy' });
    await app.advance(1_000);
    await app.settle();
    const page = byTestId(app, 'legal-document-privacy') as unknown as HostNode;
    const lines = all(page, (child) => child.type === 'Text' && typeof child.props.accessibilityLanguage === 'string' && child.props.onPress === undefined);
    expect(lines.length).toBeGreaterThan(60);
    expect(lines.filter((line) => line.props.selectable !== true).map((line) => textOf(line)).filter((text) => text !== '•')).toEqual([]);
    expect(textOf(page).replace(/[\u00a0\u2060]/g, (sign) => (sign === '\u00a0' ? ' ' : ''))).toContain('№ 152-ФЗ');
  });
});
