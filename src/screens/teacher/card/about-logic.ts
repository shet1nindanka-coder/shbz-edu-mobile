// Pure rules of the «Об ученике» segment (the site's `components/student-overview-view.tsx`): how the facts
// of `buildStudentOverview` read. "N days ago" is counted in the device zone (the site shows dates in the
// reader's zone). No React — unit-tested in tests/teacher-about-logic.test.ts.
import type { AssignBoardTopic, AttendanceStatus, OverviewHomeworkState, StudentOverviewDto, TeacherHomeworkAssignment, TeacherStudentLesson } from '@/api/types';
import { formatInZone, shortDay } from '@/domain/dates';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { joinCounts } from '@/domain/join-counts';
import { keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { guessNameGender } from '@/domain/person-name';
import { speedScale } from '@/domain/speed-scale';
import { ACTIVITY_WINDOW_DAYS } from '@/domain/student-overview';
import { topicFact } from '@/domain/student-lesson-name';
import { relativeDay } from '@/domain/student-row-details';
import { calendarDaysBetweenZoned, SCHOOL_ZONE, type DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';

import { asksAttendance, attendanceOutcome, hasResults, lessonMarks, skippedWord, type LessonMarks, type LessonOutcome } from './lesson-outcome';
import { lessonsByStart, otherTeacherLessonAt } from './lessons-logic';
import { homeworkWaits, isAssignmentCompleted, waitsWhole } from './review-logic';
import { sentLate, sentMoments, type SentHomework } from './review-summary';

type AboutDict = Dictionary['students']['about'];
type AiProfileDict = Dictionary['students']['aiProfile'];

/** «сегодня» / «вчера» / «3 дня назад» of an instant, in the device zone. */
export function daysAgoText(at: string, now: number, zone: DisplayZone, t: AboutDict, locale: Locale): string {
  const days = calendarDaysBetweenZoned(at, now, zone);
  if (days <= 0) return t.today;
  return days === 1 ? t.yesterday : format(plural(locale, days, t.daysAgoForms), { n: days });
}

/** Mistakes named plainly («путает или теряет знак — 3»); a kind without a label is skipped (the site's rule). */
export function overviewMistakes(mistakes: StudentOverviewDto['weak']['mistakes'], t: AboutDict): { label: string; n: number }[] {
  const labels: Record<string, string | undefined> = t.weak.kinds;
  return mistakes.flatMap((mistake) => {
    const label = labels[mistake.kind];
    return label ? [{ label, n: mistake.count }] : [];
  });
}

const DAY_MS = 86_400_000;

// ───────────────────────────── how long he is here ─────────────────────────────

/**
 * The days since he came to the school, today with them, while they are fewer than the thirty of the site's figures; null — he is here for
 * longer, or it is not read. «1 из последних 30» was said of a boy who had come this morning and had worked this morning (Анна, Игорь).
 */
export function daysAtSchool(createdAt: string | undefined, now: number, zone: DisplayZone): number | null {
  if (createdAt === undefined) return null;
  const days = Math.max(0, calendarDaysBetweenZoned(createdAt, now, zone)) + 1;
  return days < ACTIVITY_WINDOW_DAYS ? days : null;
}

/** The weeks of «Засчитано» he was here for: one that had ended before he came is no week without work. The last one always stays. */
export function weeksAtSchool(level: Pick<StudentOverviewDto['level'], 'solvedByWeek' | 'weekStarts'>, createdAt: string | undefined): { count: number; start: string }[] {
  const weeks = level.solvedByWeek.map((count, index) => ({ count, start: level.weekStarts[index] ?? '' }));
  if (createdAt === undefined) return weeks;
  return weeks.filter(({ start }, index) => index === weeks.length - 1 || Date.parse(start) + 7 * DAY_MS > Date.parse(createdAt));
}

// ───────────────────────────── a newcomer ─────────────────────────────

/**
 * Nobody has worked with him yet: the short page (`AboutNewcomer`). The site's `isEmpty` ends with the first homework that is given, and
 * four blocks were drawn of nothing. An overdue homework, a mark, his own first step or a lesson that is over open the full one.
 */
export function isNewcomer({ isEmpty, hasWorkFacts, current, discipline }: StudentOverviewDto, lessons: readonly Pick<TeacherStudentLesson, 'status'>[] | null | undefined): boolean {
  if (isEmpty) return true;
  return !hasWorkFacts && current.lessons.length === 0 && discipline.lastActivityAt === null && !(lessons ?? []).some((lesson) => lesson.status === 'FINISHED');
}

// ───────────────────────────── the last lessons ─────────────────────────────

/** A lesson of «Последние занятия». */
export type AboutLesson = {
  key: string;
  /** The page of the lesson, when the viewer may open it: a teacher his own, a developer any. */
  lessonId: string | null;
  name: string;
  /** Its start, or when one without a time was made. */
  date: string;
  topics: readonly string[];
  marks: LessonMarks;
  /** Not among the teacher's own lessons: he looked for it on «Занятия» and thought he had forgotten it. */
  withOther: boolean;
  /** The results do not say whether the student was there (`asksAttendance`), and the page of the lesson can be asked. */
  asks: boolean;
};

type OverviewLesson = StudentOverviewDto['current']['lessons'][number];
/** As far back a lesson of his own is added to those of the overview; a lesson of last month is on «Занятия». */
const OWN_LESSONS_MS = 14 * DAY_MS;
const LESSONS_SHOWN = 3;

/**
 * The last three lessons. The overview knows them by their hours alone; the teacher's own ones are found among `own` by that hour, so a
 * row can be opened and asked who was there. The overview leaves out a lesson without numbers nobody has marked the attendance of (a
 * rule of the site): of the last two weeks a teacher's own one is put in, or he would never learn that the mark is missing.
 * `own` undefined — his lessons are not read: the rows are those of the overview.
 */
export function aboutLessons(
  lessons: readonly OverviewLesson[],
  own: readonly TeacherStudentLesson[] | undefined,
  { now, teacher, untitled }: { now: number; teacher: boolean; untitled: string },
): AboutLesson[] {
  const momentOf = (lesson: Pick<TeacherStudentLesson, 'startsAt' | 'createdAt'>) => Date.parse(lesson.startsAt ?? lesson.createdAt);
  const known = lessons.map((lesson, index): AboutLesson => {
    const match = own?.find((entry) => momentOf(entry) === Date.parse(lesson.date));
    const marks = { total: lesson.total, solved: lesson.solved, partial: lesson.partial, notSolved: lesson.notSolved, skipped: lesson.skipped, unmarked: lesson.unmarked };
    return {
      key: match?.id ?? `${index}`,
      lessonId: match?.id ?? null,
      name: lesson.nameNearTime?.trim() || untitled,
      date: lesson.date,
      topics: lesson.topics,
      marks,
      withOther: teacher && own !== undefined && !match,
      // Of one without numbers too: «без номеров» stood here where «Занятия» says «опоздал, без номеров» (round 10).
      asks: match !== undefined && asksAttendance(marks),
    };
  });
  const added = (teacher ? (own ?? []) : [])
    .filter((lesson) => lesson.status === 'FINISHED' && now - momentOf(lesson) <= OWN_LESSONS_MS && !known.some((row) => row.lessonId === lesson.id))
    .map((lesson): AboutLesson => {
      const marks = lessonMarks(lesson.items);
      return {
        key: lesson.id,
        lessonId: lesson.id,
        name: lesson.nameNearTime.trim() || untitled,
        date: lesson.startsAt ?? lesson.createdAt,
        topics: [...new Set(lesson.items.map((item) => item.topicTitle))],
        marks,
        withOther: false,
        asks: asksAttendance(marks),
      };
    });
  return [...known, ...added].sort((left, right) => Date.parse(right.date) - Date.parse(left.date)).slice(0, LESSONS_SHOWN);
}

type Texts = { dict: Dictionary; m: MobileDictionary };

/** «ср, 23 декабря, 17:00» · «с другим учителем» · «Ещё тема: Линейные уравнения» (`topicFact`: nothing its name has said already). */
export function aboutLessonFacts(lesson: AboutLesson, now: number, locale: Locale, zone: DisplayZone, { dict, m }: Texts): string[] {
  const { topicAlso, topicsAlso } = m.shell.notifications;
  const topic = topicFact({ nameNearTime: lesson.name, topicTitles: lesson.topics }, { topicMore: dict.planner.lessonBoard.topicMore, topicAlso, topicsAlso });
  return [formatLessonWhen(lesson.date, now, locale, dict.planner.common.days, zone), lesson.withOther ? m.teacher.card.withOther : null, topic].filter((fact): fact is string => fact !== null);
}

/**
 * How the lesson ended. Results speak for themselves; without one the attendance does (`attendanceOutcome`). Not known — another
 * teacher's lesson, no connection — «засчитано 0 из 7»: «не успел» would say that he was there, and the site's «без попытки» under a row
 * with «не успел» was asked about as another thing (Игорь).
 */
export function aboutLessonResult(lesson: AboutLesson, attendance: AttendanceStatus | undefined, studentName: string, texts: Texts): LessonOutcome {
  const { marks } = lesson;
  if (lesson.asks && attendance !== undefined) return attendanceOutcome(attendance, marks, studentName, texts);
  if (marks.total > 0 && asksAttendance(marks)) return { text: format(texts.m.teacher.card.countedOf, { n: 0, total: marks.total }), toMark: false };
  const t = texts.dict.students.about;
  return { text: overviewLessonResult(marks, t, hasResults(marks) ? skippedWord(studentName, texts) : t.counts.skipped), toMark: false };
}

/**
 * The result line of a recent lesson: the results once any is marked — with how many numbers still have no mark («…
 * · без отметки 5»: an unmarked one is not «не решено», 95 §2.6 item 3) — else «итоги ещё не отмечены». The student was there
 * but got no numbers (everything was solved on the board) — «без номеров» (99 §7.5). `skipped` — the word of a number he had no time for.
 */
export function overviewLessonResult(lesson: LessonMarks, t: AboutDict, skipped: string = t.counts.skipped): string {
  if (lesson.total === 0) return t.current.lessonNoNumbers;
  if (lesson.total === lesson.unmarked) return format(t.current.lessonUnmarked, { total: lesson.total });
  const result = format(t.current.lessonResult, {
    counts: joinCounts([
      [lesson.solved, t.counts.solved],
      [lesson.partial, t.counts.yellow],
      [lesson.notSolved, t.counts.red],
      [lesson.skipped, skipped],
    ]),
    total: lesson.total,
  });
  return lesson.unmarked > 0 ? `${result} · ${format(t.current.lessonPartlyMarked, { n: lesson.unmarked })}` : result;
}

/**
 * The first lesson of a student. `name` — the title its teacher has given it; an auto-title and somebody else's lesson have none.
 * `withOther` is said only when it is so (`otherTeacherLessonAt`).
 */
export type ComingLesson = { at: string; lessonId: string | null; name: string | null; withOther: boolean };

/**
 * The lesson a student who has had none waits for: the teacher's own one, or — sooner than it — one with somebody else, known
 * by its hour from his row in the list of students.
 */
export function newcomerLesson(
  own: readonly TeacherStudentLesson[] | undefined,
  nextLessonAt: string | null,
  schedule: Parameters<typeof otherTeacherLessonAt>[2] | undefined,
  now: number,
): ComingLesson | null {
  const ahead = lessonsByStart((own ?? []).filter((lesson) => lesson.startsAt !== null && lesson.status !== 'FINISHED'))[0];
  const other = nextLessonAt !== null && Date.parse(nextLessonAt) > now && !(own ?? []).some((lesson) => lesson.startsAt !== null && Date.parse(lesson.startsAt) === Date.parse(nextLessonAt));
  if (other && own !== undefined && (!ahead?.startsAt || Date.parse(nextLessonAt) < Date.parse(ahead.startsAt))) {
    return { at: nextLessonAt, lessonId: null, name: null, withOther: otherTeacherLessonAt(nextLessonAt, own, schedule ?? [], now) !== null };
  }
  return ahead?.startsAt ? { at: ahead.startsAt, lessonId: ahead.id, name: ahead.autoTitle ? null : ahead.nameNearTime.trim() || null, withOther: false } : null;
}

// ───────────────────────────── homework ─────────────────────────────

export type HomeworkChip = {
  label: string;
  tone: 'red' | 'green' | 'yellow' | 'muted';
};

/** The chip after a recent homework: overdue wins over its state. One that was sent in time and waits for the teacher — `aboutHomeworks`. */
export function overviewHomeworkChip(homework: { state: OverviewHomeworkState; overdue: boolean }, t: AboutDict): HomeworkChip {
  if (homework.overdue) return { label: t.current.state.overdue, tone: 'red' };
  const tone = homework.state === 'done' ? 'green' : homework.state === 'partial' ? 'yellow' : 'muted';
  return { label: t.current.state[homework.state], tone };
}

/**
 * «ДЗ за 2 месяца»: «выполнено 4, в работе 1» and, by itself, «просрочено 2» — the words of the chips and of the tab «ДЗ». The site's
 * «частично» and «не начато» count marks, also of older works, and named a homework nobody had begun «частично» (Анна).
 */
export function homeworkPace(homework: { total: number; done: number; overdue: number }, t: AboutDict, m: MobileDictionary['teacher']['card']): { calm: string; overdue: string | null } {
  const inWork = homework.total - homework.done - homework.overdue;
  return {
    // Of nothing but overdue ones the list would keep one zero, «выполнено 0».
    calm:
      homework.done + inWork > 0
        ? joinCounts([
            [homework.done, t.counts.done],
            [inWork, m.homeworkCounts.inWork],
          ])
        : '',
    overdue: homework.overdue > 0 ? format(m.homeworkCounts.overdue, { n: homework.overdue }) : null,
  };
}

/** The two months of «ДЗ за 2 месяца» (`DISCIPLINE_WINDOW_DAYS` of the port): by the deadline, without one by the issue. */
const DISCIPLINE_MS = 60 * DAY_MS;
const LATELY_MS = 30 * DAY_MS;

type Counted = Pick<TeacherHomeworkAssignment, 'totalNumbers' | 'solvedCount'>;
type WithPhotos = SentHomework & Pick<TeacherHomeworkAssignment, 'deadlineAt' | 'createdAt'>;

/** How many homeworks of those two months had photos after the deadline. */
export function lateHomeworks(assignments: readonly WithPhotos[], now: number): number {
  return assignments.filter((assignment) => Date.parse(assignment.deadlineAt ?? assignment.createdAt) >= now - DISCIPLINE_MS && sentLate(assignment) !== null).length;
}

/**
 * What is said in the place of the mistakes when the overview names none. Nothing was handed in for 30 days: «Ошибок в ДЗ за 30 дней нет»
 * praised a boy who had sent nothing (Анна). A number of what was handed in is yellow or red: the check has not said of what kind the
 * mistake is, and «ошибок не нашла» stood beside «с ошибками 3». Else it has found none. He has never been given any — that is said, and
 * not that he has sent nothing. `notDue` — he has sent nothing, and nothing had to be sent yet: one is at work, and no deadline has passed.
 * `unchecked` — no check has looked at what he sent: the teacher checks it, and «ошибок не нашла» would be said of nobody's work (100 §1 O7).
 */
export function noMistakesNamed(
  assignments: readonly (SentHomework & Counted & Pick<TeacherHomeworkAssignment, 'yellowCount' | 'redCount' | 'deadlineAt'>)[],
  now: number,
): 'notIssued' | 'notDue' | 'nothingSent' | 'unchecked' | 'unnamed' | 'none' {
  if (assignments.length === 0) return 'notIssued';
  const lately = assignments.filter((assignment) => sentMoments(assignment).some((at) => now - Date.parse(at) <= LATELY_MS));
  if (lately.length === 0) {
    const due = assignments.some(({ deadlineAt }) => deadlineAt !== null && Date.parse(deadlineAt) < now);
    return !due && assignments.some((assignment) => !isAssignmentCompleted(assignment)) ? 'notDue' : 'nothingSent';
  }
  const checked = lately.some(({ checks, photoGallery }) => checks.some((check) => check.status === 'DONE') || photoGallery.checked.some((batch) => batch.status === 'DONE'));
  if (!checked) return 'unchecked';
  return lately.some((assignment) => assignment.yellowCount + assignment.redCount > 0) ? 'unnamed' : 'none';
}

/** A homework of «Последние ДЗ». */
export type AboutHomework = {
  key: string;
  /** Its page; null while only the overview is read, which does not know it. */
  assignmentId: string | null;
  title: string;
  chip: HomeworkChip;
  marks: { green: number; yellow: number; red: number; total: number };
  deadlineAt: string | null;
  /** «фото нет», «сдано после срока»: what a parent is told of it. */
  photos: string | null;
};

const OVERDUE_SHOWN = 3;

/**
 * The homeworks a teacher has to speak of: every overdue one, the latest deadline first, then the newest of the overview, each once. The
 * overview has the three newest alone, and the overdue one was not among them. Not read yet — those three. One that was sent in time is not
 * overdue: after its deadline it is «на проверку · 3 номера», the figure of the overview and of its card.
 */
export function aboutHomeworks(
  homeworks: StudentOverviewDto['current']['homeworks'],
  assignments: readonly TeacherHomeworkAssignment[] | undefined,
  now: number,
  locale: Locale,
  { dict, m }: Texts,
): AboutHomework[] {
  const t = dict.students.about;
  const isOverdue = (assignment: TeacherHomeworkAssignment) =>
    !isAssignmentCompleted(assignment) && !assignment.handedIn && assignment.deadlineAt !== null && Date.parse(assignment.deadlineAt) < now;
  const read = (assignment: TeacherHomeworkAssignment): AboutHomework => {
    const completed = isAssignmentCompleted(assignment);
    const isSent = sentMoments(assignment).length > 0;
    // A red mark may come from an older work or from a lesson: without a photo and a solved number nobody has begun this one. Nor is the red
    // counted: «не решено 2 из 2» under «не начато» was asked about — not begun, or not solved?
    const untouched = !isSent && assignment.solvedCount === 0;
    const late = sentLate(assignment);
    return {
      key: assignment.id,
      assignmentId: assignment.id,
      title: homeworkAssignmentLabel(assignment, locale),
      chip: waitsWhole(assignment, now)
        ? { label: plural(locale, homeworkWaits(assignment, undefined, now).numbers, m.teacher.review.toReviewForms), tone: 'yellow' }
        : overviewHomeworkChip({ state: completed ? 'done' : untouched ? 'untouched' : 'partial', overdue: isOverdue(assignment) }, t),
      marks: { green: assignment.greenCount, yellow: assignment.yellowCount, red: untouched ? 0 : assignment.redCount, total: assignment.totalNumbers },
      deadlineAt: assignment.deadlineAt,
      photos: late === 'all' ? m.teacher.review.sentLate : late === 'last' ? m.teacher.review.sentLateLast : !completed && !isSent ? m.teacher.review.noPhotos : null,
    };
  };
  const overdue = (assignments ?? [])
    .filter(isOverdue)
    .sort((left, right) => Date.parse(right.deadlineAt ?? '') - Date.parse(left.deadlineAt ?? ''))
    .slice(0, OVERDUE_SHOWN);
  /** The same word for it before «ДЗ» is read, by what the overview alone knows. */
  const overviewChip = (homework: (typeof homeworks)[number]): HomeworkChip =>
    homework.handedIn && homework.state !== 'done' && homework.deadlineAt !== null && Date.parse(homework.deadlineAt) < now
      ? { label: plural(locale, homework.total - homework.green - homework.yellow, m.teacher.review.toReviewForms), tone: 'yellow' }
      : overviewHomeworkChip(homework, t);
  const newest = homeworks.flatMap((homework, index): AboutHomework[] => {
    // The overview knows a homework by the moment it was issued.
    const match = assignments?.find((assignment) => Date.parse(assignment.createdAt) === Date.parse(homework.issuedAt));
    if (match) return overdue.includes(match) ? [] : [read(match)];
    return [
      {
        key: `${index}`,
        assignmentId: null,
        title: homework.topic?.trim() || t.current.noTopicHomework,
        chip: overviewChip(homework),
        marks: homework,
        deadlineAt: homework.deadlineAt,
        photos: null,
      },
    ];
  });
  return [...overdue.map(read), ...newest];
}

/** As many homeworks of a newcomer as the short page names; all of them are on «ДЗ». */
const NEWCOMER_HOMEWORKS = 3;

/**
 * Who reads the note and «Пишите без имён»: the sentence of the rules of the platform that is about this very field stands at it, in place of the last
 * one of the site's line, «Сохраняется само.» — «Сохранено» stands at the field after the first letter, and three sentences under every note were one
 * too many (round 10). Also of a student without the AI: once allowed, it reads the old note.
 */
export function noteRules(visibility: string, noNames: string): string {
  const cut = visibility.lastIndexOf('. ');
  return `${cut < 0 ? visibility : visibility.slice(0, cut + 1)} ${noNames}`;
}

/**
 * «Ещё не занимался» — or, of one who worked before the summer, «последний раз — 25 марта»: the list said «занимался 25 марта» of a boy whose card denied
 * it (разработчик, round 9).
 */
export function newcomerState(lastActivityAt: string | null, studentName: string, now: number, locale: Locale, zone: DisplayZone, { dict, m }: Texts): string {
  const mt = m.teacher.card;
  if (lastActivityAt === null) return mt.notStarted[guessNameGender(studentName) ?? 'unknown'];
  return format(mt.lastTime, { when: relativeDay(lastActivityAt, now, locale, zone, dict.students.row) });
}

/** «ДЗ 1 · Проценты» with «до 29 дек. · фото нет»: what a newcomer has been given, the newest first. */
export function newcomerHomeworks(assignments: readonly TeacherHomeworkAssignment[], now: number, locale: Locale, zone: DisplayZone, { dict, m }: Texts): { id: string; title: string; facts: string[] }[] {
  return [...assignments]
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
    .slice(0, NEWCOMER_HOMEWORKS)
    .map((assignment) => ({
      id: assignment.id,
      title: homeworkAssignmentLabel(assignment, locale),
      facts: [
        assignment.deadlineAt ? format(dict.students.about.current.homeworkDeadline, { date: shortDay(assignment.deadlineAt, locale, zone, now) }) : null,
        sentMoments(assignment).length === 0 ? m.teacher.review.noPhotos : null,
      ].filter((fact): fact is string => fact !== null),
    }));
}

// ───────────────────────────── figures ─────────────────────────────

/** Numbers named under a topic of «Не решено»; the others are on «Выдать», where the row leads. */
const UNSOLVED_NAMED = 4;

/** «№ 211, 213 и ещё 2»: which numbers of a topic are not solved, in the order of the bank; null — the topic is not read. */
export function unsolvedNumbers(topics: readonly Pick<AssignBoardTopic, 'id' | 'numbers'>[] | undefined, topicId: string, m: MobileDictionary['teacher']): string | null {
  const red = topics?.find((topic) => topic.id === topicId)?.numbers.filter((number) => number.status === 'RED') ?? [];
  if (red.length === 0) return null;
  const named = red.slice(0, UNSOLVED_NAMED).map((number) => number.number).join(', ');
  return format(m.card.unsolvedNumbers, { numbers: red.length > UNSOLVED_NAMED ? format(m.review.questionsMore, { numbers: named, n: red.length - UNSOLVED_NAMED }) : named });
}

/**
 * The week of a bar: «7–13 дек.» under it, «7 декабря – 13 декабря» spoken; of two months both are named, «30 нояб. – 6 дек.»: «30–6 дек.»
 * read as a misprint. The weeks are those of the school (Moscow).
 */
export function weekSpan(start: string, locale: Locale): { shown: string; spoken: string } {
  const end = Date.parse(start) + 6 * DAY_MS;
  const day = (at: string | number, style: 'dayMonth' | 'dayMonthShort') => formatInZone(at, style, locale, SCHOOL_ZONE) ?? '';
  const [first, last] = [day(start, 'dayMonthShort'), day(end, 'dayMonthShort')].map(keepTogether) as [string, string];
  const sameMonth = Number.parseInt(first, 10) < Number.parseInt(last, 10);
  return { shown: sameMonth ? `${Number.parseInt(first, 10)}–${last}` : `${first}\u00a0– ${last}`, spoken: `${day(start, 'dayMonth')} – ${day(end, 'dayMonth')}` };
}

/** The latest thing marked or done by the student: the summary of the AI may be older than that. */
export function latestChange({ current, discipline }: Pick<StudentOverviewDto, 'current' | 'discipline'>): string | null {
  const moments = [discipline.lastActivityAt, ...current.topics.map((topic) => topic.lastActivityAt)].filter((at): at is string => at !== null);
  return moments.reduce<string | null>((latest, at) => (latest === null || Date.parse(at) > Date.parse(latest) ? at : latest), null);
}

/** The summary and the marks it was asked for after are written within the same minute. */
const SAME_MOMENT_MS = 60_000;

export function isPortraitStale(updatedAt: string | null, changedAt: string | null): boolean {
  return updatedAt !== null && changedAt !== null && Date.parse(changedAt) - Date.parse(updatedAt) > SAME_MOMENT_MS;
}

/** The last talk with the parents, and a try after it nobody answered. Dates alone: a comment about parents is read in «Звонки» only. */
export function lastCalls(calls: readonly { calledAt: string; reached: boolean }[]): { talkedAt: string | null; triedAt: string | null } {
  const latest = (reached: boolean) =>
    calls.reduce<string | null>((found, call) => (call.reached === reached && (found === null || Date.parse(call.calledAt) > Date.parse(found)) ? call.calledAt : found), null);
  const [talkedAt, triedAt] = [latest(true), latest(false)];
  return { talkedAt, triedAt: triedAt !== null && (talkedAt === null || Date.parse(triedAt) > Date.parse(talkedAt)) ? triedAt : null };
}

/**
 * What stands under the bar of a topic and at a homework: «решено 1, с ошибками 3, не решено 2 · из 8» — the names of the bar's
 * colours, as at the lessons of the same card. The one sum «решено 4 из 8» stood under a bar that was mostly yellow. Nothing
 * marked yet — the site's «решено 0 из 8».
 */
export function markedCounts(marks: { green: number; yellow: number; red: number; total: number }, t: AboutDict, ofTotal: string): string {
  if (marks.green + marks.yellow + marks.red === 0) return format(t.current.homeworkResult, { solved: 0, total: marks.total });
  const counts = joinCounts([
    [marks.green, t.counts.solved],
    [marks.yellow, t.counts.yellow],
    [marks.red, t.counts.red],
  ]);
  return format(ofTotal, { counts, total: marks.total });
}

/** Heights of the four week bars (3..max px), the current week last — the site's 40 px column. */
export function weekBarHeights(solvedByWeek: readonly number[], max: number): number[] {
  const top = Math.max(1, ...solvedByWeek);
  return solvedByWeek.map((count) => Math.max(3, Math.round((count / top) * max)));
}

/** Options of the speed select: «Не указана» ("") and the scale 1..10, whose ends say which one is fast. */
export function speedOptions(t: AiProfileDict, ends: { slow: string; fast: string }): { value: string; label: string; shortLabel?: string }[] {
  return [{ value: '', label: t.speedNotSet }, ...speedScale({ of: t.speedOf, ...ends }).map((option) => ({ ...option, value: String(option.value) }))];
}

/** The note as the API takes it: trimmed, empty → null. */
export function aiNoteValue(note: string): string | null {
  const trimmed = note.trim();
  return trimmed ? trimmed : null;
}

/** The words of `m.common.noteState`. */
export type ProfileFieldState = 'saving' | 'saved' | 'queued' | 'retrying';

/**
 * What stands beside the name of a field of «Заметка и скорость», only once it has been touched. `waiting` — the very value waits on the
 * device; `settled` — the server has it. Between two letters it is neither, and nothing is said; a refusal is said under the field.
 */
export function profileFieldState({
  touched,
  refused,
  waiting,
  settled,
  sending,
  online,
}: {
  touched: boolean;
  refused: boolean;
  waiting: boolean;
  settled: boolean;
  sending: boolean;
  online: boolean;
}): ProfileFieldState | null {
  if (!touched || refused) return null;
  // Without a connection a try that has begun stands still: it is not «Сохраняем…».
  if (waiting) return !online ? 'queued' : sending ? 'saving' : 'retrying';
  return settled ? 'saved' : null;
}

/**
 * How far a page is scrolled for a card of it to stand whole above `bottom` — the edge of the dock in the window; `top` is where the
 * scroller begins there, `y` where the card lies in its content. A card higher than that room is shown from its top.
 */
export function offsetToShow(card: { y: number; height: number }, { top, bottom }: { top: number; bottom: number }, margin = 0): number {
  return Math.max(0, Math.min(card.y - margin, top + card.y + card.height + margin - bottom));
}
