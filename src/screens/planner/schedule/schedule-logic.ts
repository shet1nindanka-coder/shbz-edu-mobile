// Pure rules of the staff «Расписание» (site `app/(dashboard)/teacher/schedule/page.tsx`,
// `components/deadlines-calendar.tsx`, `components/schedule-lesson-list.tsx`; docs/spec/92, 93-sync-lessons
// §2.8; 97-sync-staff §2.5, 98 §3.5): the month grid with lesson marks, the two parts of the lessons ahead, what a lesson
// row says and offers (95-sync-lessons §2.8). Days and times are DEVICE-zone. No React — unit-tested in tests/planner-schedule.test.ts.
import type { LessonListItem, LessonListResponse, ScheduleLessonDto } from '@/api/types';
import { lessonRowName } from '@/domain/auto-title';
import { lessonChips, lessonLeadersFact, lessonLeadersSpoken, waitsForNumbers, type LessonLeadersTexts } from '@/components/lesson-row/logic';
import { keepTogether } from '@/domain/keep-together';
import { LESSON_LIST_MAX } from '@/domain/lesson-list';
import { addDaysToDayKey } from '@/domain/moscow-time';
import { isOwnScheduleLesson, scheduleListParts } from '@/domain/open-lesson';
import { todayOrder, withDayFolded, type DayFoldedRow } from '@/domain/schedule-days';
import { buildMonthWeeks, dayKeyOf } from '@/domain/schedule-view';
import { capitalized } from '@/domain/text';
import { nextZonedMidnight, zonedDayKey, zonedParts, type DisplayZone } from '@/domain/time-zone';
import { format } from '@/lib/i18n';

import { lessonEndsAt, overlappingLessons, startMinute } from '../lessons/new-lesson-logic';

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

/** What the grid marks on a day: how many lessons, and whether the viewer leads one of them. */
export type StaffDayMark = { lessons: number; ownLesson: boolean };

/** The marks of a teacher's month: his calendar holds the lessons themselves. */
export function staffDayMarks(
  byDay: ReadonlyMap<string, readonly Pick<ScheduleLessonDto, 'enrolled' | 'canOpenBoard'>[]>,
  role: StaffRole,
): Map<string, StaffDayMark> {
  return new Map(
    [...byDay].map(([key, lessons]) => [key, { lessons: lessons.length, ownLesson: lessons.some((lesson) => isOwnScheduleLesson(lesson, role)) }] as const),
  );
}

/** The marks of the developer's month: the server answers numbers per day; he has no lessons of his own. */
export function platformDayMarks(counts: Readonly<Record<string, number>>): Map<string, StaffDayMark> {
  return new Map(Object.entries(counts).map(([key, lessons]) => [key, { lessons, ownLesson: false }] as const));
}

/** The weeks of a month, Monday first, `null` where the site draws no day of a neighbouring month. */
export function buildStaffWeeks(month: ScheduleMonth, marks: ReadonlyMap<string, StaffDayMark>, todayKey: string): (StaffDayCell | null)[][] {
  return buildMonthWeeks(month.year, month.monthIndex).map((week) =>
    week.map((day) => {
      if (day === null) return null;
      const key = dayKeyOf(month.year, month.monthIndex, day);
      const mark = marks.get(key);
      return { key, day, isToday: key === todayKey, lessons: mark?.lessons ?? 0, ownLesson: mark?.ownLesson ?? false };
    }),
  );
}

/** `2026-11` — the month in the query of the developer's calendar. */
export function monthKeyOf(month: ScheduleMonth): string {
  return dayKeyOf(month.year, month.monthIndex, 1).slice(0, 7);
}

/** «Сегодня» / «Завтра» for the two nearest days, else null (the caller names the weekday). */
export function relativeDay(dayKey: string, now: number, zone: DisplayZone, labels: { today: string; tomorrow: string }): string | null {
  if (dayKey === zonedDayKey(now, zone)) return labels.today;
  return dayKey === zonedDayKey(nextZonedMidnight(now, zone), zone) ? labels.tomorrow : null;
}

// ───────────────────────────── lists ─────────────────────────────

/** «Ближайшие занятия» of a teacher: every lesson that is not over; what is over stays in the calendar only (93-sync-lessons §2.8). */
export function lessonsAhead<T extends Pick<ScheduleLessonDto, 'status'>>(lessons: readonly T[]): T[] {
  return lessons.filter((lesson) => lesson.status !== 'FINISHED');
}

/**
 * The same for the developer, out of the two parts of his answer: `coming` comes without the lessons of the answered day, `ofDay` are
 * all of them. They stand in it by time again — the list folds the day into one row (`staffListParts`), or shows it whole while another
 * month is in front. `more` — the server holds back a next portion: a lesson of the day that begins after the last one shown belongs
 * there, or the coming ones would have a hole nobody is told of.
 */
export function withAnsweredDay<T extends Pick<ScheduleLessonDto, 'status' | 'startsAt'>>(coming: readonly T[], ofDay: readonly T[], more: boolean): T[] {
  const at = (lesson: T) => Date.parse(lesson.startsAt);
  const last = coming.at(-1);
  const back = lessonsAhead(ofDay).filter((lesson) => !more || (last !== undefined && at(lesson) <= at(last)));
  return back.length === 0 ? [...coming] : [...coming, ...back].sort((left, right) => at(left) - at(right));
}

/** How many lessons a list of many days has besides the picked one: with none left it is not drawn at all. */
export function besidesDay(lessons: readonly Pick<ScheduleLessonDto, 'startsAt'>[], dayKey: string | null, zone: DisplayZone): number {
  return dayKey === null ? lessons.length : lessons.filter((lesson) => zonedDayKey(lesson.startsAt, zone) !== dayKey).length;
}

/**
 * The lessons of the picked day in the order of its panel. Today: what is on, what is ahead, what is over (`todayOrder`, the one rule of
 * every list of today) — two and more that are over stand behind one fold, the last thing of the day. Any other day by time, whole: it is
 * looked through from its beginning.
 */
export function dayPanelOrder<T extends Pick<ScheduleLessonDto, 'status' | 'startsAt' | 'enrolled' | 'canOpenBoard'>>(
  lessons: readonly T[],
  { today, role }: { today: boolean; role: StaffRole },
): { shown: T[]; folded: T[] } {
  if (!today) return { shown: [...lessons], folded: [] };
  const { ahead, over, folds } = todayOrder(lessons, (lesson) => isOwnScheduleLesson(lesson, role));
  return folds ? { shown: ahead, folded: over } : { shown: [...ahead, ...over], folded: [] };
}

/**
 * The teacher's own lessons that go at the same time as another of his, each with those others: nobody sees two rows of one hour as a
 * mistake until it is one. What is over does not count, and one that begins when the other ends is no clash. A developer leads none.
 */
export function ownClashes<T extends Pick<ScheduleLessonDto, 'id' | 'startsAt' | 'durationMinutes' | 'status' | 'enrolled' | 'canOpenBoard'>>(
  lessons: readonly T[],
  role: StaffRole,
): ReadonlyMap<string, readonly T[]> {
  const clashes = new Map<string, T[]>();
  if (role === 'DEVELOPER') return clashes;
  for (const lesson of lessons) {
    if (!isOwnScheduleLesson(lesson, role) || lesson.status === 'FINISHED') continue;
    const others = overlappingLessons({ from: startMinute(lesson), to: lessonEndsAt(lesson) }, lessons, lesson.id);
    if (others.length > 0) clashes.set(lesson.id, others);
  }
  return clashes;
}

// ───────────────────────────── before the calendar begins ─────────────────────────────

/** His own lessons of the days before `scheduleReach`, out of «Занятия»: nobody else's are known there. */
export type OlderLessons = {
  /** By day, each by time; a day the schedule has begun in is here with what the schedule has not got. */
  byDay: ReadonlyMap<string, readonly LessonListItem[]>;
  /** The first day whose lessons are all here; null — every one he has ever held. */
  from: string | null;
};

export function olderLessons(
  list: Pick<LessonListResponse, 'lessons' | 'pastTotal'>,
  reach: string,
  held: readonly Pick<ScheduleLessonDto, 'id'>[],
  zone: DisplayZone,
): OlderLessons {
  const known = new Set(held.map((lesson) => lesson.id));
  const over = list.lessons
    .flatMap((lesson) => (lesson.startsAt === null || lesson.status !== 'FINISHED' ? [] : [{ lesson, startsAt: lesson.startsAt, day: zonedDayKey(lesson.startsAt, zone) }]))
    .sort((left, right) => left.startsAt.localeCompare(right.startsAt) || left.lesson.id.localeCompare(right.lesson.id));
  const first = over[0]?.day;
  // The day the list ends in may have had others before its last row: it is not half shown.
  const from = list.pastTotal > LESSON_LIST_MAX && first !== undefined ? addDaysToDayKey(first, 1) : null;
  const byDay = new Map<string, LessonListItem[]>();
  for (const { lesson, day } of over) {
    if (day >= reach || known.has(lesson.id) || (from !== null && day < from)) continue;
    const rows = byDay.get(day);
    if (rows) rows.push(lesson);
    else byDay.set(day, [lesson]);
  }
  return { byDay, from };
}

/** The marks of the schedule and those of his older lessons: each of them is a day he led. */
export function withOlderMarks(marks: ReadonlyMap<string, StaffDayMark>, older: OlderLessons | null): ReadonlyMap<string, StaffDayMark> {
  if (older === null || older.byDay.size === 0) return marks;
  const all = new Map(marks);
  for (const [day, lessons] of older.byDay) all.set(day, { lessons: (marks.get(day)?.lessons ?? 0) + lessons.length, ownLesson: true });
  return all;
}

/** What can be said of a picked day before the calendar begins: his own lessons of it, or that the app does not see so far back. */
export type OlderDay = { kind: 'own'; lessons: readonly LessonListItem[] } | { kind: 'beyond'; from: string };

export function olderDayOf(older: OlderLessons, dayKey: string): OlderDay {
  return older.from !== null && dayKey < older.from ? { kind: 'beyond', from: older.from } : { kind: 'own', lessons: older.byDay.get(dayKey) ?? [] };
}

// ───────────────────────────── his time ─────────────────────────────

export type OwnSpan = {
  lessons: number;
  minutes: number;
  /** Some of them go at one time, which is counted once: «10 занятий, 7 ч 30 мин» is less than their rows add up to. */
  together: boolean;
  /** What is over already; a lesson that is on is still ahead. */
  held: { lessons: number; minutes: number };
};

/** What a sum of the teacher's time is made of. */
type OwnLesson = Pick<ScheduleLessonDto, 'startsAt' | 'durationMinutes' | 'enrolled' | 'canOpenBoard' | 'status'>;

/** How long these lessons take, by time: what two of them share is counted once — he is free when the later one ends. */
function takenMinutes(lessons: readonly Pick<ScheduleLessonDto, 'startsAt' | 'durationMinutes'>[]): { taken: number; whole: number } {
  let taken = 0;
  let whole = 0;
  let until = -Infinity;
  for (const lesson of lessons) {
    const starts = startMinute(lesson);
    const ends = lessonEndsAt(lesson);
    whole += ends - starts;
    taken += Math.max(0, ends - Math.max(until, starts));
    until = Math.max(until, ends);
  }
  return { taken: taken / 60_000, whole: whole / 60_000 };
}

/** His older lessons as `ownSpan` takes them: every lesson of «Занятия» is his. */
export function ownOlderLessons(older: OlderLessons): OwnLesson[] {
  return [...older.byDay.values()].flat().flatMap((lesson) => (lesson.startsAt === null ? [] : [{ startsAt: lesson.startsAt, durationMinutes: lesson.durationMinutes, status: lesson.status, enrolled: false, canOpenBoard: true }]));
}

/**
 * What the teacher leads from one day to another, both included: how many lessons and how long — he added 60, 60 and 45 up himself —, and
 * how much of that is over: «за месяц 78 занятий» on the 28th told him neither what he had held nor what was left. This is the timetable:
 * what is paid for is «засчитано» of the statistics. Null — nothing. A developer leads none.
 */
export function ownSpan(lessons: readonly OwnLesson[], role: StaffRole, from: string, to: string, zone: DisplayZone): OwnSpan | null {
  const own = lessons
    .filter((lesson) => {
      const day = zonedDayKey(lesson.startsAt, zone);
      return day >= from && day <= to && isOwnScheduleLesson(lesson, role);
    })
    .sort((left, right) => startMinute(left) - startMinute(right));
  if (own.length === 0) return null;
  const { taken, whole } = takenMinutes(own);
  const over = own.filter((lesson) => lesson.status === 'FINISHED');
  return { lessons: own.length, minutes: taken, together: taken < whole, held: { lessons: over.length, minutes: takenMinutes(over).taken } };
}

/** The period is going on: some of its lessons are over and some are ahead. Wholly over or wholly ahead one sum says it all. */
export function isSpanGoingOn(span: OwnSpan): boolean {
  return span.held.lessons > 0 && span.held.lessons < span.lessons;
}

/** What the teacher leads on the picked day, in its week (Monday – Sunday) and in its month. */
export type OwnTime = { day: OwnSpan | null; week: OwnSpan | null; month: OwnSpan | null };

/**
 * The line under the date of the picked day (Игорь, round 7: «а за неделю сколько?»). One lesson of a day says its length in its own row, so
 * the day has a sum from two on. What began before `knownFrom` — the first day whose lessons are all here — is not summed up: it would be a
 * part of it.
 */
export function ownTimeOf(lessons: readonly OwnLesson[], role: StaffRole, dayKey: string, knownFrom: string, zone: DisplayZone): OwnTime {
  const spanOf = (from: string, to: string) => (from >= knownFrom ? ownSpan(lessons, role, from, to, zone) : null);

  const { year, monthIndex } = monthOfDayKey(dayKey);
  const weekday = (new Date(`${dayKey}T00:00:00Z`).getUTCDay() + 6) % 7;
  const day = spanOf(dayKey, dayKey);
  return {
    day: day !== null && day.lessons > 1 ? day : null,
    week: spanOf(addDaysToDayKey(dayKey, -weekday), addDaysToDayKey(dayKey, 6 - weekday)),
    month: spanOf(dayKeyOf(year, monthIndex, 1), dayKeyOf(year, monthIndex, new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate())),
  };
}

/** The teacher's own lessons and others' in one list or one day. A developer has none of his own. */
export function hasMixedLessons(lessons: readonly Pick<ScheduleLessonDto, 'enrolled' | 'canOpenBoard'>[], role: StaffRole): boolean {
  const own = lessons.filter((lesson) => isOwnScheduleLesson(lesson, role)).length;
  return own > 0 && own < lessons.length;
}

export type StaffListPart<T> = { key: 'own' | 'other' | 'all'; /** Null — the list says by itself what it is. */ title: string | null; rows: DayFoldedRow<T>[] };

/** Nobody leads this lesson and this teacher can take it: what «Можно вести» is opened for. */
export function needsLeader(lesson: Pick<ScheduleLessonDto, 'lead'>, role: StaffRole): boolean {
  return role === 'TEACHER' && lesson.lead === 'claim';
}

/**
 * The lessons ahead as they stand in their card: «Мои занятия» first and then the others', «Можно вести» — «Открытые занятия» once
 * none of them can be taken — when a teacher has both; one untitled list otherwise. Of the others' those nobody leads come first, then the
 * rest, each by time: by time alone the one lesson that waits for a teacher was the sixth of a list that looked all the same. A teacher without lessons
 * of his own has then the title «Можно вести» as well: «Пт, 1 янв.» over «Завтра» looked like a broken order (Светлана, round 9). The lessons of the picked
 * day (`foldedKey`) are open beside the list already and are not said twice (owner 09.12.2026): in each part ONE row in the place of the first of them says where
 * they are — left out without a word, they were taken for lost. The titles are counted on everything ahead, or a part would change its
 * name with the picked day.
 */
export function staffListParts<T extends Pick<ScheduleLessonDto, 'startsAt' | 'enrolled' | 'canOpenBoard' | 'signup' | 'lead'>>(
  lessons: readonly T[],
  role: StaffRole,
  texts: { mine: string; open: string; canSignUp: string; canLead: string },
  foldedKey: string | null,
  zone: DisplayZone,
): StaffListPart<T>[] {
  if (lessons.length === 0) return [];
  if (role === 'DEVELOPER') return [{ key: 'all', title: null, rows: withDayFolded(lessons, foldedKey, zone) }];
  const titles = scheduleListParts(lessons, role, texts);
  if (!hasMixedLessons(lessons, role)) {
    const rows = unledFirst(lessons, role);
    const byTime = rows.every((lesson, index) => lesson === lessons[index]);
    return [{ key: 'all', title: byTime ? null : titles.other, rows: withDayFolded(rows, foldedKey, zone) }];
  }
  return [
    { key: 'own', title: titles.own, rows: withDayFolded(lessons.filter((lesson) => isOwnScheduleLesson(lesson, role)), foldedKey, zone) },
    { key: 'other', title: titles.other, rows: withDayFolded(unledFirst(lessons.filter((lesson) => !isOwnScheduleLesson(lesson, role)), role), foldedKey, zone) },
  ];
}

function unledFirst<T extends Pick<ScheduleLessonDto, 'lead'>>(lessons: readonly T[], role: StaffRole): T[] {
  return [...lessons.filter((lesson) => needsLeader(lesson, role)), ...lessons.filter((lesson) => !needsLeader(lesson, role))];
}

// ───────────────────────────── a lesson row ─────────────────────────────

/** Keys of `dict.schedule.card` a lesson can be told by. */
export type StaffBadgeKey = 'statusActive' | 'statusFinished' | 'ownBadge' | 'privateBadge';

/**
 * The one state a lesson is told by — spoken with every row. The site shows the status and the teacher's state side by
 * side; here the status wins, then «Вы ведёте», then «Не для записи» — only for a lesson nobody can sign up for and
 * nobody takes part in (a lesson with students names them instead).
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

/**
 * How the staff call a lesson beside its time: the only student of an auto-titled lesson, else the title without its own day
 * and time. `student` — who is not in the name yet.
 */
export function staffRowName(lesson: Pick<ScheduleLessonDto, 'autoTitle' | 'nameNearTime' | 'isOpen' | 'studentNames'>): { name: string; student: string | null } {
  return lessonRowName(lesson, !lesson.isOpen && lesson.studentNames.length === 1 ? (lesson.studentNames[0] ?? null) : null);
}

/**
 * The state a ROW draws, at the head of its caption: `staffBadge` without what the row shows already. «Прошло» is the
 * muted row itself — a grey label on every past lesson took a third of a phone's row; «Вы ведёте» is said only in a day
 * that has others' lessons too (`markOwn`): in the list the part says it (98 O3).
 */
export function staffRowState(
  lesson: Pick<ScheduleLessonDto, 'status' | 'isOpen' | 'enrolled' | 'canOpenBoard' | 'studentNames'>,
  role: StaffRole,
  markOwn: boolean,
): StaffBadgeKey | null {
  const badge = staffBadge(lesson, role);
  // Over or ahead, the teacher's own lesson is told apart in the same way.
  if (badge === 'ownBadge' || badge === 'statusFinished') return markOwn && isOwnScheduleLesson(lesson, role) ? 'ownBadge' : null;
  return badge;
}

export type StaffMetaTexts = {
  teacher: string;
  teachers: string;
  coTeachers: string;
  noTeacher: string;
  /** Somebody leads it whose name the server does not give (a developer): `m.planner.schedule.leaderAssigned`. */
  leaderAssigned: string;
  seats: string;
  seatsUnlimited: string;
  /** `m.common.lesson`: the developer reads who leads a lesson in the words of «занятия». */
  led: LessonLeadersTexts;
};

export type StaffLessonMeta = {
  /**
   * The row's caption: the students who are not its title, else the leaders; the developer, who sees the lessons of every teacher, reads both.
   * Null when there is nothing to say.
   */
  caption: string | null;
  /** Every part, in the site's order (students · leaders · seats) — the row's spoken label. */
  full: string;
};

type MetaLesson = Pick<
  ScheduleLessonDto,
  'autoTitle' | 'nameNearTime' | 'otherTeacherNames' | 'studentNames' | 'hasTeacher' | 'isOpen' | 'capacity' | 'taken' | 'enrolled' | 'canOpenBoard' | 'lead'
>;

/**
 * What a row says about a lesson (93-sync-lessons §2.8): its students (a lesson that is not open), then who
 * leads it — a teacher on his own lesson hears only the others («Вместе с вами: …», nothing when he leads
 * alone), anyone else «Ведёт …» / «Ведут: …» / «Ведущий пока не назначен» — then the seats of an open lesson.
 * One caption per row (design §1a): the first of the students and the leaders; the rest is spoken. A lesson led by a developer comes
 * without a name: a teacher reads «Ведущий уже назначен», so that a row without a caption is his own, or one nobody leads — that is the state
 * of the row, «Нужен ведущий» (`needsLeader`), and only spoken here. The developer's rows all end
 * with who leads them, in the words of «занятия»: «Даша Белова · ведёт Анна Петрова», «· ведёт разработчик», «· без ведущего».
 */
export function staffLessonMeta(lesson: MetaLesson, role: StaffRole, texts: StaffMetaTexts): StaffLessonMeta {
  const students = !lesson.isOpen && lesson.studentNames.length > 0 ? lesson.studentNames.join(', ') : null;
  const others = lesson.otherTeacherNames;
  const developer = role === 'DEVELOPER';
  const led = others.length > 0 ? others.map((name) => ({ name })) : lesson.hasTeacher ? [{ name: '' }] : [];
  const leaders = developer
    ? lessonLeadersFact(led, texts.led)
    : isOwnScheduleLesson(lesson, role)
    ? others.length > 0
      ? format(texts.coTeachers, { names: others.join(', ') })
      : null
    : others.length > 1
      ? format(texts.teachers, { names: others.join(', ') })
      : others.length === 1
        ? format(texts.teacher, { name: others[0] ?? '' })
        : lesson.hasTeacher
          ? texts.leaderAssigned
          : texts.noTeacher;
  const seats = staffSeats(lesson, texts);
  // A lesson for one student is named by him: the caption goes on to who leads it.
  const named = staffRowName(lesson).student === null && lesson.studentNames.length === 1;
  const shown = named ? null : students;
  return {
    caption: developer ? capitalized([shown, leaders].filter((part) => part !== null).join(' · ')) : (shown ?? (needsLeader(lesson, role) ? null : leaders)),
    // «и ещё 1» is for the eye alone.
    full: [students, developer ? lessonLeadersSpoken(led, texts.led) : leaders, seats].filter((part): part is string => Boolean(part)).join(' · '),
  };
}

/** «Занято 3 из 10» / «Записано: 3» of an open lesson; null for any other lesson. */
export function staffSeats(lesson: Pick<ScheduleLessonDto, 'isOpen' | 'capacity' | 'taken'>, texts: Pick<StaffMetaTexts, 'seats' | 'seatsUnlimited'>): string | null {
  if (!lesson.isOpen) return null;
  return lesson.capacity === null
    ? format(texts.seatsUnlimited, { taken: lesson.taken })
    : format(texts.seats, { taken: lesson.taken, capacity: lesson.capacity });
}

/**
 * The seats of an open lesson in its row, once: people and «3/10» on the right (`SeatsFigure`) — in a tight row, where the
 * right side is part of the text, the words «Занято 3 из 10». Without a limit there is no fraction, and a lone «3» would not
 * say what it counts: «Записано: 3» stands in the caption, as in the student's row; nobody yet is not written (98 §3.4).
 */
export function staffRowSeats(
  lesson: Pick<ScheduleLessonDto, 'isOpen' | 'capacity' | 'taken'>,
  tight: boolean,
  texts: Pick<StaffMetaTexts, 'seats' | 'seatsUnlimited'>,
): { right: { taken: number; capacity: number } | null; caption: string | null } {
  if (lesson.capacity !== null && !tight) {
    return { right: lesson.isOpen ? { taken: lesson.taken, capacity: lesson.capacity } : null, caption: null };
  }
  const words = lesson.capacity === null && lesson.taken === 0 ? null : staffSeats(lesson, texts);
  return { right: null, caption: words === null ? null : keepTogether(words) };
}

/** What is missing in a teacher's own lesson ahead: not one number yet, the AI is at it, or it has failed (`failed` — of so many students). */
export type OwnNumbers = { kind: 'empty' } | { kind: 'selecting' } | { kind: 'failed'; failed: number };

/**
 * What the row of his own lesson says of its numbers, the same as «Занятия» (`lessonRowView`). The schedule itself knows only whether there are any: of a
 * set the AI was picking, or had failed to pick, it said «номеров пока нет» — he would have gone to do what was being done, and not have learnt of the
 * failure (Анна, round 10). `listed` — the lesson in the answer of «Занятия»; undefined — not there, and then the plain words are all there is to say;
 * null — not read yet: nothing is said. `lost` — of the picks on their way so many will never end (`useLostPicks`).
 */
export function ownNumbers(
  lesson: Pick<ScheduleLessonDto, 'status' | 'startsAt' | 'canOpenBoard' | 'manage' | 'taken'>,
  listed: LessonListItem | null | undefined,
  lost: number,
  { now, zone }: { now: number; zone: DisplayZone },
): OwnNumbers | null {
  const { manage, taken } = lesson;
  if (!lesson.canOpenBoard || manage === null || listed === null || lesson.status === 'FINISHED' || Date.parse(lesson.startsAt) <= now) return null;
  if (listed) {
    const { errors, selecting } = lessonChips(listed, lost);
    if (errors !== null) return { kind: 'failed', failed: errors };
    if (selecting) return { kind: 'selecting' };
  }
  const counts = { manage, participantsCount: taken, failedCount: 0, pendingCount: 0, readyCount: 0 };
  return waitsForNumbers({ ...lesson, ...counts }, now, 0, zone) ? { kind: 'empty' } : null;
}

/**
 * What a tap on a row leads to: `own` — the sheet with the board and the one lesson menu (`shared/lesson-menu`), for whoever leads
 * the lesson and for the developer; `lead` / `join` — the sheet of somebody else's lesson with that one button
 * (`schedule-lead-sheet`); null — nothing can be done any more, the row is no button (99 §6.2). Only a TEACHER takes a lead.
 */
export type StaffRowAction = 'own' | 'lead' | 'join';

export function staffRowAction(lesson: Pick<ScheduleLessonDto, 'lead' | 'canOpenBoard'>, role: StaffRole): StaffRowAction | null {
  if (lesson.canOpenBoard) return 'own';
  if (role !== 'TEACHER') return null;
  if (lesson.lead === 'claim') return 'lead';
  return lesson.lead === 'join' ? 'join' : null;
}
