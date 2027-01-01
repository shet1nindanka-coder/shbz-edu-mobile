// Shared pieces changed after the tenth walk of the test people: a topic with nothing left to give, the picked numbers of a low phone, four numbers in
// one row, the words under a broken statement, a lesson where one student has no numbers, a select that is opened from outside.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { Dimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiProvider } from '@/api';
import type { LessonBoardModel, LessonListItem } from '@/api/types';
import { LessonNumberPicker, togglePickedId, type PickerNumber, type PickerTopic } from '@/components/lesson-number-picker';
import { LessonRow, useMissingNumbers } from '@/components/lesson-row';
import { MathContent } from '@/components/math';
import { TileGrid } from '@/components/numbers';
import { PickedNumbers } from '@/components/picked-numbers';
import { I18nProvider } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { NumberTile, Select, Text } from '@/ui';

import { all, flattenStyle, textOf, type HostNode } from './support/tree';

// A row of a lesson asks who looks at it; there is no session here.
let mockRole: string | null = null;
jest.mock('@/providers/session-provider', () => ({ ...(jest.requireActual('@/providers/session-provider') as object), useViewerRole: () => mockRole }));
jest.mock('@/providers', () => ({ ...(jest.requireActual('@/providers') as object), useRole: () => 'TEACHER' }));

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const setWindow = (width: number, height: number, fontScale = 1) => {
  const window = { width, height, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
};
afterEach(() => {
  mockRole = null;
  Dimensions.set(initial);
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 59, right: 0, bottom: 34, left: 0 } };
const wrap = (child: ReactNode, api: unknown = {}) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider mode="light">
      <I18nProvider locale="ru" onChangeLocale={() => undefined}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
          <ApiProvider client={api as never}>{child}</ApiProvider>
        </QueryClientProvider>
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

describe('a topic with nothing left to give (Анна)', () => {
  const number = (id: string, more: Partial<PickerNumber> = {}): PickerNumber => ({ id, number: id, status: null, ...more });
  const topic = (id: string, list: PickerNumber[]): PickerTopic => ({ id, title: id, totalNumbers: list.length, conditionsLoaded: true, numbers: list });
  const TOPICS = [
    topic('Линейные', [number('011001', { given: true }), number('012001', { given: true }), number('011003', { status: 'GREEN', counted: true })]),
    topic('Квадратные', [number('021001'), number('021002', { given: true })]),
    topic('Дроби', [number('031001', { status: 'GREEN', counted: true })]),
  ];
  function Form({ topicId, layout: kind }: { topicId: string; layout: 'inline' | 'list' }) {
    const [picked, setPicked] = useState<readonly string[]>([]);
    return <LessonNumberPicker key={topicId} layout={kind} topics={TOPICS} initialTopicId={topicId} selectedIds={picked} onToggle={(id) => setPicked((current) => togglePickedId(current, id))} testID="add" />;
  }

  it('says so, and the numbers he has already are open under it; a pick and a fold closed by hand change neither', async () => {
    const view = await render(wrap(<Form topicId="Линейные" layout="inline" />));
    const cards = () => idsOf(view.getByTestId('add-list'), /^add-number-\d+$/).map((id) => id.slice('add-number-'.length));
    const line = () => view.queryByTestId('add-none-free');
    expect(textOf(node(line()))).toBe('Свободных номеров в теме нет');
    expect(cards()).toEqual(['011001', '012001']);
    await fireEvent.press(view.getByTestId('add-number-011001'));
    expect(line()).not.toBeNull();
    await fireEvent.press(view.getByTestId('add-given-toggle'));
    // What is picked is never out of sight; the rest is folded.
    expect(cards()).toEqual(['011001']);
    await fireEvent.press(view.getByTestId('add-number-011001'));
    expect(cards()).toEqual([]);
    expect(line()).not.toBeNull();
    // Of one level of the topic the sentence would not be true, and its cards are still seen.
    await fireEvent.press(view.getByLabelText('уровень 2'));
    expect(line()).toBeNull();
    expect(cards()).toEqual(['012001']);
    await view.unmount();
  });

  it('is not said where something is left, or everything is counted; the list of a page says it as well', async () => {
    const some = await render(wrap(<Form topicId="Квадратные" layout="inline" />));
    expect(some.queryByTestId('add-none-free')).toBeNull();
    expect(idsOf(some.getByTestId('add-list'), /^add-number-/)).toEqual(['add-number-021001']);
    await some.unmount();
    const counted = await render(wrap(<Form topicId="Дроби" layout="inline" />));
    expect(counted.queryByTestId('add-none-free')).toBeNull();
    expect(counted.getByTestId('add-all-counted')).toBeTruthy();
    await counted.unmount();
    const page = await render(wrap(<Form topicId="Линейные" layout="list" />));
    expect(page.getByTestId('add-none-free')).toBeTruthy();
    await page.unmount();
  });
});

describe('the numbers picked on a low phone (the companion, Анна)', () => {
  const numbers = ['111', '112', '113', '114', '115'].map((number) => ({ id: number, number }));
  const heightAt = async (width: number, height: number, fontScale = 1) => {
    setWindow(width, height, fontScale);
    const view = await render(wrap(<PickedNumbers numbers={numbers} onRemove={noop} testID="picked" />));
    const { maxHeight } = flattenStyle(node(view.getByTestId('picked')).props.style);
    expect(idsOf(view.getByTestId('picked'), /^picked-\d+$/)).toHaveLength(5);
    await view.unmount();
    return maxHeight;
  };

  it('take one line and the edge of the next; two where the window is high, or wide', async () => {
    expect(await heightAt(360, 640)).toBe(60);
    expect(await heightAt(375, 667)).toBe(60);
    expect(await heightAt(390, 844)).toBe(104);
    // The text is larger, and the window holds as little as a low one.
    expect(await heightAt(390, 844, 1.3)).toBe(60);
    expect(await heightAt(1180, 690)).toBe(104);
  });
});

describe('four numbers of one set (the companion)', () => {
  const grid = (count: number, props: { columns?: 2 | 3 | 4 } = {}) => (
    <View testID="grid">
      <TileGrid {...props}>
        {Array.from({ length: count }, (_, index) => (
          <NumberTile key={index} label={`20${index}`} status={null} onPress={noop} testID={`tile-${index}`} />
        ))}
      </TileGrid>
    </View>
  );
  const widths = (root: unknown) => [...new Set(all(node(root), (child) => /%$/.test(String(flattenStyle(child.props.style).width ?? ''))).map((child) => flattenStyle(child.props.style).width))];

  it('are one row of a phone, wherever they stand; three, five and a narrow box keep three to a row', async () => {
    setWindow(390, 844);
    const view = await render(wrap(grid(4)));
    expect(widths(view.getByTestId('grid'))).toEqual(['25%']);
    const box = all(node(view.getByTestId('grid')), (child) => child.props.onLayout !== undefined && flattenStyle(child.props.style).flexWrap === 'wrap')[0]!;
    await fireEvent(box as never, 'layout', layout(254));
    expect(widths(view.getByTestId('grid'))).toEqual(['33.333%']);
    // Its rows hang over the edge by half a gap on each side: 318 is what has to be left.
    await fireEvent(box as never, 'layout', layout(325));
    expect(widths(view.getByTestId('grid'))).toEqual(['33.333%']);
    await fireEvent(box as never, 'layout', layout(326));
    expect(widths(view.getByTestId('grid'))).toEqual(['25%']);
    for (const count of [3, 5, 6]) {
      await view.rerender(wrap(grid(count)));
      expect(widths(view.getByTestId('grid'))).toEqual(['33.333%']);
    }
    await view.rerender(wrap(grid(4, { columns: 2 })));
    expect(widths(view.getByTestId('grid'))).toEqual(['50%']);
    await view.unmount();
    setWindow(360, 640);
    const small = await render(wrap(grid(4)));
    expect(widths(small.getByTestId('grid'))).toEqual(['33.333%']);
    await small.unmount();
  });
});

describe('a lesson where one of the students has no numbers (Анна)', () => {
  const DAY = 24 * 60 * 60_000;
  const lesson = (id: string, inDays: number, more: Partial<LessonListItem> = {}): LessonListItem => ({
    id,
    title: 'Математика',
    autoTitle: true,
    nameNearTime: 'Математика',
    status: 'PLANNED',
    durationMinutes: 60,
    createdAt: new Date(Date.now() - DAY).toISOString(),
    startsAt: new Date(Date.now() + inDays * DAY).toISOString(),
    soloStudentName: null,
    isOpen: true,
    hasTeacher: true,
    leaders: [],
    participantsCount: 4,
    readyCount: 4,
    failedCount: 0,
    pendingCount: 0,
    manage: { canDelete: true, leave: null, primaryName: 'Анна Петрова', hasNumbers: true },
    boardPdfUntil: null,
    ...more,
  });
  const participant = (id: string, items: number, attendance = 'UNKNOWN') => {
    const at = new Date().toISOString();
    return { id, items: Array.from({ length: items }, () => ({})), attendance, planGeneratedAt: at, planError: null, createdAt: at, planRequestedAt: at };
  };

  it('is asked for its page, and its row says how many; the others are not asked', async () => {
    const asked: string[] = [];
    const api = {
      planner: {
        getLessonBoard: async (id: string) => {
          asked.push(id);
          if (id === 'broken') throw new Error('no answer');
          return { serverNow: new Date().toISOString(), participants: [participant('a', 3), participant('b', 0), participant('c', 0, 'ABSENT'), participant('d', 2)] } as unknown as LessonBoardModel;
        },
      },
    };
    const lessons = [lesson('far', 9), lesson('solo', 2, { participantsCount: 1 }), lesson('late', 3), lesson('broken', 2), lesson('soon', 1), lesson('empty', 1, { manage: { ...lesson('x', 1).manage, hasNumbers: false } })];
    function List() {
      const now = Date.now();
      const missing = useMissingNumbers(lessons, now);
      return lessons.map((entry) => <LessonRow key={entry.id} lesson={entry} now={now} missing={missing.countOf(entry.id)} onPress={noop} testID={`row-${entry.id}`} />);
    }
    const view = await render(wrap(<List />, api));
    await view.findAllByText(/у\s1\sнет\sномеров/);
    expect(asked).toEqual(['soon', 'broken', 'late']);
    const said = (id: string) => plain(textOf(node(view.getByTestId(`row-${id}`))));
    for (const id of ['soon', 'late']) expect(said(id)).toContain('у 1 нет номеров');
    expect(String(node(view.getByTestId('row-soon')).props.accessibilityLabel)).toContain('у 1 нет номеров');
    for (const id of ['far', 'solo', 'broken', 'empty']) expect(said(id)).not.toContain('у 1');
    await view.unmount();
  });
});

describe('a statement with a broken formula (Илья, Саша)', () => {
  const said = async (role: string | null, brokenNote?: boolean | 'calm') => {
    mockRole = role;
    const view = await render(wrap(<MathContent value="Найдите $\\frac{1}{x$" variant="bare" brokenNote={brokenNote} testID="statement" />));
    const note = view.queryByTestId('statement-broken');
    const text = note && textOf(node(note));
    await view.unmount();
    return text;
  };

  it('sends a student to the teacher, or only says whose the mistake is; the staff read the same everywhere', async () => {
    expect(await said('STUDENT')).toBe('Ошибка в условии, не у тебя. Спроси учителя');
    expect(await said('STUDENT', 'calm')).toBe('Ошибка в условии, не у тебя');
    expect(await said('STUDENT', false)).toBeNull();
    expect(await said('TEACHER', 'calm')).toBe('Формула записана с ошибкой');
  });
});

describe('a select opened from outside', () => {
  const options = ['Дроби', 'Степени'].map((label) => ({ value: label, label }));
  it('a button under it opens its sheet; the press of an option and the field itself tell the owner', async () => {
    const told: boolean[] = [];
    function Form() {
      const [open, setOpen] = useState(false);
      const [value, setValue] = useState<string | null>(null);
      return (
        <>
          <Select
            options={options}
            value={value}
            onChange={setValue}
            placeholder="Тема"
            closeLabel="Закрыть"
            accessibilityLabel="Тема"
            open={open}
            onOpenChange={(next) => {
              told.push(next);
              setOpen(next);
            }}
            testID="topic"
          />
          <Text onPress={() => setOpen(true)} testID="open">
            {value ?? 'пусто'}
          </Text>
        </>
      );
    }
    const view = await render(wrap(<Form />));
    expect(view.queryByLabelText('Степени')).toBeNull();
    await fireEvent.press(view.getByTestId('open'));
    await fireEvent.press(view.getByLabelText('Степени'));
    expect(textOf(node(view.getByTestId('open')))).toBe('Степени');
    expect(told).toEqual([false]);
    await fireEvent.press(view.getByTestId('topic'));
    expect(told).toEqual([false, true]);
    await view.unmount();
  });
});
