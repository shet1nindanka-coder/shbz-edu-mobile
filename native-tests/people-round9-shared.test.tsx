// Shared pieces changed after the ninth walk of the test people, in a school that is a year old: a large topic where a number is picked, the row of a homework's
// numbers, the sheet of them, the photos with the marks under them, the day of a schedule, the legal documents.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { Dimensions, ScrollView, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiProvider } from '@/api';
import { FileViewer, useViewerArrowRoom } from '@/components/files';
import { LessonNumberPicker, togglePickedId, type PickerNumber, type PickerTopic } from '@/components/lesson-number-picker';
import { AllNumbersSheet, NumbersOverview } from '@/components/numbers';
import { PickedNumbers, pickedNumbersOf } from '@/components/picked-numbers';
import { ScheduleDayHead } from '@/components/schedule-day-head';
import { ShowMoreRow } from '@/components/show-more-row';
import type { FocusNumber } from '@/domain/number-focus';
import { I18nProvider } from '@/i18n';
import { FileServiceProvider } from '@/services/files';
import { ThemeProvider } from '@/theme';
import { BottomSheet, NumberTile, Segmented, Text } from '@/ui';

import { all, flattenStyle, textOf, type HostNode } from './support/tree';

// A pinch is the business of its own tests; here it is a switch.
jest.mock('@/components/files/zoomable-image', () => {
  const { View: Plain } = require('react-native') as typeof import('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  return {
    ZoomableImage: ({ accessibilityLabel, onZoomChange }: { accessibilityLabel: string; onZoomChange?: (zoomed: boolean) => void }) => (
      <Plain testID={`picture-${accessibilityLabel}`} {...{ onZoomChange }} />
    ),
  };
});

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const setWindow = (width: number, height: number) => {
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
afterEach(() => Dimensions.set(initial));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 59, right: 0, bottom: 34, left: 0 } };
const wrap = (child: ReactNode) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider mode="light">
      <I18nProvider locale="ru" onChangeLocale={() => undefined}>
        {child}
      </I18nProvider>
    </ThemeProvider>
  </SafeAreaProvider>
);
const noop = () => undefined;
const node = (value: unknown) => value as HostNode;
const plain = (text: string) => text.replace(/\u00a0/g, ' ');
const idsOf = (root: unknown, pattern: RegExp) =>
  all(node(root), (child) => typeof child.props.testID === 'string' && pattern.test(child.props.testID)).map((child) => String(child.props.testID));
const layout = (width: number, height = 44) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });

describe('a number is picked of a bank of hundreds', () => {
  const numbers = (code: string, count: number, more: Partial<PickerNumber> = {}) =>
    Array.from({ length: count }, (_, index): PickerNumber => {
      const number = `${code}${String(index + 1).padStart(3, '0')}`;
      return { id: number, number, status: null, ...more };
    });
  const topic = (id: string, title: string, list: PickerNumber[]): PickerTopic => ({ id, title, totalNumbers: list.length, conditionsLoaded: true, numbers: list });
  const TOPICS = [
    topic('quadratic', 'Квадратные уравнения', [...numbers('011', 40), ...numbers('012', 4), ...numbers('013', 2, { given: true })]),
    topic('old', 'Производная', [{ id: 'n132', number: '132', status: null }, { id: 'n133', number: '133', status: 'GREEN', counted: true }]),
  ];

  function Form() {
    const [picked, setPicked] = useState<readonly string[]>([]);
    const toggle = (id: string) => setPicked((current) => togglePickedId(current, id));
    return (
      <>
        <LessonNumberPicker layout="inline" topics={TOPICS} selectedIds={picked} taken={['555']} onToggle={toggle} testID="add" />
        <PickedNumbers numbers={pickedNumbersOf(TOPICS, picked)} onRemove={toggle} limit="Ещё 3" testID="picked" />
      </>
    );
  }
  const open = async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const view = await render(
      wrap(
        <QueryClientProvider client={client}>
          <ApiProvider client={{} as never}>
            <Form />
          </ApiProvider>
        </QueryClientProvider>,
      ),
    );
    const cards = () => idsOf(view.getByTestId('add-list'), /^add-number-\d+$/).map((id) => id.slice('add-number-'.length));
    const press = (id: string) => fireEvent.press(view.getByTestId(id));
    return { view, cards, press, type: (text: string) => fireEvent.changeText(view.getByTestId('add-search'), text) };
  };

  it('30 cards are drawn, «Показать ещё» brings the rest; what he has been given already is folded after them', async () => {
    const { view, cards, press } = await open();
    expect(cards()).toHaveLength(30);
    await press('add-more-free');
    expect(cards()).toHaveLength(44);
    expect(view.queryByTestId('add-more-free')).toBeNull();
    expect(plain(textOf(node(view.getByTestId('add-given-toggle'))))).toContain('Уже заданы (2)');
    await press('add-given-toggle');
    expect(cards().slice(-2)).toEqual(['013001', '013002']);
    await view.unmount();
  });

  it('a level leaves its numbers and is said by its name; another topic begins anew', async () => {
    const { view, cards, press, type } = await open();
    const levels = view.getByTestId('add-levels');
    expect(node(levels).props.accessibilityLabel).toBe('Уровень');
    await fireEvent.press(view.getByLabelText('уровень 2'));
    expect(cards()).toEqual(['012001', '012002', '012003', '012004']);
    await type('132');
    // The topic has no levels, so there is nothing to choose between.
    expect(view.queryByTestId('add-levels')).toBeNull();
    expect(cards()).toEqual(['132']);
    await press('add-search-clear');
    expect(cards()).toEqual(['132']);
    await view.unmount();
  });

  it('a known number is found in whatever topic and fold it stands; one that is nowhere says so', async () => {
    const { view, cards, press, type } = await open();
    await type('1');
    expect(cards()).toHaveLength(30);
    await type('133');
    expect(cards()).toEqual(['133']);
    await type('999');
    expect(plain(textOf(node(view.getByTestId('add-not-found'))))).toContain('№ 999 нет');
    // … and one the set has already is not «нет».
    await type('555');
    expect(plain(textOf(node(view.getByTestId('add-not-found'))))).toContain('№ 555 уже добавлен');
    await press('add-not-found-reset');
    expect(view.queryByTestId('add-not-found')).toBeNull();
    expect(cards()).toEqual(['132']);
    await view.unmount();
  });

  it('what is picked is named, across the topics, and a press takes it out', async () => {
    const { view, press, type } = await open();
    expect(view.queryByTestId('picked')).toBeNull();
    await press('add-number-011002');
    await type('132');
    await press('add-number-132');
    expect(idsOf(view.getByTestId('picked'), /^picked-\d+$/)).toEqual(['picked-011002', 'picked-132']);
    expect(node(view.getByTestId('picked-011002')).props.accessibilityLabel).toBe('Убрать № 011002');
    expect(textOf(node(view.getByTestId('picked-limit')))).toBe('Ещё 3');
    await press('picked-011002');
    expect(idsOf(view.getByTestId('picked'), /^picked-\d+$/)).toEqual(['picked-132']);
    await view.unmount();
  });
});

describe('the row of a homework’s numbers', () => {
  const set = (count: number, status: FocusNumber['status'] = 'GREEN') => Array.from({ length: count }, (_, index): FocusNumber => ({ id: `n${index}`, number: `${13201 + index}0`, status }));
  function Page({ numbers, grid = false }: { numbers: FocusNumber[]; grid?: boolean }) {
    const [selected, setSelected] = useState<string | null>(null);
    return <NumbersOverview numbers={numbers} selectedId={selected} onSelect={setSelected} grid={grid} testID="row" />;
  }

  it('«Все номера» is there although all seven are in the row, and stays when a solved one is pressed (Илья, Мария)', async () => {
    setWindow(390, 844);
    const view = await render(wrap(<Page numbers={set(7)} />));
    expect(idsOf(view.getByTestId('row'), /^row-tile-/)).toHaveLength(7);
    expect(view.getByTestId('row-all')).toBeTruthy();
    await view.unmount();

    const mixed = set(8).map((entry, index): FocusNumber => ({ ...entry, status: index < 2 ? null : 'GREEN' }));
    const other = await render(wrap(<Page numbers={mixed} />));
    await fireEvent.press(other.getByTestId('row-all'));
    await fireEvent.press(other.getByTestId(`row-sheet-${mixed[5]!.number}`));
    expect(other.getByTestId('row-all')).toBeTruthy();
    await other.unmount();
  });

  it('four numbers of a phone are four equal cells, where there is room for them', async () => {
    setWindow(402, 874);
    const wide = await render(wrap(<Page numbers={set(4)} />));
    const cells = () => all(node(wide.getByTestId('row')), (child) => flattenStyle(child.props.style).width === '25%').length;
    expect(cells()).toBe(4);
    await fireEvent(wide.getByTestId('row'), 'layout', layout(300));
    expect(cells()).toBe(0);
    await wide.unmount();
  });

  it('a lonely last tile of a tablet is as wide as the others (Даша)', async () => {
    setWindow(1180, 820);
    const view = await render(wrap(<Page numbers={set(9)} grid />));
    const grid = all(node(view.getByTestId('row')), (child) => child.props.onLayout !== undefined && flattenStyle(child.props.style).flexWrap === 'wrap')[0]!;
    await fireEvent(grid as never, 'layout', layout(800, 96));
    const widths = new Set(idsOf(view.getByTestId('row'), /^row-tile-/).map((id) => flattenStyle(node(view.getByTestId(id)).parent?.props.style).width));
    expect([...widths]).toEqual([93]);
    await view.unmount();
  });
});

describe('the sheet of all numbers', () => {
  const numbers = Array.from({ length: 11 }, (_, index): FocusNumber => ({ id: `n${index}`, number: `${62030 + index}`.padStart(6, '0'), status: null }));
  const TITLE = 'Показательные и логарифмические уравнения и неравенства повышенной сложности';

  it('is where it was after a number of it was pressed, and at its top after ✕; the topic is not cut (Мария, Полина)', async () => {
    jest.useFakeTimers();
    // Every ScrollView of the jest preset shares one `scrollTo`.
    const { scrollTo } = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype;
    let show: (visible: boolean) => void = noop;
    function Home() {
      const [visible, setVisible] = useState(true);
      show = setVisible;
      return <AllNumbersSheet visible={visible} onClose={() => setVisible(false)} numbers={numbers} title={TITLE} onSelect={() => setVisible(false)} testID="sheet" />;
    }
    const view = await render(wrap(<Home />));
    const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(1_000)));
    const scroller = () => all(node(view.getByTestId('sheet')), (child) => child.props.onContentSizeChange !== undefined)[0] as never;
    /** The sheet is laid out: 600 points of a content of 1400. Where it has been scrolled to, if anywhere. */
    const laidOut = async () => {
      scrollTo.mockClear();
      await fireEvent(scroller(), 'layout', layout(390, 600));
      await fireEvent(scroller(), 'contentSizeChange', 390, 1400);
      return scrollTo.mock.calls.map(([to]) => (to as { y: number }).y);
    };
    await settle();
    expect(node(view.getByText(TITLE)).props.numberOfLines).toBe(4);
    expect(await laidOut()).toEqual([]);

    await fireEvent.scroll(scroller(), { nativeEvent: { contentOffset: { x: 0, y: 240 }, contentSize: { width: 390, height: 1400 }, layoutMeasurement: { width: 390, height: 600 } } });
    await fireEvent.press(view.getByTestId('sheet-062033'));
    await settle();
    expect(view.queryByTestId('sheet')).toBeNull();
    await act(async () => show(true));
    await settle();
    expect(await laidOut()).toEqual([240]);

    await fireEvent.press(view.getAllByLabelText('Закрыть').at(-1)!);
    await settle();
    expect(view.queryByTestId('sheet')).toBeNull();
    await act(async () => show(true));
    await settle();
    expect(await laidOut()).toEqual([]);
    await view.unmount();
    jest.useRealTimers();
  });
});

describe('photos with the buttons of the page under them (Игорь)', () => {
  const service = { source: () => ({ uri: 'file:///a.jpg' }), describe: async () => null } as unknown as Parameters<typeof FileServiceProvider>[0]['service'];
  const files = [1, 2].map((n) => ({ id: `f${n}`, originalName: `${n}.jpg`, mimeType: 'image/jpeg' }));
  function Marks() {
    return <Text testID="marks">{`решил · ${useViewerArrowRoom()}`}</Text>;
  }
  const viewer = (footer?: ReactNode, onIndexChange?: (id: string) => void) =>
    wrap(
      <GestureHandlerRootView>
        <FileServiceProvider service={service}>
          <FileViewer files={files} title="Фото" footer={footer} onIndexChange={onIndexChange} onClose={noop} testID="viewer" />
        </FileServiceProvider>
      </GestureHandlerRootView>,
    );

  it('stand above the home indicator, and go while the picture is zoomed without giving up their room', async () => {
    const view = await render(viewer(<Marks />));
    const footer = () => node(view.getByTestId('viewer-footer', { includeHiddenElements: true }));
    expect(textOf(footer())).toBe('решил · 0');
    expect(flattenStyle(footer().props.style)).toMatchObject({ paddingBottom: 34 });
    expect(footer().props.importantForAccessibility).toBe('auto');
    const zoom = (zoomed: boolean) => act(async () => (node(view.getByTestId('picture-1.jpg')).props.onZoomChange as (zoomed: boolean) => void)(zoomed));
    await zoom(true);
    // Out of sight, of the finger and of a screen reader — and still there, as high as it was.
    expect(flattenStyle(footer().props.style)).toMatchObject({ opacity: 0, pointerEvents: 'none' });
    expect(footer().props).toMatchObject({ importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true });
    expect(textOf(footer())).toBe('решил · 0');
    await zoom(false);
    expect(flattenStyle(footer().props.style).opacity).toBeUndefined();
    await view.rerender(viewer());
    expect(view.queryByTestId('viewer-footer')).toBeNull();
    await view.unmount();
  });

  it('the page is told whose photo it is', async () => {
    const shown = jest.fn();
    const view = await render(viewer(<Marks />, shown));
    const pager = all(node(view.getByTestId('viewer')), (child) => child.props.pagingEnabled === true)[0]!;
    await fireEvent.scroll(pager as never, { nativeEvent: { contentOffset: { x: Dimensions.get('window').width, y: 0 }, contentSize: { width: 0, height: 0 }, layoutMeasurement: { width: Dimensions.get('window').width, height: 600 } } });
    expect(shown.mock.calls).toEqual([['f2']]);
    await view.unmount();
  });
});

describe('small parts', () => {
  it('the arrows of a picked day change it', async () => {
    const [back, on] = [jest.fn(), jest.fn()];
    const view = await render(wrap(<ScheduleDayHead dayKey="2026-12-29" relative={null} onPrev={back} onNext={on} testID="day" />));
    await fireEvent.press(view.getByLabelText('Предыдущий день'));
    await fireEvent.press(view.getByLabelText('Следующий день'));
    expect([back.mock.calls.length, on.mock.calls.length]).toEqual([1, 1]);
    await view.rerender(wrap(<ScheduleDayHead dayKey="2026-12-29" relative={null} testID="day" />));
    expect(view.queryByTestId('day-next')).toBeNull();
    await view.unmount();
  });

  it('a press on the chosen segment is heard only where it means something', async () => {
    const [changed, again] = [jest.fn(), jest.fn()];
    const options = [
      { value: 'a', label: 'А' },
      { value: 'b', label: 'Б' },
    ] as const;
    const view = await render(wrap(<Segmented options={options} value="a" onChange={changed} onPressSelected={again} />));
    await fireEvent.press(view.getByLabelText('А'));
    await fireEvent.press(view.getByLabelText('Б'));
    expect([changed.mock.calls, again.mock.calls.length]).toEqual([[['b']], 1]);
    await view.unmount();
  });

  it('a number solved before the lesson: a check, no colour, no outline', async () => {
    const view = await render(
      wrap(
        <>
          <NumberTile label="204" status={null} solvedBefore waiting onPress={noop} testID="before" />
          <NumberTile label="204" status={null} onPress={noop} testID="plain" />
          <NumberTile label="204" status="RED" solvedBefore onPress={noop} testID="red" />
          <NumberTile label="204" status="RED" onPress={noop} testID="red-plain" />
        </>,
      ),
    );
    const marks = (id: string) => all(node(view.getByTestId(id)), (child) => /svg/i.test(child.type)).length;
    const fill = (id: string) => flattenStyle(node(view.getByTestId(id)).props.style).backgroundColor;
    expect([marks('before') > 0, marks('plain')]).toEqual([true, 0]);
    expect(fill('before')).toBe(fill('plain'));
    expect(fill('red')).toBe(fill('red-plain'));
    expect(all(node(view.getByTestId('before')), (child) => flattenStyle(child.props.style).borderWidth === 1.5)).toHaveLength(0);
    await view.unmount();
  });

  it('«Показать ещё 3» says how many it unfolds', async () => {
    const more = jest.fn();
    const view = await render(wrap(<ShowMoreRow count={3} onPress={more} testID="more" />));
    expect(node(view.getByTestId('more')).props.accessibilityLabel).toBe('Показать ещё 3');
    await fireEvent.press(view.getByTestId('more'));
    await view.rerender(wrap(<ShowMoreRow count={3} loading onPress={more} testID="more" />));
    await fireEvent.press(view.getByTestId('more'));
    expect(more).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  // The review of round 9: «Порядок тем» opened again at its first topic, and the press on its arrow sent the list to where the last visit had left it.
  it('a new scroller of a sheet says where it begins: the offset of the one before it is not gone on with', async () => {
    const onScrolled = jest.fn();
    const sheet = (key: string) =>
      wrap(
        <GestureHandlerRootView>
          <BottomSheet visible onClose={noop} closeLabel="Закрыть" title="Номер" scrollKey={key} onScrolled={onScrolled} testID="sheet">
            <Text>Условие</Text>
          </BottomSheet>
        </GestureHandlerRootView>,
      );
    const view = await render(sheet('204'));
    expect(onScrolled.mock.calls).toEqual([[0]]);
    const scroller = all(node(view.getByTestId('sheet')), (child) => child.props.onContentSizeChange !== undefined)[0] as never;
    await fireEvent.scroll(scroller, { nativeEvent: { contentOffset: { x: 0, y: 420 }, contentSize: { width: 390, height: 1400 }, layoutMeasurement: { width: 390, height: 600 } } });
    expect(onScrolled).toHaveBeenLastCalledWith(420);
    await view.rerender(sheet('207'));
    expect(onScrolled).toHaveBeenLastCalledWith(0);
    await view.unmount();
  });

  it('the way back of a sheet stands in its fixed head; a long text is cut by a shadow over the footer', async () => {
    const back = jest.fn();
    const view = await render(
      wrap(
        <BottomSheet visible onClose={noop} closeLabel="Закрыть" title="Политика" back={{ label: 'Назад', onPress: back, testID: 'back' }} footer={<Text>foot</Text>} testID="sheet">
          <View style={{ height: 2000 }} />
        </BottomSheet>,
      ),
    );
    await fireEvent.press(view.getByTestId('back'));
    expect(back).toHaveBeenCalledTimes(1);
    expect(view.queryByTestId('sheet-shade-footer')).toBeNull();
    const scroller = all(node(view.getByTestId('sheet')), (child) => child.props.onContentSizeChange !== undefined)[0]!;
    await fireEvent(scroller as never, 'layout', layout(390, 400));
    await fireEvent(scroller as never, 'contentSizeChange', 390, 2000);
    expect(view.getByTestId('sheet-shade-footer')).toBeTruthy();
    await view.unmount();
  });
});
