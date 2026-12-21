// Pure rules of the staff «Расписание» (site `app/(dashboard)/teacher/schedule/page.tsx`,
// `components/deadlines-calendar.tsx`, `components/schedule-lesson-list.tsx`, `components/open-lesson-create-form.tsx`;
// docs/spec/92): the month grid with lesson marks, «Ближайшие занятия» grouped by day, what a lesson row says
// and offers, and the body of the create form. Days and times are DEVICE-zone. No React — unit-tested in
// tests/planner-schedule.test.ts.
import type { CreateOpenLessonInput, ScheduleLessonDto } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { isOwnScheduleLesson, OPEN_LESSON_DEFAULT_CAPACITY, OPEN_LESSON_MAX_CAPACITY } from '@/domain/open-lesson';
import { buildMonthWeeks, dayKeyOf, nearestDayKey } from '@/domain/schedule-view';
import { nextZonedMidnight, parseLocalDateTimeInput, zonedDayKey, zonedParts, type DisplayZone } from '@/domain/time-zone';
import { format } from '@/lib/i18n';

export type StaffRole = 'TEACHER' | 'DEVELOPER';

// ───────────────────────────── month ─────────────────────────────

/** A displayed month; `monthIndex` is 0–11, as in `buildMonthWeeks`. */
export type ScheduleMonth = { year: number; monthIndex: number };

export function monthOf(now: number, zone: DisplayZone): ScheduleMonth {
  const parts = zonedParts(now, zone);
  return { year: parts.year, monthIndex: parts.month - 1 };
}

export function monthOfDayKey(dayKey: string): ScheduleMonth {
  const [year = 0, month = 1] = dayKey.split('-').map(Number);
  return { year, monthIndex: month - 1 };
}

/** `delta` months later (negative = earlier); unbounded both ways, as on the site. */
export function shiftMonth(month: ScheduleMonth, delta: number): ScheduleMonth {
  const index = month.year * 12 + month.monthIndex + delta;
  return { year: Math.floor(index / 12), monthIndex: ((index % 12) + 12) % 12 };
}

/** Lessons bucketed by their device-zone day, in the order they came (the server sorts by start). */
export function lessonsByDay<T extends Pick<ScheduleLessonDto, 'startsAt'>>(lessons: readonly T[], zone: DisplayZone): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const lesson of lessons) {
    const key = zonedDayKey(lesson.startsAt, zone);
    const list = grouped.get(key);
    if (list) list.push(lesson);
    else grouped.set(key, [lesson]);
  }
  return grouped;
}

export type StaffDayCell = {
  key: string;
  day: number;
  isToday: boolean;
  lessons: number;
  /** A lesson the teacher leads that day (solid mark; others draw a ring). A developer has no own lessons. */
  ownLesson: boolean;
};

/** The weeks of a month, Monday first, `null` where the site draws no day of a neighbouring month. */
export function buildStaffWeeks(
  month: ScheduleMonth,
  byDay: ReadonlyMap<string, readonly Pick<ScheduleLessonDto, 'enrolled' | 'canOpenBoard'>[]>,
  todayKey: string,
  role: StaffRole,
): (StaffDayCell | null)[][] {
  return buildMonthWeeks(month.year, month.monthIndex).map((week) =>
    week.map((day) => {
      if (day === null) return null;
      const key = dayKeyOf(month.year, month.monthIndex, day);
      const lessons = byDay.get(key) ?? [];
      return {
        key,
        day,
        isToday: key === todayKey,
        lessons: lessons.length,
        ownLesson: lessons.some((lesson) => isOwnScheduleLesson(lesson, role)),
      };
    }),
  );
}

/** The nearest day with a lesson, not before today — the «Ближайшее — …» jump of an empty day. */
export function nearestLessonDay(byDay: ReadonlyMap<string, unknown>, todayKey: string): string | null {
  return nearestDayKey(byDay.keys(), todayKey);
}

/** «Сегодня» / «Завтра» for the two nearest days, else null (the caller names the weekday). */
export function relativeDay(dayKey: string, now: number, zone: DisplayZone, labels: { today: string; tomorrow: string }): string | null {
  if (dayKey === zonedDayKey(now, zone)) return labels.today;
  return dayKey === zonedDayKey(nextZonedMidnight(now, zone), zone) ? labels.tomorrow : null;
}

// ───────────────────────────── lists ─────────────────────────────

/** «Ближайшие занятия»: every lesson that is not over (past ones stay in the calendar only). */
export function upcomingLessons<T extends Pick<ScheduleLessonDto, 'status'>>(lessons: readonly T[]): T[] {
  return lessons.filter((lesson) => lesson.status !== 'FINISHED');
}

// ───────────────────────────── a lesson row ─────────────────────────────

/** Keys of `dict.schedule.card` a row can carry as its one label. */
export type StaffBadgeKey = 'statusActive' | 'statusFinished' | 'ownBadge' | 'privateBadge';

/**
 * The one label on the right of a row (design: at most one element there). The site shows the status and
 * the teacher's state side by side; here the status wins, then «Вы ведёте», then «Не для записи».
 */
export function staffBadge(lesson: Pick<ScheduleLessonDto, 'status' | 'isOpen' | 'enrolled' | 'canOpenBoard'>, role: StaffRole): StaffBadgeKey | null {
  if (lesson.status === 'ACTIVE') return 'statusActive';
  if (lesson.status === 'FINISHED') return 'statusFinished';
  if (isOwnScheduleLesson(lesson, role)) return 'ownBadge';
  return lesson.isOpen ? null : 'privateBadge';
}

/** The site paints the running status and «Вы ведёте» green. */
export function isGreenStaffBadge(key: StaffBadgeKey): boolean {
  return key === 'statusActive' || key === 'ownBadge';
}

export type StaffMetaTexts = { teacher: string; teachers: string; noTeacher: string; seats: string; seatsUnlimited: string };

/** «Ведёт …» / «Ведут: …» / «Ведущий пока не назначен», then the seats of an open lesson. */
export function staffLessonMeta(lesson: Pick<ScheduleLessonDto, 'teacherNames' | 'hasTeacher' | 'isOpen' | 'capacity' | 'taken'>, texts: StaffMetaTexts): string {
  const leaders =
    lesson.teacherNames.length > 1
      ? format(texts.teachers, { names: lesson.teacherNames.join(', ') })
      : lesson.teacherNames.length === 1
        ? format(texts.teacher, { name: lesson.teacherNames[0] ?? '' })
        : lesson.hasTeacher
          ? null
          : texts.noTeacher;
  const seats = !lesson.isOpen
    ? null
    : lesson.capacity === null
      ? format(texts.seatsUnlimited, { taken: lesson.taken })
      : format(texts.seats, { taken: lesson.taken, capacity: lesson.capacity });
  return [leaders, seats].filter((part): part is string => Boolean(part)).join(' · ');
}

/** What the row's sheet offers: lead (claim / join), give up, open the board. */
export type StaffAction = 'lead' | 'join' | 'release' | 'openBoard';

/** The site's buttons: only a TEACHER takes or gives up a lead; the board opens for its leaders and the developer. */
export function staffActions(lesson: Pick<ScheduleLessonDto, 'lead' | 'canOpenBoard'>, role: StaffRole): StaffAction[] {
  const actions: StaffAction[] = [];
  if (role === 'TEACHER') {
    if (lesson.lead === 'claim') actions.push('lead');
    if (lesson.lead === 'join') actions.push('join');
    if (lesson.lead === 'release') actions.push('release');
  }
  if (lesson.canOpenBoard) actions.push('openBoard');
  return actions;
}

// ───────────────────────────── create form ─────────────────────────────

// SYNC-TODO(planner): the schedule's own form is gone (93-sync-lessons §1.1, the header opens
// `planner.lessonNew`); delete these helpers with their tests, or reuse them for the open kind of «Новое занятие».

export const CAPACITY_MIN = 1;
export const CAPACITY_MAX = OPEN_LESSON_MAX_CAPACITY;
export const CAPACITY_DEFAULT = OPEN_LESSON_DEFAULT_CAPACITY;

export type OpenLessonFormState = {
  title: string;
  /** Device wall clock `YYYY-MM-DDTHH:mm`, or "" when not set. */
  startsAt: string;
  durationMinutes: number;
  capacity: number;
  /** DEVELOPER only; null — no leader, a teacher takes it himself. */
  teacherId: string | null;
};

export type OpenLessonFormProblem = 'dateRequired';

/** The site's one client check: a date is required (the server refuses a past one with `startsAtInPast`). */
export function validateOpenLessonForm(state: Pick<OpenLessonFormState, 'startsAt'>): OpenLessonFormProblem | null {
  return state.startsAt.trim() ? null : 'dateRequired';
}

/** Body of `POST /teacher/open-lessons`: an empty title is left out (the server names it «Математика, суббота 18:00»). */
export function buildOpenLessonInput(state: OpenLessonFormState, role: StaffRole, zone: DisplayZone): CreateOpenLessonInput {
  const title = state.title.trim();
  const instant = parseLocalDateTimeInput(state.startsAt, zone);
  const duration = META_LIMITS.lessonDurationMinutes;
  return {
    ...(title ? { title } : {}),
    // A malformed picker value still goes out as typed: the server answers `400 startsAtRequired`.
    startsAt: instant ? instant.toISOString() : state.startsAt,
    durationMinutes: Math.min(duration.max, Math.max(duration.min, Math.round(state.durationMinutes))),
    capacity: Math.min(CAPACITY_MAX, Math.max(CAPACITY_MIN, Math.round(state.capacity))),
    ...(role === 'DEVELOPER' && state.teacherId ? { teacherId: state.teacherId } : {}),
  };
}
