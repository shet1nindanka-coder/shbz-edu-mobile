// The header row of a lesson (docs/spec/96-sync-contract.md R2): «Доска» · «Видеозвонок» (· a third action on a tablet).
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { type ReactElement } from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';

import { useLessonHeaderActions, type LessonHeaderActionsInput } from '@/components/lesson-call-button';
import { ThemeProvider } from '@/theme';

let mockCallButton: ReactElement | null = null;
jest.mock('@/components/lesson-call-button/use-lesson-call-button', () => ({ useLessonCallButton: () => mockCallButton }));

const BOARD = <Text>Доска</Text>;
const CALL = <Text>Видеозвонок</Text>;
const FINISH = <Text>Завершить занятие</Text>;

function Header(input: LessonHeaderActionsInput) {
  return useLessonHeaderActions({ ...input, testID: 'actions' });
}

/** The row on a window of this width and OS font scale: what stands in it, and how; null = no row at all. */
async function row(input: { board?: boolean; call?: boolean; trailing?: boolean }, { width = 390, fontScale = 1 } = {}) {
  const window = { width, height: 844, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
  mockCallButton = input.call ? CALL : null;
  const screen = await render(
    <ThemeProvider mode="light">
      <Header board={input.board ? BOARD : null} call={null} trailing={input.trailing ? FINISH : null} />
    </ThemeProvider>,
  );
  const actions = screen.queryByTestId('actions');
  const result = actions && {
    texts: ['Доска', 'Видеозвонок', 'Завершить занятие'].filter((text) => screen.queryByText(text) !== null),
    direction: StyleSheet.flatten(actions.props.style).flexDirection ?? 'column',
  };
  await screen.unmount();
  return result;
}

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
afterEach(() => Dimensions.set(initial));

describe('useLessonHeaderActions', () => {
  it('no button — no row, so the header keeps no empty line', async () => {
    expect(await row({})).toBeNull();
    expect(await row({}, { width: 1024 })).toBeNull();
    // A phone keeps the action of the moment on the page.
    expect(await row({ trailing: true })).toBeNull();
  });

  it('a phone: side by side, one under the other with a large font, one alone fills the row', async () => {
    expect(await row({ board: true, call: true, trailing: true })).toEqual({ texts: ['Доска', 'Видеозвонок'], direction: 'row' });
    expect(await row({ board: true, call: true }, { fontScale: 1.3 })).toEqual({ texts: ['Доска', 'Видеозвонок'], direction: 'column' });
    expect(await row({ board: true })).toEqual({ texts: ['Доска'], direction: 'column' });
    expect(await row({ call: true })).toEqual({ texts: ['Видеозвонок'], direction: 'column' });
  });

  it('a tablet: everything inline', async () => {
    expect(await row({ board: true, call: true, trailing: true }, { width: 1024, fontScale: 1.3 })).toEqual({
      texts: ['Доска', 'Видеозвонок', 'Завершить занятие'],
      direction: 'row',
    });
    expect(await row({ trailing: true }, { width: 1024 })).toEqual({ texts: ['Завершить занятие'], direction: 'row' });
  });
});
