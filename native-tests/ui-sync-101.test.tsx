// The shared layer of the sync of 01.01.2027 (101 §10) on the native tree: a window that leaves takes no press, one that only an answer closes shows no way out,
// a mark is not switched off while it is being saved, the counter of the bell, and whether a native window is open.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { ReactElement } from 'react';

import type { HostNode } from './support/tree';
import { walk } from './support/tree';

function harness() {
  const rntl = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  const { ThemeProvider } = require('@/theme') as typeof import('@/theme');
  const { I18nProvider } = require('@/i18n') as typeof import('@/i18n');
  const { SafeAreaProvider } = require('react-native-safe-area-context') as typeof import('react-native-safe-area-context');
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, right: 0, bottom: 34, left: 0 } };
  const wrap = (node: ReactElement) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider mode="light">
        <I18nProvider locale="ru" onChangeLocale={() => undefined}>
          {node}
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { rntl, wrap };
}

const root = (view: { container: unknown }) => view.container as HostNode;
const styleOf = (node: HostNode): Record<string, unknown> => {
  const { StyleSheet } = require('react-native') as typeof import('react-native');
  return (StyleSheet.flatten(node.props.style as never) ?? {}) as Record<string, unknown>;
};
/** Whether something in the tree lets no touch through to what is in it. */
function isDeaf(node: HostNode): boolean {
  let deaf = false;
  walk(node, (candidate) => {
    if (styleOf(candidate).pointerEvents === 'none' && styleOf(candidate).flex === 1) deaf = true;
  });
  return deaf;
}

afterEach(() => {
  jest.useRealTimers();
});

describe('BottomSheet', () => {
  it('on its way out it takes no press: the second tap on «Удалить» does nothing', async () => {
    jest.useFakeTimers();
    const { rntl, wrap } = harness();
    const { BottomSheet, Button } = require('@/ui') as typeof import('@/ui');
    const onPress = jest.fn();
    const sheet = (visible: boolean) =>
      wrap(
        <BottomSheet visible={visible} onClose={() => undefined} closeLabel="Закрыть" title="Удалить?">
          <Button label="Удалить" onPress={onPress} />
        </BottomSheet>,
      );
    const view = await rntl.render(sheet(true));
    expect(isDeaf(root(view))).toBe(false);
    await rntl.fireEvent.press(view.getByText('Удалить'));
    expect(onPress).toHaveBeenCalledTimes(1);
    await view.rerender(sheet(false));
    const leaving = view.queryByText('Удалить', { includeHiddenElements: true });
    // Still there for 160 ms — and deaf.
    if (leaving) {
      expect(isDeaf(root(view))).toBe(true);
      await rntl.fireEvent.press(leaving);
    }
    expect(onPress).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  it('one that only an answer closes: no handle, no ✕ but its room, and the backdrop is no button for a screen reader', async () => {
    const { rntl, wrap } = harness();
    const { BottomSheet, Text } = require('@/ui') as typeof import('@/ui');
    const onClose = jest.fn();
    const sheet = (open: boolean) =>
      wrap(
        <BottomSheet visible onClose={onClose} closeLabel="Закрыть" title="Проверка нейросетью" dismissible={open} grabber={open} showClose={open ? true : 'room'}>
          <Text>Текст</Text>
        </BottomSheet>,
      );
    const handles = (view: { container: unknown }) => {
      const found: Record<string, unknown>[] = [];
      walk(root(view), (node) => {
        const style = styleOf(node);
        if (style.width === 36 && style.height === 4) found.push(style);
      });
      return found;
    };
    const view = await rntl.render(sheet(false));
    expect(view.queryAllByLabelText('Закрыть')).toHaveLength(0);
    // Its height stays, so nothing moves when it comes.
    expect(handles(view).map((style) => style.opacity)).toEqual([0]);
    await rntl.fireEvent.press(view.getAllByLabelText('Закрыть', { includeHiddenElements: true })[0]!);
    expect(onClose).toHaveBeenCalledTimes(0);

    // The answer could not be recorded: ✕ and the handle have come.
    await view.rerender(sheet(true));
    expect(view.queryAllByLabelText('Закрыть').length).toBeGreaterThan(0);
    expect(handles(view).map((style) => style.opacity)).toEqual([undefined]);
    await view.unmount();
  });
});

describe('StatusOptionGroup', () => {
  it('busy: it does not pale, says so, and takes the next press', async () => {
    const { rntl, wrap } = harness();
    const { StatusOptionGroup } = require('@/ui') as typeof import('@/ui');
    const onChange = jest.fn();
    const options = [
      { value: 'GREEN', label: 'решено', tone: 'GREEN' },
      { value: 'YELLOW', label: 'с ошибками', tone: 'YELLOW' },
    ] as const;
    const view = await rntl.render(wrap(<StatusOptionGroup options={options} value="YELLOW" onChange={onChange} accessibilityLabel="Отметка" busy testID="marks" />));
    const mark = view.getByTestId('marks-YELLOW');
    expect(mark.props.accessibilityState).toMatchObject({ checked: true, disabled: false, busy: true });
    expect(styleOf(view.getByTestId('marks') as unknown as HostNode).opacity).toBeUndefined();
    await rntl.fireEvent.press(view.getByTestId('marks-GREEN'));
    expect(onChange.mock.calls).toEqual([['GREEN']]);
    await view.unmount();
  });
});

describe('the counter of the bell', () => {
  it('is mounted at 0 once the list is known, so the first piece of news can jump in; before that it is not', async () => {
    const { rntl, wrap } = harness();
    const { IconButton } = require('@/ui') as typeof import('@/ui');
    const bell = (badge: number, badgeArmed?: boolean) => wrap(<IconButton icon="bell" accessibilityLabel="Уведомления" badge={badge} badgeArmed={badgeArmed} />);
    const view = await rntl.render(bell(0, false));
    expect(view.queryByText('0')).toBeNull();
    await view.rerender(bell(0, true));
    // 0 is never shown.
    expect(view.queryByText('0')).toBeNull();
    await view.rerender(bell(1, true));
    expect(view.getByText('1')).toBeTruthy();
    await view.rerender(bell(12));
    expect(view.getByText('9+')).toBeTruthy();
    await view.unmount();
  });
});

describe('useNativeWindows', () => {
  it('knows that a sheet is open, and that it has left', async () => {
    const { rntl, wrap } = harness();
    const { BottomSheet, Text, useNativeWindows } = require('@/ui') as typeof import('@/ui');
    const seen: boolean[] = [];
    function Watcher() {
      const open = useNativeWindows();
      seen.push(open);
      return <Text>{open ? 'открыто' : 'пусто'}</Text>;
    }
    const page = (first: boolean, second: boolean) =>
      wrap(
        <>
          <Watcher />
          {first ? (
            <BottomSheet visible onClose={() => undefined} closeLabel="Закрыть" title="Одно">
              <Text>А</Text>
            </BottomSheet>
          ) : null}
          {second ? (
            <BottomSheet visible onClose={() => undefined} closeLabel="Закрыть" title="Другое">
              <Text>Б</Text>
            </BottomSheet>
          ) : null}
        </>,
      );
    const view = await rntl.render(page(false, false));
    expect(view.getByText('пусто', { includeHiddenElements: true })).toBeTruthy();
    await view.rerender(page(true, true));
    expect(view.getByText('открыто', { includeHiddenElements: true })).toBeTruthy();
    await view.rerender(page(false, true));
    expect(view.getByText('открыто', { includeHiddenElements: true })).toBeTruthy();
    await view.rerender(page(false, false));
    expect(view.getByText('пусто', { includeHiddenElements: true })).toBeTruthy();
    await view.unmount();
  });
});

describe('the picker of the system', () => {
  it('counts as open from the press until the files are ready, whatever it ends with', async () => {
    const { isSystemPickerOpen } = require('@/services/photos') as typeof import('@/services/photos');
    const { whilePicking } = require('@/services/photos/system-picker') as typeof import('@/services/photos/system-picker');
    expect(isSystemPickerOpen()).toBe(false);
    let end: (value: string) => void = () => undefined;
    const first = whilePicking(() => new Promise<string>((resolve) => (end = resolve)));
    const second = whilePicking(async () => {
      throw new Error('refused');
    });
    expect(isSystemPickerOpen()).toBe(true);
    await expect(second).rejects.toThrow('refused');
    expect(isSystemPickerOpen()).toBe(true);
    end('photo');
    await expect(first).resolves.toBe('photo');
    expect(isSystemPickerOpen()).toBe(false);
  });
});
