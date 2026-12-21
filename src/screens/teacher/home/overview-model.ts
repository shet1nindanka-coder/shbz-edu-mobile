// Pure model of the teacher's overview (the site's `/teacher`: the nearest lesson, «Требует внимания»,
// «Ученики» and «Материалы»; layout: docs/design/glass-over-paper.md §7). The queue and the pulse come
// ready from `GET /teacher/home` (focus students: the favorites and the students of the lessons of the
// coming week); the nearest lesson comes from the lessons list. Days are calendar days of the device zone.
// No React, no React Native — unit-tested in tests/teacher-home.test.ts.
import type { CallsAttentionItem, LessonListItem, StudentAttentionItem, StudentPulseRow, TeacherHomeSummary } from '@/api/types';
import { calendarDaysAgo, describePulseMeta } from '@/domain/teacher-pulse';
import type { DisplayZone } from '@/domain/time-zone';
import type { AppLink } from '@/navigation';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';

type HomeTexts = Dictionary['teacherHome'];

/**
 * Lessons that are still ahead, nearest first: the running ones, then the planned ones by their start.
 * A lesson without a scheduled start has no "when" to show and is left to the «занятия» section.
 */
export function upcomingLessons(lessons: readonly LessonListItem[]): LessonListItem[] {
  const startOf = (lesson: LessonListItem) => (lesson.startsAt ? Date.parse(lesson.startsAt) : Number.NaN);
  const scheduled = lessons.filter((lesson) => lesson.status !== 'FINISHED' && !Number.isNaN(startOf(lesson)));
  const rank = (lesson: LessonListItem) => (lesson.status === 'ACTIVE' ? 0 : 1);
  return [...scheduled].sort((left, right) => rank(left) - rank(right) || startOf(left) - startOf(right) || left.id.localeCompare(right.id));
}

/** Who the lesson is for: the only student of an individual lesson; an open lesson has no one name. */
export function lessonAudience(lesson: Pick<LessonListItem, 'soloStudentName'>): string | null {
  return lesson.soloStudentName ?? null;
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

export type PulseRowView = {
  id: string;
  name: string;
  /** «4 за 7 дней · вчера» or «занятие сегодня в 17:00». */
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
 * The footer row of «Ученики»: «Все на главной (N)» only when the pulse hides somebody (`total > rows`), else
 * «Ученики и прогресс» (the site's `pulse.all`, 93-sync-teacher-students §2.6).
 */
export function pulseFooterTitle(pulse: Pick<TeacherHomeSummary['pulse'], 'total' | 'rows'>, t: HomeTexts['pulse']): string {
  return pulse.total > pulse.rows.length ? format(t.allCount, { n: pulse.total }) : t.all;
}

/** «12 тем · 340 номеров · 20 файлов» — the materials line (the site's `TeacherHomeReference`). */
export function materialsLine(stats: TeacherHomeSummary['stats'], locale: Locale, t: HomeTexts['reference']): string {
  // The forms are bare words («тема», «темы», «тем»): the number goes in front.
  const part = (n: number, forms: readonly string[]) => `${n} ${plural(locale, n, forms)}`;
  return [part(stats.totalTopics, t.topicForms), part(stats.totalNumbers, t.numberForms), part(stats.totalFiles, t.fileForms)].join(' · ');
}
