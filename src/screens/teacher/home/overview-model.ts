// Pure model of the teacher's overview (the site's `/teacher`: the nearest lesson with the rest of the day under it, «Требует
// внимания» and «Ученики»; layout: docs/design/glass-over-paper.md §7; how a lesson reads: `@/components/lesson-row`). The queue
// and the pulse come ready from `GET /teacher/home` (focus students: the favorites and the students of the lessons of the
// coming week); the lessons come from the lessons list, picked by `@/domain/teacher-home`. Days are calendar days of the device zone.
// No React, no React Native — unit-tested in tests/teacher-home.test.ts.
import type { CallsAttentionItem, LessonListItem, StudentAttentionItem, StudentPulseRow } from '@/api/types';
import { lessonRunning, waitsForNumbers } from '@/components/lesson-row/logic';
import { formatInZone } from '@/domain/dates';
import { factsOf, keepNames, keepTimes, keepTogether, nameLines } from '@/domain/keep-together';
import { formatLessonWhen, type NearDayTexts } from '@/domain/lesson-when';
import type { AttentionRowView } from '@/domain/teacher-attention';
import { describeLastActive } from '@/domain/student-row-details';
import { laterLessonRows, pickNextLesson, type NextLessonPick, type TimedLessonOf } from '@/domain/teacher-home';
import { calendarDaysAgo, describePulseMeta, PULSE_EXPANDED_LIMIT, PULSE_IDLE_DAYS } from '@/domain/teacher-pulse';
import { zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import type { AppLink } from '@/navigation';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';
import { WIDE_TABLET_MIN_WIDTH } from '@/theme/metrics';

import { keepTail } from '../facts-line';

type HomeTexts = Dictionary['teacherHome'];

/** Who a lesson is with: the only student of an individual one, else its name without the day and time that stand beside it. */
export function lessonWho(lesson: Pick<LessonListItem, 'soloStudentName' | 'nameNearTime'>): string {
  return lesson.soloStudentName ?? lesson.nameNearTime;
}

/** A row of the overview has the whole width of the card: on a tablet a name stands there in one line. */
const TABLET_NAME_LINE = 60;
/** The name of the lesson card shares its line with «Перейти к занятию»: an upright tablet leaves it about this much. */
const BESIDE_BUTTON_LINE = 34;

/** «Открытое занятие» / «Логарифмические уравнения» of a phone (`nameLines`). */
export function lessonNameLines(name: string, tablet: boolean): string {
  return nameLines(name, tablet ? { fits: TABLET_NAME_LINE } : undefined);
}

/**
 * A lesson of the overview's rows as a title and a caption: «Открытое занятие» and under it its topic, which has a line of its own
 * on the smallest phone; a student's name is a title alone. A tablet has room for one line.
 */
export function lessonNameParts(name: string, tablet: boolean): { title: string; facts: readonly string[] } {
  if (tablet) return { title: lessonNameLines(name, tablet), facts: [] };
  const [title = '', ...facts] = factsOf(name).map(keepTimes);
  return { title, facts };
}

/** The same beside the button of the lesson card. `width` — of the window, in points of a text of the usual size. */
export function lessonHeadLines(name: string, tablet: boolean, width: number): string {
  return tablet && width < WIDE_TABLET_MIN_WIDTH ? nameLines(name, { fits: BESIDE_BUTTON_LINE }) : lessonNameLines(name, tablet);
}

/**
 * What stands under the name of the nearest lesson that is still ahead: when, with whom, then the rest of the caption of its row («номеров пока
 * нет»). The row of a list has the student at its right edge; here three minutes before the lesson «Системы уравнений» had nobody in it
 * (Анна, round 10). `audience` — `lessonAudience`; null when the name of the lesson is that student already.
 */
export function aheadFacts(caption: string, audience: string | null): string[] {
  const [when, ...rest] = factsOf(caption);
  const who = audience === null ? null : keepNames(audience, [audience]);
  // While the AI is picking, the caption of the row has the students itself.
  return [when, who, ...rest.filter((fact) => fact !== who)].filter((fact): fact is string => Boolean(fact));
}

const startOf = (lesson: Pick<LessonListItem, 'startsAt'>) => (lesson.startsAt ? Date.parse(lesson.startsAt) : Number.NaN);

/** His open lessons of today that are still ahead and have nobody in them yet, by their start. */
function openWithNobody(lessons: readonly LessonListItem[], now: number, zone: DisplayZone): TimedLessonOf<LessonListItem>[] {
  const today = zonedDayKey(now, zone);
  return lessons
    .filter(
      (lesson): lesson is TimedLessonOf<LessonListItem> =>
        lesson.isOpen && lesson.participantsCount === 0 && lesson.status !== 'FINISHED' && startOf(lesson) > now && zonedDayKey(startOf(lesson), zone) === today,
    )
    .sort((left, right) => startOf(left) - startOf(right));
}

/**
 * The lesson of the card and what comes after it. SPEC-GAP: `pickNextLesson`, a port of the site, leaves out a lesson without participants —
 * right for the card, its button would lead to an empty board in place of the real lesson —, but «Ещё сегодня: 2» was counted from the same list,
 * and the schedule had three: the open lesson of the evening nobody had signed up for was nowhere on the page (Игорь, round 10). So today's
 * are added to what comes after. With no other lesson ahead there is nothing it could hide, and it is the card.
 */
export function pickOverviewLesson(lessons: readonly LessonListItem[], now: number, zone: DisplayZone): NextLessonPick<LessonListItem> | null {
  const pick = pickNextLesson(lessons, now);
  const nobody = openWithNobody(lessons, now, zone);
  if (!pick) {
    const [first, ...later] = nobody;
    return first ? { lesson: first, live: false, later } : null;
  }
  return nobody.length === 0 ? pick : { ...pick, later: [...pick.later, ...nobody].sort((left, right) => startOf(left) - startOf(right)) };
}

/**
 * The other lessons that are on right now — by the schedule, and with somebody in them, as the shown one. Two may run at once
 * (an individual one and an open one with a colleague); `pickNextLesson`, a port of the site, shows the first and keeps for later
 * only what is still ahead, so the second one was nowhere on the overview.
 */
export function alsoLive(
  lessons: readonly LessonListItem[],
  pick: Pick<NextLessonPick<LessonListItem>, 'lesson' | 'live'> | null,
  now: number,
): TimedLessonOf<LessonListItem>[] {
  if (!pick?.live) return [];
  return lessons
    .filter(
      (lesson): lesson is TimedLessonOf<LessonListItem> =>
        lesson.id !== pick.lesson.id && lesson.participantsCount > 0 && Number.isFinite(startOf(lesson)) && lessonRunning(lesson, now),
    )
    .sort((left, right) => startOf(left) - startOf(right));
}

/** «17:20» — when a lesson ends by its duration. */
export function lessonEndClock(lesson: { startsAt: string; durationMinutes: number }, locale: Locale, zone: DisplayZone): string {
  return formatInZone(Date.parse(lesson.startsAt) + lesson.durationMinutes * 60_000, 'time', locale, zone) ?? '';
}

/**
 * What is missing in a lesson ahead: `noNumbers` — a student is in it and not one number yet: he comes in an hour, and the row read like the one
 * of a ready lesson (Игорь); `nobody` — nobody has signed up for an open one.
 */
export type LaterNote = 'noNumbers' | 'nobody' | null;

/** One lesson of the rest of the day: «17:40–18:25  Даша Белова» — till when, or the breaks have to be counted in the head. */
export type LaterLessonRow = { id: string; time: string; timeSpoken: string; who: string; note: LaterNote };

/**
 * What stands under the nearest lesson: «Дальше: Даша Белова · 17:40–18:25», or the rest of today row by row. `before` — one of them begins before that
 * lesson: an open one nobody has signed up for (`pickOverviewLesson`). «Дальше» of it was not true: he would have planned it for after (round 10).
 */
export type LaterLessons = { before: boolean } & (
  | { kind: 'then'; id: string; who: string; when: string; whenSpoken: string; note: LaterNote }
  /** `hidden` — how many more there are today: «Ещё сегодня: 2» leads to today in the schedule. */
  | { kind: 'today'; rows: LaterLessonRow[]; hidden: number }
);

/**
 * The lessons after the shown one (99 §7.2): the rest of today in the zone of the device; nothing more today and a lesson is
 * on — the nearest one, any day («завтра, 15:00»). `null` — nothing to show. [MOBILE] One lesson over the limit is a row too:
 * «Ещё сегодня: 1» was as high as the lesson it hid.
 */
export function laterLessonsView(
  pick: Pick<NextLessonPick<LessonListItem>, 'lesson' | 'later' | 'live'>,
  { now, locale, days, spanSpoken, zone }: { now: number; locale: Locale; days: NearDayTexts; spanSpoken: string; zone: DisplayZone },
): LaterLessons | null {
  const found = laterLessonRows(pick.later, { live: pick.live, now, zone });
  const { today } = found;
  const lone = found.hidden === 1;
  // `later` goes by the start: the lessons of today come first.
  const rows = lone ? pick.later.slice(0, found.rows.length + 1) : found.rows;
  const hidden = lone ? 0 : found.hidden;
  const span = (lesson: { startsAt: string; durationMinutes: number }) => {
    const start = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
    const end = lessonEndClock(lesson, locale, zone);
    return { shown: `${start}–${end}`, spoken: format(spanSpoken, { start, end }) };
  };
  // As in the list of lessons. A lost pick has a mark of its own there.
  const noteOf = (lesson: LessonListItem): LaterNote => (lesson.participantsCount === 0 ? 'nobody' : waitsForNumbers(lesson, now, 0, zone) ? 'noNumbers' : null);
  const [first] = rows;
  if (!first) return null;
  // They go by the start: the first one tells of all.
  const before = startOf(first) < startOf(pick.lesson);
  if (rows.length === 1) {
    const then = { kind: 'then', before, id: first.id, who: lessonWho(first), note: noteOf(first) } as const;
    // «Ещё сегодня» has said the day; under a lesson of tomorrow bare hours would be tomorrow's.
    if (today && (before || zonedDayKey(pick.lesson.startsAt, zone) === zonedDayKey(now, zone))) return { ...then, when: span(first).shown, whenSpoken: span(first).spoken };
    const day = formatLessonWhen(first.startsAt, now, locale, days, zone);
    return { ...then, when: day, whenSpoken: day };
  }
  return {
    kind: 'today',
    before,
    rows: rows.map((lesson) => ({ id: lesson.id, time: span(lesson).shown, timeSpoken: span(lesson).spoken, who: lessonWho(lesson), note: noteOf(lesson) })),
    hidden,
  };
}

/**
 * Where a row of «Требует внимания» leads (the site's `describeAttentionItem().href`): doubts of a lesson open
 * that lesson board — with his window, the row was about him —, a student opens on «Проверка ДЗ» (not on «Об ученике»), the calls row opens «Звонки».
 */
export function attentionTarget(item: StudentAttentionItem | CallsAttentionItem): AppLink {
  if (item.kind === 'calls') return { screen: 'calls.list' };
  if (item.reason === 'review' && item.reviewLessonId) return { screen: 'planner.lessonBoard', lessonId: item.reviewLessonId, studentId: item.id };
  return { screen: 'teacher.student.review', studentId: item.id };
}

/**
 * What a row of «Требует внимания» says: the texts of the site — «не решено · 3» in the chip, «3 номера не решены» in the line —, but what
 * waits for a mark is called as on the homework it leads to. The parent calls have `callsDetails`.
 */
export function attentionTexts(t: HomeTexts, { review }: Pick<MobileDictionary['teacher'], 'review'>): HomeTexts {
  return { ...t, attention: { ...t.attention, reviewChipForms: review.toReviewForms } };
}

export type AttentionView = {
  chip: { label: string; tone: AttentionRowView['chipTone'] };
  /** «ДЗ просрочено · 3 дн.», in red before the facts: the chip is taken by what waits for the teacher. */
  overdue: string | null;
  /** «2 ДЗ просрочены», «5 номеров не решено». */
  facts: readonly string[];
};

/**
 * A student in «Требует внимания» for the eye. What waits for the teacher has the chip, whatever else is wrong: «ДЗ просрочено» is for the
 * student to do, and the one thing that was his own stood second among three grey facts — of eleven rows he opened them all (Анна, Игорь, round 9).
 * Of the facts only what adds to the chip is seen; the topic of one overdue homework and the homeworks in work are spoken (`row.details`).
 * `shown` — `attentionTexts`.
 */
export function attentionView(item: StudentAttentionItem, row: Pick<AttentionRowView, 'chip' | 'chipTone'>, locale: Locale, shown: HomeTexts): AttentionView {
  const t = shown.attention;
  const waits = item.review > 0;
  const facts = [
    item.overdue !== null && item.overdue.count > 1 ? plural(locale, item.overdue.count, t.overdueManyForms) : null,
    item.reason !== 'red' && item.red > 0 ? plural(locale, item.red, t.redForms) : null,
  ];
  return {
    chip: waits ? { label: plural(locale, item.review, t.reviewChipForms), tone: 'yellow' } : { label: row.chip, tone: row.chipTone },
    overdue: waits && item.reason === 'overdue' ? row.chip : null,
    facts: facts.filter((fact) => fact !== null),
  };
}

/** Whose work waits for the teacher — the rows «На проверку» leaves —, and how many numbers it is. */
export function waitingForReview(attention: readonly (StudentAttentionItem | CallsAttentionItem)[]): { ids: ReadonlySet<string>; numbers: number } {
  const waiting = attention.filter((item): item is StudentAttentionItem => item.kind === 'student' && item.review > 0);
  return { ids: new Set(waiting.map((item) => item.id)), numbers: waiting.reduce((sum, item) => sum + item.review, 0) };
}

/**
 * «Требует внимания» stands on the page: something waits, or something could have. While nobody of the teacher's students has ever done
 * anything, an empty queue is not «Всё проверено»: there was nothing to check.
 */
export function attentionShown({ attention, pulse }: { attention: readonly unknown[]; pulse: { rows: readonly Pick<StudentPulseRow, 'lastActiveAt'>[] } }): boolean {
  return attention.length > 0 || pulse.rows.some((row) => row.lastActiveAt !== null);
}

/** Names in one part of the calls row; the rest are a number. */
const CALL_NAMES_MAX = 3;

function callNames(names: readonly string[], andMore: string): string {
  const shown = names.slice(0, CALL_NAMES_MAX).map(keepTogether).join(', ');
  return names.length > CALL_NAMES_MAX ? keepTail(format(andMore, { names: shown, n: names.length - CALL_NAMES_MAX }), 2) : shown;
}

type CallsRow = Pick<CallsAttentionItem, 'overdue' | 'due' | 'names'>;

/** The names come with the overdue ones first (`summarizeCalls`). */
const callsOf = ({ names, overdue }: CallsRow) => ({ late: names.slice(0, overdue), due: names.slice(overdue) });

/**
 * Whom to call: «просрочено: Кирилл; пора: Софья, Артём, Мария» — four names under «просрочено · 1» did not say which one it is.
 * Of one kind they stand alone: the chip says which. The whole line, as it is spoken; what is seen — `callsShown`.
 */
export function callsDetails(item: CallsRow, andMore: string, m: MobileDictionary['teacher']['home']): string {
  const { late, due } = callsOf(item);
  if (late.length === 0 || due.length === 0) return callNames(item.names, andMore);
  return `${format(m.callsOverdue, { names: callNames(late, andMore) })}; ${format(m.callsDue, { names: callNames(due, andMore) })}`;
}

/**
 * The same for the eye. One overdue call and somebody it is time to call: the chip names that one, «просрочено: Кирилл», and the
 * line under it has only the others — «просрочено · 1» over «просрочено: Кирилл; …» said one thing twice. `chip: null` — the chip
 * of `describeAttentionItem` stays.
 */
export function callsShown(item: CallsRow, andMore: string, m: MobileDictionary['teacher']['home']): { chip: string | null; details: string } {
  const { late, due } = callsOf(item);
  if (item.overdue !== 1 || late.length === 0 || due.length === 0) return { chip: null, details: callsDetails(item, andMore, m) };
  return { chip: format(m.callsOverdue, { names: callNames(late, andMore) }), details: format(m.callsDue, { names: callNames(due, andMore) }) };
}

export type PulseRowView = {
  id: string;
  name: string;
  /** «засчитано 4 за 7 дней · вчера» or «занятие сегодня в 17:00». */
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
 * given (`describePulseMeta` with `upcoming`, 93-sync-teacher-students §2.6). [MOBILE] A lesson of today does not hide what he has done in
 * the week: it stands at the top of the page already, and the best student of the week read as one who has done nothing (Игорь). Spoken
 * are both.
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
  const lessonAt = row.lessonAt ? new Date(row.lessonAt) : null;
  const describe = (lesson: Date | null) =>
    describePulseMeta(
      {
        solved7: row.solved7,
        daysAgo,
        lessonAt: lesson,
        nextLessonAt: row.nextLessonAt ? new Date(row.nextLessonAt) : null,
        homeworkDueAt: row.homeworkDueAt ? new Date(row.homeworkDueAt) : null,
      },
      locale,
      t,
      zone,
      rowTexts ? { rowTexts, now: new Date(now) } : undefined,
    );
  const atWork = row.solved7 > 0;
  // Nothing but the day of his last work is said: in the words of the rows of «Ученики» and «Аккаунты», where the same day was «занимался 4 дня
  // назад» while this page had «активность 4 дня назад» (round 10).
  const idle = !atWork && lessonAt === null && daysAgo !== null && !(daysAgo > PULSE_IDLE_DAYS && row.nextLessonAt);
  const last = rowTexts && idle && row.lastActiveAt ? describeLastActive(row.lastActiveAt, row.name, now, locale, zone, rowTexts) : null;
  const meta = last !== null ? { text: last, sr: last } : describe(atWork ? null : lessonAt);
  return {
    id: row.id,
    name: row.name,
    meta: meta.text,
    metaSpoken: atWork && lessonAt ? `${meta.sr}. ${describe(lessonAt).sr}` : meta.sr,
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
