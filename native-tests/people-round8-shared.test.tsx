// Shared pieces after the eighth walk of the test people: an empty place has one look in the whole app, and a sheet that is scrolled says so
// with a hairline under its title.
import { describe, expect, it } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Dimensions, Text as Plain } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { I18nProvider } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { lightTheme } from '@/theme/theme';
import { BottomSheet, Button, Card, EmptyState } from '@/ui';

import { all, flattenStyle, textOf, walk, type HostNode } from './support/tree';

const noop = () => undefined;
const node = (value: unknown) => value as HostNode;
const styleOf = (value: unknown) => flattenStyle(node(value).props.style);
const wrap = (child: ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, ...Dimensions.get('window') }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
    <ThemeProvider mode="light">
      <I18nProvider locale="ru" onChangeLocale={noop}>
        {child}
      </I18nProvider>
    </ThemeProvider>
  </SafeAreaProvider>
);

describe('an empty place', () => {
  const button = <Button label="Записаться" onPress={noop} testID="go" />;
  const texts = (root: unknown) => all(node(root), (part) => part.type === 'Text').map((part) => [textOf(part), styleOf(part).textAlign]);

  it('stands at the left edge, its button as wide as its word: the page of an empty section and the line of an empty list', async () => {
    for (const variant of ['panel', 'plain'] as const) {
      const view = await render(wrap(<EmptyState variant={variant} title="Твоих занятий впереди нет" hint="Открытое занятие" action={button} testID="empty" />));
      const empty = view.getByTestId('empty');
      expect(styleOf(empty).alignItems).toBe('flex-start');
      expect(texts(empty).slice(0, 2)).toEqual([['Твоих занятий впереди нет', undefined], ['Открытое занятие', undefined]]);
      await view.unmount();
    }
  });

  it('in a list whose container has no side padding takes the one of its rows', async () => {
    const view = await render(wrap(<EmptyState variant="plain" title="Никого не нашли" testID="empty" />));
    expect(styleOf(view.getByTestId('empty')).paddingHorizontal).toBe(0);
    await view.rerender(wrap(<EmptyState variant="plain" inset={lightTheme.space.card} title="Никого не нашли" testID="empty" />));
    expect(styleOf(view.getByTestId('empty')).paddingHorizontal).toBe(lightTheme.space.card);
  });

  it('with a glyph is the state of a whole page, in the middle (the closed board, the call)', async () => {
    const view = await render(wrap(<EmptyState icon="pen" title="Доска закрыта" hint="Откроется в 16:25" testID="empty" />));
    expect(styleOf(view.getByTestId('empty')).alignItems).toBe('center');
    expect(texts(view.getByTestId('empty'))).toEqual([['Доска закрыта', 'center'], ['Откроется в 16:25', 'center']]);
  });

  it('inside a card keeps the dashed outline of an empty slot', async () => {
    const dashed = async (child: ReactNode) => {
      const view = await render(wrap(child));
      const found = all(node(view.root), (part) => styleOf(part).borderStyle === 'dashed').length > 0;
      await view.unmount();
      return found;
    };
    const empty = <EmptyState title="Номера пока не добавлены" testID="empty" />;
    expect([await dashed(empty), await dashed(<Card>{empty}</Card>)]).toEqual([false, true]);
  });
});

describe('a sheet that is scrolled', () => {
  const sheet = (scrollKey?: string) =>
    wrap(
      <BottomSheet visible onClose={noop} closeLabel="Закрыть" title="Имя и пароль" scrollKey={scrollKey} testID="sheet">
        <Plain>Имя</Plain>
      </BottomSheet>,
    );
  const scrollerOf = (root: unknown) => {
    let found: HostNode | null = null;
    walk(node(root), (part) => {
      if (!found && typeof part.props.onScroll === 'function') found = part;
    });
    return found as unknown as Parameters<typeof fireEvent.scroll>[0];
  };

  it('has a hairline under its title while something is hidden there; the next number begins without one', async () => {
    const view = await render(sheet('first'));
    const lined = () => view.queryByTestId('sheet-line-title') !== null;
    const measure = async () => {
      const list = scrollerOf(view.root);
      await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 480 } } });
      await fireEvent(list, 'contentSizeChange', 402, 700);
    };
    const scrollTo = (y: number) => fireEvent.scroll(scrollerOf(view.root), { nativeEvent: { contentOffset: { x: 0, y } } });
    await measure();
    expect(lined()).toBe(false);
    await scrollTo(60);
    expect(lined()).toBe(true);
    // Laid over the edge: nothing moves when it comes.
    expect(styleOf(view.getByTestId('sheet-line-title')).position).toBe('absolute');
    await scrollTo(0);
    expect(lined()).toBe(false);

    await scrollTo(60);
    await view.rerender(sheet('second'));
    await measure();
    expect(lined()).toBe(false);
  });
});
