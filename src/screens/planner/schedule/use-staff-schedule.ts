// The one place that knows where a staff calendar reads its lessons from (95-sync-lessons §2.8.1; 96 R26).
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { qk, useApi } from '@/api';
import type { IsoDateTime, PlatformScheduleQuery, ScheduleLessonDto } from '@/api/types';
import { LESSON_LIST_STEP, nextLessonShow } from '@/domain/lesson-list';
import { correctedNow } from '@/domain/server-clock';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { useNowTick } from '@/services/clock';

import {
  lessonsByDay,
  monthKeyOf,
  monthOf,
  monthOfDayKey,
  nearestLessonDay,
  platformDayMarks,
  shiftMonth,
  staffDayMarks,
  upcomingLessons,
  type ScheduleMonth,
  type StaffDayMark,
  type StaffRole,
} from './schedule-logic';

/** «Сегодня», the lesson statuses and the day captions follow the clock. */
const TICK_MS = 60_000;
/** Leafing through months asks the server after this much quiet; a tap on a day asks at once (the site's `LOAD_DELAY_MS`). */
const LOAD_DELAY_MS = 200;

const NO_LESSONS: readonly ScheduleLessonDto[] = [];
const NO_MARKS: ReadonlyMap<string, StaffDayMark> = new Map();

export type StaffSchedule = {
  /** The read behind the page: its first load, failure and refresh. */
  query: ReturnType<typeof useQuery<unknown>>;
  /** Something can be shown. */
  ready: boolean;
  serverNow: IsoDateTime | undefined;
  now: number;
  month: ScheduleMonth;
  selectedKey: string;
  todayKey: string;
  viewingToday: boolean;
  marks: ReadonlyMap<string, StaffDayMark>;
  dayLessons: readonly ScheduleLessonDto[];
  /** The chosen day is still on its way: its panel spins and never shows the previous day's lessons. */
  dayLoading: boolean;
  nearestKey: string | null;
  upcoming: { lessons: readonly ScheduleLessonDto[]; total: number; hidden: number };
  /** The next portion of «Ближайшие»; absent when all of them are shown. */
  showMore?: () => void;
  loadingMore: boolean;
  /** Every lesson on the page: what the sheet reads, and whose starts and ends re-read the page. */
  all: readonly ScheduleLessonDto[] | undefined;
  selectDay: (dayKey: string) => void;
  /** «Ближайшее — 4 декабря»: the day together with its month. */
  jumpTo: (dayKey: string) => void;
  changeMonth: (delta: -1 | 1) => void;
  goToday: () => void;
};

/**
 * The calendar of «Расписание» for both staff roles. A teacher's lessons are few: one read holds them all
 * (`getSchedule`) and the months are turned without the server. The developer sees the whole platform — dozens of lessons
 * a day — so the server answers the numbers of the shown month, every lesson of the chosen day and «Ближайшие» by 30
 * (`getPlatformSchedule`).
 */
export function useStaffSchedule(role: StaffRole): StaffSchedule {
  const api = useApi();
  const { zone } = useI18n();
  const platform = role === 'DEVELOPER';

  // Until the user turns a page or picks a day the calendar follows today.
  const [chosenMonth, setChosenMonth] = useState<ScheduleMonth | null>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [show, setShow] = useState(LESSON_LIST_STEP);
  // The first frame counts from the server's time, then the device clock ticks on.
  const [clock, setClock] = useState<{ serverNow: IsoDateTime | undefined; at: number }>({ serverNow: undefined, at: 0 });
  const deviceNow = useNowTick(TICK_MS);
  const now = correctedNow(clock.serverNow, clock.at, deviceNow);
  const todayKey = zonedDayKey(now, zone);
  const todayMonth = useMemo(() => monthOf(now, zone), [now, zone]);
  const month = chosenMonth ?? todayMonth;
  const selectedKey = pickedKey ?? todayKey;
  const monthKey = monthKeyOf(month);

  // What the developer's calendar has asked for: the day at once, the month after a pause between two arrows.
  const [asked, setAsked] = useState({ day: selectedKey, month: monthKey });
  if (asked.day !== selectedKey) setAsked({ day: selectedKey, month: monthKey });
  useEffect(() => {
    if (asked.month === monthKey) return undefined;
    const timer = setTimeout(() => setAsked({ day: selectedKey, month: monthKey }), LOAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, [asked.month, monthKey, selectedKey]);

  const own = useQuery({
    queryKey: qk('planner', 'getSchedule'),
    queryFn: ({ signal }) => api.planner.getSchedule({ signal }),
    enabled: !platform,
  });
  const address: PlatformScheduleQuery = { day: asked.day, month: asked.month, show };
  const whole = useQuery({
    queryKey: qk('planner', 'getPlatformSchedule', address),
    queryFn: ({ signal }) => api.planner.getPlatformSchedule(address, { signal }),
    enabled: platform,
    placeholderData: keepPreviousData,
  });
  const ownData = own.data;
  const wholeData = whole.data;

  const query = platform ? whole : own;
  const serverNow = query.data?.serverNow;
  if (serverNow !== undefined && serverNow !== clock.serverNow) setClock({ serverNow, at: query.dataUpdatedAt });

  const byDay = useMemo(() => lessonsByDay(ownData?.lessons ?? NO_LESSONS, zone), [ownData, zone]);
  const marks = useMemo(() => {
    if (!platform) return staffDayMarks(byDay, role);
    // The numbers of another month under this one would be a lie.
    return wholeData && wholeData.month === monthKey ? platformDayMarks(wholeData.counts) : NO_MARKS;
  }, [platform, byDay, role, wholeData, monthKey]);

  const dayLoading = platform && wholeData !== undefined && wholeData.day !== selectedKey;
  const dayLessons = platform ? (wholeData && !dayLoading ? wholeData.lessons : NO_LESSONS) : (byDay.get(selectedKey) ?? NO_LESSONS);

  const upcoming = useMemo(() => {
    if (!platform) {
      const { lessons, hidden } = upcomingLessons(ownData?.lessons ?? NO_LESSONS, selectedKey, zone);
      return { lessons, hidden, total: lessons.length };
    }
    return {
      lessons: wholeData?.upcoming.lessons ?? NO_LESSONS,
      total: wholeData?.upcoming.total ?? 0,
      hidden: wholeData?.lessons.filter((lesson) => lesson.status !== 'FINISHED').length ?? 0,
    };
  }, [platform, ownData, wholeData, selectedKey, zone]);

  const firstUpcoming = platform && upcoming.lessons[0] ? zonedDayKey(upcoming.lessons[0].startsAt, zone) : null;
  const next = platform ? nextLessonShow(show, upcoming.total) : null;
  const all = useMemo(
    () => (platform ? (wholeData ? [...wholeData.lessons, ...wholeData.upcoming.lessons] : undefined) : ownData?.lessons),
    [platform, wholeData, ownData],
  );

  return {
    query,
    ready: query.data !== undefined,
    serverNow,
    now,
    month,
    selectedKey,
    todayKey,
    viewingToday: selectedKey === todayKey && month.year === todayMonth.year && month.monthIndex === todayMonth.monthIndex,
    marks,
    dayLessons,
    dayLoading,
    nearestKey: nearestLessonDay(marks.keys(), todayKey, firstUpcoming),
    upcoming,
    showMore: next === null ? undefined : () => setShow(next),
    loadingMore: platform && whole.isPlaceholderData && whole.isFetching && !dayLoading && wholeData?.month === monthKey,
    all,
    selectDay: setPickedKey,
    jumpTo: (dayKey) => {
      setPickedKey(dayKey);
      setChosenMonth(monthOfDayKey(dayKey));
    },
    changeMonth: (delta) => setChosenMonth(shiftMonth(month, delta)),
    goToday: () => {
      setPickedKey(null);
      setChosenMonth(null);
    },
  };
}
