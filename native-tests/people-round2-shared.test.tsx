// Shared pieces changed after the second walk of the test people: the deadline of the last homework in the date sheet, the foot
// under the marks of a number, the bin of the photo viewer, the row of a small homework, the counted numbers of the picker, and
// a check that is followed from any page.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { ReactElement, ReactNode } from 'react';
import { useState } from 'react';
import { Text as NativeText, View } from 'react-native';

import type { FocusNumber } from '@/domain/number-focus';

import { byTestId, hasTestId, press, tap, visit } from './support/drive';
import { all, textOf, type HostNode } from './support/tree';

// The app launched by the last group has a module registry of its own, so the modules are required where they are used.
/* eslint-disable @typescript-eslint/no-require-imports */
const ui = () => require('@/ui') as typeof import('@/ui');
const memory = () => require('@/services/homework-memory') as typeof import('@/services/homework-memory');
const DAY_MS = 86_400_000;

function harness(locale: 'ru' | 'en' = 'ru') {
  jest.useRealTimers();
  const rntl = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  const { ThemeProvider } = require('@/theme') as typeof import('@/theme');
  const { I18nProvider } = require('@/i18n') as typeof import('@/i18n');
  const { SafeAreaProvider } = require('react-native-safe-area-context') as typeof import('react-native-safe-area-context');
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 59, right: 0, bottom: 34, left: 0 } };
  const wrap = (child: ReactNode): ReactElement => (
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider mode="light">
        <I18nProvider locale={locale} onChangeLocale={() => undefined}>
          {child}
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { rntl, wrap };
}

const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const noop = () => undefined;

describe('the deadline of the last homework', () => {
  const labels = { clear: 'Очистить', today: 'Сегодня', done: 'Готово', close: 'Закрыть', date: 'Дата', time: 'Время', ok: 'ОК', cancel: 'Отмена' };
  /** An evening far enough from now, on the clock of the device. */
  const evening = (days: number) => {
    const at = new Date(Date.now() + days * DAY_MS);
    at.setHours(20, 0, 0, 0);
    return at;
  };
  afterEach(() => memory().forgetHomeworkMemory());

  it('is one press in the sheet, which the form can open with its own button', async () => {
    const { rntl, wrap } = harness();
    const { DateTimeField, Button } = ui();
    const { useDeadlineSuggestion } = require('@/components/date-time') as typeof import('@/components/date-time');
    const { toLocalDateTimeInput } = require('@/domain/time-zone') as typeof import('@/domain/time-zone');
    const opened = jest.fn();
    function Form() {
      const [value, setValue] = useState('');
      const [open, setOpen] = useState(false);
      return (
        <>
          <DateTimeField
            value={value}
            onChange={setValue}
            placeholder="Срок"
            labels={labels}
            disablePastDays
            suggestion={useDeadlineSuggestion()}
            open={open}
            onOpenChange={(next) => {
              opened(next);
              setOpen(next);
            }}
            testID="due"
          />
          <Button label="Поставить срок" onPress={() => setOpen(true)} testID="set" />
          <NativeText testID="value">{value}</NativeText>
        </>
      );
    }
    const view = await rntl.render(wrap(<Form />));
    await rntl.fireEvent.press(view.getByTestId('set'));
    // Nothing has been given yet.
    expect(view.queryByTestId('due-suggestion')).toBeNull();
    const at = evening(4);
    await rntl.act(async () => memory().rememberDeadline(at.toISOString()));
    const offer = view.getByTestId('due-suggestion');
    expect(plain(textOf(offer as unknown as HostNode))).toMatch(/^Как в прошлый раз: (пн|вт|ср|чт|пт|сб|вс), \d{1,2} [а-я]+\.?, 20:00$/);
    await rntl.fireEvent.press(offer);
    expect(view.getByTestId('value').props.children).toBe(toLocalDateTimeInput(at));
    // Round 5: the press is the whole answer, no «Готово» after it. What is set is not offered again.
    expect(view.queryByTestId('due-suggestion')).toBeNull();
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenLastCalledWith(false);
    await view.unmount();
  });

  it('a value that has passed, or a day that cannot be picked, is not offered', async () => {
    const { rntl, wrap } = harness();
    const { DateTimeField } = ui();
    const field = (value: string, maxDay?: string) =>
      wrap(<DateTimeField open value="" onChange={noop} placeholder="Срок" labels={labels} disablePastDays maxDay={maxDay} suggestion={{ label: 'Как в прошлый раз', value }} testID="due" />);
    const view = await rntl.render(field('2020-01-01T20:00'));
    expect(view.queryByTestId('due-suggestion')).toBeNull();
    await view.rerender(field('2099-01-01T20:00', '2098-01-01'));
    expect(view.queryByTestId('due-suggestion')).toBeNull();
    await view.rerender(field('2099-01-01T20:00'));
    expect(view.getByTestId('due-suggestion')).toBeTruthy();
    await view.unmount();
  });
});

describe('the foot under the marks of a number', () => {
  it('says what «с ошибками» means without moving, and leads to the next number', async () => {
    const { rntl, wrap } = harness();
    const { MarkFooter } = require('@/components/mark-footer') as typeof import('@/components/mark-footer');
    const next = jest.fn();
    const done = jest.fn();
    const foot = (props: { explained: boolean; next: string | null; error?: string }) =>
      wrap(
        <MarkFooter redo="не решено" onNext={next} onDone={done} testID="foot" {...props}>
          <View testID="marks" />
        </MarkFooter>,
      );
    const view = await rntl.render(foot({ explained: false, next: '305' }));
    // No room is kept for the line while it is not said (round 3): the foot was a strip of nothing over a statement cut off.
    expect(view.queryByTestId('foot-meaning', { includeHiddenElements: true })).toBeNull();
    await rntl.fireEvent.press(view.getByText('Дальше: № 305'));
    expect(next).toHaveBeenCalledTimes(1);

    await view.rerender(foot({ explained: true, next: null, error: 'Не удалось сохранить' }));
    expect(plain(textOf(view.getByTestId('foot-meaning') as unknown as HostNode))).toBe('Засчитан: решён не с первого раза или с недочётами. Чтобы переделать — «не решено».');
    // What comes and goes stands over the marks: they and the button are the lowest, and stay where they are.
    const order = all(view.getByTestId('foot') as unknown as HostNode, (node) => typeof node.props.testID === 'string').map((node) => node.props.testID);
    expect(order.filter((id) => ['foot-error', 'foot-meaning', 'marks', 'foot-done'].includes(id as string))).toEqual(['foot-error', 'foot-meaning', 'marks', 'foot-done']);
    expect(view.getByTestId('foot-error')).toBeTruthy();
    expect(view.queryByTestId('foot-next')).toBeNull();
    await rntl.fireEvent.press(view.getByText('Готово'));
    expect(done).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  it('the line is heard once: the place under an open window of the same number is silent, and stays so when it closes', async () => {
    const { rntl, wrap } = harness();
    const { AccessibilityInfo } = require('react-native') as typeof import('react-native');
    // iOS speaks through the first, Android through the second.
    const spoken = jest.fn();
    const queued = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation((text) => spoken(text));
    const plain = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation((text) => spoken(text));
    const { MarkMeaning } = require('@/components/mark-footer') as typeof import('@/components/mark-footer');
    const line = (props: { shown: boolean; silent?: boolean }) => wrap(<MarkMeaning redo="не решил" {...props} />);
    const view = await rntl.render(line({ shown: false, silent: true }));
    await view.rerender(line({ shown: true, silent: true }));
    await view.rerender(line({ shown: true, silent: false }));
    expect(spoken).not.toHaveBeenCalled();
    // The next mark is made here.
    await view.rerender(line({ shown: false }));
    await view.rerender(line({ shown: true }));
    expect(spoken).toHaveBeenCalledTimes(1);
    queued.mockRestore();
    plain.mockRestore();
    await view.unmount();
  });
});

describe('the photo viewer', () => {
  const files = ['a', 'b', 'c'].map((id) => ({ id, originalName: `${id}.jpg`, mimeType: 'image/jpeg' }));

  it('has a bin for the photo on screen where the owner lets it be removed, and only there', async () => {
    const { rntl, wrap } = harness();
    const { FileServiceProvider } = require('@/services/files/file-service-context') as typeof import('@/services/files/file-service-context');
    const { FileViewer } = require('@/components/files') as typeof import('@/components/files');
    const service = { source: () => ({ uri: '', headers: {} }) };
    const remove = jest.fn();
    const viewer = (onRemove?: typeof remove) =>
      wrap(
        <FileServiceProvider service={service as never}>
          <FileViewer files={files} initialIndex={0} onRemove={onRemove} onClose={noop} testID="v" />
        </FileServiceProvider>,
      );
    const view = await rntl.render(viewer(remove));
    expect(view.queryByTestId('v-share')).toBeNull();
    expect(view.getByTestId('v-remove').props.accessibilityLabel).toBe('Удалить фото 1 из 3');
    const pager = all(view.toJSON() as unknown as HostNode, (node) => typeof node.props.onScroll === 'function')[0];
    expect(pager).toBeTruthy();
    const { width } = (require('react-native') as typeof import('react-native')).Dimensions.get('window');
    const scrolled = (x: number, viewport: number) =>
      rntl.act(async () => (pager!.props.onScroll as (event: unknown) => void)({ nativeEvent: { contentOffset: { x, y: 0 }, layoutMeasurement: { width: viewport, height: 700 } } }));
    // A window that is being turned scrolls by itself, its pages still of the old width: the photo is the same one.
    await scrolled(width * 2, width * 1.5);
    expect(view.getByTestId('v-remove').props.accessibilityLabel).toBe('Удалить фото 1 из 3');
    await scrolled(width * 2, width);
    await rntl.fireEvent.press(view.getByTestId('v-remove'));
    expect(remove).toHaveBeenCalledWith(files[2], 2);

    await view.rerender(viewer());
    expect(view.queryByTestId('v-remove')).toBeNull();
    expect(view.getByTestId('v-share')).toBeTruthy();
    await view.unmount();
  });
});

describe('the numbers of a homework', () => {
  const small: FocusNumber[] = [
    { id: 'a', number: '010203', status: 'GREEN' },
    { id: 'b', number: '010204', status: null },
    { id: 'c', number: '010205', status: 'RED' },
  ];

  it('few of them are all in the row, in their order; a tablet writes them whole and says what a long set has cut', async () => {
    const { rntl, wrap } = harness();
    const { NumbersOverview } = require('@/components/numbers') as typeof import('@/components/numbers');
    const row = (numbers: FocusNumber[], grid: boolean) => wrap(<NumbersOverview numbers={numbers} selectedId="b" onSelect={noop} grid={grid} caption="Отметки" captionTone="strong" testID="row" />);
    const view = await rntl.render(row(small, false));
    const tiles = () => view.getAllByTestId(/^row-tile-/).map((tile) => textOf(tile as unknown as HostNode));
    expect(tiles()).toEqual(['010203', '010204', '010205']);
    expect(view.queryByTestId('row-all')).toBeNull();
    await view.rerender(row(small, true));
    expect(tiles()).toEqual(['010203', '010204', '010205']);
    expect(view.queryByTestId('row-prefix')).toBeNull();

    const long: FocusNumber[] = Array.from({ length: 13 }, (_, index) => ({ id: `n${index}`, number: `0102${String(index).padStart(2, '0')}`, status: null }));
    await view.rerender(row(long, true));
    expect(tiles()[0]).toBe('200');
    expect(view.getByText('Номера начинаются с 010')).toBeTruthy();
    await view.unmount();
  });
});

describe('«Добавить номер» of a homework', () => {
  it('begins with what can be picked; the counted numbers are folded, and folded again with another topic', async () => {
    const { rntl, wrap } = harness();
    const { QueryClient, QueryClientProvider } = require('@tanstack/react-query') as typeof import('@tanstack/react-query');
    const { ApiProvider } = require('@/api') as typeof import('@/api');
    const { LessonNumberPicker } = require('@/components/lesson-number-picker') as typeof import('@/components/lesson-number-picker');
    const number = (id: string, counted: boolean) => ({ id, number: id, conditionLatex: 'Решите.', blockedReason: counted ? 'Уже засчитан' : null });
    const topics = [
      { id: 't1', title: 'Логарифмы', totalNumbers: 3, conditionsLoaded: true, numbers: [number('111', true), number('112', false), number('113', true)] },
      { id: 't2', title: 'Проценты', totalNumbers: 1, conditionsLoaded: true, numbers: [number('211', true)] },
    ];
    const client = new QueryClient();
    const view = await rntl.render(
      wrap(
        <QueryClientProvider client={client}>
          <ApiProvider client={{} as never}>
            <LessonNumberPicker topics={topics} selectedIds={[]} onToggle={noop} layout="inline" testID="pick" />
          </ApiProvider>
        </QueryClientProvider>,
      ),
    );
    const cards = () => view.queryAllByTestId(/^pick-number-/).map((card) => String(card.props.testID).replace('pick-number-', ''));
    expect(cards()).toEqual(['112']);
    expect(view.getByText('Уже засчитаны (2)')).toBeTruthy();
    await rntl.fireEvent.press(view.getByTestId('pick-counted-toggle'));
    expect(cards()).toEqual(['112', '111', '113']);
    await rntl.fireEvent.press(view.getByTestId('pick-topic'));
    await rntl.fireEvent.press(view.getByText(/^Проценты/));
    expect(cards()).toEqual([]);
    expect(view.getByText('Все номера темы уже засчитаны')).toBeTruthy();
    expect(view.getByText('Уже засчитаны (1)')).toBeTruthy();
    await view.unmount();
    // After the unmount: a query left by its last observer sets a timer of minutes, and jest waits for it.
    client.clear();
  });
});

describe('«История статуса» of a number', () => {
  it('does not lead to the homework it was opened from, and says when it has gone', async () => {
    jest.resetModules();
    jest.doMock('@/navigation', () => ({ useNavTarget: (target: unknown) => ({ canOpen: target !== null, open: noop }) }));
    jest.doMock('@/providers', () => ({ useCurrentUser: () => ({ role: 'TEACHER' }) }));
    try {
      const { rntl, wrap } = harness();
      const { QueryClient, QueryClientProvider } = require('@tanstack/react-query') as typeof import('@tanstack/react-query');
      const { ApiProvider } = require('@/api') as typeof import('@/api');
      const { ProgressHistorySheet } = require('@/components/progress-history') as typeof import('@/components/progress-history');
      const entry = (id: string, reference: unknown) => ({
        id,
        createdAt: '2026-12-20T10:00:00.000Z',
        source: 'teacher',
        actorName: 'Анна Петрова',
        previousStatus: null,
        requestedStatus: 'GREEN',
        status: 'GREEN',
        decision: 'applied',
        reference,
      });
      const page = {
        studentName: 'Илья Смирнов',
        number: '118',
        topicTitle: 'Линейные уравнения',
        currentStatus: 'GREEN',
        entries: [
          entry('here', { kind: 'homework', assignmentId: 'hw1' }),
          entry('other', { kind: 'homework', assignmentId: 'hw2' }),
          entry('lesson', { kind: 'lesson', lessonId: 'l1' }),
        ],
        nextCursor: null,
        notRecordedBefore: false,
      };
      const client = new QueryClient();
      const closed = jest.fn();
      const openHomework = jest.fn();
      const sheet = (visible: boolean) =>
        wrap(
          <QueryClientProvider client={client}>
            <ApiProvider client={{ teacherStudents: { getProgressHistory: async () => page } } as never}>
              <ProgressHistorySheet studentId="s1" homeworkNumberId="n1" visible={visible} onClose={noop} onClosed={closed} currentAssignmentId="hw1" onOpenHomework={openHomework} />
            </ApiProvider>
          </QueryClientProvider>,
        );
      const view = await rntl.render(sheet(true));
      expect(await view.findByTestId('progress-history-entry-here')).toBeTruthy();
      expect(view.queryByTestId('progress-history-reference-here')).toBeNull();
      expect(view.getByTestId('progress-history-reference-lesson')).toBeTruthy();
      await rntl.fireEvent.press(view.getByTestId('progress-history-reference-other'));
      expect(openHomework).toHaveBeenCalledWith('hw2');
      expect(closed).not.toHaveBeenCalled();
      await view.rerender(sheet(false));
      await rntl.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
      await view.unmount();
      // After the unmount: a query left by its last observer sets a timer of minutes, and jest waits for it.
      client.clear();
    } finally {
      jest.dontMock('@/navigation');
      jest.dontMock('@/providers');
      jest.resetModules();
    }
  });
});

describe('after a sign-out', () => {
  it('the next teacher is not offered the deadline of the last one', async () => {
    const app = await visit({ as: 'teacher2@example.com', url: '/settings' });
    // The registry of the launched app: the memory it uses.
    memory().rememberDeadline(new Date(Date.now() + 4 * DAY_MS).toISOString());
    expect(memory().lastDeadline()).not.toBeNull();
    await tap(app, '#settings-logout');
    if (app.path() !== '/login') await tap(app, 'button:Выйти');
    await app.settle();
    expect(app.path()).toBe('/login');
    expect(memory().lastDeadline()).toBeNull();
    await app.unmount();
  });
});

describe('after the demo data has been reset', () => {
  it('nothing of the old homework is offered: neither its deadline nor its wish', async () => {
    const app = await visit({ as: 'teacher@example.com', url: '/demo' });
    memory().rememberDeadline(new Date(Date.now() + 4 * DAY_MS).toISOString());
    memory().rememberWish('hp_solo', { note: 'логарифмы, 4 задачи', minutes: 30 });
    await tap(app, '#demo-reset');
    const confirm = all(byTestId(app, 'demo-reset-dialog')!, (node) => node.props.accessibilityLabel === 'Сбросить демо-данные' && node.props.accessibilityRole === 'button')[0]!;
    await press(app, confirm, 'the reset');
    await app.settle();
    expect([memory().lastDeadline(), memory().wishOf('hp_solo')]).toEqual([null, null]);
    await app.unmount();
  });
});

describe('a check is followed from any page', () => {
  type Bell = { notifications: { type: string; target: { assignmentId?: string } | null; readAt: string | null }[]; unreadCount: number };
  type Homeworks = { assignments: { id: string; latestCheckStatus: string | null }[] };

  it.each(['the result', 'a check that has found nothing'])('%s comes to the bell and to the list of a student who has left the homework', async (kind) => {
    const app = await visit({
      as: 'ilya@example.com',
      url: '/student/homeworks/hw_ilya_open',
      arrange: ({ mock }) => {
        if (kind !== 'the result') mock.controls.set('nextCheckOutcome', { kind: 'doneEmpty' });
      },
    });
    const bell = () => app.queryClient.getQueryData<Bell>(['shell', 'listNotifications']);
    const news = () => bell()?.notifications.filter((row) => row.type === 'homework-checked' && row.target?.assignmentId === 'hw_ilya_open' && row.readAt === null).length ?? 0;
    const status = () => app.queryClient.getQueryData<Homeworks>(['studentWork', 'listHomeworks'])?.assignments.find((homework) => homework.id === 'hw_ilya_open')?.latestCheckStatus;
    const before = news();
    await tap(app, '#homework-check-start');
    await app.advance(500);
    await app.open('/student');
    expect(hasTestId(app, 'homework-check-start')).toBe(false);
    const unread = bell()?.unreadCount ?? 0;
    // Nothing is touched: he looks at the home page.
    for (let second = 0; second < 15; second += 1) await app.advance(1000);
    await app.settle();
    expect(status()).toBe('DONE');
    expect(news()).toBe(before + 1);
    expect(bell()?.unreadCount).toBe(unread + 1);
    await app.unmount();
  });
});
