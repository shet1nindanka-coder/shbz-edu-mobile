// The one place that knows where a staff calendar reads its lessons from (95-sync-lessons §2.8.1; 96 R26).
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { qk, useApi } from '@/api';
import type { IsoDateTime, LessonListQuery, PlatformScheduleQuery, ScheduleLessonDto } from '@/api/types';
import { useListPage } from '@/components/list-portions';
import { loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { LESSON_LIST_MAX, LESSON_LIST_STEP, nextLessonShow } from '@/domain/lesson-list';
import { addDaysToDayKey } from '@/domain/moscow-time';
import { jumpDay, scheduleReach } from '@/domain/schedule-days';
import { correctedNow } from '@/domain/server-clock';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { useNowTick } from '@/services/clock';

import {
  besidesDay,
  lessonsAhead,
  lessonsByDay,
  monthKeyOf,
  monthOf,
  monthOfDayKey,
  olderDayOf,
  olderLessons,
  ownClashes,
  ownOlderLessons,
  ownTimeOf,
  platformDayMarks,
  shiftMonth,
  staffDayMarks,
  withAnsweredDay,
  withOlderMarks,
  type OlderDay,
  type OwnTime,
  type ScheduleMonth,
  type StaffDayMark,
  type StaffRole,
} from './schedule-logic';

/** «Сегодня», the lesson statuses and the day captions follow the clock. */
const TICK_MS = 60_000;
/** Leafing through months asks the server after this much quiet; a tap on a day asks at once (the site's `LOAD_DELAY_MS`). */
const LOAD_DELAY_MS = 200;

/** One question to the server, whatever day, month or portion it is asked with: `useListPage` keeps the last answer to it. */
const PLATFORM = 'platform';

/** A teacher's own lessons of the months his schedule does not hold: the longest list «Занятия» gives. */
const OLDER: LessonListQuery = { upcoming: LESSON_LIST_STEP, past: LESSON_LIST_MAX };

const NO_LESSONS: readonly ScheduleLessonDto[] = [];
const NO_MARKS: ReadonlyMap<string, StaffDayMark> = new Map();

export type StaffSchedule = {
  /** The read behind the page: its first load, failure and refresh. */
  query: ReturnType<typeof useQuery<unknown>>;
  /** The second read of a teacher, while he looks at a month before `scheduleReach`; null — it is not asked for. */
  older: ReturnType<typeof useQuery<unknown>> | null;
  /** A refresh of what stands on the page failed; a part that did not come is `dayFailure` / `moreFailure`. */
  refreshFailure: { error: unknown } | null;
  /** Something can be shown. */
  ready: boolean;
  serverNow: IsoDateTime | undefined;
  now: number;
  month: ScheduleMonth;
  selectedKey: string;
  /** The picked day belongs to the shown month; under another one its lessons would hang as if they were of that month. */
  dayInMonth: boolean;
  todayKey: string;
  viewingToday: boolean;
  marks: ReadonlyMap<string, StaffDayMark>;
  dayLessons: readonly ScheduleLessonDto[];
  /** The chosen day is before the teacher's schedule begins: only his own lessons are known there, or nothing any more; null — it is not. */
  olderDay: OlderDay | null;
  /** The chosen day is not here: its panel spins — or says why — and never shows the previous day's lessons. */
  dayLoading: boolean;
  /** The chosen day or the marks of the shown month did not come (offline — `error: null`). The month itself stays. */
  dayFailure: { error: unknown } | null;
  /** Where the button of an empty day leads (`jumpDay`). */
  nearestKey: string | null;
  /**
   * Everything ahead by time; the lessons of `foldedKey`, the day that is open beside the list, are one row of it (`staffListParts`).
   * `rest` — how many there are besides them.
   */
  upcoming: { lessons: readonly ScheduleLessonDto[]; foldedKey: string | null; rest: number };
  /** The teacher's own lessons that go at the same time as another of his, with those others. */
  clashes: ReadonlyMap<string, readonly ScheduleLessonDto[]>;
  /** What the teacher leads on the chosen day, in its week and in its month; null — a developer. */
  ownTime: OwnTime | null;
  /** There have been lessons: «Впереди занятий нет.», not the words of a school that has none yet (97-sync-staff §2.5). */
  everHeld: boolean;
  /** The next portion of «Ближайшие»; absent when all of them are shown or asked for. */
  showMore?: () => void;
  loadingMore: boolean;
  /** That portion did not come; the rows stay. */
  moreFailure: { error: unknown } | null;
  /** Every lesson on the page: what the sheet reads, and whose starts and ends re-read the page. */
  all: readonly ScheduleLessonDto[] | undefined;
  selectDay: (dayKey: string) => void;
  /** «Ближайшее — 4 декабря», a link that names a day: the day together with its month. */
  jumpTo: (dayKey: string) => void;
  /** The day before or after the chosen one, in its own month. */
  stepDay: (delta: -1 | 1) => void;
  /** Asks again for what did not come. */
  retry: () => void;
  changeMonth: (delta: -1 | 1) => void;
  goToday: () => void;
};

/**
 * The calendar of «Расписание» for both staff roles. A teacher's lessons are few: one read holds them all
 * (`getSchedule`) and the months are turned without the server — but for the past: it goes 45 days back. Earlier months take his own
 * lessons from «Занятия» (`OLDER`): «занятий нет» was said of every day he had taught in. The developer sees the whole platform — dozens of lessons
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
  // An error drops the placeholder answer of TanStack: the calendar keeps the last one itself, or a day that did not load
  // would take the month, the arrows and the way back to the previous day off the screen.
  const portion = useListPage(whole, PLATFORM);
  const wholeData = portion.page;

  const query = platform ? whole : own;
  const serverNow = platform ? wholeData?.serverNow : ownData?.serverNow;
  // An answer that only stands in for the next one has no arrival time.
  if (serverNow !== undefined && query.dataUpdatedAt > 0 && serverNow !== clock.serverNow) setClock({ serverNow, at: query.dataUpdatedAt });

  const byDay = useMemo(() => lessonsByDay(ownData?.lessons ?? NO_LESSONS, zone), [ownData, zone]);
  const reach = useMemo(() => (platform || !ownData ? null : scheduleReach(ownData.lessons, now, zone)), [platform, ownData, now, zone]);
  const asksOlder = reach !== null && `${monthKey}-01` < reach;
  const olderRead = useQuery({ queryKey: qk('planner', 'listLessons', OLDER), queryFn: () => api.planner.listLessons(OLDER), enabled: asksOlder });
  const olderData = asksOlder ? olderRead.data : undefined;
  const older = useMemo(() => (olderData && reach !== null && ownData ? olderLessons(olderData, reach, ownData.lessons, zone) : null), [olderData, reach, ownData, zone]);
  const olderFailure = asksOlder && older === null ? loadFailureOf(olderRead) : null;

  const marks = useMemo(() => {
    if (!platform) return withOlderMarks(staffDayMarks(byDay, role), older);
    // The numbers of another month under this one would be a lie.
    return wholeData && wholeData.month === monthKey ? platformDayMarks(wholeData.counts) : NO_MARKS;
  }, [platform, byDay, role, older, wholeData, monthKey]);

  const isOlderDay = reach !== null && selectedKey < reach;
  const dayLoading = platform ? wholeData !== undefined && wholeData.day !== selectedKey : isOlderDay && older === null;
  /** The day or the marks of the month are not here; otherwise what is asked for is the next portion of the list. */
  const calendarLoading = platform ? dayLoading || (wholeData !== undefined && wholeData.month !== monthKey) : asksOlder && older === null;
  // While another month waits for its pause nothing of it has been asked for, so nothing of it has failed.
  const failure = platform ? (asked.month === monthKey ? portion.growFailure : null) : olderFailure;
  const dayLessons = platform ? (wholeData && !dayLoading ? wholeData.lessons : NO_LESSONS) : (byDay.get(selectedKey) ?? NO_LESSONS);

  const dayInMonth = monthKeyOf(monthOfDayKey(selectedKey)) === monthKey;
  // The developer's list comes without the lessons of the day it was asked with: until the next answer that is still the previous day.
  const answeredKey = platform ? wholeData?.day : selectedKey;
  const foldedKey = dayInMonth ? (answeredKey ?? null) : null;
  const upcoming = useMemo(() => {
    const lessons = platform
      ? wholeData
        ? withAnsweredDay(wholeData.upcoming.lessons, wholeData.lessons, wholeData.upcoming.lessons.length < wholeData.upcoming.total)
        : NO_LESSONS
      : lessonsAhead(ownData?.lessons ?? NO_LESSONS);
    return { lessons, foldedKey, rest: besidesDay(lessons, foldedKey, zone) };
  }, [platform, ownData, wholeData, foldedKey, zone]);
  const clashes = useMemo(() => ownClashes(platform ? NO_LESSONS : (ownData?.lessons ?? NO_LESSONS), role), [platform, ownData, role]);

  const ownTime = useMemo(() => {
    if (reach === null) return null;
    const lessons = ownData?.lessons ?? NO_LESSONS;
    if (older === null) return ownTimeOf(lessons, role, selectedKey, reach, zone);
    // '' — before any day.
    const knownFrom = older.from === null ? '' : older.from < reach ? older.from : reach;
    return ownTimeOf([...ownOlderLessons(older), ...lessons], role, selectedKey, knownFrom, zone);
  }, [reach, ownData, older, role, selectedKey, zone]);

  // The developer's marks are of the shown month only: the days of his coming lessons count too.
  const nearestKey = useMemo(
    () => jumpDay([...marks.keys(), ...(platform ? upcoming.lessons.map((lesson) => zonedDayKey(lesson.startsAt, zone)) : [])], selectedKey, todayKey),
    [marks, platform, upcoming, selectedKey, todayKey, zone],
  );
  const next = platform ? nextLessonShow(show, wholeData?.upcoming.total ?? 0) : null;
  const all = useMemo(
    () => (platform ? (wholeData ? [...wholeData.lessons, ...wholeData.upcoming.lessons] : undefined) : ownData?.lessons),
    [platform, wholeData, ownData],
  );

  const jumpTo = (dayKey: string) => {
    // Today by a link is the calendar as it opens: tomorrow it shows tomorrow.
    setPickedKey(dayKey === todayKey ? null : dayKey);
    setChosenMonth(dayKey === todayKey ? null : monthOfDayKey(dayKey));
  };

  return {
    query,
    older: asksOlder ? olderRead : null,
    refreshFailure: portion.growFailure ? null : refreshFailureOf(query),
    ready: platform ? wholeData !== undefined : ownData !== undefined,
    serverNow,
    now,
    month,
    selectedKey,
    dayInMonth,
    todayKey,
    viewingToday: selectedKey === todayKey && month.year === todayMonth.year && month.monthIndex === todayMonth.monthIndex,
    marks,
    dayLessons,
    olderDay: isOlderDay && older !== null ? olderDayOf(older, selectedKey) : null,
    dayLoading,
    dayFailure: calendarLoading ? failure : null,
    nearestKey,
    upcoming,
    clashes,
    ownTime,
    everHeld: platform ? marks.size > 0 : (ownData?.lessons.length ?? 0) > 0,
    showMore: next === null ? undefined : () => setShow(next),
    loadingMore: portion.growing && !calendarLoading,
    moreFailure: calendarLoading ? null : failure,
    all,
    selectDay: setPickedKey,
    jumpTo,
    stepDay: (delta) => jumpTo(addDaysToDayKey(selectedKey, delta)),
    retry: () => void (olderFailure ? olderRead : query).refetch(),
    changeMonth: (delta) => setChosenMonth(shiftMonth(month, delta)),
    goToday: () => {
      setPickedKey(null);
      setChosenMonth(null);
    },
  };
}
