// The shared layout rules of the design review of 23.12.2026 (docs/design/glass-over-paper.md §4, §5) on the native tree:
// one kind of button in a header, the fixed parts of a tablet panel, the strip under the clock, the body of a sheet over
// its footer, the wide aside of a header, one left edge and one text size of the fields.
import { afterEach, describe, expect, it } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { Profiler, type ReactElement, type ReactNode } from 'react';
import { Dimensions, StyleSheet, Text as Plain, View, type ViewStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MoreButton } from '@/components/action-sheet';
import { I18nProvider } from '@/i18n';
import { lightTheme, ThemeProvider } from '@/theme';
import { BottomSheet, DateTimeField, IconButton, Panel, Panels, Screen, ScreenHeader, Select, TextArea, TextField } from '@/ui';

import { walk, type HostNode } from './support/tree';

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
afterEach(() => Dimensions.set(initial));

function setWindow(width: number, height = 844, fontScale = 1) {
  const window = { width, height, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
}

const show = (node: ReactElement) => {
  const { width, height } = Dimensions.get('window');
  const metrics = { frame: { x: 0, y: 0, width, height }, insets: { top: 59, right: 0, bottom: 34, left: 0 } };
  const wrap = (child: ReactNode) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider mode="light">
        <I18nProvider locale="ru" onChangeLocale={() => undefined}>
          {child}
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return render(wrap(node));
};

const styleOf = (node: { props: Record<string, unknown> }) => StyleSheet.flatten(node.props.style as ViewStyle) ?? {};

/** The nodes around one, the nearest first. */
function ancestorsOf(node: HostNode): HostNode[] {
  const found: HostNode[] = [];
  for (let current = node.parent; current; current = current.parent) found.push(current);
  return found;
}

/** Every background drawn in a subtree. */
function fills(node: unknown): string[] {
  const found: string[] = [];
  walk(node as HostNode, (candidate) => {
    const fill = styleOf(candidate).backgroundColor;
    if (typeof fill === 'string') found.push(fill);
  });
  return found;
}

describe('the icon buttons of a header', () => {
  it('«⋯» is round glass in a header and the outlined square in a card', async () => {
    const view = await show(
      <>
        <MoreButton variant="glass" name="Илья" onPress={() => undefined} testID="header" />
        <MoreButton name="Илья" onPress={() => undefined} testID="card" />
      </>,
    );
    const { radii, colors } = lightTheme;
    expect(styleOf(view.getByTestId('header')).borderRadius).toBe(radii.full);
    expect(styleOf(view.getByTestId('header')).borderWidth).toBe(0);
    expect(styleOf(view.getByTestId('card'))).toMatchObject({ borderRadius: radii.md, borderColor: colors.line2 });
    await view.unmount();
  });

  it('a glass button that is on is filled with ink, and says so', async () => {
    const eye = (active: boolean) => <IconButton icon="eye" variant="glass" active={active} accessibilityLabel="Скрыть" testID="eye" />;
    const off = await show(eye(false));
    expect(fills(off.getByTestId('eye'))).not.toContain(lightTheme.colors.tabActiveBg);
    await off.unmount();
    const on = await show(eye(true));
    expect(fills(on.getByTestId('eye'))).toContain(lightTheme.colors.tabActiveBg);
    expect(on.getByTestId('eye').props.accessibilityState).toMatchObject({ selected: true });
    await on.unmount();
  });
});

describe('a tablet panel with fixed parts', () => {
  it('has a hairline at the edge where content is hidden, and is not drawn again for every frame of a scroll', async () => {
    setWindow(1366, 1024);
    let commits = 0;
    const view = await show(
      <Profiler id="panel" onRender={() => (commits += 1)}>
        <Panels>
          <Panel header={<Plain>Полина</Plain>} footer={<Plain>решил</Plain>} testID="panel">
            <Plain>Номера</Plain>
          </Panel>
        </Panels>
      </Profiler>,
    );
    const lines = () => ({ header: view.queryByTestId('panel-line-header') !== null, footer: view.queryByTestId('panel-line-footer') !== null });
    let scroller: HostNode | null = null;
    walk(view.getByTestId('panel') as unknown as HostNode, (node) => {
      if (!scroller && typeof node.props.onScroll === 'function') scroller = node;
    });
    const list = scroller as unknown as Parameters<typeof fireEvent.scroll>[0];
    expect(list).not.toBeNull();
    const scrollTo = (y: number) => fireEvent.scroll(list, { nativeEvent: { contentOffset: { x: 0, y } } });

    expect(lines()).toEqual({ header: false, footer: false });
    await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 600, height: 480 } } });
    await fireEvent(list, 'contentSizeChange', 600, 460);
    // It fits: the panel stays clean.
    expect(lines()).toEqual({ header: false, footer: false });
    await fireEvent(list, 'contentSizeChange', 600, 710);
    expect(lines()).toEqual({ header: false, footer: true });

    await scrollTo(40);
    expect(lines()).toEqual({ header: true, footer: true });
    const before = commits;
    for (let y = 41; y < 200; y += 7) await scrollTo(y);
    expect(commits).toBe(before);

    await scrollTo(230);
    expect(lines()).toEqual({ header: true, footer: false });
    await view.unmount();
  });

  it('the footer keeps its distance from the content', async () => {
    setWindow(1366, 1024);
    const view = await show(
      <Panel footer={<Plain>решил</Plain>}>
        <Plain>Номера</Plain>
      </Panel>,
    );
    const footer = ancestorsOf(view.getByText('решил') as unknown as HostNode).find((node) => styleOf(node).paddingTop !== undefined);
    expect(footer && styleOf(footer).paddingTop).toBe(lightTheme.space.md);
    await view.unmount();
  });
});

describe('the strip under the clock', () => {
  it('is the page itself — its colour and its glow — with a soft lower edge, and stands there before the first scroll', async () => {
    const view = await show(
      <Screen header={<ScreenHeader title="Расписание" />}>
        <Plain>Занятия</Plain>
      </Screen>,
    );
    // It ends 8 pt under the clock's own area: the header at rest starts lower.
    const strip = view.getByTestId('status-strip');
    expect(styleOf(strip)).toMatchObject({ position: 'absolute', top: 0, height: 59 + 8, pointerEvents: 'none' });
    const drawn = { glow: 0, fade: 0, mask: 0 };
    walk(strip as unknown as HostNode, (node) => {
      if (/RadialGradient/.test(node.type)) drawn.glow += 1;
      if (/LinearGradient/.test(node.type)) drawn.fade += 1;
      if (/Mask/.test(node.type)) drawn.mask += 1;
    });
    expect(drawn).toEqual({ glow: 1, fade: 1, mask: 1 });
    await view.unmount();
  });
});

describe('the body of a sheet', () => {
  const bodyPadding = async (props: { footer?: ReactNode; scroll?: boolean }) => {
    const view = await show(
      <BottomSheet visible onClose={() => undefined} closeLabel="Закрыть" title="Перенести" {...props}>
        <View testID="last" />
      </BottomSheet>,
    );
    const body = ancestorsOf(view.getByTestId('last') as unknown as HostNode)[0];
    const padding = styleOf(body).paddingBottom;
    await view.unmount();
    return padding;
  };

  it('stays as far above the line of the footer as the buttons are below it', async () => {
    expect(await bodyPadding({ footer: <Plain>Сохранить</Plain> })).toBe(lightTheme.space.md);
    // A list of its own keeps its own distance; without a footer the content clears the home indicator.
    expect(await bodyPadding({ footer: <Plain>Готово</Plain>, scroll: false })).toBeUndefined();
    expect(await bodyPadding({})).toBe(34);
  });
});

describe('a wide aside of a tablet header', () => {
  const beside = async (width: number, fontScale: number, asideMinWindow?: number) => {
    setWindow(width, 1180, fontScale);
    const view = await show(<ScreenHeader title="Илья Смирнов" aside={<View testID="tabs" />} asideMinWindow={asideMinWindow} testID="header" />);
    const row = ancestorsOf(view.getByTestId('tabs') as unknown as HostNode).slice(0, 2);
    const title = view.getByText('Илья Смирнов') as unknown as HostNode;
    const shared = ancestorsOf(title).some((node) => node === row[1] && styleOf(node).flexDirection === 'row');
    await view.unmount();
    return shared;
  };

  it('stands beside the title where the window has room for both, and under it elsewhere', async () => {
    expect(await beside(1180, 1, 1000)).toBe(true);
    expect(await beside(820, 1, 1000)).toBe(false);
    // The larger text of the system needs a wider window.
    expect(await beside(1180, 1.3, 1000)).toBe(false);
    // A header that asks for nothing keeps its one row.
    expect(await beside(820, 1)).toBe(true);
    // A phone always gives it a row of its own.
    expect(await beside(390, 1)).toBe(false);
  });
});

describe('the buttons of a header', () => {
  it('stand where a title of one line puts them, on a tablet too: a longer title grows down without them', async () => {
    for (const [width, height] of [[390, 844], [1024, 1366]] as const) {
      setWindow(width, height);
      const view = await show(
        <ScreenHeader title="Открытое занятие · Логарифмические уравнения" back={{ label: 'Занятия', onPress: () => undefined }} actions={<View testID="action" />} aside={<View testID="aside" />} />,
      );
      const boxOf = (testID: string) => styleOf(ancestorsOf(view.getByTestId(testID) as unknown as HostNode)[0]);
      expect(boxOf('action').alignSelf).toBe('flex-start');
      if (width >= 768) expect(boxOf('aside')).toMatchObject({ alignSelf: 'flex-start', marginTop: boxOf('action').marginTop });
      await view.unmount();
    }
  });
});

describe('the star of a favourite', () => {
  it('is a filled one, not only a yellow one', async () => {
    const fillOf = async (filled: boolean) => {
      const view = await show(<IconButton icon="star" variant="ghost" filled={filled} tint="#abcdef" accessibilityLabel="Избранное" testID="star" />);
      const found: unknown[] = [];
      walk(view.getByTestId('star') as unknown as HostNode, (node) => {
        if (/Svg/.test(node.type)) found.push(node.props.fill);
      });
      await view.unmount();
      return JSON.stringify(found[0]);
    };
    expect(await fillOf(true)).not.toBe(await fillOf(false));
  });
});

describe('the fields of one form', () => {
  const labels = { clear: 'Очистить', today: 'Сегодня', done: 'Готово', close: 'Закрыть', date: 'Дата', time: 'Время' };

  it('start their text at one edge and in one size', async () => {
    const view = await show(
      <>
        <TextField accessibilityLabel="Название" testID="text" />
        <TextArea accessibilityLabel="Пожелания" testID="area" />
        <Select options={[]} value={null} onChange={() => undefined} placeholder="Скорость" closeLabel="Закрыть" testID="select" />
        <DateTimeField value="2026-12-28T16:30" onChange={() => undefined} placeholder="Когда" labels={labels} testID="date" />
      </>,
    );
    const edges = ['text', 'area', 'select', 'date'].map((id) => styleOf(view.getByTestId(id)).paddingHorizontal);
    expect(edges).toEqual([12, 12, 12, 12]);
    const sizes = [view.getByTestId('text'), view.getByTestId('area'), view.getByText('Скорость'), view.getByText('пн, 28.12.2026, 16:30')].map(
      (node) => (StyleSheet.flatten(node.props.style) as { fontSize?: number }).fontSize,
    );
    expect(sizes).toEqual([15, 15, 15, 15]);
    // Two dates share a row on a small phone: the text shrinks, the year is not cut off.
    expect(view.getByText('пн, 28.12.2026, 16:30').props.adjustsFontSizeToFit).toBe(true);
    await view.unmount();
  });

  it('«Готово» of the picker is the main button, as in every sheet', async () => {
    const view = await show(<DateTimeField value="2026-12-28T16:30" onChange={() => undefined} placeholder="Когда" labels={labels} testID="date" />);
    await fireEvent.press(view.getByTestId('date'));
    const done = ancestorsOf(view.getByText('Готово') as unknown as HostNode).find((node) => node.props.accessibilityRole === 'button');
    expect(done).toBeDefined();
    expect(fills(done)).not.toContain(lightTheme.colors.tabActiveBg);
    await view.unmount();
  });
});
