// Pure rules of the lessons list (docs/spec/05-teacher-lessons-plans.md §1.1, 93-sync-lessons §2.4): which section a lesson
// belongs to and in which order. No React, no RN imports — unit-tested in tests/planner-lessons.test.ts.
import type { DerivedLessonStatus, LessonListItem, LessonListQuery } from '@/api/types';
import { LESSON_LIST_STEP } from '@/domain/lesson-list';
import { deriveLessonStatus } from '@/domain/lesson-status';
import { toEpochMs } from '@/domain/moscow-time';
import { DEVICE_ZONE, zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import { format } from '@/lib/i18n';

export type LessonSectionKey = 'untimed' | 'today' | 'upcoming' | 'past';

export type LessonSection = { key: LessonSectionKey; lessons: LessonListItem[] };

/** "Lesson date" of the site: the scheduled start, or the creation time of an unscheduled lesson. */
export function lessonDateOf(lesson: Pick<LessonListItem, 'startsAt' | 'createdAt'>): string {
  return lesson.startsAt ?? lesson.createdAt;
}

/**
 * What a lesson's caption says about its time (93-sync-lessons §2.4, §2.7.1; the site's
 * `startsAt ? formatDateTime(startsAt) : noTimeShort`): the start — only its clock in «Сегодня», where the
 * day is the section's — or `none` («время не назначено») for ANY lesson without a start. A finished lesson
 * without one is still placed by its creation day, but that instant is never shown as if it were its start.
 */
export type LessonTimeCaption = { kind: 'none' } | { kind: 'clock' | 'dateTime'; at: string };

export function lessonTimeCaption(lesson: Pick<LessonListItem, 'startsAt'>, today: boolean): LessonTimeCaption {
  if (!lesson.startsAt) return { kind: 'none' };
  return { kind: today ? 'clock' : 'dateTime', at: lesson.startsAt };
}

/** A lesson that waits for its time («Без времени»): no start and not finished (93-sync-lessons §2.4). */
export function isUntimedLesson(lesson: Pick<LessonListItem, 'startsAt' | 'status'>): boolean {
  return !lesson.startsAt && lesson.status !== 'FINISHED';
}

/**
 * The site's sections, empty ones dropped (93-sync-lessons §2.4): «Без времени» (no start, not finished,
 * newest first) → «Сегодня» (the rest whose day in the device zone — the start, else the creation — is
 * today, ascending) → «Ближайшие» (not today, not finished, ascending: a lesson that runs over midnight heads it) →
 * «Прошедшие» (not today, finished, descending). A finished lesson without a time is placed by its creation day. The
 * server reads past lessons only when they are asked for (95-sync-lessons §2.1), so «Прошедшие» holds just the portion
 * on the screen.
 */
export function groupLessons(lessons: readonly LessonListItem[], now: number, zone: DisplayZone = DEVICE_ZONE): LessonSection[] {
  const todayKey = zonedDayKey(now, zone);
  const untimed: LessonListItem[] = [];
  const today: LessonListItem[] = [];
  const upcoming: LessonListItem[] = [];
  const past: LessonListItem[] = [];

  for (const lesson of lessons) {
    if (isUntimedLesson(lesson)) untimed.push(lesson);
    else if (zonedDayKey(lessonDateOf(lesson), zone) === todayKey) today.push(lesson);
    else if (lesson.status === 'FINISHED') past.push(lesson);
    else upcoming.push(lesson);
  }

  const ascending = (left: LessonListItem, right: LessonListItem) =>
    toEpochMs(lessonDateOf(left)) - toEpochMs(lessonDateOf(right)) || left.id.localeCompare(right.id);

  untimed.sort((left, right) => toEpochMs(right.createdAt) - toEpochMs(left.createdAt) || left.id.localeCompare(right.id));
  today.sort(ascending);
  upcoming.sort(ascending);
  past.sort((left, right) => ascending(right, left));

  const sections: LessonSection[] = [
    { key: 'untimed', lessons: untimed },
    { key: 'today', lessons: today },
    { key: 'upcoming', lessons: upcoming },
    { key: 'past', lessons: past },
  ];
  return sections.filter((section) => section.lessons.length > 0);
}

/** Portions of the list on the screen; `past: 0` — the past lessons are folded and are not read at all (owner 23.12.2026). */
export type LessonPortions = { upcoming: number; past: number };

/** The query of `listLessons` for these portions. */
export function lessonListQuery(show: LessonPortions): LessonListQuery {
  return show.past > 0 ? { upcoming: show.upcoming, past: show.past } : { upcoming: show.upcoming };
}

/**
 * How many past lessons to show: what the teacher has chosen, else folded — but on a tablet without a single current
 * lesson the section opens by itself, or the second panel would stand empty (design §1 rule 7).
 */
export function pastPortion(chosen: number | null, tablet: boolean, onlyPast: boolean): number {
  if (chosen !== null) return chosen;
  return tablet && onlyPast ? LESSON_LIST_STEP : 0;
}

/** There are past lessons and not a single current one (`sections` — of the last answer). */
export function hasOnlyPast(sections: readonly LessonSection[], pastTotal: number): boolean {
  return pastTotal > 0 && sections.every((section) => section.key === 'past');
}

/**
 * Whether the past section of a tablet opens by itself (`onlyPast` of `pastPortion`). Only an answer that was read WITHOUT
 * the past lessons decides — `answer` is null for any other, and the decision stands. A past portion may hold a lesson that
 * is not over yet (the site's server counts a lesson that runs over midnight as a past one): read from it, «there is a
 * current lesson after all» folded the section, the answer without it opened the section again, and so without end.
 */
export function nextOnlyPast(before: boolean, answer: { sections: readonly LessonSection[]; pastTotal: number } | null): boolean {
  return answer === null ? before : hasOnlyPast(answer.sections, answer.pastTotal);
}

/**
 * How many lessons «Ближайшие» has in all: the total of the answer counts from tomorrow on, and a lesson that began
 * yesterday and still runs stands at the head of the section too.
 */
export function aheadTotal(lessons: readonly LessonListItem[], upcomingTotal: number, now: number, zone: DisplayZone = DEVICE_ZONE): number {
  const todayKey = zonedDayKey(now, zone);
  return upcomingTotal + lessons.filter((lesson) => zonedDayKey(lessonDateOf(lesson), zone) < todayKey).length;
}

/**
 * Who the lesson is for on the meta line: the only student of an individual lesson; an open lesson says how
 * many signed up (`openLabel` gets `{n}`); nobody else is named.
 */
export function lessonAudience(lesson: Pick<LessonListItem, 'soloStudentName' | 'isOpen' | 'participantsCount'>, openLabel?: string): string | null {
  if (lesson.isOpen) return openLabel ? format(openLabel, { n: lesson.participantsCount }) : null;
  return lesson.soloStudentName ?? null;
}

export type LessonChips = {
  /** Participants whose plan failed; `null` = no chip. */
  errors: number | null;
  /** «подбор идёт {ready} / {total}»: only while a pick is still running (`pendingCount > 0`, 93-sync-lessons §1.9). */
  selecting: { ready: number; total: number } | null;
};

export function lessonChips(lesson: Pick<LessonListItem, 'failedCount' | 'readyCount' | 'participantsCount' | 'pendingCount'>): LessonChips {
  return {
    errors: lesson.failedCount > 0 ? lesson.failedCount : null,
    selecting: lesson.pendingCount > 0 ? { ready: lesson.readyCount, total: lesson.participantsCount } : null,
  };
}

const STATUS_RANK: Record<DerivedLessonStatus, number> = { PLANNED: 0, ACTIVE: 1, FINISHED: 2 };

/**
 * True when the schedule has moved a lesson past the status it arrived with (a planned lesson has
 * started, a running one has ended): the list is then re-read. Only forward moves count — a lesson the
 * teacher finished early stays FINISHED although its scheduled time is not over.
 */
export function hasScheduleAdvanced(
  lessons: readonly Pick<LessonListItem, 'startsAt' | 'durationMinutes' | 'status'>[],
  now: number,
): boolean {
  return lessons.some((lesson) => {
    if (!lesson.startsAt) return false;
    const scheduled = deriveLessonStatus({ startsAt: lesson.startsAt, durationMinutes: lesson.durationMinutes, status: lesson.status }, now);
    return STATUS_RANK[scheduled] > STATUS_RANK[lesson.status];
  });
}
