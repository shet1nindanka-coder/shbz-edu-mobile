// One homework of the review as its card head reads it (the site's `.shbz-hw-head`, owner decision 02.12.2026):
// the label «ДЗ N · Тема», the topics and when it was issued, the deadline with the countdown («через 3 дня»,
// «просрочено на 2 дня» — calendar days in the device zone) and the status boxes (solved of all, red,
// unmarked). No React — unit-tested in tests/teacher-card.test.ts.
import type { TeacherHomeworkAssignment } from '@/api/types';
import { homeworkLabelTopics } from '@/domain/auto-title';
import { formatInZone } from '@/domain/dates';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { homeworkDeadlineState, type HomeworkDeadlineTone } from '@/domain/homework-deadline';
import type { NumberCounts } from '@/domain/number-focus';
import { guessNameGender } from '@/domain/person-name';
import type { DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';

import { isAssignmentCompleted, numbersToCheck, unmarkedCount } from './review-logic';
import { shortDateTime } from './short-date';

type ReviewDict = Dictionary['students']['review'];

export type ReviewDeadline = {
  /** «7 дек., 23:59» (the year only outside the current one). */
  date: string;
  /** «через 3 дня» / «просрочено на 2 дня»; null for a completed homework (no countdown needed). */
  relative: string | null;
  tone: HomeworkDeadlineTone;
};

export type ReviewSummary = {
  /** «ДЗ 2 · Логарифмические уравнения», or the teacher's own title. */
  title: string;
  /**
   * The topics the title does not name yet (`homeworkLabelTopics`) and who issued it when: «Логарифмы, Проценты ·
   * выдала Анна Петрова 1 дек.»; «выдали вы 1 дек.» under «ДЗ 2 · Логарифмы».
   */
  meta: string;
  /** The deadline; null when the homework has none. */
  deadline: ReviewDeadline | null;
  /** The one caption of a list row: «Срок 7 дек., 23:59 · через 3 дня» or «без срока». */
  caption: string;
  /** The deadline has passed and the homework is not done. */
  attention: boolean;
  completed: boolean;
  /** How many numbers wait for the teacher: the red counter of a tablet list row. */
  waiting: number;
  /** «5 номеров ждут проверки» for screen readers; empty when nothing waits. */
  waitingLabel: string;
  /** «37/50». */
  done: string;
  /** The status boxes: solved (green + yellow) of all, red, unmarked. */
  stats: { solved: number; total: number; red: number; unmarked: number };
  /** Counts for the bar by status. */
  counts: NumberCounts;
};

/** «сегодня» / «завтра» / «через 3 дня» / «просрочено» / «просрочено на 2 дня» (the site's `deadlineRelativeText`). */
export function deadlineRelativeText(state: { tone: HomeworkDeadlineTone; days: number }, locale: Locale, t: ReviewDict): string | null {
  if (state.tone === 'done') return null;
  if (state.tone === 'overdue') return state.days === 0 ? t.deadlineOverdueToday : plural(locale, state.days, t.deadlineOverdueForms);
  if (state.days === 0) return t.deadlineToday;
  return state.days === 1 ? t.deadlineTomorrow : plural(locale, state.days, t.deadlineInForms);
}

/**
 * «выдали вы 3 дек.» / «выдала Анна Петрова 3 дек.» / «выдано 3 дек.» (the site's `issuedText`, 93 §2.8.1): the
 * gender is guessed from the issuer's name (an account has none); not guessed → the genderless form; no recorded
 * issuer (or a deleted teacher) → the date alone.
 */
export function issuedText(
  assignment: Pick<TeacherHomeworkAssignment, 'issuedByViewer' | 'issuedByName'>,
  date: string,
  t: ReviewDict,
): string {
  if (assignment.issuedByViewer) return format(t.issuedBy.self, { date });
  if (!assignment.issuedByName) return format(t.issuedOn, { date });
  const gender = guessNameGender(assignment.issuedByName);
  const template = gender === 'female' ? t.issuedBy.female : gender === 'male' ? t.issuedBy.male : t.issuedBy.unknown;
  return format(template, { name: assignment.issuedByName, date });
}

export function reviewSummary(
  assignment: TeacherHomeworkAssignment,
  now: number,
  locale: Locale,
  dict: Dictionary,
  m: MobileDictionary,
  zone: DisplayZone,
): ReviewSummary {
  const t = dict.students.review;
  const completed = isAssignmentCompleted(assignment);
  let deadline: ReviewDeadline | null = null;
  if (assignment.deadlineAt) {
    const state = homeworkDeadlineState(new Date(assignment.deadlineAt), new Date(now), zone, completed);
    deadline = { date: shortDateTime(assignment.deadlineAt, now, locale, zone), relative: deadlineRelativeText(state, locale, t), tone: state.tone };
  }
  // «3 дек.» — day numeric + month short in the device zone (93 §2.8.1).
  const issued = formatInZone(assignment.createdAt, 'dayMonthShort', locale, zone);
  const waiting = numbersToCheck(assignment).length;
  const unmarked = unmarkedCount(assignment);
  const caption = deadline ? [format(t.deadlineUntil, { date: deadline.date }), deadline.relative].filter(Boolean).join(' · ') : m.common.deadline.none;
  return {
    title: homeworkAssignmentLabel(assignment, locale),
    // The site's review page passes `homeworkLabelTopics`: the topic is already in «ДЗ N · Тема».
    meta: [homeworkLabelTopics(assignment), issued ? issuedText(assignment, issued, t) : null].filter(Boolean).join(' · '),
    deadline,
    caption,
    attention: deadline?.tone === 'overdue',
    completed,
    waiting,
    waitingLabel: waiting > 0 ? plural(locale, waiting, m.teacher.review.toCheckForms) : '',
    done: format(m.common.numbers.doneOf, { done: assignment.solvedCount, total: assignment.totalNumbers }),
    stats: { solved: assignment.solvedCount, total: assignment.totalNumbers, red: assignment.redCount, unmarked },
    counts: { green: assignment.greenCount, yellow: assignment.yellowCount, red: assignment.redCount, none: unmarked },
  };
}
