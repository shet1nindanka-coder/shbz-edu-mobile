// The second look at the tablet of 23.12.2026: what the widths of an iPad (820 upright, 1366 on its side) do to a list's
// toolbar, a form's row, a sheet's rows and the header of a page that is not there.
import { afterEach, describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SheetActionRow } from '@/components/action-sheet';
import { ListToolbar } from '@/components/list-toolbar';
import { NumberSelectCard } from '@/components/number-select-card';
import { I18nProvider } from '@/i18n';
import { lightTheme, ThemeProvider } from '@/theme';
import { BottomSheet, CheckRow, ErrorState, IconButton, ScreenHeader, SurfaceScope } from '@/ui';

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
afterEach(() => Dimensions.set(initial));

function setWindow(width: number, height: number) {
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}

const show = (node: ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, ...Dimensions.get('window') }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
      <ThemeProvider mode="light">
        <I18nProvider locale="ru" onChangeLocale={() => undefined}>
          {node}
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );

const nothing = () => undefined;
type Styled = { props: Record<string, unknown>; parent: Styled | null };
const styleOf = (node: unknown): ViewStyle => StyleSheet.flatten((node as Styled).props.style as ViewStyle) ?? {};
const around = (node: unknown, match: (style: ViewStyle) => boolean): boolean => {
  for (let at = (node as Styled).parent; at; at = at.parent) if (match(styleOf(at))) return true;
  return false;
};

describe('the toolbar of a list with an action of its own', () => {
  const toolbar = (
    <ListToolbar
      search={{ value: '', onChange: nothing, placeholder: 'Имя или фамилия', accessibilityLabel: 'Поиск', clearLabel: 'Очистить' }}
      triggerLabel="За неделю"
      count={64}
      panelTitle="Какие записи показаны"
      groups={[]}
      onSelect={nothing}
      chips={[]}
      onRemoveChip={nothing}
      resetLabel="Сбросить"
      doneLabel="Готово"
      removeChipLabel="Убрать {label}"
      aside={<IconButton icon="download" accessibilityLabel="Выгрузить" />}
      testID="bar"
    />
  );
  const searchHasItsOwnRow = async (width: number, height: number) => {
    setWindow(width, height);
    const view = await show(toolbar);
    const own = around(view.getByTestId('bar-search'), (style) => style.flexBasis === '100%');
    await view.unmount();
    return own;
  };

  it('gives the search a row of its own on an upright iPad, where the placeholder was cut, and one row where all three fit', async () => {
    expect(await searchHasItsOwnRow(820, 1180)).toBe(true);
    expect(await searchHasItsOwnRow(1024, 1366)).toBe(false);
  });
});

describe('a sheet', () => {
  it('as a centred window ends its rows with its own round corners', async () => {
    const clipped = async (width: number, height: number) => {
      setWindow(width, height);
      const view = await show(
        <BottomSheet visible onClose={nothing} closeLabel="Закрыть" title="Ещё" testID="sheet">
          <SheetActionRow label="Клетка" icon="gridBoard" onPress={nothing} testID="row" />
        </BottomSheet>,
      );
      const found = around(view.getByTestId('row'), (style) => style.overflow === 'hidden' && style.borderBottomLeftRadius === lightTheme.radii.xl);
      await view.unmount();
      return found;
    };
    expect(await clipped(820, 1180)).toBe(true);
    expect(await clipped(390, 844)).toBe(false);
  });

  it('starts its actions under its title: the padding of a pressed row lies outside the column', async () => {
    const view = await show(<SheetActionRow label="Удалить" icon="trash" onPress={nothing} testID="row" />);
    const { paddingHorizontal, marginHorizontal } = styleOf(view.getByTestId('row'));
    expect(Number(paddingHorizontal) + Number(marginHorizontal)).toBe(0);
    await view.unmount();
  });

  it('gives a check row the colour of a card: the soft fill is the glass itself', async () => {
    const view = await show(
      <>
        <CheckRow label="На карточке" checked={false} testID="on-card" />
        <SurfaceScope>
          <CheckRow label="На листе" checked={false} testID="on-sheet" />
        </SurfaceScope>
      </>,
    );
    expect(styleOf(view.getByTestId('on-card')).backgroundColor).toBe(lightTheme.colors.softBg);
    expect(styleOf(view.getByTestId('on-sheet')).backgroundColor).toBe(lightTheme.colors.cardBg);
    await view.unmount();
  });
});

describe('a page without a title', () => {
  it('keeps the place of the title, so its round buttons do not jump up', async () => {
    setWindow(820, 1180);
    const view = await show(<ScreenHeader title="" back={{ label: 'Назад', onPress: nothing }} testID="bar" />);
    const titles = (view.getByTestId('bar-back') as unknown as Styled).parent;
    const heights: unknown[] = [];
    const look = (node: { props?: Record<string, unknown>; children?: unknown[] }) => {
      if (node.props?.style) heights.push(styleOf(node).height);
      for (const child of node.children ?? []) if (typeof child === 'object' && child) look(child as never);
    };
    look(titles as never);
    expect(heights.some((height) => typeof height === 'number' && height > 30)).toBe(true);
    await view.unmount();
  });
});

describe('the buttons of an error card', () => {
  it('stay as wide as in a dialog when the card is as wide as an iPad', async () => {
    setWindow(1366, 1024);
    const view = await show(<ErrorState title="Раздел временно недоступен" retryLabel="Попробовать снова" onRetry={nothing} />);
    expect(around(view.getByText('Попробовать снова'), (style) => style.maxWidth === lightTheme.sizes.dialogMaxWidth)).toBe(true);
    await view.unmount();
  });
});

describe('two number cards of one row', () => {
  it('end on one line: the shorter one grows to the height of its cell', async () => {
    const view = await show(<NumberSelectCard number="112" status={null} selected={false} conditionLatex={null} onToggle={nothing} testID="card" />);
    expect(styleOf(view.getByTestId('card')).flexGrow).toBe(1);
    await view.unmount();
  });
});
