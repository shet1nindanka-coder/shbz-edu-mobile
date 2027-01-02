// The parts of every «Расписание» after the owner's list of 02.01.2027 (docs/spec/102-owner-list.md): the days of the neighbour months, how many
// lessons a day has, what the marks mean, the hour and the end of a row, the quiet way out of an empty day, the panel that stays under the finger.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Dimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useDayPanelReveal } from '@/components/day-panel-reveal';
import { MonthCalendar, type CalendarDayCell, type MonthCalendarProps } from '@/components/month-calendar';
import { ScheduleDayJump } from '@/components/schedule-day-jump';
import { ScheduleRowTime, type ScheduleRowTimeProps } from '@/components/schedule-row-time';
import { calendarWeeks, isOutsideMonth } from '@/domain/calendar-weeks';
import { I18nProvider } from '@/i18n';
import { PreferencesProvider } from '@/providers/preferences-provider';
import { DEFAULT_APP_PREFERENCES, type AppPreferencesStore } from '@/services/preferences';
import { darkTheme, lightTheme, ThemeProvider } from '@/theme';

import { common } from '../src/i18n/mobile/common';
import { all, flattenStyle, textOf, type HostNode } from './support/tree';

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
afterEach(async () => {
  await cleanup();
  jest.useRealTimers();
});

const noop = () => undefined;
const node = (value: unknown) => value as HostNode;
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
type Look = { locale?: 'ru' | 'en'; mode?: 'light' | 'dark'; hints?: 'on' | 'off' };
function wrapper({ locale = 'ru', mode = 'light', hints = 'on' }: Look = {}) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 59, right: 0, bottom: 34, left: 0 } }}>
        <PreferencesProvider store={{ loadAll: async () => ({ ...DEFAULT_APP_PREFERENCES, hints }) } as unknown as AppPreferencesStore}>
          <ThemeProvider mode={mode}>
            <I18nProvider locale={locale} onChangeLocale={noop}>
              {children}
            </I18nProvider>
          </ThemeProvider>
        </PreferencesProvider>
      </SafeAreaProvider>
    );
  };
}
const draw = async (child: ReactNode, look?: Look) => {
  const view = await render(child as never, { wrapper: wrapper(look) });
  // The preferences are read from the disk.
  await act(async () => undefined);
  return view;
};
type View = Awaited<ReturnType<typeof draw>>;

describe('the month', () => {
  const DECEMBER = { year: 2026, monthIndex: 11 };
  const grid = (days: Record<string, Partial<CalendarDayCell>>) =>
    calendarWeeks(DECEMBER).map((week) =>
      week.map((key): CalendarDayCell => ({ key, day: Number(key.slice(-2)), isToday: false, outside: isOutsideMonth(key, DECEMBER), lessons: 0, own: 0, ...days[key] })),
    );
  const month = (days: Record<string, Partial<CalendarDayCell>>, more: Partial<MonthCalendarProps> = {}) => (
    <MonthCalendar
      weeks={grid(days)}
      month={DECEMBER}
      selectedKey={null}
      ownLessonLabel="Твоё занятие"
      ownLessonsLabel={common.ru.schedule.ownManyStudent}
      onChangeMonth={noop}
      onSelectDay={noop}
      testID="month"
      {...more}
    />
  );
  const cell = (view: View, key: string) => node(view.getByTestId(`calendar-day-${key}`));
  const look = (view: View, key: string) => flattenStyle(cell(view, key).props.style);
  const figure = (view: View, key: string) => flattenStyle(all(cell(view, key), (part) => part.type === 'Text')[0]!.props.style);
  const marksOf = (view: View, key: string) =>
    all(cell(view, key), (part) => String(part.props.testID ?? '').startsWith('calendar-mark-')).map((part) => {
      const style = flattenStyle(part.props.style);
      const name = String(part.props.testID).replace('calendar-mark-', '');
      return name === 'count' ? `${textOf(part)} ${String(style.color)}` : `${name} ${String(style.backgroundColor ?? style.borderColor)}`;
    });
  const spoken = (view: View, key: string) => String(cell(view, key).props.accessibilityLabel);

  it.each(['light', 'dark'] as const)('a day of a neighbour month loses its fill and its weight and keeps its marks; over, they are muted too (%s)', async (mode) => {
    const { colors, typography } = mode === 'light' ? lightTheme : darkTheme;
    const days = {
      '2026-11-30': { lessons: 2, own: 1, past: true },
      '2026-12-02': { lessons: 2, own: 1, past: true },
      '2026-12-31': { lessons: 1, own: 1 },
      '2027-01-01': { lessons: 1, own: 1, deadlines: 1, incomplete: true },
      '2027-01-02': { lessons: 1, deadlines: 1, withTeacher: true },
    };
    const view = await draw(month(days), { mode });
    // Every week is whole, and no row was added for it.
    expect(all(node(view.root), (part) => /^calendar-day-/.test(String(part.props.testID ?? '')))).toHaveLength(35);
    for (const key of ['2026-11-30', '2026-12-02', '2027-01-01', '2027-01-02', '2027-01-03']) {
      expect(look(view, key).backgroundColor).toBeUndefined();
      expect([figure(view, key).color, figure(view, key).fontFamily]).toEqual([colors.textMuted, typography.bodyMedium.fontFamily]);
    }
    expect(look(view, '2026-12-31').backgroundColor).toBe(colors.tabHover);
    expect([figure(view, '2026-12-31').color, figure(view, '2026-12-31').fontFamily]).toEqual([colors.textStrong, typography.bodyBold.fontFamily]);
    // Another month is not «over»: its marks have their ink.
    expect(marksOf(view, '2027-01-01')).toEqual([`own ${colors.textStrong}`, `late ${colors.calLateMark}`]);
    expect(marksOf(view, '2027-01-02')).toEqual([`lesson ${colors.textStrong}`, `sent ${colors.calSentMark}`]);
    expect(marksOf(view, '2026-11-30')).toEqual([`own ${colors.textMuted}`]);
    expect(marksOf(view, '2026-12-02')).toEqual([`own ${colors.textMuted}`]);
    expect(spoken(view, '2027-01-02')).toBe('2 января, занятий: 1, ДЗ: 1, Сдано, ждёт проверки');
  });

  it('today keeps its ring and the picked day is dark there as well, and a tap picks the day alone', async () => {
    const { colors } = lightTheme;
    const picked = jest.fn();
    const turned = jest.fn();
    const days = { '2026-11-30': { isToday: true }, '2027-01-02': { lessons: 3, own: 2, figure: 2 } };
    const view = await draw(month(days, { selectedKey: '2027-01-02', onSelectDay: picked, onChangeMonth: turned }));
    expect(look(view, '2026-11-30').borderColor).toBe(colors.calRing);
    expect(look(view, '2027-01-02').backgroundColor).toBe(colors.tabActiveBg);
    expect(marksOf(view, '2027-01-02')).toEqual([`own ${colors.tabActiveText}`, `2 ${colors.tabActiveText}`]);
    await fireEvent.press(view.getByTestId('calendar-day-2027-01-03'));
    expect(picked.mock.calls).toEqual([['2027-01-03']]);
    expect(turned).not.toHaveBeenCalled();
  });

  it('a number stands beside the mark from two lessons on, in the ink of its dot, and the line of the marks is as high in every cell', async () => {
    const { colors } = lightTheme;
    const days = {
      '2026-12-01': { lessons: 4, own: 2, figure: 2, past: true },
      '2026-12-14': { lessons: 1, own: 1, figure: 1 },
      '2026-12-15': { lessons: 6, own: 2, figure: 2, deadlines: 1, incomplete: true },
      // A student: the others' have no number. A developer: all of them, at the ring.
      '2026-12-16': { lessons: 6, own: 0 },
      '2026-12-17': { lessons: 11, own: 0, figure: 11 },
      '2026-12-18': { lessons: 240, own: 0, figure: 240 },
      '2026-12-21': { isToday: true, lessons: 2, own: 2, figure: 2, deadlines: 1, incomplete: true },
    };
    const view = await draw(month(days));
    expect(marksOf(view, '2026-12-01')).toEqual([`own ${colors.textMuted}`, `2 ${colors.textMuted}`]);
    expect(marksOf(view, '2026-12-14')).toEqual([`own ${colors.textStrong}`]);
    expect(marksOf(view, '2026-12-15')).toEqual([`own ${colors.textStrong}`, `2 ${colors.textStrong}`, `late ${colors.calLateMark}`]);
    expect(marksOf(view, '2026-12-16')).toEqual([`lesson ${colors.textStrong}`]);
    expect(marksOf(view, '2026-12-17')).toEqual([`lesson ${colors.textStrong}`, `11 ${colors.textStrong}`]);
    expect(marksOf(view, '2026-12-18')).toEqual([`lesson ${colors.textStrong}`, `99 ${colors.textStrong}`]);
    const heights = ['2026-12-15', '2026-12-20'].map((key) => {
      const row = cell(view, key).children.at(-1) as HostNode;
      return flattenStyle(row.props.style).height;
    });
    expect(heights).toEqual([12, 12]);
    // The ring of today needs room too: every cell is 44 high, whatever stands in it.
    const today = look(view, '2026-12-21');
    const inside = lightTheme.typography.bodyBold.lineHeight! + Number(today.gap) + 12;
    expect([today.minHeight, inside + 2 * (Number(today.paddingVertical) + Number(today.borderWidth)) <= 44]).toEqual([44, true]);
    expect(flattenStyle(all(cell(view, '2026-12-15'), (part) => part.props.testID === 'calendar-mark-count')[0]!.props.style).lineHeight).toBe(12);
    // Spoken: one of his own in the old words, several with their number.
    expect(spoken(view, '2026-12-14')).toBe('14 декабря, занятий: 1, Твоё занятие');
    expect(spoken(view, '2026-12-15')).toBe('15 декабря, занятий: 6, твоих: 2, ДЗ: 1, Есть невыполненные номера');
    expect(spoken(view, '2026-12-17')).toBe('17 декабря, занятий: 11');
  });

  describe('what the marks mean', () => {
    const words = { own: common.ru.schedule.legendOwnStudent, other: common.ru.schedule.legendOpen, deadline: common.ru.schedule.legendDeadline };
    const hidden = { includeHiddenElements: true };
    const items = (view: View) => {
      const line = view.queryByTestId('calendar-legend', hidden);
      return line === null ? null : all(node(line), (part) => /^calendar-legend-/.test(String(part.props.testID ?? ''))).map((part) => [String(part.props.testID).slice('calendar-legend-'.length), textOf(part)]);
    };

    it('one line under the grid, each mark with its word, and not for the ear: every day says it', async () => {
      const view = await draw(month({ '2026-12-30': { deadlines: 1, withTeacher: true } }, { legend: words }));
      expect(items(view)).toEqual([
        ['own', 'твоё занятие'],
        ['other', 'открытое'],
        ['deadline', 'срок ДЗ'],
      ]);
      expect(view.queryByTestId('calendar-legend')).toBeNull();
      // It is not counted among the marks of the days.
      expect(all(node(view.root), (part) => String(part.props.testID ?? '').startsWith('calendar-mark-')).map((part) => part.props.testID)).toEqual(['calendar-mark-sent']);
      expect(flattenStyle(node(view.getByTestId('calendar-legend', hidden)).props.style).flexWrap).toBe('wrap');
    });

    it('a newcomer with rings alone reads what a ring is, and nothing stands where there is nothing to explain', async () => {
      const newcomer = await draw(month({}, { legend: { other: words.other } }));
      expect(items(newcomer)).toEqual([['other', 'открытое']]);
      for (const legend of [{}, undefined]) expect(items(await draw(month({}, { legend })))).toBeNull();
    });

    it('obeys the switch of the hints', async () => {
      expect(items(await draw(month({}, { legend: words }), { hints: 'off' }))).toBeNull();
    });
  });

  it('‹ may say that it unfolds the month', async () => {
    const view = await draw(month({}));
    expect(node(view.getByTestId('calendar-prev')).props.accessibilityLabel).toBe('Предыдущий месяц');
    await view.rerender(month({}, { prevLabel: 'Показать начало месяца' }) as never);
    expect(node(view.getByTestId('calendar-prev')).props.accessibilityLabel).toBe('Показать начало месяца');
  });
});

describe('the hour of a schedule row', () => {
  const column = async (props: ScheduleRowTimeProps, fontScale = 1) => {
    const window = { width: 390, height: 844, scale: 2, fontScale };
    Dimensions.set({ window, screen: window });
    const view = await draw(<ScheduleRowTime {...props} />);
    const root = node(view.root);
    const seen = { width: flattenStyle(root.props.style).width, lines: all(root, (part) => part.type === 'Text').map(textOf) };
    await cleanup();
    Dimensions.set(initial);
    return seen;
  };

  it('the hour and under it the end; where there is none to say, nothing', async () => {
    expect(await column({ time: '18:00', until: 'до 19:00' })).toEqual({ width: 64, lines: ['18:00', 'до 19:00'] });
    expect((await column({ time: '16:05', until: null })).lines).toEqual(['16:05']);
    expect((await column({ time: 'до 23:59' })).lines).toEqual(['до 23:59']);
  });

  it('in a list the column is as wide in the rows that do not say their day: all names stand on one edge', async () => {
    const first = await column({ inList: true, day: 'Сегодня', time: '17:00', until: 'до 18:00' });
    const next = await column({ inList: true, time: '18:00', until: 'до 19:00' });
    expect(first).toEqual({ width: 88, lines: ['Сегодня', '17:00', 'до 18:00'] });
    expect(next).toEqual({ width: 88, lines: ['18:00', 'до 19:00'] });
    expect((await column({ day: 'Сегодня', time: '17:00' })).width).toBe(88);
    expect((await column({ inList: true, time: '18:00' }, 1.3)).width).toBeCloseTo(88 * 1.3);
  });

  it('a day with homeworks has room for «до 23:59» in the line of the hour, in every row of it', async () => {
    expect((await column({ withDue: true, time: 'до 23:59' })).width).toBe(72);
    expect((await column({ withDue: true, time: '16:50', until: 'до 18:20' })).width).toBe(72);
    expect((await column({ withDue: true, inList: true, time: 'до 23:59' })).width).toBe(88);
  });
});

describe('the quiet way out of an empty day', () => {
  const NOW = Date.parse('2026-12-25T09:00:00.000Z');

  it('is words without a button around them, leads to the same day, and is pressed in 44 points', async () => {
    const seen: string[] = [];
    const jump = (quiet: boolean) => <ScheduleDayJump dayKey="2027-01-01" pickedKey="2026-12-31" now={NOW} onJump={(key) => seen.push(key)} quiet={quiet} testID="jump" />;
    const view = await draw(jump(false));
    const borderOf = () => flattenStyle(node(view.getByTestId('jump')).props.style).borderWidth ?? 0;
    expect(borderOf()).not.toBe(0);
    await view.rerender(jump(true) as never);
    const button = node(view.getByTestId('jump'));
    expect([button.props.accessibilityRole, plain(String(button.props.accessibilityLabel)), plain(textOf(button))]).toEqual(['button', 'Ближайшее — 1 января', 'Ближайшее — 1 января']);
    expect(borderOf()).toBe(0);
    expect(all(button, (part) => part.type.startsWith('RNSVG'))).toHaveLength(0);
    const { top, bottom } = button.props.hitSlop as { top: number; bottom: number };
    expect(18 + top + bottom).toBeGreaterThanOrEqual(44);
    await fireEvent.press(view.getByTestId('jump'));
    expect(seen).toEqual(['2027-01-01']);
  });
});

describe('the panel of the day under the finger', () => {
  /** A page 62 points under the top of the window, with the panel 400 points down its content. */
  const page = () => {
    const place = { scrolled: 120, panelY: 400 };
    const scrollTo = jest.fn(({ y }: { y: number; animated: boolean }) => {
      place.scrolled = y;
    });
    const at = (top: () => number) => ({ getBoundingClientRect: () => ({ top: top() }) });
    return {
      place,
      scrollTo,
      scroll: { ...at(() => 62), getInnerViewRef: () => at(() => 62 - place.scrolled), scrollTo },
      panel: at(() => 62 - place.scrolled + place.panelY),
    };
  };
  const held = async () => {
    jest.useFakeTimers();
    const hook = await renderHook(() => useDayPanelReveal(), { wrapper: wrapper() });
    const fake = page();
    hook.result.current.scrollRef.current = fake.scroll as never;
    hook.result.current.dayPanelRef.current = fake.panel as never;
    return { ...fake, api: () => hook.result.current, draw: () => hook.rerender(undefined) };
  };

  it('moves the page in the commit that changes the rows over it, without an animation', async () => {
    const { api, place, scrollTo, draw: redraw } = await held();
    api().hold();
    // Two folded weeks come over the panel.
    place.panelY += 96;
    await redraw();
    expect(scrollTo.mock.calls).toEqual([[{ y: 216, animated: false }]]);
    // It stands: another frame, another layout of the panel, and nothing moves.
    await redraw();
    api().onDayPanelLayout();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('› again before the first step has settled goes on holding the place of the first press', async () => {
    const { api, place, scrollTo, draw: redraw } = await held();
    api().hold();
    place.panelY -= 48;
    api().hold();
    await redraw();
    expect(scrollTo.mock.calls).toEqual([[{ y: 72, animated: false }]]);
  });

  it('a step that changes nothing over the panel moves nothing, and a page scrolled later is left alone', async () => {
    const { api, place, scrollTo, draw: redraw } = await held();
    api().hold();
    await redraw();
    await act(async () => jest.advanceTimersByTime(500));
    place.scrolled = 300;
    await redraw();
    api().onDayPanelLayout();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('a tap in the month brings its day into view: nothing is held then', async () => {
    const { api, place, scrollTo, draw: redraw } = await held();
    api().hold();
    api().reveal();
    place.panelY += 48;
    await redraw();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
