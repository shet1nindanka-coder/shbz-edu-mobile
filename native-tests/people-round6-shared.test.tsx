// The shared layer on a tablet after the sixth walk of the test people (docs/qa/round-06.md): the header of a long title, the lower
// edge of a panel, the buttons pinned under it, the places and the wide form of a sheet, the pages of a hand-in, the foot with the marks.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { useEffect, useState, type ReactElement } from 'react';
import { Dimensions, Text as NativeText } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FileCard, PhotoGrid } from '@/components/files';
import { MarkFooter } from '@/components/mark-footer';
import { UndoToast } from '@/components/undo-toast';
import { I18nProvider } from '@/i18n';
import { ThemeProvider } from '@/theme';
import {
  BottomSheet,
  Button,
  DockInsetProvider,
  Panel,
  Panels,
  ScreenHeader,
  SheetSplit,
  usePinnedFooterInset,
  usePinnedFooters,
  useWideTablet,
  type PinnedFooter,
} from '@/ui';

import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const reset = () => Dimensions.set(initial);
afterEach(reset);

type Size = readonly [width: number, height: number];
const ON_ITS_SIDE: Size = [1180, 820];
const UPRIGHT: Size = [820, 1180];
const PHONE: Size = [402, 874];

const setWindow = ([width, height]: Size) => {
  const window = { width, height, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
};
const turn = (size: Size) => act(async () => setWindow(size));

const wrap = (child: ReactElement, locale: 'ru' | 'en' = 'ru') => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, ...Dimensions.get('window') }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
    <ThemeProvider mode="light">
      <I18nProvider locale={locale} onChangeLocale={noop}>
        {child}
      </I18nProvider>
    </ThemeProvider>
  </SafeAreaProvider>
);

const noop = () => undefined;
const node = (value: unknown) => value as HostNode;
const styleOf = (value: unknown) => flattenStyle(node(value).props.style);
const layout = (width: number, height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
/** The nearest box around `value` that is told its size. */
const measured = (value: unknown): HostNode => {
  let box: HostNode | null = node(value);
  while (box && typeof box.props.onLayout !== 'function') box = box.parent;
  if (!box) throw new Error('nothing around it is measured');
  return box;
};
const measure = (value: unknown, width: number, height: number) => fireEvent(measured(value) as never, 'layout', layout(width, height));

describe('the header of a long title on a tablet', () => {
  const heading = async (title: string, size: Size, room: number, locale: 'ru' | 'en' = 'ru') => {
    setWindow(size);
    const view = await render(wrap(<ScreenHeader title={title} back={{ label: 'Обзор', onPress: noop }} aside={<Button label="Доска" onPress={noop} />} />, locale));
    await measure(view.getByRole('header'), room, 80);
    const text = view.getByRole('header');
    const answer = [textOf(node(text)).replaceAll('\u00a0', ' '), styleOf(text).fontSize, styleOf(text).lineHeight];
    await view.unmount();
    return answer;
  };

  it('what does not fit one line of its column is set as on a phone, in two lines and not in three huge ones', async () => {
    expect(await heading('Открытое занятие · Логарифмические уравнения', ON_ITS_SIDE, 377)).toEqual(['Открытое занятие\nЛогарифмические уравнения', 24, 28]);
    expect(await heading('Открытое занятие · Логарифмические уравнения', UPRIGHT, 564)).toEqual(['Открытое занятие\nЛогарифмические уравнения', 24, 28]);
    expect(await heading('Open lesson · Logarithmic equations', ON_ITS_SIDE, 377, 'en')).toEqual(['Open lesson\nLogarithmic equations', 24, 28]);
  });

  it('one line stays as large as it was, and a phone is as it was', async () => {
    expect(await heading('Полина Морозова', ON_ITS_SIDE, 377)).toEqual(['Полина Морозова', 34, 40]);
    expect(await heading('Открытое занятие · Производная', ON_ITS_SIDE, 900)).toEqual(['Открытое занятие · Производная', 34, 40]);
    expect(await heading('Полина Морозова', PHONE, 250)).toEqual(['Полина Морозова', 24, 28]);
  });
});

describe('a panel of a tablet', () => {
  const scroller = (view: { getByTestId(id: string): unknown }, id: string) => all(node(view.getByTestId(id)), (part) => part.type === 'RCTScrollView')[0]!;
  const fill = async (view: { getByTestId(id: string): unknown }, id: string, viewport: number, content: number) => {
    const box = scroller(view, id);
    await fireEvent(box as never, 'layout', layout(558, viewport));
    await fireEvent(box as never, 'contentSizeChange', 558, content);
  };
  const fade = (view: { queryByTestId(id: string, options?: { includeHiddenElements: boolean }): unknown }) => view.queryByTestId('panel-fade', { includeHiddenElements: true });
  const hazy = async (view: Parameters<typeof fade>[0]) => {
    await act(async () => jest.advanceTimersByTime(400));
    return styleOf(fade(view)).opacity;
  };

  it('dissolves at its lower edge while a row is hidden there, and not for its empty room after the last one', async () => {
    jest.useFakeTimers();
    setWindow(ON_ITS_SIDE);
    const view = await render(wrap(<Panels><Panel testID="panel"><NativeText>тема</NativeText></Panel></Panels>));
    await fill(view, 'panel', 600, 590);
    expect(await hazy(view)).toBe(0);
    // 24 of the card under the last row.
    await fill(view, 'panel', 600, 622);
    expect(await hazy(view)).toBe(0);
    await fill(view, 'panel', 600, 700);
    expect(await hazy(view)).toBe(1);
    await fireEvent(scroller(view, 'panel') as never, 'scroll', { nativeEvent: { contentOffset: { x: 0, y: 76 } } });
    expect(await hazy(view)).toBe(0);
    await view.unmount();
    jest.useRealTimers();
  });

  it('with a button under it has the hairline instead, and a body that scrolls itself has neither', async () => {
    setWindow(UPRIGHT);
    const view = await render(
      wrap(
        <Panels>
          <Panel testID="with" footer={<NativeText>Открыть</NativeText>}><NativeText>ученик</NativeText></Panel>
          <Panel testID="whole" padded={false} scroll={false}><NativeText testID="pdf">PDF</NativeText></Panel>
        </Panels>,
      ),
    );
    await fill(view, 'with', 600, 700);
    expect(fade(view)).toBeNull();
    expect(view.getByTestId('panel-line-footer')).toBeTruthy();
    expect(all(node(view.getByTestId('whole')), (part) => part.type === 'RCTScrollView')).toHaveLength(0);
    expect(styleOf(node(view.getByTestId('pdf')).parent)).toMatchObject({ flex: 1, minHeight: 0 });
    await view.unmount();
  });

  function Footers({ onChange }: { onChange: (footers: readonly PinnedFooter[], highest: number) => void }) {
    const footers = usePinnedFooters();
    const highest = usePinnedFooterInset();
    useEffect(() => onChange(footers, highest), [footers, highest, onChange]);
    return null;
  }

  it.each([['on its side', ON_ITS_SIDE], ['upright', UPRIGHT]] as const)('the button of a form stands right under its fields, and at the edge when they are longer (%s)', async (_, size) => {
    setWindow(size);
    const told = jest.fn<(footers: readonly PinnedFooter[], highest: number) => void>();
    const view = await render(
      wrap(
        <>
          <Footers onChange={told} />
          <Panels>
            <Panel testID="form" footerAt="content" footer={<NativeText testID="create">Создать</NativeText>}><NativeText>Тема</NativeText></Panel>
          </Panels>
        </>,
      ),
    );
    expect(styleOf(scroller(view, 'form'))).toMatchObject({ flexGrow: 0, flexShrink: 1 });
    await measure(view.getByTestId('create'), 558, 80);
    await fill(view, 'form', 300, 300);
    // In the middle of the panel: a card over the dock has nothing to keep off.
    expect(told).toHaveBeenLastCalledWith([], 0);
    await fill(view, 'form', 500, 700);
    expect(told.mock.lastCall?.[1]).toBe(84);
    expect(view.getByTestId('panel-line-footer')).toBeTruthy();
    await view.unmount();
    // The page has gone, and its button with it.
    const after = await render(wrap(<Footers onChange={told} />));
    expect(told).toHaveBeenLastCalledWith([], 0);
    await after.unmount();
  });

  it('two panels each speak of their own button; the snapshot is the same while nothing changes', async () => {
    setWindow(ON_ITS_SIDE);
    const seen: (readonly PinnedFooter[])[] = [];
    const keep = (footers: readonly PinnedFooter[]) => void seen.push(footers);
    const page = (left: boolean, n = 0) =>
      wrap(
        <>
          <Footers onChange={keep} />
          <Panels>
            <Panel footer={left ? <NativeText testID="left">Выдать</NativeText> : undefined}><NativeText>{`список ${n}`}</NativeText></Panel>
            <Panel footer={<NativeText testID="right">Открыть</NativeText>}><NativeText>ученик</NativeText></Panel>
          </Panels>
        </>,
      );
    const view = await render(page(true));
    await measure(view.getByTestId('left'), 558, 90);
    await measure(view.getByTestId('right'), 446, 80);
    expect(seen.at(-1)?.map((footer) => footer.height).sort()).toEqual([84, 94]);
    const before = seen.length;
    await view.rerender(page(true, 1));
    expect(seen).toHaveLength(before);
    await view.rerender(page(false));
    expect(seen.at(-1)?.map((footer) => footer.height)).toEqual([84]);
    await view.unmount();
  });
});

describe('the floating card', () => {
  const placed = async (size: Size) => {
    setWindow(size);
    const view = await render(wrap(<DockInsetProvider inset={84}><UndoToast text="Убрали из избранных: Полина Морозова" undoLabel="Вернуть" onUndo={noop} testID="toast" /></DockInsetProvider>));
    let box: HostNode | null = node(view.getByTestId('toast'));
    while (box && flattenStyle(box.props.style).position !== 'absolute') box = box.parent;
    const { left, right, bottom, alignItems } = flattenStyle(box?.props.style);
    await view.unmount();
    return { left, right, bottom, alignItems };
  };

  it('stands in the corner of the list on a tablet, from edge to edge on a phone', async () => {
    expect(await placed(ON_ITS_SIDE)).toEqual({ left: 36, right: 590, bottom: 100, alignItems: 'flex-start' });
    expect(await placed(UPRIGHT)).toEqual({ left: 36, right: 410, bottom: 100, alignItems: 'flex-start' });
    expect(await placed(PHONE)).toEqual({ left: 16, right: 16, bottom: 92, alignItems: 'center' });
  });
});

describe('a sheet on a tablet', () => {
  type SheetProps = Partial<Parameters<typeof BottomSheet>[0]>;
  const sheet = (props: SheetProps = {}) => wrap(<BottomSheet visible onClose={noop} closeLabel="Закрыть" title="Решение и ответ" testID="sheet" {...props} />);
  const around = (view: { getByTestId(id: string): unknown }) => styleOf(node(view.getByTestId('sheet')).parent);

  it('of the usual size is what it was in every window', async () => {
    for (const [size, maxWidth] of [[ON_ITS_SIDE, 520], [UPRIGHT, 520], [PHONE, undefined]] as const) {
      setWindow(size);
      const view = await render(sheet());
      expect(styleOf(view.getByTestId('sheet')).maxWidth).toBe(maxWidth);
      expect(around(view).justifyContent).toBe(size === PHONE ? 'flex-end' : 'center');
      await view.unmount();
    }
  });

  it('`wide` counts in a window that lies on its side alone, and stays in the middle', async () => {
    for (const [size, maxWidth] of [[ON_ITS_SIDE, 960], [UPRIGHT, 520], [[1024, 1366], 520], [[960, 700], 520], [PHONE, undefined]] as const) {
      setWindow(size);
      const view = await render(sheet({ size: 'wide', place: 'bottom' }));
      expect([size, styleOf(view.getByTestId('sheet')).maxWidth]).toEqual([size, maxWidth]);
      expect(around(view).justifyContent).toBe(size === ON_ITS_SIDE ? 'center' : 'flex-end');
      await view.unmount();
    }
  });

  it('stands at the bottom edge near the button that called it, or under the round buttons of the header', async () => {
    setWindow(ON_ITS_SIDE);
    const low = await render(sheet({ place: 'bottom' }));
    expect(around(low)).toMatchObject({ justifyContent: 'flex-end', alignItems: 'center' });
    // The home indicator and a gutter.
    expect(styleOf(low.getByTestId('sheet')).marginBottom).toBe(44);
    await low.unmount();
    const high = await render(sheet({ place: 'topRight' }));
    // The status bar, the header's own padding, its row, a gap.
    expect(around(high)).toMatchObject({ justifyContent: 'flex-start', alignItems: 'flex-end', paddingTop: 24 + 24 + 60 + 8, paddingHorizontal: 24 });
    expect(styleOf(high.getByTestId('sheet')).maxHeight).toBe(820 - 116 - 20 - 24);
    // No card fades in: a see-through parent takes the blur from the glass, and the page was read through the bell (Софья, Илья).
    expect(styleOf(high.getByTestId('sheet')).opacity).toBeUndefined();
    await high.unmount();
    setWindow(PHONE);
    const phone = await render(sheet({ place: 'topRight' }));
    expect(around(phone).justifyContent).toBe('flex-end');
    await phone.unmount();
  });

  it('is the same sheet after a turn: what was begun in it is there', async () => {
    const mounts = jest.fn();
    function Typed({ name }: { name: string }) {
      const [text, setText] = useState('');
      useEffect(() => void mounts(name), [name]);
      return <NativeText testID={name} onPress={() => setText(`${name}: начато`)}>{text}</NativeText>;
    }
    setWindow(ON_ITS_SIDE);
    const view = await render(sheet({ size: 'wide', children: <SheetSplit testID="split" head={<Typed name="head" />} aside={<Typed name="aside" />} tail={<Typed name="tail" />} /> }));
    const split = () => styleOf(view.getByTestId('split'));
    // Two parts and three; a screen reader has them in the same order as in one column.
    expect(split().paddingRight).toBe('60%');
    expect(styleOf(node(view.getByTestId('aside')).parent)).toMatchObject({ position: 'absolute', right: 0, width: '60%' });
    expect(all(node(view.getByTestId('split')), (part) => part.type === 'Text').map((part) => part.props.testID)).toEqual(['head', 'aside', 'tail']);
    await measure(view.getByTestId('aside'), 547, 700);
    expect(split().minHeight).toBe(700);
    for (const name of ['head', 'aside', 'tail']) await fireEvent.press(view.getByTestId(name));
    await turn(UPRIGHT);
    expect(split().paddingRight).toBeUndefined();
    expect(styleOf(node(view.getByTestId('aside')).parent).position).toBeUndefined();
    await turn(PHONE);
    await turn(ON_ITS_SIDE);
    for (const name of ['head', 'aside', 'tail']) expect(textOf(node(view.getByTestId(name)))).toBe(`${name}: начато`);
    expect(mounts).toHaveBeenCalledTimes(3);
    await view.unmount();
  });

  it('a control in the title row stands away from the ✕, and under a title that needs the row', async () => {
    const action = <Button size="sm" variant="outline" label="Прочитать все" onPress={noop} testID="read" />;
    const row = async (title: string) => {
      setWindow(PHONE);
      const view = await render(sheet({ title, titleAction: action }));
      const slot = node(view.getByTestId('read')).parent!;
      const box = slot.parent!;
      const title_ = node(box.children[0]);
      const answer = { wraps: flattenStyle(box.props.style).flexWrap, basis: flattenStyle(title_.props.style).flexBasis as number, away: flattenStyle(box.parent!.props.style).gap };
      await view.unmount();
      return answer;
    };
    // Of the 310 there are beside the ✕: the short name leaves the room for the button, the long one takes the line.
    const short = await row('Уведомления');
    expect(short).toMatchObject({ wraps: 'wrap', away: 16 });
    expect(short.basis).toBeLessThan(130);
    expect((await row('Открытое занятие · Логарифмические уравнения')).basis).toBe(402 - 32 - 44 - 16);
  });
});

describe('the pages of a hand-in and the marks', () => {
  const photos = (count: number) => Array.from({ length: count }, (_, index) => ({ key: `p${index}`, fileId: `file_${index}`, name: `Лист ${index + 1}` }));
  const grid = async (count: number, props: { columns?: number; compact?: boolean }, size: Size = ON_ITS_SIDE) => {
    setWindow(size);
    const { FileServiceProvider } = jest.requireActual<typeof import('@/services/files/file-service-context')>('@/services/files/file-service-context');
    const service = { source: (id: string) => ({ uri: `https://school.test/${id}` }) } as never;
    const view = await render(wrap(<FileServiceProvider service={service}><PhotoGrid size="reading" photos={photos(count)} testID="grid" {...props} /></FileServiceProvider>));
    const cells = node(view.getByTestId('grid')).children.map((cell) => styleOf(cell));
    await view.unmount();
    return cells.map(({ width, maxWidth, height }) => ({ width, maxWidth, height }));
  };

  it('stand two in a row as before; `columns` shares the whole width, `compact` is the frame of a phone', async () => {
    expect(await grid(2, {})).toEqual([{ width: '50%', maxWidth: 323 }, { width: '50%', maxWidth: 323 }]);
    expect(await grid(3, { columns: 2 })).toEqual(Array.from({ length: 3 }, () => ({ width: '50%' })));
    expect(await grid(1, { columns: 1 })).toEqual([{ width: '100%' }]);
    expect((await grid(1, { columns: 2 }))[0]).toMatchObject({ height: 420 });
    expect((await grid(1, { compact: true }))[0]).toMatchObject({ height: 240 });
    expect((await grid(3, { compact: true }))[0]?.maxWidth).toBe(188);
    expect(await grid(3, { compact: true })).toEqual(await grid(3, {}, PHONE));
  });

  const foot = <MarkFooter redo="не решено" explained next="204" onNext={noop} onDone={noop} testID="foot"><NativeText testID="marks">решено</NativeText></MarkFooter>;

  it('one row in a wide sheet, two in any other place; what is said stands over both', async () => {
    setWindow(ON_ITS_SIDE);
    const view = await render(wrap(<BottomSheet visible onClose={noop} closeLabel="Закрыть" title="№ 203" size="wide" scrollKey="203" footer={foot} />));
    const row = () => node(view.getByTestId('marks')).parent!.parent!;
    expect(flattenStyle(row().props.style)).toMatchObject({ flexDirection: 'row', alignItems: 'flex-end' });
    expect(styleOf(row().children[1])).toMatchObject({ flexGrow: 1, minWidth: 200 });
    expect(all(row(), (part) => part.props.testID === 'foot-meaning')).toHaveLength(0);
    expect(view.getByTestId('foot-meaning')).toBeTruthy();
    await turn(UPRIGHT);
    expect(flattenStyle(row().props.style).flexDirection).toBeUndefined();
    await view.unmount();
    setWindow(ON_ITS_SIDE);
    const inPanel = await render(wrap(foot));
    expect(flattenStyle(node(inPanel.getByTestId('marks')).parent!.parent!.props.style).flexDirection).toBeUndefined();
    await inPanel.unmount();
  });
});

describe('the card of a file', () => {
  it('has two buttons of one width, whatever their words', async () => {
    const { FileServiceProvider } = jest.requireActual<typeof import('@/services/files/file-service-context')>('@/services/files/file-service-context');
    for (const locale of ['ru', 'en'] as const) {
      setWindow(UPRIGHT);
      const file = { id: 'file_1', originalName: 'theory.pdf', mimeType: 'application/pdf' };
      const view = await render(wrap(<FileServiceProvider service={{ source: () => ({ uri: '' }) } as never}><FileCard title="Теория" file={file} onOpen={noop} testID="card" /></FileServiceProvider>, locale));
      const [open, share] = ['card-open', 'card-share'].map((id) => styleOf(view.getByTestId(id)));
      expect(open?.flexBasis).toBeGreaterThan(100);
      expect([share?.flexBasis, share?.flexGrow, open?.flexGrow]).toEqual([open?.flexBasis, 1, 1]);
      await view.unmount();
    }
  });
});

describe('a wide tablet', () => {
  it('is an iPad on its side, not one held upright and not a half of the screen', async () => {
    function Probe() {
      return <NativeText testID="wide">{String(useWideTablet())}</NativeText>;
    }
    setWindow(ON_ITS_SIDE);
    const view = await render(wrap(<Probe />));
    const wide = () => textOf(node(view.getByTestId('wide')));
    expect(wide()).toBe('true');
    await turn(UPRIGHT);
    expect(wide()).toBe('false');
    await turn([590, 820]);
    expect(wide()).toBe('false');
    await turn([1000, 700]);
    expect(wide()).toBe('true');
    await view.unmount();
  });
});
