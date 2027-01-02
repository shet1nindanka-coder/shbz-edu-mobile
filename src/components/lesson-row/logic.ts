// What a row of a lesson in a list of the staff shows (98 §3.5) — one rule for «занятия», the card of the next lesson on the
// overview and the lessons of a student's summary. No React, no RN imports — unit-tested in tests/lesson-row.test.ts.
import type { LessonBoardParticipant, LessonListItem } from '@/api/types';
import { planStateOf } from '@/components/lost-picks/plan-state';
import { lessonRowName } from '@/domain/auto-title';
import { keepNames, keepTogether, keepWhen } from '@/domain/keep-together';
import { deriveScheduledLessonStatus } from '@/domain/lesson-status';
import { formatLessonWhen, lessonUntilText } from '@/domain/lesson-when';
import { DEVICE_ZONE, zonedDayNumber, type DisplayZone } from '@/domain/time-zone';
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

/** So many days ahead an empty lesson says so: the week a teacher prepares. */
const NUMBERS_AHEAD_DAYS = 7;

/** A lesson of the coming week that has not begun yet, by the days of the device. */
function startsThisWeek({ startsAt, status }: Pick<LessonListItem, 'status' | 'startsAt'>, now: number, zone: DisplayZone): boolean {
  if (startsAt === null || status === 'FINISHED') return false;
  return Date.parse(startsAt) > now && zonedDayNumber(startsAt, zone) - zonedDayNumber(now, zone) <= NUMBERS_AHEAD_DAYS;
}

/**
 * A lesson of the coming week has students and not one number: there is something to do before it begins, and its row read like the one of a
 * ready lesson (Игорь, round 7; of tomorrow — round 9; of Tuesday, for the whole week is set at once — Анна, round 10: about it the list kept
 * silent, and the silence read as «всё готово»). Of a later day it is no news, and a pick that runs or has failed says it itself.
 */
export function waitsForNumbers(lesson: Pick<LessonListItem, 'status' | 'startsAt'> & LessonCounts, now: number, lost: number, zone: DisplayZone): boolean {
  const { participantsCount, manage, failedCount, pendingCount } = lesson;
  if (participantsCount === 0 || manage.hasNumbers) return false;
  return startsThisWeek(lesson, now, zone) && failedCount + pendingCount + lost === 0;
}

/**
 * Whether somebody of a lesson that has numbers may be without them: the list knows only «nobody has any» (`manage.hasNumbers`), so the page
 * of such a lesson is asked (`useMissingNumbers`). With one student there is nobody else.
 */
export function mayMissNumbers(lesson: Pick<LessonListItem, 'status' | 'startsAt'> & LessonCounts, now: number, zone: DisplayZone): boolean {
  return lesson.participantsCount > 1 && lesson.manage.hasNumbers && startsThisWeek(lesson, now, zone);
}

/** Who has an empty set and nobody has said so: a pick on its way, failed or lost has a mark of its own, and who will not come needs no numbers. */
export function withoutNumbers(
  participants: readonly Pick<LessonBoardParticipant, 'id' | 'items' | 'attendance' | 'planGeneratedAt' | 'planError' | 'createdAt' | 'planRequestedAt'>[],
  now: number,
): number {
  return participants.filter((participant) => {
    if (participant.items.length > 0 || participant.attendance === 'ABSENT' || participant.attendance === 'EXCUSED') return false;
    const { pending, stale, failed } = planStateOf(participant, now, participant.planRequestedAt);
    return !pending && !stale && !failed;
  }).length;
}

/** `m.common.lesson`: «ведёт {name}», «ведёт {name} и ещё {n}», «без ведущего», «ведёт разработчик». */
export type LessonLeadersTexts = { ledBy: string; ledByMore: string; ledByAll: string; noLeader: string; ledByDeveloper: string };

/** Who leads a lesson, one fact of its caption: the first of them by name, the others by their number. A developer may have no name to show. */
export function lessonLeadersFact(leaders: readonly { name: string }[], t: LessonLeadersTexts): string {
  if (leaders.length === 0) return t.noLeader;
  const name = leaders.map((leader) => leader.name.trim()).find((entry) => entry !== '');
  if (name === undefined) return t.ledByDeveloper;
  return format(leaders.length > 1 ? t.ledByMore : t.ledBy, { name, n: leaders.length - 1 });
}

/** The same aloud, with every name: what is cut from the eye is not cut from the ear. */
export function lessonLeadersSpoken(leaders: readonly { name: string }[], t: LessonLeadersTexts): string {
  const names = leaders.map((leader) => leader.name.trim()).filter((name) => name !== '');
  return (names.length > 1 ? format(t.ledByAll, { names: names.join(', ') }) : lessonLeadersFact(leaders, t)).replaceAll('\u00a0', ' ');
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
   * «сегодня, 17:00» · «время не назначено» · «завтра, 16:00 · пока никто не записался» · «сегодня, 18:30 · номеров пока нет» ·
   * «завтра, 17:00 · у 1 нет номеров» · «сегодня, 15:50 · 3 ученика» when a mark stands in the place of the students; for the developer «вчера, 17:00 · ведёт Анна Петрова».
   */
  caption: string;
  /** The lesson still waits for its time: the caption asks for an action. */
  attention: boolean;
  /** «ИИ не подобрал номера · 3 ученика» — under the caption, in the attention colour; null — every set is ready. */
  errors: string | null;
  mark: LessonRowMark;
  /** On the right when there is no mark: the student, «3 ученика», «Завершено». */
  meta: string | null;
  /** Everything after the name of the row, for a screen reader: when, until when, for whom, the state. */
  spoken: string[];
};

/** `m.common.lesson`: «у {n} нет номеров», «ИИ не подобрал номера», the same with how many students it is about, and — spoken — what to do about it. */
export type LessonNumbersTexts = { missing: string; pickFailed: string; pickFailedFor: readonly string[]; pickFailedHint: string };

export type LessonRowOptions = {
  /** The server-corrected clock of the list: «сегодня», «завтра». */
  now: number;
  /** The row stands under «Прошедшие занятия»: that it is over needs no word on the screen. */
  past?: boolean;
  /** So many of its picks were lost (`useLostPicks`). */
  lost?: number;
  /** So many of its students have no numbers, while the others have (`useMissingNumbers`). */
  missing?: number;
  locale: Locale;
  t: Dictionary['planner'];
  /** `m.common.lesson.noNumbers`, said of a lesson of the coming week that has students and no numbers. */
  noNumbers: string;
  /** `m.common.schedule.until`: the row speaks its end, «до 18:25» (102 · 3.3). */
  until: string;
  /** `m.common.lesson`. Without them nothing is said of `missing`, and a failed pick has the words of the site, «ошибка подбора: 1». */
  texts?: LessonNumbersTexts;
  /** Who leads it is said at the end of the caption. For the developer: all rows of a teacher are his own. */
  leaders?: LessonLeadersTexts;
  zone?: DisplayZone;
};

/** The words of the lesson's page (`planState.pickFailed`): with several students — of how many it is true. */
export function pickFailedText(lesson: Pick<LessonListItem, 'participantsCount'>, failed: number, locale: Locale, texts: LessonNumbersTexts): string {
  return lesson.participantsCount === 1 ? texts.pickFailed : plural(locale, failed, texts.pickFailedFor);
}

/** On a narrow row «ИИ не подобрал / номера · 3 ученика»: the dot hangs at no end of a line. */
export function keepCount(text: string): string {
  return text.replace(/(\S+) · (.+)$/, (_, word: string, rest: string) => `${word}\u00a0·\u00a0${keepTogether(rest)}`);
}

export function lessonRowView(lesson: LessonListItem, { now, past = false, lost = 0, missing = 0, locale, t, noNumbers, until, texts, leaders, zone = DEVICE_ZONE }: LessonRowOptions): LessonRowView {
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
  const errors = failed === null ? null : texts ? pickFailedText(lesson, failed, locale, texts) : format(common.errorsCount, { n: failed });
  // The place on the right is taken: with whom the lesson is goes behind its time. Without it exactly the lesson that runs
  // now lost its student.
  const beside = nobody ? keepTogether(nobody) : mark !== null && audience ? keepNames(audience, [audience]) : null;
  const running = mark?.kind === 'status' && mark.status === 'ACTIVE';
  const empty = waitsForNumbers(lesson, now, lost, zone) ? noNumbers : null;
  const some = texts && missing > 0 && startsThisWeek(lesson, now, zone) ? format(texts.missing, { n: missing }) : null;
  const led = leaders ? lessonLeadersFact(lesson.leaders, leaders) : null;
  // The name goes to the next line in one piece; «и ещё 1» is held by its own words.
  const ledHeld = led && keepNames(led, lesson.leaders.map((leader) => leader.name));

  return {
    title: name,
    caption: [held, beside, empty && keepTogether(empty), some && keepTogether(some), ledHeld].filter(Boolean).join('\u00a0· '),
    attention,
    errors: errors && keepCount(errors),
    mark: finished ? null : mark,
    meta: finished ? lessonStatus.FINISHED : mark === null ? audience : null,
    spoken: [
      when,
      lessonUntilText(lesson, now, locale, until, zone),
      lesson.soloStudentName ?? nobody ?? audience,
      empty,
      some,
      leaders ? lessonLeadersSpoken(lesson.leaders, leaders) : null,
      attention ? lessonsList.assignTime : null,
      errors,
      // Where it can be tried again. The site's words of it send to «доска занятия», which is the whiteboard here (102 · 1.11).
      errors === null ? null : (texts?.pickFailedHint ?? common.errorsCountLessonHint),
      mark?.kind === 'selecting' ? format(lessonsList.selectionInProgress, { ready: mark.ready, total: mark.total }) : null,
      // Under the fold every lesson is over; the word is still said.
      running ? lessonStatus.ACTIVE : lesson.status === 'FINISHED' ? lessonStatus.FINISHED : null,
    ].filter((part): part is string => part !== null),
  };
}
