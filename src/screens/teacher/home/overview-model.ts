// Pure model of the teacher's overview (the site's `/teacher`: the nearest lesson with the rest of the day under it, «Требует
// внимания» and «Ученики»; layout: docs/design/glass-over-paper.md §7; how a lesson reads: `@/components/lesson-row`). The queue
// and the pulse come ready from `GET /teacher/home` (focus students: the favorites and the students of the lessons of the
// coming week); the lessons come from the lessons list, picked by `@/domain/teacher-home`. Days are calendar days of the device zone.
// No React, no React Native — unit-tested in tests/teacher-home.test.ts.
import type { CallsAttentionItem, LessonListItem, StudentAttentionItem, StudentPulseRow } from '@/api/types';
import { lessonRunning } from '@/components/lesson-row/logic';
import { formatInZone } from '@/domain/dates';
import { nameLines } from '@/domain/keep-together';
import { formatLessonWhen, type NearDayTexts } from '@/domain/lesson-when';
import { laterLessonRows, type NextLessonPick } from '@/domain/teacher-home';
import { calendarDaysAgo, describePulseMeta, PULSE_EXPANDED_LIMIT } from '@/domain/teacher-pulse';
import type { DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import type { AppLink } from '@/navigation';
import { plural, type Dictionary, type Locale } from '@/lib/i18n';

type HomeTexts = Dictionary['teacherHome'];

/** Who a lesson is with: the only student of an individual one, else its name without the day and time that stand beside it. */
export function lessonWho(lesson: Pick<LessonListItem, 'soloStudentName' | 'nameNearTime'>): string {
  return lesson.soloStudentName ?? lesson.nameNearTime;
}

/** The card of the overview is wide on a tablet: there a name stands in one line. */
const TABLET_NAME_LINE = 60;

/** «Открытое занятие» / «Логарифмические уравнения» of a phone (`nameLines`). */
export function lessonNameLines(name: string, tablet: boolean): string {
  return nameLines(name, tablet ? { fits: TABLET_NAME_LINE } : undefined);
}

/**
 * The other lessons that are on right now — by the schedule, and with somebody in them, as the shown one. Two may run at once
 * (an individual one and an open one with a colleague); `pickNextLesson`, a port of the site, shows the first and keeps for later
 * only what is still ahead, so the second one was nowhere on the overview.
 */
export function alsoLive(lessons: readonly LessonListItem[], pick: Pick<NextLessonPick<LessonListItem>, 'lesson' | 'live'> | null, now: number): LessonListItem[] {
  if (!pick?.live) return [];
  const startOf = (lesson: LessonListItem) => (lesson.startsAt ? Date.parse(lesson.startsAt) : Number.NaN);
  return lessons
    .filter((lesson) => lesson.id !== pick.lesson.id && lesson.participantsCount > 0 && Number.isFinite(startOf(lesson)) && lessonRunning(lesson, now))
    .sort((left, right) => startOf(left) - startOf(right));
}

/** «17:20» — when a lesson ends by its duration. */
export function lessonEndClock(lesson: { startsAt: string; durationMinutes: number }, locale: Locale, zone: DisplayZone): string {
  return formatInZone(Date.parse(lesson.startsAt) + lesson.durationMinutes * 60_000, 'time', locale, zone) ?? '';
}

/** One lesson of the rest of the day: «17:40  Даша Белова». */
export type LaterLessonRow = { id: string; time: string; who: string };

/** What stands under the nearest lesson: «Дальше: Даша Белова · 17:40», or the rest of today row by row. */
export type LaterLessons =
  | { kind: 'then'; id: string; who: string; when: string }
  /** `hidden` — how many more there are today: «Ещё сегодня: 1» leads to the schedule. */
  | { kind: 'today'; rows: LaterLessonRow[]; hidden: number };

/**
 * The lessons after the shown one (99 §7.2): the rest of today in the zone of the device; nothing more today and a lesson is
 * on — the nearest one, any day («завтра, 15:00»). `null` — nothing to show.
 */
export function laterLessonsView(
  pick: Pick<NextLessonPick<LessonListItem>, 'later' | 'live'>,
  { now, locale, days, zone }: { now: number; locale: Locale; days: NearDayTexts; zone: DisplayZone },
): LaterLessons | null {
  const { rows, today, hidden } = laterLessonRows(pick.later, { live: pick.live, now, zone });
  const clock = (at: string) => formatInZone(at, 'time', locale, zone) ?? '';
  const [first] = rows;
  if (!first) return null;
  if (rows.length === 1) {
    return { kind: 'then', id: first.id, who: lessonWho(first), when: today ? clock(first.startsAt) : formatLessonWhen(first.startsAt, now, locale, days, zone) };
  }
  return { kind: 'today', rows: rows.map((lesson) => ({ id: lesson.id, time: clock(lesson.startsAt), who: lessonWho(lesson) })), hidden };
}

/**
 * Where a row of «Требует внимания» leads (the site's `describeAttentionItem().href`): doubts of a lesson open
 * that lesson board, a student opens on «Проверка ДЗ» (not on «Об ученике»), the calls row opens «Звонки».
 */
export function attentionTarget(item: StudentAttentionItem | CallsAttentionItem): AppLink {
  if (item.kind === 'calls') return { screen: 'calls.list' };
  if (item.reason === 'review' && item.reviewLessonId) return { screen: 'planner.lessonBoard', lessonId: item.reviewLessonId };
  return { screen: 'teacher.student.review', studentId: item.id };
}

/**
 * What a row of «Требует внимания» shows, in the words of the marks: «не решено: 3» for «3 красных», and of the parent calls the
 * names alone — «пора позвонить: 3» stood beside four of them, for the chip already counts the overdue one. The site's full
 * phrases stay for a screen reader.
 */
export function shownAttentionTexts(t: HomeTexts, m: MobileDictionary['teacher']['home']): HomeTexts {
  return { ...t, attention: { ...t.attention, redChipForms: m.notSolvedForms, redForms: m.notSolvedForms, callsDueFact: '' } };
}

export type PulseRowView = {
  id: string;
  name: string;
  /** «решено 4 за 7 дней · вчера» or «занятие сегодня в 17:00». */
  meta: string;
  /** The same in words for a screen reader. */
  metaSpoken: string;
  red: number;
  /** «3 красных номера»; empty when there are none. */
  redSpoken: string;
};

/**
 * One student of «Ученики» (the site's `TeacherStudentsPulse` row), days in the device zone. A student without
 * any marks shows the nearest lesson or homework due date instead of «пока без отметок» when `rowTexts` is
 * given (`describePulseMeta` with `upcoming`, 93-sync-teacher-students §2.6).
 */
export function pulseRowView(
  row: StudentPulseRow,
  now: number,
  locale: Locale,
  t: HomeTexts['pulse'],
  zone: DisplayZone,
  rowTexts?: Dictionary['students']['row'],
): PulseRowView {
  const daysAgo = calendarDaysAgo(row.lastActiveAt ? new Date(row.lastActiveAt) : null, new Date(now), zone);
  const meta = describePulseMeta(
    {
      solved7: row.solved7,
      daysAgo,
      lessonAt: row.lessonAt ? new Date(row.lessonAt) : null,
      nextLessonAt: row.nextLessonAt ? new Date(row.nextLessonAt) : null,
      homeworkDueAt: row.homeworkDueAt ? new Date(row.homeworkDueAt) : null,
    },
    locale,
    t,
    zone,
    rowTexts ? { rowTexts, now: new Date(now) } : undefined,
  );
  return {
    id: row.id,
    name: row.name,
    meta: meta.text,
    metaSpoken: meta.sr,
    red: row.redCount,
    redSpoken: row.redCount > 0 ? plural(locale, row.redCount, t.redForms) : '',
  };
}

/**
 * What stands under the rows of «Ученики»: how many «Показать ещё» unfolds, or — unfolded up to the limit and still not all of
 * them — that this is a part (else the others would vanish without a word).
 */
export function pulseRest(pulse: { rows: readonly unknown[]; total: number }): { more: number } | { part: { shown: number; total: number } } | null {
  const shown = pulse.rows.length;
  const more = Math.min(pulse.total, PULSE_EXPANDED_LIMIT) - shown;
  if (more > 0) return { more };
  return pulse.total > shown ? { part: { shown, total: pulse.total } } : null;
}

/** Rows in two columns, in the order of reading: left, right, the next line. An odd last one stands alone. */
export function inPairs<T>(rows: readonly T[]): [T, T?][] {
  return rows.flatMap((row, index): [T, T?][] => (index % 2 === 0 ? [[row, rows[index + 1]]] : []));
}
