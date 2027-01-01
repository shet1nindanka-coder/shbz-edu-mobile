// The shared layer of the sync of 23.12.2026 (96 §7 WP-7) on the native tree: the guard of a dialog's backdrop,
// «⋯» and its sheet, the busy marks, the room of a floating window, the formulas of an AI text, the failed photo.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { ReactElement } from 'react';

import type { HostNode } from './support/tree';
import { walk } from './support/tree';

function harness() {
  const rntl = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  const { ThemeProvider } = require('@/theme') as typeof import('@/theme');
  const { I18nProvider } = require('@/i18n') as typeof import('@/i18n');
  const { SafeAreaProvider } = require('react-native-safe-area-context') as typeof import('react-native-safe-area-context');
  const { createMockFileService, FileServiceProvider } = require('@/services/files') as typeof import('@/services/files');
  const files = createMockFileService({ latencyMs: 0 });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, right: 0, bottom: 34, left: 0 } };
  const wrap = (node: ReactElement) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider mode="light">
        <I18nProvider locale="ru" onChangeLocale={() => undefined}>
          <FileServiceProvider service={files}>{node}</FileServiceProvider>
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { rntl, wrap };
}

const root = (view: { container: unknown }) => view.container as HostNode;

function find(node: HostNode, test: (candidate: HostNode) => boolean): HostNode | null {
  let found: HostNode | null = null;
  walk(node, (candidate) => {
    if (!found && test(candidate)) found = candidate;
  });
  return found;
}

afterEach(() => {
  jest.useRealTimers();
});

describe('the backdrop of a dialog', () => {
  it('ignores the second tap of a double tap (400 ms); «Отмена» works at once', async () => {
    jest.useFakeTimers();
    const { rntl, wrap } = harness();
    const { Dialog } = require('@/ui') as typeof import('@/ui');
    const onCancel = jest.fn();
    const dialog = (visible: boolean) =>
      wrap(<Dialog visible={visible} title="Удалить?" confirmLabel="Удалить" cancelLabel="Отмена" closeLabel="Закрыть" onConfirm={() => undefined} onCancel={onCancel} />);
    const view = await rntl.render(dialog(false));
    const pass = (ms: number) => rntl.act(async () => jest.advanceTimersByTime(ms));

    for (const opening of [1, 2]) {
      onCancel.mockClear();
      await view.rerender(dialog(true));
      await pass(200);
      await rntl.fireEvent.press(view.getByLabelText('Закрыть', { includeHiddenElements: true }));
      expect({ opening, calls: onCancel.mock.calls.length }).toEqual({ opening, calls: 0 });
      await pass(250);
      await rntl.fireEvent.press(view.getByLabelText('Закрыть', { includeHiddenElements: true }));
      expect({ opening, calls: onCancel.mock.calls.length }).toEqual({ opening, calls: 1 });
      await view.rerender(dialog(false));
      await pass(1000);
    }

    await view.rerender(dialog(true));
    await rntl.fireEvent.press(view.getByText('Отмена'));
    expect(onCancel).toHaveBeenCalledTimes(2);
    await view.unmount();
  });

  // Мария, round 10: a double tap on a row of the schedule opened the window and closed it at once.
  it('of every sheet does the same; its ✕ closes it from the first frame', async () => {
    jest.useFakeTimers();
    const { rntl, wrap } = harness();
    const { BottomSheet, Text } = require('@/ui') as typeof import('@/ui');
    const onClose = jest.fn();
    const view = await rntl.render(
      wrap(
        <BottomSheet visible onClose={onClose} closeLabel="Закрыть" title="Занятие">
          <Text>Номер</Text>
        </BottomSheet>,
      ),
    );
    const [backdrop, cross] = view.getAllByLabelText('Закрыть', { includeHiddenElements: true });
    await rntl.fireEvent.press(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(0);
    await rntl.fireEvent.press(cross!);
    expect(onClose).toHaveBeenCalledTimes(1);
    await rntl.act(async () => jest.advanceTimersByTime(450));
    await rntl.fireEvent.press(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(2);
    await view.unmount();
  });
});

describe('«⋯»', () => {
  it('the button names what it is about, and while the action runs it is busy and cannot be pressed', async () => {
    const { rntl, wrap } = harness();
    const { MoreButton } = require('@/components/action-sheet') as typeof import('@/components/action-sheet');
    const onPress = jest.fn();
    const view = await rntl.render(wrap(<MoreButton name="№ 010203" onPress={onPress} testID="more" />));
    expect(view.getByLabelText('Ещё действия: № 010203')).toBeTruthy();
    await rntl.fireEvent.press(view.getByTestId('more'));
    expect(onPress).toHaveBeenCalledTimes(1);

    await view.rerender(wrap(<MoreButton label="Ещё действия с занятием" busy onPress={onPress} testID="more" />));
    const button = view.getByTestId('more');
    expect(button.props.accessibilityLabel).toBe('Ещё действия с занятием');
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(find(button as unknown as HostNode, (node) => node.props.accessibilityRole === 'progressbar')).not.toBeNull();
    await rntl.fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  it('an unavailable action says why, does not close the sheet, and its reason is not dimmed', async () => {
    const { rntl, wrap } = harness();
    const { ActionSheet } = require('@/components/action-sheet') as typeof import('@/components/action-sheet');
    const onClose = jest.fn();
    const onDelete = jest.fn();
    const reason = 'Удалить может только Анна Петрова';
    const view = await rntl.render(
      wrap(
        <ActionSheet
          visible
          title="Занятие"
          onClose={onClose}
          actions={[
            { key: 'pdf', label: 'Скачать PDF', icon: 'download', onPress: () => undefined, reason: 'не показывается у доступного' },
            { key: 'delete', label: 'Удалить', icon: 'trash', tone: 'danger', disabled: true, reason, onPress: onDelete },
          ]}
          testID="menu"
        />,
      ),
    );
    expect(view.queryByText('не показывается у доступного')).toBeNull();
    const row = view.getByTestId('menu-delete');
    expect(row.props.accessibilityLabel).toBe(`Удалить. ${reason}`);
    await rntl.fireEvent.press(row);
    expect(onDelete).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    // Only the action is faded: neither the reason nor anything around it has an opacity of its own.
    const { StyleSheet } = require('react-native') as typeof import('react-native');
    const opacityOf = (node: HostNode | null): number => (StyleSheet.flatten(node?.props.style as never) as { opacity?: number } | undefined)?.opacity ?? 1;
    for (let node = view.getByText(reason) as unknown as HostNode | null; node; node = node.parent as HostNode | null) {
      expect(opacityOf(node)).toBe(1);
      if (node.props.testID === 'menu-delete') break;
    }
    expect(opacityOf(view.getByText('Удалить') as unknown as HostNode)).toBe(0.5);
    // Whatever the cause is, it takes one line (owner 24.12.2026, 99 §6.5).
    expect((view.getByText(reason) as unknown as HostNode).props.numberOfLines).toBe(1);
    await view.unmount();
  });

  it('a cause that names the action stands in place of the label: one line, not dimmed, the label is spoken before it', async () => {
    const { rntl, wrap } = harness();
    const { ActionSheet } = require('@/components/action-sheet') as typeof import('@/components/action-sheet');
    const { StyleSheet } = require('react-native') as typeof import('react-native');
    const onDelete = jest.fn();
    const disabledLabel = 'Удалить может только Анна Петрова';
    const actions = (disabled: boolean) => [
      { key: 'delete', label: 'Удалить занятие', icon: 'trash' as const, tone: 'danger' as const, disabled, disabledLabel, reason: 'не показывается рядом', onPress: onDelete },
    ];
    const view = await rntl.render(wrap(<ActionSheet visible title="Занятие" onClose={() => undefined} actions={actions(true)} testID="menu" />));
    const row = view.getByTestId('menu-delete');
    expect(row.props.accessibilityLabel).toBe(`Удалить занятие. ${disabledLabel}`);
    expect(row.props.accessibilityState).toMatchObject({ disabled: true });
    expect(view.queryByText('Удалить занятие')).toBeNull();
    expect(view.queryByText('не показывается рядом')).toBeNull();
    const text = view.getByText(disabledLabel) as unknown as HostNode;
    expect(text.props.numberOfLines).toBe(1);
    expect((StyleSheet.flatten(text.props.style as never) as { opacity?: number }).opacity).toBeUndefined();
    await rntl.fireEvent.press(row);
    expect(onDelete).not.toHaveBeenCalled();

    // Available again, the row is its own name.
    await view.rerender(wrap(<ActionSheet visible title="Занятие" onClose={() => undefined} actions={actions(false)} testID="menu" />));
    expect(view.queryByText(disabledLabel)).toBeNull();
    expect(view.getByTestId('menu-delete').props.accessibilityLabel).toBe('Удалить занятие');
    await view.unmount();
  });
});

describe('the room of a floating window', () => {
  it('every screen gets it at the bottom, on top of its own, and gives it back', async () => {
    const { rntl, wrap } = harness();
    const { Screen, Text, setFloatingInset } = require('@/ui') as typeof import('@/ui');
    const { StyleSheet } = require('react-native') as typeof import('react-native');
    const view = await rntl.render(
      wrap(
        <Screen contentContainerStyle={{ gap: 7 }}>
          <Text>Расписание</Text>
        </Screen>,
      ),
    );
    const bottomRoom = (): number => {
      const box = find(root(view), (node) => (StyleSheet.flatten(node.props.style as never) as { gap?: number } | undefined)?.gap === 7);
      return (StyleSheet.flatten(box!.props.style as never) as { paddingBottom: number }).paddingBottom;
    };
    const own = bottomRoom();
    await rntl.act(async () => setFloatingInset(258));
    expect(bottomRoom()).toBe(own + 258);
    await rntl.act(async () => setFloatingInset(0));
    expect(bottomRoom()).toBe(own);
    await view.unmount();
  });
});

describe('a text of the AI', () => {
  it('is native text without a formula and one typeset document with one; the reader hears the source', async () => {
    const { rntl, wrap } = harness();
    const { MathInlineText } = require('@/components/math') as typeof import('@/components/math');
    const view = await rntl.render(wrap(<MathInlineText value="Знак потерян: 5$ и 10$" variant="small" color="textMuted" testID="ai" />));
    expect(view.getByText('Знак потерян: 5$ и 10$')).toBeTruthy();

    const source = 'Распознано: $\\frac{3}{4}$';
    await view.rerender(wrap(<MathInlineText value={source} variant="small" testID="ai" />));
    expect(view.queryByText(source)).toBeNull();
    const box = view.getByTestId('ai');
    expect(box.props.accessibilityLabel).toBe(source);
    // A press on the document belongs to the row around it (the tap that unfolds a long answer).
    const { StyleSheet } = require('react-native') as typeof import('react-native');
    const shield = (box as unknown as HostNode).parent as HostNode;
    expect((StyleSheet.flatten(shield.props.style as never) as { pointerEvents?: string }).pointerEvents).toBe('none');
    await view.unmount();
  });
});

describe('a photo that was not sent', () => {
  it('is one of the set: it opens while the phone has it, says that it is not loaded, and its ✕ names its place', async () => {
    const { rntl, wrap } = harness();
    const { PhotoGrid } = require('@/components/files') as typeof import('@/components/files');
    const onOpen = jest.fn();
    const onRemove = jest.fn();
    const photos = [
      { key: 'p1', fileId: 'file_1', name: 'a.jpg', localUri: 'file:///a.jpg' },
      { key: 'p2', fileId: '', name: 'b.jpg', localUri: 'file:///b.jpg', failed: true },
    ];
    const view = await rntl.render(wrap(<PhotoGrid photos={photos} onOpen={onOpen} onRemove={onRemove} />));
    expect(view.getByLabelText('Открыть фото 1 из 2, a.jpg')).toBeTruthy();
    await rntl.fireEvent.press(view.getByLabelText('Открыть фото 2 из 2, b.jpg, не загружено'));
    expect(onOpen.mock.calls).toEqual([[1]]);
    expect(view.getByLabelText('Удалить фото 1 из 2, a.jpg')).toBeTruthy();
    await rntl.fireEvent.press(view.getByLabelText('Удалить фото 2 из 2, b.jpg'));
    expect(onRemove).toHaveBeenCalledWith(photos[1], 1);
    await view.unmount();
  });

  it('cannot be opened when the phone has no picture of it either', async () => {
    const { rntl, wrap } = harness();
    const { PhotoGrid } = require('@/components/files') as typeof import('@/components/files');
    const onRemove = jest.fn();
    const photos = [
      { key: 'p1', fileId: 'file_1', name: 'a.jpg', localUri: 'file:///a.jpg' },
      { key: 'p2', fileId: '', name: 'b.jpg', failed: true },
    ];
    const view = await rntl.render(wrap(<PhotoGrid photos={photos} onOpen={() => undefined} onRemove={onRemove} />));
    expect(view.getAllByRole('imagebutton')).toHaveLength(1);
    expect(view.getByLabelText('Фото 2 из 2, b.jpg, не загружено')).toBeTruthy();
    await rntl.fireEvent.press(view.getByLabelText('Удалить фото 2 из 2, b.jpg'));
    expect(onRemove).toHaveBeenCalledWith(photos[1], 1);
    await view.unmount();
  });
});
