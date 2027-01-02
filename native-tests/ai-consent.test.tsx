// The one question about the AI (docs/spec/100-sync-contract.md §5.1, §5.2): the words of the window as they are, two equal buttons, nothing that
// answers by itself, and what a page gets back from `useAiConsent` — allowed, without it, closed. The pages that ask are the student's work and the
// whiteboard (their own tests).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render } from '@testing-library/react-native';
import { useState } from 'react';
import { Dimensions, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError, ApiProvider } from '@/api';
import type { AiMode } from '@/api/types';
import { useAiConsent } from '@/components/ai-consent';
import { I18nProvider } from '@/i18n';
import { ru } from '@/lib/i18n/dictionaries/ru';
import { CONSENT_VERSION } from '@/lib/legal/documents/consent';
import { ThemeProvider } from '@/theme';

import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const t = ru.consent.student;
const node = (value: unknown) => value as HostNode;
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

type Answer = { allow: boolean; version: string };
type Server = { setAiConsent: (input: Answer) => Promise<{ mode: AiMode }>; getAiConsent: () => Promise<{ mode: AiMode }> };

/** A page with one button that gives his work to the AI, and what has come of every press. */
function Page({ server, came }: { server: AiMode | null; came: string[] }) {
  const consent = useAiConsent(server);
  const [sent, setSent] = useState(0);
  const press = async () => {
    const answer = consent.mode === 'ask' ? await consent.ask() : consent.mode;
    came.push(answer);
    if (answer !== 'dismissed') setSent((n) => n + 1);
  };
  return (
    <>
      <Text testID="page">{`${consent.mode} · ${sent}`}</Text>
      {/* The handler returns nothing: `act` would wait for the answer. */}
      <Text testID="send" onPress={() => void press()}>
        send
      </Text>
      {consent.sheet}
    </>
  );
}

async function open(over: Partial<Server> = {}, server: AiMode | null = 'ask') {
  const came: string[] = [];
  const asked: Answer[] = [];
  const member: Server = {
    setAiConsent: (input) => {
      asked.push(input);
      return over.setAiConsent?.(input) ?? Promise.resolve({ mode: input.allow ? 'on' : 'off' });
    },
    getAiConsent: over.getAiConsent ?? (() => Promise.resolve({ mode: 'ask' })),
  };
  const client = new QueryClient();
  const tree = (mode: AiMode | null) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, ...Dimensions.get('window') }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
      <ThemeProvider mode="light">
        <QueryClientProvider client={client}>
          <ApiProvider client={{ consent: member, shell: { getLegalDocuments: () => new Promise(() => undefined) } } as never}>
            <I18nProvider locale="ru" onChangeLocale={() => undefined}>
              <Page server={mode} came={came} />
            </I18nProvider>
          </ApiProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  const view = await render(tree(server));
  const press = (testID: string) => fireEvent.press(view.getByTestId(testID));
  const send = async () => {
    await press('send');
    await wait(50);
  };
  return {
    view, client, came, asked, press, send,
    page: () => textOf(node(view.getByTestId('page'))),
    shown: () => view.queryByTestId('ai-consent-allow') !== null,
    server: (mode: AiMode) => view.rerender(tree(mode)),
  };
}

const PAST_DOUBLE_TAP = 500;
const GONE = 1_000;

describe('the window about the AI', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  it('says the words of the law as they are and gives two buttons that differ in nothing', async () => {
    const { view, send, shown } = await open();
    expect(shown()).toBe(false);
    await send();
    const said = plain(textOf(node(view.container)));
    for (const words of [t.title, t.what, t.data, t.allow, t.decline, ru.consent.form.fullText]) expect(said).toContain(plain(words));
    expect(said).not.toContain('{');

    const buttons = ['ai-consent-allow', 'ai-consent-decline'].map((id) => node(view.getByTestId(id)));
    const [allow, decline] = buttons.map((button) => {
      const style = flattenStyle(button.props.style) as Record<string, unknown>;
      return { background: style.backgroundColor, border: style.borderColor, width: style.borderWidth, height: style.minHeight ?? style.height, label: all(button, (part) => part.type === 'Text').map((part) => [flattenStyle(part.props.style), part.props.numberOfLines]) };
    });
    expect(allow).toEqual(decline);
    // A label is never cut: a second line, not «Продолжить с нейрос…».
    expect(allow!.label.every(([, lines]) => lines === undefined || lines === null || lines === 0)).toBe(true);
  });

  it('is as high at both when one label takes two lines', async () => {
    const { view, send } = await open();
    await send();
    const buttons = () => ['ai-consent-allow', 'ai-consent-decline'].map((id) => node(view.getByTestId(id)));
    const boxOf = (button: HostNode) => {
      for (let box = button.parent as HostNode | null; box; box = box.parent as HostNode | null) if (typeof box.props.onLayout === 'function') return box;
      throw new Error('no box');
    };
    await act(async () => {
      for (const [index, height] of [52, 76].entries()) (boxOf(buttons()[index]!).props.onLayout as (event: unknown) => void)({ nativeEvent: { layout: { x: 0, y: 0, width: 300, height } } });
    });
    expect(buttons().map((button) => (flattenStyle(button.props.style) as Record<string, unknown>).minHeight)).toEqual([76, 76]);
  });

  it('the second tap of a double tap answers nothing; the answer goes with the version he was shown, and what he began goes on', async () => {
    const { came, asked, press, send, page, shown } = await open();
    await send();
    await press('ai-consent-allow');
    await wait(50);
    expect([asked.length, shown()]).toEqual([0, true]);
    await wait(PAST_DOUBLE_TAP);
    await press('ai-consent-allow');
    await wait(GONE);
    expect(asked).toEqual([{ allow: true, version: CONSENT_VERSION }]);
    expect([came, page()]).toEqual([['on'], 'on · 1']);
    // Asked once: the next press goes straight on.
    await send();
    expect([came, asked.length]).toEqual([['on', 'on'], 1]);
  });

  it('«Без нейросети»: the work goes on to the teacher; the server’s later word is above what was answered here', async () => {
    const { came, press, send, page, server } = await open();
    await send();
    await wait(PAST_DOUBLE_TAP);
    await press('ai-consent-decline');
    await wait(GONE);
    expect([came, page()]).toEqual([['off'], 'off · 1']);
    await server('off');
    expect(page()).toBe('off · 1');
    await server('on');
    expect(page()).toBe('on · 1');
  });

  // 101 §7.1: answered as he came in, and the page has not been read again yet.
  it.each(['on', 'off'] as const)('an answer that is known already («%s») is given without the window, once and at the next press', async (mode) => {
    const { client, came, asked, send, page, shown } = await open();
    client.setQueryData(['consent', 'getAiConsent'], { mode });
    await send();
    expect([came, asked, shown(), page()]).toEqual([[mode], [], false, `${mode} · 1`]);
    await send();
    expect([came, page()]).toEqual([[mode, mode], `${mode} · 2`]);
  });

  it('closed without an answer sends nothing, and he is asked at the next press', async () => {
    const { view, came, asked, send, page, shown } = await open();
    await send();
    await wait(PAST_DOUBLE_TAP);
    await fireEvent.press(view.getAllByLabelText(t.close)[0]!);
    await wait(GONE);
    expect([came, asked, shown(), page()]).toEqual([['dismissed'], [], false, 'ask · 0']);
    await send();
    expect(shown()).toBe(true);
  });

  it('without a connection says what was not done and stays; an answer that was lost on the way but saved is found', async () => {
    const lost = () => Promise.reject(ApiError.network('Нет связи с сервером.'));
    const offline = await open({ setAiConsent: lost, getAiConsent: lost });
    await offline.send();
    await wait(PAST_DOUBLE_TAP);
    await offline.press('ai-consent-allow');
    await wait(GONE);
    expect(plain(textOf(node(offline.view.getByTestId('ai-consent-error'))))).toContain(plain(t.failed));
    expect([offline.came, offline.shown(), offline.page()]).toEqual([[], true, 'ask · 0']);
    await offline.view.unmount();

    const saved = await open({ setAiConsent: lost, getAiConsent: () => Promise.resolve({ mode: 'on' }) });
    await saved.send();
    await wait(PAST_DOUBLE_TAP);
    await saved.press('ai-consent-allow');
    await wait(GONE);
    expect([saved.came, saved.page()]).toEqual([['on'], 'on · 1']);
  });

  // 100 R7: an app whose words are older than the oldest ones that count.
  it('an answer that did not turn the AI on is not taken for a «yes»: the window says so and stays', async () => {
    const old = await open({ setAiConsent: () => Promise.resolve({ mode: 'ask' }) });
    await old.send();
    await wait(PAST_DOUBLE_TAP);
    await old.press('ai-consent-allow');
    await wait(GONE);
    expect(plain(textOf(node(old.view.getByTestId('ai-consent-error'))))).toContain(plain(t.failed));
    expect([old.came, old.shown(), old.page()]).toEqual([[], true, 'ask · 0']);
  });

  it('opens the whole text over itself and comes back to the question', async () => {
    const { view, came, press, send, shown } = await open();
    await send();
    await wait(PAST_DOUBLE_TAP);
    await press('ai-consent-full-text');
    await wait(GONE);
    expect(view.queryAllByText(ru.legal.documents.consent).length).toBeGreaterThan(0);
    expect(shown()).toBe(true);
    // The last of the crosses is of the window on top.
    await fireEvent.press(view.getAllByLabelText(t.close).at(-1)!);
    await wait(GONE);
    expect([shown(), came]).toEqual([true, []]);
  });

  it('is not shown where the AI is on, off or not known yet', async () => {
    for (const mode of ['on', 'off', null] as const) {
      const { came, send, shown, view } = await open({}, mode);
      await send();
      expect([shown(), came]).toEqual([false, [mode ?? 'on']]);
      await view.unmount();
    }
  });
});
