// Pure rules of the staff «Расписание» (site `app/(dashboard)/teacher/schedule/page.tsx`,
// `components/deadlines-calendar.tsx`, `components/schedule-lesson-list.tsx`; docs/spec/92, 93-sync-lessons
// §2.8): the month grid with lesson marks, «Ближайшие занятия» grouped by day, what a lesson row says and
// offers. Days and times are DEVICE-zone. No React — unit-tested in tests/planner-schedule.test.ts.
import type { ScheduleLessonDto } from '@/api/types';
import { isOwnScheduleLesson } from '@/domain/open-lesson';
import { buildMonthWeeks, dayKeyOf, nearestDayKey, withoutSelectedDay } from '@/domain/schedule-view';
import { nextZonedMidnight, zonedDayKey, zonedParts, type DisplayZone } from '@/domain/time-zone';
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

export type UpcomingLessons<T> = {
  lessons: T[];
  /** Lessons of the selected day left out of the list: they are in the day panel already. */
  hidden: number;
};

/**
 * «Ближайшие занятия»: every lesson that is not over (past ones stay in the calendar only), without the
 * selected day's lessons (`withoutSelectedDay`; 93-sync-lessons §2.8). `hidden > 0` with an empty list means
 * every lesson of the list is in the selected day.
 */
export function upcomingLessons<T extends Pick<ScheduleLessonDto, 'status' | 'startsAt'>>(
  lessons: readonly T[],
  selectedKey: string,
  zone: DisplayZone,
): UpcomingLessons<T> {
  const { rest, hidden } = withoutSelectedDay(
    lessons.filter((lesson) => lesson.status !== 'FINISHED'),
    selectedKey,
    zone,
  );
  return { lessons: rest, hidden };
}

// ───────────────────────────── a lesson row ─────────────────────────────

/** Keys of `dict.schedule.card` a row can carry as its one label. */
export type StaffBadgeKey = 'statusActive' | 'statusFinished' | 'ownBadge' | 'privateBadge';

/**
 * The one label on the right of a row (design: at most one element there). The site shows the status and
 * the teacher's state side by side; here the status wins, then «Вы ведёте», then «Не для записи» — only for
 * a lesson nobody can sign up for and nobody takes part in (a lesson with students names them instead).
 */
export function staffBadge(
  lesson: Pick<ScheduleLessonDto, 'status' | 'isOpen' | 'enrolled' | 'canOpenBoard' | 'studentNames'>,
  role: StaffRole,
): StaffBadgeKey | null {
  if (lesson.status === 'ACTIVE') return 'statusActive';
  if (lesson.status === 'FINISHED') return 'statusFinished';
  if (isOwnScheduleLesson(lesson, role)) return 'ownBadge';
  return !lesson.isOpen && lesson.studentNames.length === 0 ? 'privateBadge' : null;
}

/** The site paints the running status and «Вы ведёте» green. */
export function isGreenStaffBadge(key: StaffBadgeKey): boolean {
  return key === 'statusActive' || key === 'ownBadge';
}

export type StaffMetaTexts = {
  teacher: string;
  teachers: string;
  coTeachers: string;
  noTeacher: string;
  seats: string;
  seatsUnlimited: string;
};

export type StaffLessonMeta = {
  /** The row's one caption: the students, else the leaders; null when there is nothing to say. */
  caption: string | null;
  /** Every part, in the site's order (students · leaders · seats) — the row's spoken label. */
  full: string;
};

type MetaLesson = Pick<ScheduleLessonDto, 'otherTeacherNames' | 'studentNames' | 'hasTeacher' | 'isOpen' | 'capacity' | 'taken' | 'enrolled' | 'canOpenBoard'>;

/**
 * What a row says about a lesson (93-sync-lessons §2.8): its students (a lesson that is not open), then who
 * leads it — a teacher on his own lesson hears only the others («Вместе с вами: …», nothing when he leads
 * alone), anyone else «Ведёт …» / «Ведут: …» / «Ведущий пока не назначен» — then the seats of an open lesson.
 * One caption per row (design §1a): the first of the students and the leaders; the rest is spoken.
 */
export function staffLessonMeta(lesson: MetaLesson, role: StaffRole, texts: StaffMetaTexts): StaffLessonMeta {
  const students = !lesson.isOpen && lesson.studentNames.length > 0 ? lesson.studentNames.join(', ') : null;
  const others = lesson.otherTeacherNames;
  const leaders = isOwnScheduleLesson(lesson, role)
    ? others.length > 0
      ? format(texts.coTeachers, { names: others.join(', ') })
      : null
    : others.length > 1
      ? format(texts.teachers, { names: others.join(', ') })
      : others.length === 1
        ? format(texts.teacher, { name: others[0] ?? '' })
        : lesson.hasTeacher
          ? null
          : texts.noTeacher;
  const seats = staffSeats(lesson, texts);
  return {
    caption: students ?? leaders,
    full: [students, leaders, seats].filter((part): part is string => Boolean(part)).join(' · '),
  };
}

/** «Занято 3 из 10» / «Записано: 3» of an open lesson; null for any other lesson. */
export function staffSeats(lesson: Pick<ScheduleLessonDto, 'isOpen' | 'capacity' | 'taken'>, texts: Pick<StaffMetaTexts, 'seats' | 'seatsUnlimited'>): string | null {
  if (!lesson.isOpen) return null;
  return lesson.capacity === null
    ? format(texts.seatsUnlimited, { taken: lesson.taken })
    : format(texts.seats, { taken: lesson.taken, capacity: lesson.capacity });
}

/** The short seats on the right of an open lesson's row: «3/10», «3» when unlimited; null for any other lesson. */
export function staffSeatsShort(lesson: Pick<ScheduleLessonDto, 'isOpen' | 'capacity' | 'taken'>, template: string): string | null {
  if (!lesson.isOpen) return null;
  return lesson.capacity === null ? String(lesson.taken) : format(template, { taken: lesson.taken, capacity: lesson.capacity });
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
