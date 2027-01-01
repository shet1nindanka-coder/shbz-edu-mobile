// One homework of the review as its card head reads it (the site's `.shbz-hw-head`, owner decision 02.12.2026):
// the label «ДЗ N · Тема», the topics and when it was issued, the deadline with the countdown («через 3 дня»,
// «просрочено на 2 дня» — calendar days in the device zone), the status boxes (solved of all, with mistakes, red,
// unmarked) and the one thing that stands beside them. No React — unit-tested in tests/teacher-card.test.ts.
import type { TeacherHomeworkAssignment } from '@/api/types';
import { homeworkLabelTopics } from '@/domain/auto-title';
import { formatDayMonthTime, shortDay } from '@/domain/dates';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { isSentLate } from '@/domain/homework-photos';
import { homeworkDeadlineState, homeworkDeadlineText, type HomeworkDeadlineTone } from '@/domain/homework-deadline';
import type { NumberCounts } from '@/domain/number-focus';
import { guessNameGender } from '@/domain/person-name';
import { pastMomentInWords } from '@/domain/lesson-when';
import { uncapitalized } from '@/domain/text';
import { zonedDayNumber, type DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';

import { hasQuestion, homeworkWaits, isAssignmentCompleted, isFreshHomework, lastPhotoAt, latestDoneCheck, NO_DOUBTS, unmarkedCount, type OpenDoubts, type QuestionView } from './review-logic';

type ReviewDict = Dictionary['students']['review'];

export type ReviewDeadline = {
  /** «18 декабря, 19:00» (the year only at a far date). */
  date: string;
  /** «через 3 дня» / «просрочено на 2 дня»; null for a completed homework (no countdown needed). */
  relative: string | null;
  tone: HomeworkDeadlineTone;
};

/**
 * The one thing beside the figures of a homework — a tired teacher reads the list by it, without opening the cards:
 * - `lost` — «не сохранилось: 2»: marks he has made here did not get through;
 * - `waiting` — «на проверку · 1 номер», in the words of the overview, or «ИИ не проверил · фото 22 дек.»: it waits for the teacher. Of a
 *   student whose work the AI may not look at it is «ждут проверки · фото 22 дек.»: nothing has gone wrong;
 * - `checking` — «ИИ проверяет»: photos are there, and nothing is asked of him yet;
 * - `unmarked` — «без отметки · 1 номер»: he has marked a part of it, or the check has not found a number — but not one that is not handed
 *   in yet (`UnfoundNumbers.notSent`): a homework half done two days before its deadline asked for something. `begun` — he has looked at these very
 *   photos and marked a part: two numbers of 19 December stood in grey and were forgotten (Анна, round 9);
 * - `photos` — «фото сегодня, 16:39» or «фото нет»: whether the student has sent anything; of an overdue one every number of which has its mark «сдано
 *   в срок, вчера» or «сдано после срока, сегодня»: beside the red «просрочено» one who had sent all of it looked like one who had sent nothing (round
 *   10); of a completed homework «сдано после срока», else only what came today.
 */
export type ReviewAside = { kind: 'lost' | 'waiting' | 'checking' | 'unmarked' | 'photos'; text: string; begun?: true };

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
  /** The one caption of a list row: «до 18 декабря, 19:00 · через 2 дня» or «без срока». */
  caption: string;
  /**
   * The same row without a place for the `aside`: of a homework that waits for the teacher «до 26 декабря, 20:00 · на проверку · 3 номера», in place of
   * how long is left; an overdue one keeps its red countdown.
   */
  captionAlone: string;
  /** The deadline has passed and the homework is not done. */
  attention: boolean;
  completed: boolean;
  /** What stands beside the figures; null — the homework is done, and there is no news of it. */
  aside: ReviewAside | null;
  /**
   * «фото сегодня, 16:41», when the aside speaks of something else: «без отметки · 2 номера» pushed the work of today out, and a teacher
   * who had come for it did not find it (Анна).
   */
  arrived: string | null;
  /** «Вопрос к № 310», «Вопросы: № 310, 312»: the numbers the student has asked about, and the first of them (`hasQuestion`). */
  question: { text: string; numberId: string } | null;
  /** «37/50». */
  done: string;
  /** The status boxes: solved (green + yellow) of all, how many of those are green and with mistakes, red, unmarked. */
  stats: { solved: number; total: number; green: number; yellow: number; red: number; unmarked: number };
  /** Counts for the bar by status. */
  counts: NumberCounts;
};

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

export type SentHomework = Pick<TeacherHomeworkAssignment, 'photos' | 'photoGallery' | 'checks'>;

/**
 * When something was handed in: every photo that is attached now by its own time, every checked batch, and every finished check whose photos
 * the school has removed since — the developer sets for how long they are kept, and «ничего не сдано» was said of a homework that was checked.
 */
export function sentMoments({ photos, photoGallery, checks }: SentHomework): string[] {
  const batches = photoGallery.checked.filter((batch) => batch.photos.length > 0);
  const kept = new Set(batches.map((batch) => batch.checkId));
  return [...photos.map((photo) => photo.createdAt), ...batches.map((batch) => batch.sentAt), ...checks.filter((check) => check.status === 'DONE' && !kept.has(check.id)).map((check) => check.createdAt)];
}

/**
 * Whether the photos of a homework came after its deadline: `all` of them — «сдано после срока» —, or only the `last` ones,
 * «досдано после срока»: one page he had forgotten is not the whole work. Null: in time, without a deadline or without photos. A completed
 * homework said nothing of it, and it is asked by the parents (Анна).
 */
export function sentLate(assignment: SentHomework & Pick<TeacherHomeworkAssignment, 'deadlineAt'>): 'all' | 'last' | null {
  const sent = sentMoments(assignment);
  const late = sent.filter((at) => isSentLate(at, assignment.deadlineAt));
  if (late.length === 0) return null;
  return late.length === sent.length ? 'all' : 'last';
}

/**
 * In the place of the photos when there are none: «пока» only while some may still come; the photos of a finished check were there, and the school
 * has removed them since.
 */
export function noPhotosText(assignment: Pick<TeacherHomeworkAssignment, 'checks' | 'totalNumbers' | 'solvedCount'>, m: MobileDictionary): string {
  if (latestDoneCheck(assignment.checks) !== null) return m.teacher.review.photosRemoved;
  return isAssignmentCompleted(assignment) ? m.common.photos.noneHere : m.teacher.review.noPhotosYet;
}

/** More numbers than this do not make a line. */
const QUESTIONS_NAMED = 3;

function questionOf(assignment: Pick<TeacherHomeworkAssignment, 'numbers'>, view: QuestionView, t: MobileDictionary['teacher']['review']): ReviewSummary['question'] {
  const asked = assignment.numbers.filter((number) => hasQuestion(number, view));
  const [first] = asked;
  if (!first) return null;
  if (asked.length === 1) return { text: format(t.questionTo, { n: first.number }), numberId: first.homeworkNumberId };
  const named = asked.slice(0, QUESTIONS_NAMED).map((number) => number.number).join(', ');
  const numbers = asked.length > QUESTIONS_NAMED ? format(t.questionsMore, { numbers: named, n: asked.length - QUESTIONS_NAMED }) : named;
  return { text: format(t.questionsTo, { numbers }), numberId: first.homeworkNumberId };
}

const isToday = (at: string, now: number, zone: DisplayZone) => zonedDayNumber(now, zone) - zonedDayNumber(at, zone) <= 0;

/** Photos of today lie in some of these homeworks: the fold over the completed ones says so. */
export function sentToday(assignments: readonly Pick<TeacherHomeworkAssignment, 'photoGallery'>[], now: number, zone: DisplayZone): boolean {
  return assignments.some((assignment) => {
    const at = lastPhotoAt(assignment.photoGallery);
    return at !== null && isToday(at, now, zone);
  });
}

/** «сегодня», «вчера», «22 дек.». */
function photoDay(at: string, now: number, locale: Locale, days: Dictionary['planner']['common']['days'], zone: DisplayZone): string {
  const ago = zonedDayNumber(now, zone) - zonedDayNumber(at, zone);
  return ago <= 0 ? days.today : ago === 1 ? days.yesterday : shortDay(at, locale, zone, now);
}

export function reviewSummary(
  assignment: TeacherHomeworkAssignment,
  now: number,
  locale: Locale,
  dict: Dictionary,
  m: MobileDictionary,
  zone: DisplayZone,
  {
    doubts = NO_DOUBTS,
    marked,
    read,
    lost = 0,
    notSent = [],
    aiConsent = true,
  }: { doubts?: OpenDoubts; lost?: number; /** «Ещё не сдано» (`unfoundNumbers`). */ notSent?: readonly string[]; /** The AI may look at his solutions. */ aiConsent?: boolean } & Omit<QuestionView, 'fresh'> = {},
): ReviewSummary {
  const t = dict.students.review;
  const mt = m.teacher.review;
  const completed = isAssignmentCompleted(assignment);
  const waits = homeworkWaits(assignment, doubts, now);
  const late = sentLate(assignment);
  const lateText = late === null ? null : late === 'all' ? mt.sentLate : mt.sentLateLast;
  let deadline: ReviewDeadline | null = null;
  if (assignment.deadlineAt) {
    const state = homeworkDeadlineState(new Date(assignment.deadlineAt), new Date(now), zone, completed || assignment.handedIn);
    // [MOBILE] Sent after the deadline, and nobody has looked at it yet: a red «просрочено» that grows by a day while the photos wait for the
    // teacher is his delay, not the student's. Once he has marked and something is still to be solved, it is overdue again.
    const lateAndWaits = state.tone === 'overdue' && waits.photos !== null ? lateText : null;
    deadline = {
      date: formatDayMonthTime(assignment.deadlineAt, locale, zone, now),
      relative: state.tone === 'done' ? null : (lateAndWaits ?? homeworkDeadlineText(state, t, locale)),
      tone: lateAndWaits ? 'later' : state.tone,
    };
  }
  // «3 дек.» — day numeric + month short in the device zone (93 §2.8.1).
  const issued = shortDay(assignment.createdAt, locale, zone, now);
  const unmarked = unmarkedCount(assignment);
  const left = unmarked - assignment.numbers.filter((number) => number.status === null && notSent.includes(number.number)).length;
  const photoAt = lastPhotoAt(assignment.photoGallery);
  const photosAt = photoAt ? format(mt.photosAt, { when: pastMomentInWords(photoAt, now, locale, dict.planner.common.days, zone) }) : null;
  const today = photoAt !== null && isToday(photoAt, now, zone);
  let aside: ReviewAside | null = null;
  let sentWhole = false;
  if (lost > 0) aside = { kind: 'lost', text: format(mt.notSavedCount, { n: lost }) };
  else if (waits.numbers > 0) aside = { kind: 'waiting', text: plural(locale, waits.numbers, mt.toReviewForms) };
  else if (waits.photos?.state === 'running') aside = { kind: 'checking', text: mt.aiChecking };
  else if (waits.photos) {
    const when = photoDay(waits.photos.at ?? assignment.createdAt, now, locale, dict.planner.common.days, zone);
    aside = { kind: 'waiting', text: aiConsent ? format(mt.aiNotChecked, { when }) : `${uncapitalized(dict.student.photos.gallery.pending)} · ${format(mt.photosAt, { when })}` };
  }
  // Nothing to mark by — and a number without a mark is no news: the student has not sent it.
  else if (photoAt && assignment.markedCount > 0 && left > 0) {
    aside = { kind: 'unmarked', text: plural(locale, left, mt.unmarkedForms), ...(assignment.photoGallery.reviewedAt !== null ? { begun: true as const } : null) };
  } else if (deadline?.tone === 'overdue' && photoAt && unmarked === 0) {
    sentWhole = true;
    aside = { kind: 'photos', text: `${lateText ?? mt.sentInTime}, ${photoDay(photoAt, now, locale, dict.planner.common.days, zone)}` };
  } else if (!completed) aside = { kind: 'photos', text: photosAt ?? mt.noPhotos };
  else if (lateText) aside = { kind: 'photos', text: lateText };
  else if (photosAt && today) aside = { kind: 'photos', text: photosAt };
  const saysDay = sentWhole || aside?.text === photosAt || (aside?.kind === 'waiting' && waits.numbers === 0);
  const until = deadline && format(t.deadlineUntil, { date: deadline.date });
  const caption = deadline ? [until, deadline.relative].filter(Boolean).join(' · ') : m.common.deadline.none;
  const attention = deadline?.tone === 'overdue';
  return {
    title: homeworkAssignmentLabel(assignment, locale),
    // The site's review page passes `homeworkLabelTopics`: the topic is already in «ДЗ N · Тема».
    meta: [homeworkLabelTopics(assignment), issued ? issuedText(assignment, issued, t) : null].filter(Boolean).join(' · '),
    deadline,
    caption,
    captionAlone: aside?.kind === 'waiting' && !attention ? [until, aside.text].filter(Boolean).join(' · ') : caption,
    attention,
    completed,
    aside,
    arrived: today && !saysDay ? photosAt : null,
    question: questionOf(assignment, { marked, read, fresh: isFreshHomework(assignment, now) }, mt),
    done: format(m.common.numbers.doneOf, { done: assignment.solvedCount, total: assignment.totalNumbers }),
    stats: { solved: assignment.solvedCount, total: assignment.totalNumbers, green: assignment.greenCount, yellow: assignment.yellowCount, red: assignment.redCount, unmarked },
    counts: { green: assignment.greenCount, yellow: assignment.yellowCount, red: assignment.redCount, none: unmarked },
  };
}
