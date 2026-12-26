// Shared pieces changed after the first walk of the test people: the number tile, the row of a homework's numbers, the card of
// a number without a statement, a broken formula, the date field, the places of a lesson.
import { afterEach, expect, it } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { Dimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NumberSelectCard } from '@/components/number-select-card';
import { NumbersOverview } from '@/components/numbers';
import { SeatsFigure } from '@/components/schedule-row-time';
import type { FocusNumber } from '@/domain/number-focus';
import { I18nProvider } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { DateTimeField, NumberTile } from '@/ui';

import { all, flattenStyle, type HostNode } from './support/tree';

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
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
const drawings = (node: unknown) => all(node as HostNode, (child) => /svg/i.test(child.type)).length;
const outlined = (node: unknown) => all(node as HostNode, (child) => flattenStyle(child.props.style).position === 'absolute' && flattenStyle(child.props.style).borderWidth === 1.5).length;

it('a tile keeps the mark of its status when it is selected; a hand-in that waits is outlined', async () => {
  const view = await render(
    wrap(
      <>
        <NumberTile label="211" status="RED" onPress={noop} testID="red" />
        <NumberTile label="211" status="RED" current onPress={noop} testID="red-current" />
        <NumberTile label="312" status={null} waiting onPress={noop} testID="waiting" />
        <NumberTile label="312" status={null} waiting current onPress={noop} testID="waiting-current" />
        <NumberTile label="312" status="GREEN" waiting onPress={noop} testID="solved" />
        <NumberTile label="312" status={null} onPress={noop} testID="plain" />
      </>,
    ),
  );
  const node = (id: string) => view.getByTestId(id);
  expect(drawings(node('red'))).toBeGreaterThan(0);
  expect(drawings(node('red-current'))).toBe(drawings(node('red')));
  // One size selected or not: the box of the two differs in its colour alone.
  const box = (id: string) => ({ ...flattenStyle(node(id).props.style), backgroundColor: null });
  expect(box('red-current')).toEqual(box('red'));
  expect(box('waiting')).toEqual(box('plain'));
  expect(['waiting', 'waiting-current', 'solved', 'plain'].map((id) => outlined(node(id)))).toEqual([1, 1, 0, 0]);
  await view.unmount();
});

it('a number solved on the open page keeps its place; the link leads only to numbers the row does not hold', async () => {
  const start: FocusNumber[] = [
    { id: 'a', number: '110', status: null },
    { id: 'b', number: '112', status: null },
    { id: 'c', number: '114', status: null },
  ];
  let solve: (id: string) => void = noop;
  function Page() {
    const [numbers, setNumbers] = useState(start);
    const [selected, setSelected] = useState('b');
    solve = (id) => setNumbers((now) => now.map((entry) => (entry.id === id ? { ...entry, status: 'GREEN' } : entry)));
    return <NumbersOverview numbers={numbers} selectedId={selected} onSelect={setSelected} testID="row" />;
  }
  const view = await render(wrap(<Page />));
  expect(view.queryByTestId('row-all')).toBeNull();
  await act(async () => solve('b'));
  expect(view.getAllByTestId(/^row-tile-/).map((tile) => tile.props.accessibilityLabel)).toEqual(['110, не отмечено', '112, решено', '114, не отмечено']);
  expect(view.queryByTestId('row-all')).toBeNull();
  await view.unmount();

  // Up to six numbers are a row of all of them (round 2): the row of seven leaves the solved ones out.
  const solved = ['116', '118', '120', '122'].map((number): FocusNumber => ({ id: number, number, status: 'GREEN' }));
  const mixed: FocusNumber[] = [...start, ...solved];
  function Longer() {
    const [selected, setSelected] = useState('a');
    return <NumbersOverview numbers={mixed} selectedId={selected} onSelect={setSelected} testID="row" />;
  }
  const longer = await render(wrap(<Longer />));
  expect(longer.queryByTestId('row-tile-116')).toBeNull();
  await fireEvent.press(longer.getByTestId('row-all'));
  // Whole numbers need no line under the title.
  expect(longer.queryByTestId('row-sheet-prefix')).toBeNull();
  await fireEvent.press(longer.getByTestId('row-sheet-116'));
  expect(longer.getByTestId('row-tile-116').props.accessibilityState).toMatchObject({ selected: true });
  await longer.unmount();
});

it('a card without a statement says so, to the ear too; one that is loading or could not be read does not', async () => {
  const NONE = 'Условия на платформе нет';
  const card = (props: Partial<Parameters<typeof NumberSelectCard>[0]>) =>
    wrap(<NumberSelectCard number="124" selected={false} onToggle={noop} testID="card" {...props} />);
  const view = await render(card({ conditionLatex: null }));
  expect(view.getByText(NONE)).toBeTruthy();
  expect(view.getByTestId('card').props.accessibilityLabel).toContain(NONE);
  await view.rerender(card({ conditionLatex: '  ' }));
  expect(view.getByText(NONE)).toBeTruthy();
  for (const props of [{ conditionLatex: undefined }, { conditionLatex: null, conditionUnread: true }, { conditionLatex: 'Решите задачу.' }]) {
    await view.rerender(card(props));
    expect(view.queryByText(NONE)).toBeNull();
  }
  await view.rerender(card({ conditionLatex: 'Найдите $\\frac{1}{x$.' }));
  expect(view.getByText('Формула записана с ошибкой')).toBeTruthy();
  expect(view.getByTestId('card').props.accessibilityLabel).toContain('Формула записана с ошибкой');
  await view.unmount();
});

it('the date field shows the weekday, and gives it up before the year where there is no room', async () => {
  const labels = { clear: 'Очистить', today: 'Сегодня', done: 'Готово', close: 'Закрыть', date: 'Дата', time: 'Время', ok: 'ОК', cancel: 'Отмена' };
  const view = await render(wrap(<DateTimeField value="2027-01-01T23:59" onChange={noop} today={() => '2026-12-26'} placeholder="Срок" labels={labels} testID="due" />));
  const text = view.getByText('пт, 01.01.2027, 23:59');
  await fireEvent(text, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 110, height: 20 } } });
  expect(view.getByText('01.01.2027, 23:59')).toBeTruthy();
  expect(view.getByTestId('due').props.accessibilityValue).toEqual({ text: 'пт, 01.01.2027, 23:59' });
  await view.unmount();
});

it('the places of a lesson are one element with words', async () => {
  const view = await render(wrap(<SeatsFigure taken={3} capacity={10} testID="seats" />));
  expect(view.getByText('3/10')).toBeTruthy();
  expect(view.getByTestId('seats').props).toMatchObject({ accessible: true, accessibilityLabel: 'Занято 3 из 10' });
  await view.unmount();
});
