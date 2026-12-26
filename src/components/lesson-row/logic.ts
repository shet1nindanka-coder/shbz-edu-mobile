// What a row of a lesson in a list of the staff shows (98 §3.5) — one rule for «занятия», the card of the next lesson on the
// overview and the lessons of a student's summary. No React, no RN imports — unit-tested in tests/lesson-row.test.ts.
import type { LessonListItem } from '@/api/types';
import { lessonRowName } from '@/domain/auto-title';
import { keepTogether, keepWhen } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { DEVICE_ZONE, type DisplayZone } from '@/domain/time-zone';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';

/** A lesson that waits for its time («Без времени»): no start and not finished (93-sync-lessons §2.4). */
export function isUntimedLesson(lesson: Pick<LessonListItem, 'startsAt' | 'status'>): boolean {
  return !lesson.startsAt && lesson.status !== 'FINISHED';
}

/**
 * For whom a lesson is, on the right of its row: the only student — unless he is the row's title already, then the caller
 * passes null — else how many there are («3 ученика»). Nobody yet is said in the caption, a zero is not written.
 */
export function lessonAudience(lesson: Pick<LessonListItem, 'soloStudentName' | 'isOpen' | 'participantsCount'>, students: (count: number) => string): string | null {
  if (lesson.soloStudentName) return lesson.soloStudentName;
  return (lesson.isOpen && lesson.participantsCount > 0) || lesson.participantsCount > 1 ? students(lesson.participantsCount) : null;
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

export type LessonRowMark =
  | { kind: 'errors'; count: number }
  | { kind: 'status'; status: 'ACTIVE' | 'FINISHED' }
  | { kind: 'selecting'; ready: number; total: number }
  | null;

/**
 * The mark that takes the place of the audience, the first that applies (98 §3.5): failed picks, «Идёт», the AI selecting,
 * «Завершено» — only above the fold: under «Прошедшие занятия» everything is over.
 */
export function lessonRowMark(
  lesson: Pick<LessonListItem, 'status' | 'failedCount' | 'readyCount' | 'participantsCount' | 'pendingCount'>,
  past: boolean,
): LessonRowMark {
  const chips = lessonChips(lesson);
  if (chips.errors !== null) return { kind: 'errors', count: chips.errors };
  if (lesson.status === 'ACTIVE') return { kind: 'status', status: 'ACTIVE' };
  if (chips.selecting) return { kind: 'selecting', ...chips.selecting };
  return lesson.status === 'FINISHED' && !past ? { kind: 'status', status: 'FINISHED' } : null;
}

export type LessonRowView = {
  /** The teacher's own title; an automatic one gives way to the only student («Илья Смирнов»), else «Математика». */
  title: string;
  /** «сегодня, 17:00» · «время не назначено» · «завтра, 16:00 · пока никто не записался». */
  caption: string;
  /** The lesson still waits for its time: the caption asks for an action. */
  attention: boolean;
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
  locale: Locale;
  t: Dictionary['planner'];
  zone?: DisplayZone;
};

export function lessonRowView(lesson: LessonListItem, { now, past = false, locale, t, zone = DEVICE_ZONE }: LessonRowOptions): LessonRowView {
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
  const mark = lessonRowMark(lesson, past);
  const finished = mark?.kind === 'status' && mark.status === 'FINISHED';

  return {
    title: name,
    caption: nobody ? `${held}\u00a0· ${keepTogether(nobody)}` : held,
    attention,
    mark: finished ? null : mark,
    meta: finished ? lessonStatus.FINISHED : mark === null ? audience : null,
    spoken: [
      when,
      format(common.minutesShort, { n: lesson.durationMinutes }),
      lesson.soloStudentName ?? nobody ?? audience,
      attention ? lessonsList.assignTime : null,
      mark?.kind === 'errors' ? format(common.errorsCount, { n: mark.count }) : null,
      // The site's chip tooltip stays with the count for a screen reader.
      mark?.kind === 'errors' ? common.errorsCountLessonHint : null,
      mark?.kind === 'selecting' ? format(lessonsList.selectionInProgress, { ready: mark.ready, total: mark.total }) : null,
      // Under the fold every lesson is over; the word is still said. So is «Идёт» of a lesson whose place the errors took.
      lesson.status === 'PLANNED' ? null : lessonStatus[lesson.status],
    ].filter((part): part is string => part !== null),
  };
}
