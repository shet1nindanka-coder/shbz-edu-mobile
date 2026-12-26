// Shared pieces changed after the third walk of the test people: titles and facts that break at their dot, the tiles «не успел» and
// «проверяется», a solution photo one can read, a line under the title of a menu, a notice without alarm, the level on the card of a
// number, and the height of a footer pinned above the dock.
import { describe, expect, it, jest } from '@jest/globals';
import type { ReactElement, ReactNode } from 'react';

import { all, flattenStyle, textOf, type HostNode } from './support/tree';

/* eslint-disable @typescript-eslint/no-require-imports */
const ui = () => require('@/ui') as typeof import('@/ui');

function harness(width = 402) {
  jest.useRealTimers();
  const rntl = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  const { ThemeProvider } = require('@/theme') as typeof import('@/theme');
  const { I18nProvider } = require('@/i18n') as typeof import('@/i18n');
  const { FileServiceProvider, createMockFileService } = require('@/services/files') as typeof import('@/services/files');
  const { SafeAreaProvider } = require('react-native-safe-area-context') as typeof import('react-native-safe-area-context');
  const metrics = { frame: { x: 0, y: 0, width, height: 874 }, insets: { top: 62, right: 0, bottom: 34, left: 0 } };
  const files = createMockFileService({ latencyMs: 0 });
  const wrap = (child: ReactNode): ReactElement => (
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider mode="light">
        <I18nProvider locale="ru" onChangeLocale={() => undefined}>
          <FileServiceProvider service={files}>{child}</FileServiceProvider>
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { rntl, wrap };
}

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const node = (instance: unknown) => instance as HostNode;
const noop = () => undefined;
const layout = (width: number, height = 60) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
/** The texts of a place, one by one, as the eye reads them. */
const texts = (root: HostNode) => all(root, (entry) => entry.type === 'Text' && !all(entry, (inner) => inner !== entry && inner.type === 'Text').length).map((entry) => plain(textOf(entry)));

describe('a dot never hangs at the end of a line', () => {
  it('the title of a screen breaks at it as wide as its column is, and is spoken whole', async () => {
    const { rntl, wrap } = harness();
    const { ScreenHeader } = ui();
    const title = 'Открытое занятие · Производная';
    const view = await rntl.render(wrap(<ScreenHeader title={title} back={{ label: 'Занятия', onPress: noop }} testID="header" />));
    const heading = () => view.getByRole('header');
    const column = all(node(view.getByTestId('header')), (entry) => typeof entry.props.onLayout === 'function')[0]!;
    await rntl.fireEvent(column as never, 'layout', layout(314));
    expect(textOf(node(heading()))).toBe('Открытое занятие\nПроизводная');
    expect(heading().props.accessibilityLabel).toBe(title);
    // The iPad is turned: the whole name in one line, with its dot.
    await rntl.fireEvent(column as never, 'layout', layout(900));
    expect(plain(textOf(node(heading())))).toBe(title);
    await view.unmount();
  });

  it('facts wrap between them: each has its mark before it, and the row is shifted by one and cut there', async () => {
    const { rntl, wrap } = harness();
    const { FactLine, Text } = ui();
    const spoken = 'Ведёт Анна Петрова · Записано: 2';
    const view = await rntl.render(
      wrap(<FactLine facts={['Ведёт Анна Петрова', null, <Text key="seats" color="redText">Записано: 2</Text>, '']} accessibilityLabel={spoken} testID="facts" />),
    );
    const line = node(view.getByTestId('facts'));
    expect(texts(line)).toEqual(['Ведёт Анна Петрова', 'Записано: 2']);
    expect(textOf(line)).not.toContain('·');
    expect([line.props.accessible, line.props.accessibilityLabel]).toEqual([true, spoken]);
    expect(flattenStyle(line.props.style).overflow).toBe('hidden');
    const row = line.children[0] as HostNode;
    const [first] = row.children as HostNode[];
    const mark = first!.children[0] as HostNode;
    expect(flattenStyle(row.props.style)).toMatchObject({ flexWrap: 'wrap', marginLeft: -Number(flattenStyle(mark.props.style).width) });
    // A fact longer than the line wraps inside itself.
    expect(flattenStyle(first!.props.style).maxWidth).toBe('100%');
    await view.unmount();
  });

  it('the subtitle of a screen and the caption of a row are such lines', async () => {
    const { rntl, wrap } = harness();
    const { ListRow, ScreenHeader } = ui();
    const subtitle = 'сб, 19 декабря, 16:00\u00a0· занято\u00a05\u00a0из\u00a06\u00a0· Ведут: вы, Игорь\u00a0Соколов';
    const journal = 'Открытое занятие · Итоги закрыты автоматически: не решил — 1, не успел — 9, отметка — 2';
    const view = await rntl.render(
      wrap(
        <>
          <ScreenHeader title="Математика" subtitle={subtitle} testID="header" />
          <ListRow title="Математика" subtitle="сб, 19 декабря, 16:00 · пока никто не записался" subtitleLines={2} onPress={noop} testID="row" />
          <ListRow title="Математика" subtitle="сегодня · 3 ученика" testID="one-line" />
          <ListRow title="Журнал" subtitle={journal} subtitleLines={2} testID="sentence" />
        </>,
      ),
    );
    expect(texts(node(view.getByTestId('header')))).toEqual(['Математика', 'сб, 19 декабря, 16:00', 'занято 5 из 6', 'Ведут: вы, Игорь Соколов']);
    expect(view.getByLabelText(subtitle)).toBeTruthy();
    expect(texts(node(view.getByTestId('row')))).toEqual(['Математика', 'сб, 19 декабря, 16:00', 'пока никто не записался']);
    // The ear gets the caption as it came; a caption of one line has nowhere to wrap.
    expect(view.getByTestId('row').props.accessibilityLabel).toBe('Математика. сб, 19 декабря, 16:00 · пока никто не записался');
    expect(texts(node(view.getByTestId('one-line')))).toEqual(['Математика', 'сегодня · 3 ученика']);
    // A sentence is no fact: the caption of the journal keeps its two lines.
    expect(texts(node(view.getByTestId('sentence')))).toEqual(['Журнал', journal]);
    await view.unmount();
  });

  it('a sheet does the same, and may say under its title what it is about', async () => {
    const { rntl, wrap } = harness();
    const { ActionSheet } = require('@/components/action-sheet') as typeof import('@/components/action-sheet');
    const title = 'Индивидуальное · Квадратные функции';
    const menu = (subtitle?: string) => wrap(<ActionSheet visible title={title} subtitle={subtitle} actions={[]} onClose={noop} testID="menu" />);
    const view = await rntl.render(menu());
    // A phone: the two parts need 327 points of the 302 beside the button.
    expect(textOf(node(view.getByRole('header')))).toBe('Индивидуальное\nКвадратные функции');
    expect(view.getByRole('header').props.accessibilityLabel).toBe(title);
    await view.rerender(menu('Илья Смирнов · до среды'));
    expect(plain(String(view.getByRole('header').props.accessibilityLabel))).toBe(`${title}, Илья Смирнов · до среды`);
    expect(texts(node(view.getByTestId('menu', { includeHiddenElements: true })))).toEqual(expect.arrayContaining(['Илья Смирнов', 'до среды']));
    await view.unmount();
  });
});

describe('the tile of a number', () => {
  it('«не успел» and «проверяется» have a look, and one tile shows one thing', async () => {
    const { rntl, wrap } = harness();
    const { NumberTile } = ui();
    const view = await rntl.render(
      wrap(
        <>
          <NumberTile label="1" status="RED" busy skipped waiting testID="busy" />
          <NumberTile label="2" status="GREEN" skipped waiting testID="green" />
          <NumberTile label="3" status={null} skipped waiting testID="skipped" />
          <NumberTile label="4" status={null} waiting testID="waiting" />
          <NumberTile label="5" status={null} testID="none" />
        </>,
      ),
    );
    const { lightTheme } = require('@/theme') as typeof import('@/theme');
    const tile = (id: string) => {
      const box = node(view.getByTestId(id));
      const style = flattenStyle(box.props.style);
      return {
        fill: style.backgroundColor,
        air: style.paddingHorizontal,
        ring: all(box, (entry) => entry.props.accessibilityRole === 'progressbar').length,
        mark: all(box, (entry) => /^RNSVGSvgView/.test(entry.type)).length,
        outline: all(box, (entry) => flattenStyle(entry.props.style).position === 'absolute').length,
      };
    };
    const neutral = lightTheme.status.none.bg;
    expect(tile('busy')).toMatchObject({ fill: neutral, ring: 1, mark: 0, outline: 0 });
    expect(tile('green')).toMatchObject({ fill: lightTheme.status.GREEN.bg, ring: 0, mark: 1, outline: 0 });
    expect(tile('skipped')).toMatchObject({ fill: neutral, ring: 0, mark: 1, outline: 0 });
    expect(tile('waiting')).toMatchObject({ fill: neutral, ring: 0, mark: 0, outline: 1 });
    expect(tile('none')).toMatchObject({ fill: neutral, ring: 0, mark: 0, outline: 0 });
    // A tile is as wide with one mark as with another.
    expect(new Set(['busy', 'green', 'skipped'].map((id) => tile(id).air)).size).toBe(1);
    await view.unmount();
  });
});

describe('photos a teacher reads', () => {
  it('are whole and from the file itself; a shot on its side gets a wide frame of the same height', async () => {
    const { rntl, wrap } = harness();
    const { PhotoGrid } = require('@/components/files') as typeof import('@/components/files');
    const open = jest.fn();
    const photo = (key: string) => ({ key, fileId: `file_${key}`, name: `IMG_${key}.jpg` });
    const view = await rntl.render(wrap(<PhotoGrid size="reading" photos={[photo('1')]} onOpen={open} testID="photos" />));
    const frame = () => flattenStyle(view.getByLabelText('Открыть фото 1 из 1, IMG_1.jpg').props.style);
    const image = () => all(node(view.getByTestId('photos')), (entry) => entry.props.contentFit !== undefined)[0]!;
    expect(image().props.contentFit).toBe('contain');
    expect(JSON.stringify(image().props.source)).not.toContain('thumb');
    const { height, aspectRatio } = frame();
    expect(aspectRatio).toBe(3 / 4);
    await rntl.act(async () => (image().props.onLoad as (event: unknown) => void)({ nativeEvent: { source: { width: 4000, height: 3000 } }, source: { width: 4000, height: 3000 } }));
    expect(frame()).toMatchObject({ height, aspectRatio: 4 / 3 });

    await view.rerender(wrap(<PhotoGrid size="reading" photos={['1', '2', '3'].map(photo)} onOpen={open} testID="photos" />));
    await rntl.fireEvent.press(view.getByLabelText('Открыть фото 2 из 3, IMG_2.jpg'));
    expect(open).toHaveBeenCalledWith(1);
    await view.unmount();
  });
});

describe('a notice that only tells', () => {
  it('is no alarm: a neutral fill, no role of an alert, and it is still heard', async () => {
    const { rntl, wrap } = harness();
    const { AccessibilityInfo, Platform } = require('react-native') as typeof import('react-native');
    const spoken = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(noop);
    const { BottomSheet, Notice } = ui();
    const { lightTheme } = require('@/theme') as typeof import('@/theme');
    const notice = <Notice tone="neutral" title="Набор прежний" text="ИИ не понял просьбу" onDismiss={noop} dismissLabel="Закрыть" testID="notice" />;
    const view = await rntl.render(wrap(notice));
    const box = view.getByTestId('notice');
    expect([box.props.accessibilityRole, box.props.accessibilityLiveRegion]).toEqual([undefined, 'polite']);
    expect(flattenStyle(box.props.style).backgroundColor).toBe(lightTheme.colors.soft2);
    if (Platform.OS === 'ios') expect(spoken).toHaveBeenCalledWith('Набор прежний. ИИ не понял просьбу', { queue: true });
    // On the glass of a sheet the soft fill has no edge.
    await view.rerender(
      wrap(
        <BottomSheet visible title="Набор" closeLabel="Закрыть окно" onClose={noop}>
          {notice}
        </BottomSheet>,
      ),
    );
    expect(flattenStyle(view.getByTestId('notice').props.style)).toMatchObject({ backgroundColor: lightTheme.colors.cardBg, borderColor: lightTheme.colors.line });
    spoken.mockRestore();
    await view.unmount();
  });
});

describe('the card of a number to pick', () => {
  it('says its level when the code has one', async () => {
    const { rntl, wrap } = harness();
    const { NumberSelectCard } = require('@/components/number-select-card') as typeof import('@/components/number-select-card');
    const card = (number: string) => wrap(<NumberSelectCard number={number} selected={false} conditionLatex={null} onToggle={noop} testID="card" />);
    const view = await rntl.render(card('023001'));
    expect(view.getByText('уровень 3')).toBeTruthy();
    expect(view.getByTestId('card').props.accessibilityLabel).toContain('уровень 3');
    for (const number of ['118', '010210']) {
      await view.rerender(card(number));
      expect(view.queryByText(/уровень/)).toBeNull();
    }
    await view.unmount();
  });
});

describe('the footer pinned above the dock', () => {
  it('is known to the window of a call by its height, while its screen is the one in front', async () => {
    jest.resetModules();
    const { createContext, use } = require('react') as typeof import('react');
    const Front = createContext(true);
    jest.doMock('@/ui/internal/close-on-blur', () => ({ useCloseOnBlur: noop, useNavigationFocused: () => use(Front) }));
    const { rntl, wrap } = harness();
    const { DockInsetProvider, Screen, Text, usePinnedFooterInset } = ui();
    function Window() {
      return <Text testID="room">{String(usePinnedFooterInset())}</Text>;
    }
    const page = ({ front = true, footer = true, next = false }: { front?: boolean; footer?: boolean; next?: boolean }) =>
      wrap(
        <DockInsetProvider inset={114}>
          <Window />
          <Front value={front}>
            <Screen footer={footer ? <Text testID="send">Сдать фото</Text> : undefined}>{null}</Screen>
          </Front>
          {next ? <Screen footer={<Text testID="next">Готово</Text>}>{null}</Screen> : null}
        </DockInsetProvider>,
      );
    const view = await rntl.render(page({}));
    const room = () => textOf(node(view.getByTestId('room')));
    const measure = (id: string, height: number) => {
      let box: HostNode | null = node(view.getByTestId(id));
      while (box && typeof box.props.onLayout !== 'function') box = box.parent;
      return rntl.fireEvent(box as never, 'layout', layout(402, height));
    };
    expect(room()).toBe('0');
    // 12 over the button, 52 of it, 12 under it — and the room for the dock, which is not counted.
    await measure('send', 76 + 114);
    expect(room()).toBe('76');
    // Another screen comes over it: it stays mounted and says nothing any more, what the new one has said stays.
    await view.rerender(page({ next: true }));
    await measure('next', 60 + 114);
    await view.rerender(page({ next: true, front: false }));
    expect(room()).toBe('60');
    await view.rerender(page({ front: false }));
    expect(room()).toBe('0');
    await view.rerender(page({}));
    expect(room()).toBe('76');
    await view.rerender(page({ footer: false }));
    expect(room()).toBe('0');
    await view.unmount();
    jest.dontMock('@/ui/internal/close-on-blur');
  });
});
