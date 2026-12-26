// What a row of a lesson in a list of the staff shows (98 §3.5) — one rule for «занятия», the card of the next lesson on the
// overview and the lessons of a student's summary. No React, no RN imports — unit-tested in tests/lesson-row.test.ts.
import type { LessonListItem } from '@/api/types';
import { lessonRowName } from '@/domain/auto-title';
import { keepNames, keepTogether, keepWhen } from '@/domain/keep-together';
import { deriveScheduledLessonStatus } from '@/domain/lesson-status';
import { formatLessonWhen } from '@/domain/lesson-when';
import { DEVICE_ZONE, type DisplayZone } from '@/domain/time-zone';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';

/** A lesson that waits for its time («Без времени»): no start and not finished (93-sync-lessons §2.4). */
export function isUntimedLesson(lesson: Pick<LessonListItem, 'startsAt' | 'status'>): boolean {
  return !lesson.startsAt && lesson.status !== 'FINISHED';
}

/**
 * For whom a lesson is: the only student — unless he is the row's title already, then the caller
 * passes null — else how many there are («3 ученика»). Nobody yet is said in the caption, a zero is not written.
 */
export function lessonAudience(lesson: Pick<LessonListItem, 'soloStudentName' | 'isOpen' | 'participantsCount'>, students: (count: number) => string): string | null {
  if (lesson.soloStudentName) return lesson.soloStudentName;
  return (lesson.isOpen && lesson.participantsCount > 0) || lesson.participantsCount > 1 ? students(lesson.participantsCount) : null;
}

export type LessonChips = {
  /** Participants whose plan failed; `null` = no chip. Not the refused edit of a ready set of one student: the lesson is ready. */
  errors: number | null;
  /** «подбор идёт {ready} / {total}»: only while a pick is still running (`pendingCount > 0`, 93-sync-lessons §1.9). */
  selecting: { ready: number; total: number } | null;
};

/** What the chips of a lesson are counted from. */
type LessonCounts = Pick<LessonListItem, 'failedCount' | 'readyCount' | 'participantsCount' | 'pendingCount' | 'manage'>;

/**
 * A failed pick and a failed edit of a set are one `planError` to the server. With one student it is known which: his set has
 * numbers — nothing is missing, and what became of the edit is said on the lesson's page. With several the list does not know
 * whose set is empty, and the chip stays. `lost` — of the picks on their way so many were lost (`useLostPicks`): they have failed too, and
 * a spinner would turn over them for ever.
 */
export function lessonChips(lesson: LessonCounts, lost = 0): LessonChips {
  const ready = lesson.participantsCount === 1 && lesson.manage.hasNumbers;
  const failed = lesson.failedCount + lost;
  return {
    errors: failed > 0 && !ready ? failed : null,
    selecting: lesson.pendingCount > lost ? { ready: lesson.readyCount, total: lesson.participantsCount } : null,
  };
}

/**
 * Whether a lesson runs, as a row says it: by the timetable. The server opens it to the students five minutes earlier and
 * takes solutions twenty minutes longer (`status: "ACTIVE"`); «Идёт» in a row then was not true.
 */
export function lessonRunning(lesson: Pick<LessonListItem, 'status' | 'startsAt' | 'durationMinutes'>, now: number): boolean {
  return lesson.status !== 'FINISHED' && deriveScheduledLessonStatus(lesson, now) === 'ACTIVE';
}

export type LessonRowMark =
  | { kind: 'status'; status: 'ACTIVE' | 'FINISHED' }
  | { kind: 'selecting'; ready: number; total: number }
  | null;

/**
 * The one element on the right, the first that applies (98 §3.5): «Идёт», the AI selecting, «Завершено» — only above the
 * fold: under «Прошедшие занятия» everything is over. Failed picks are no mark: they have a line of their own with a word.
 */
export function lessonRowMark(
  lesson: Pick<LessonListItem, 'status' | 'startsAt' | 'durationMinutes'> & LessonCounts,
  now: number,
  past: boolean,
  lost = 0,
): LessonRowMark {
  if (lessonRunning(lesson, now)) return { kind: 'status', status: 'ACTIVE' };
  const { selecting } = lessonChips(lesson, lost);
  if (selecting) return { kind: 'selecting', ...selecting };
  return lesson.status === 'FINISHED' && !past ? { kind: 'status', status: 'FINISHED' } : null;
}

export type LessonRowView = {
  /** The teacher's own title; an automatic one gives way to the only student («Илья Смирнов»), else «Математика». */
  title: string;
  /**
   * «сегодня, 17:00» · «время не назначено» · «завтра, 16:00 · пока никто не записался» · «сегодня, 15:50 · 3 ученика» when a
   * mark stands in the place of the students.
   */
  caption: string;
  /** The lesson still waits for its time: the caption asks for an action. */
  attention: boolean;
  /** «ошибка подбора: 3» — under the caption, in the attention colour; null — every set is ready. */
  errors: string | null;
  mark: LessonRowMark;
  /** On the right when there is no mark: the student, «3 ученика», «Завершено». */
  meta: string | null;
  /** Everything after the name of the row, for a screen reader: when, the duration, for whom, the state. */
  spoken: string[];
};

export type LessonRowOptions = {
  /** The server-corrected clock of the list: «сегодня», «завтра». */
  now: number;
  /** The row stands under «Прошедшие занятия»: that it is over needs no word on the screen. */
  past?: boolean;
  /** So many of its picks were lost (`useLostPicks`). */
  lost?: number;
  locale: Locale;
  t: Dictionary['planner'];
  zone?: DisplayZone;
};

export function lessonRowView(lesson: LessonListItem, { now, past = false, lost = 0, locale, t, zone = DEVICE_ZONE }: LessonRowOptions): LessonRowView {
  const { common, lessonsList, lessonStatus } = t;
  const { name, student } = lessonRowName(lesson, lesson.soloStudentName);
  // Any lesson without a start says «время не назначено» (the site's caption, 93-sync-lessons §2.4); only one that still
  // waits for its time asks for an action, so only its caption takes the attention colour.
  const attention = isUntimedLesson(lesson);
  const when = lesson.startsAt ? formatLessonWhen(lesson.startsAt, now, locale, common.days, zone) : common.noTimeShort;
  // The eye gets the words that hold together, the ear the plain text.
  const held = lesson.startsAt ? keepWhen(when) : when;
  const nobody = lesson.isOpen && lesson.participantsCount === 0 ? (lesson.status === 'FINISHED' ? lessonsList.nobodyCame : lessonsList.nobodyEnrolled) : null;
  const students = (count: number) => plural(locale, count, common.studentForms);
  const audience = lessonAudience({ ...lesson, soloStudentName: student }, students);
  const mark = lessonRowMark(lesson, now, past, lost);
  const finished = mark?.kind === 'status' && mark.status === 'FINISHED';
  const failed = lessonChips(lesson, lost).errors;
  const errors = failed === null ? null : format(common.errorsCount, { n: failed });
  // The place on the right is taken: with whom the lesson is goes behind its time. Without it exactly the lesson that runs
  // now lost its student.
  const beside = nobody ? keepTogether(nobody) : mark !== null && audience ? keepNames(audience, [audience]) : null;
  const running = mark?.kind === 'status' && mark.status === 'ACTIVE';

  return {
    title: name,
    caption: beside ? `${held}\u00a0· ${beside}` : held,
    attention,
    errors,
    mark: finished ? null : mark,
    meta: finished ? lessonStatus.FINISHED : mark === null ? audience : null,
    spoken: [
      when,
      format(common.minutesShort, { n: lesson.durationMinutes }),
      lesson.soloStudentName ?? nobody ?? audience,
      attention ? lessonsList.assignTime : null,
      errors,
      // The site's chip tooltip stays with the count for a screen reader.
      errors === null ? null : common.errorsCountLessonHint,
      mark?.kind === 'selecting' ? format(lessonsList.selectionInProgress, { ready: mark.ready, total: mark.total }) : null,
      // Under the fold every lesson is over; the word is still said.
      running ? lessonStatus.ACTIVE : lesson.status === 'FINISHED' ? lessonStatus.FINISHED : null,
    ].filter((part): part is string => part !== null),
  };
}
