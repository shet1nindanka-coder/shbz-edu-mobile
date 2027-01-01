// Pure rules of the student «Расписание» (site `app/(dashboard)/student/deadlines/page.tsx`,
// `components/deadlines-calendar.tsx`, `components/schedule-lesson-list.tsx`; docs/spec/91-sync-student.md
// §3.7, 97-sync-student-shell §2.6): which lessons stand in the one list and under which title, what a lesson row says and
// offers, and the month grid with the marks of lessons and homework deadlines. Days are DEVICE-zone days (91 §2.12). No React.
import type { ScheduleLessonDto, ScheduleResponse } from "@/api/types";
import { formatInZone } from "@/domain/dates";
import { factsOf, keepNames, keepTimes } from "@/domain/keep-together";
import { LESSON_CALL_MAX_STUDENTS } from "@/domain/lesson-call";
import { LESSON_OPEN_AFTER_MS, lessonOpensAt } from "@/domain/lesson-status";
import { resolveSignupState, scheduleListParts, type ScheduleListParts, type SignupState } from "@/domain/open-lesson";
import { todayOrder, withDayFolded, type DayFoldedRow } from "@/domain/schedule-days";
import { buildMonthWeeks, countdownParts, dayKeyOf, dayOffset, lessonPhase, pickNextLesson } from "@/domain/schedule-view";
import { rowTopicFact, type TopicFactTexts } from "@/domain/student-lesson-name";
import { capitalized } from "@/domain/text";
import { nextZonedMidnight, zonedDayKey, zonedParts, type DisplayZone } from "@/domain/time-zone";
import { WHITEBOARD_KEEP_AFTER_MS, whiteboardPdfExpiresAt, whiteboardPhase, whiteboardWindow } from "@/domain/whiteboard";
import { format, plural, type Locale } from "@/lib/i18n";

// What a lesson is called: shared with the bell.
export { studentLessonName } from "@/domain/student-lesson-name";

// ───────────────────────────── the clock ─────────────────────────────

/**
 * The lessons as they stand now, and not as the last answer of the server had them: with no internet «Идёт сейчас» stood over a lesson
 * for nine hours, with a live «Попроситься на занятие» (Саша). One that has begun is on: others' cannot be signed up for any more, only
 * asked into; one whose time is out is over. What the server has moved ahead of the clock, a lesson finished early, stays as it is.
 * `now` is the server's. The same array while there is nothing to move.
 */
export function asOfNow(lessons: readonly ScheduleLessonDto[], now: number): readonly ScheduleLessonDto[] {
  const next = lessons.map((lesson) => lessonAsOfNow(lesson, now));
  return next.some((lesson, index) => lesson !== lessons[index]) ? next : lessons;
}

function lessonAsOfNow(lesson: ScheduleLessonDto, now: number): ScheduleLessonDto {
  const end = lessonEnd(lesson).getTime();
  if (lesson.status !== "FINISHED" && now >= end) return withStatus(lesson, "FINISHED", now < end + LESSON_OPEN_AFTER_MS);
  if (lesson.status === "PLANNED" && now >= Date.parse(lesson.startsAt)) return withStatus(lesson, "ACTIVE", true);
  return lesson;
}

function withStatus(lesson: ScheduleLessonDto, status: ScheduleLessonDto["status"], openForWork: boolean): ScheduleLessonDto {
  return { ...lesson, status, openForWork, signup: signupOf({ ...lesson, status }) };
}

/** What the student can do with an open lesson after something in it has changed: the server's own rule. */
function signupOf(lesson: Pick<ScheduleLessonDto, "status" | "capacity" | "taken" | "enrolled" | "signup">): SignupState | null {
  if (lesson.signup === null) return null;
  const joinRequest = lesson.signup === "requested" ? "PENDING" : lesson.signup === "declined" ? "DECLINED" : null;
  return resolveSignupState({ ...lesson, joinRequest });
}

// ───────────────────────────── lists ─────────────────────────────

export type StudentScheduleSections = {
  /** Lessons of the student (enrolled or assigned) — the «Следующее занятие» card picks from them. */
  own: ScheduleLessonDto[];
  /** «Мои занятия»: own lessons that are not over. */
  mine: ScheduleLessonDto[];
  /** «Можно записаться»: open lessons the student can still sign up for or ask to join, waits on, or was declined at. */
  open: ScheduleLessonDto[];
  /** «Прошедшие занятия»: own lessons that are over, the last one first. */
  past: ScheduleLessonDto[];
};

/** What a day has of the student's own to come: a lesson goes before a homework. */
export type OwnDayKind = "lesson" | "homework";

/**
 * The days that have something of the student's own to come, and what: a lesson that is not over (`mine`), a homework that is his to do —
 * one that is done, or is wholly with the teacher (`isWithTeacher`), calls to nobody. Of a day with both it is the lesson: «Твоё ближайшее —
 * сегодня» led to a deadline while his lesson was tomorrow (Илья).
 */
export function ownDays<T extends { deadlineAt: string; status: string }>(
  mine: readonly Pick<ScheduleLessonDto, "startsAt">[],
  homeworks: readonly T[],
  zone: DisplayZone,
  isWithTeacher: (homework: T) => boolean = () => false,
): Map<string, OwnDayKind> {
  const pending = homeworks.filter((homework) => homework.status !== "DONE" && !isWithTeacher(homework));
  return new Map<string, OwnDayKind>([
    ...pending.map((homework) => [zonedDayKey(homework.deadlineAt, zone), "homework"] as const),
    ...mine.map((lesson) => [zonedDayKey(lesson.startsAt, zone), "lesson"] as const),
  ]);
}

/** What puts a lesson of others under «Можно записаться». */
const SIGNUP_LISTED: ReadonlySet<ScheduleLessonDto["signup"]> = new Set(["available", "request", "requested", "declined"]);

/**
 * The site page's split. Past lessons of others stay only in the calendar, the student's own ones are the folded row under the
 * list as well; a started open lesson stays among the open ones
 * while the student can ask to join it, waits for the answer, or was declined (so the outcome is seen). [MOBILE] A full lesson
 * is only in its day under the month, «Мест нет»: under «Можно записаться» it was not true.
 */
export function splitStudentSchedule(lessons: readonly ScheduleLessonDto[]): StudentScheduleSections {
  const own = lessons.filter((lesson) => lesson.enrolled);
  const upcoming = lessons.filter((lesson) => lesson.status !== "FINISHED");
  return {
    own,
    mine: upcoming.filter((lesson) => lesson.enrolled),
    open: upcoming.filter((lesson) => !lesson.enrolled && SIGNUP_LISTED.has(lesson.signup)),
    past: own.filter((lesson) => lesson.status === "FINISHED").sort((left, right) => right.startsAt.localeCompare(left.startsAt)),
  };
}

/** The open lessons whose teacher has not answered the student yet, by time: on «Обзор» they stand above everything. */
export function waitingRequests<T extends Pick<ScheduleLessonDto, "enrolled" | "signup" | "status" | "startsAt">>(lessons: readonly T[]): T[] {
  return lessons.filter((lesson) => isWaitedFor(lesson)).sort((left, right) => left.startsAt.localeCompare(right.startsAt));
}

function isWaitedFor(lesson: Pick<ScheduleLessonDto, "enrolled" | "signup" | "status">): boolean {
  return !lesson.enrolled && lesson.signup === "requested" && lesson.status !== "FINISHED";
}

/** A row of the list: a lesson, or the day that is left out because it is open beside the list. */
export type ScheduleListRow = DayFoldedRow<ScheduleLessonDto>;

export type StudentScheduleLayout = {
  /**
   * No lessons of one's own ahead but open ones exist: they stand above the month, whole and once — on a phone a newcomer
   * saw them only two screens down and thought there were none (owner, 09.12.2026).
   */
  openFirst: boolean;
  /** The titles of the two parts of the list: «Мои занятия» only when there are others too. */
  parts: ScheduleListParts;
  /** The one list, its two parts by time; null — nothing to draw. */
  list: { own: ScheduleListRow[]; other: ScheduleListRow[] } | null;
  /** The rows behind «Прошедшие занятия (4)», the last lesson first. They stand under the month in every case. */
  past: ScheduleListRow[];
  /** Nothing ahead and no card on top that says so: the page says it itself, once. */
  empty: boolean;
  /** Only lessons to sign up for are ahead, and no card on top says that none of them is his: the list says it first (Тимур). */
  noneOwn: boolean;
};

/**
 * The page's one list (site `app/(dashboard)/student/deadlines/page.tsx`, `DeadlinesCalendar`; 97-sync-student-shell §2.6). Under
 * the month it leaves out the chosen day: that one is inline there already (owner 09.12.2026: not twice). [MOBILE] The gap is
 * named, «Вт, 29 дек. — под календарём»: left out without a word, the lessons were taken for cancelled. The titles are
 * counted on everything ahead, not on what is left, or a part would change its name with the picked day. No day is open under the
 * month (`selectedKey` null: another month is shown) — nothing is left out.
 */
export function studentScheduleLayout(
  sections: StudentScheduleSections,
  selectedKey: string | null,
  zone: DisplayZone,
  options: {
    /** A card on top is shown: with nothing ahead it already says «Занятий впереди нет». */
    nextUpShown: boolean;
    /** Where the list stood when the student came: it does not change its place under his finger. Default — by what is ahead. */
    openFirst?: boolean;
    /** The day stands in sight beside the list (a tablet): it is left out of the list wherever that begins. */
    beside?: boolean;
    /** `dict.schedule.sections`. `canSignUpHint` — under the title of what can be signed up for, with the hints on. */
    texts: { mine: string; open: string; canSignUp: string; canLead: string; canSignUpHint?: string };
  },
): StudentScheduleLayout {
  const ahead = [...sections.mine, ...sections.open];
  const parts = scheduleListParts(ahead, "STUDENT", options.texts);
  const openFirst = options.openFirst ?? opensFirst(sections);
  // Above the month of a phone the list is whole: the day under it is still out of sight. On a tablet both are before the eyes, and the
  // lessons of today stood there twice (Саша, round 7).
  const folded = openFirst && !options.beside ? null : selectedKey;
  const list = { own: withDayFolded(sections.mine, folded, zone), other: withDayFolded(sections.open, folded, zone) };
  return {
    openFirst,
    parts,
    list: ahead.length > 0 ? list : null,
    past: withDayFolded(sections.past, selectedKey, zone),
    empty: ahead.length === 0 && !options.nextUpShown,
    noneOwn: opensFirst(sections) && !options.nextUpShown,
  };
}

/** So many rows of «Можно записаться» under lessons of his own. */
const SIGN_UP_ROWS = 4;

/**
 * The first rows of «Можно записаться», and how many lessons are behind «Показать ещё {n}»: the line of the left-out day stands for several of
 * them. One row alone is not hidden behind another one. `whole` — he has asked for them all, or they begin the page.
 */
export function signUpRows(rows: readonly ScheduleListRow[], whole: boolean): { rows: readonly ScheduleListRow[]; hidden: number } {
  if (whole || rows.length <= SIGN_UP_ROWS + 1) return { rows, hidden: 0 };
  return { rows: rows.slice(0, SIGN_UP_ROWS), hidden: rows.slice(SIGN_UP_ROWS).reduce((sum, row) => sum + (row.kind === "day" ? row.count : 1), 0) };
}

/** A row of a lesson in a panel of a tablet, with its two or three lines. */
const PANEL_ROW = 78;
/** All that a panel leaves for its rows: the header and the dock, its own edges, the next lesson and the homework over «Мои занятия». */
const PANEL_REST = 510;

/**
 * Beside the month of a tablet «Можно записаться» is seen by itself, under so many lessons of his own: the button that leads there moved
 * the panel by five points, and Марк thought it was broken (round 8). `windowHeight` — an iPad on its side has half as much room.
 */
export function signUpInSight(own: number, windowHeight: number): boolean {
  return PANEL_REST + (own + 1) * PANEL_ROW <= windowHeight;
}

/** No lesson of one's own ahead, and there is something to sign up for. */
export function opensFirst(sections: Pick<StudentScheduleSections, "mine" | "open">): boolean {
  return sections.mine.length === 0 && sections.open.length > 0;
}

/**
 * Open lessons the student can press for right now (site `countUpcomingOpenLessons`): the «С чего начать» line of the home
 * screen. From the same split as the list it leads to: the figure is the number of rows there with «Записаться» or
 * «Попроситься» behind them.
 */
export function countUpcomingOpenLessons(lessons: readonly ScheduleLessonDto[]): number {
  return splitStudentSchedule(lessons).open.filter((lesson) => lesson.signup === "available" || lesson.signup === "request").length;
}

/**
 * Other lessons of the student that go at the same time: said before he signs up for this one, and at each of the two after it.
 * His own ones come first, then those he waits to be let into: with two requests for one hour nothing warned him. One that ends
 * when the other begins is no clash.
 */
export function clashingLessons(lesson: Pick<ScheduleLessonDto, "id" | "startsAt" | "durationMinutes">, lessons: readonly ScheduleLessonDto[]): ScheduleLessonDto[] {
  const start = new Date(lesson.startsAt).getTime();
  const end = lessonEnd(lesson).getTime();
  return lessons
    .filter(
      (other) =>
        other.id !== lesson.id &&
        ((other.enrolled && other.status !== "FINISHED") || isWaitedFor(other)) &&
        new Date(other.startsAt).getTime() < end &&
        lessonEnd(other).getTime() > start,
    )
    .sort((left, right) => Number(right.enrolled) - Number(left.enrolled) || left.startsAt.localeCompare(right.startsAt));
}

/**
 * How many more of his own follow on the day «Потом: …» names, those at its very hour among them: with 17:00 and 18:00 tomorrow after 16:00 the
 * line named one and was silent about the other (Илья, round 10). `atOnce` — every one of them is at that hour. `next` — the lesson over that line.
 */
export function alsoFollowing(
  lesson: ScheduleLessonDto,
  nextId: string,
  lessons: readonly ScheduleLessonDto[],
  zone: DisplayZone,
): { count: number; atOnce: boolean } {
  const day = zonedDayKey(lesson.startsAt, zone);
  const later = lessons.filter(
    (other) =>
      other.enrolled &&
      other.status !== "FINISHED" &&
      other.id !== lesson.id &&
      other.id !== nextId &&
      zonedDayKey(other.startsAt, zone) === day &&
      Date.parse(other.startsAt) >= Date.parse(lesson.startsAt),
  );
  const clashing = new Set(clashingLessons(lesson, later));
  return { count: later.length, atOnce: later.every((other) => clashing.has(other)) };
}

/**
 * Which of two lessons at one hour the page «Занятие» will open, the one that begins first — a key of `m.student.schedule.opens`: «откроется
 * то, что началось раньше» left the student to compare 15:50 with 16:05 himself (Кирилл). This one before his own takes two answers:
 * `thenYours` — his own takes the tab over when this one ends —, and `notYours`: it is over by then and never opens there, which nobody was
 * told (Даша, round 8). «Это» was read as his own both times it was written, so the lessons are called by their hours: `startsAt`, `endsAt` —
 * of the earlier of the two, `ownStartsAt` — of his own. `clashing` — `clashingLessons` of this lesson, not empty. His own ones decide while
 * there are any; one he waits to be let into only when there are none. Of two that begin together nothing is promised.
 * `overYours` — his own is open already: over its numbers «твоё не откроется» was untrue, and nobody could tell what becomes of what has
 * been handed in there (Даша).
 */
export function opensInsteadOf(
  lesson: Pick<ScheduleLessonDto, "startsAt" | "durationMinutes">,
  clashing: readonly Pick<ScheduleLessonDto, "startsAt" | "durationMinutes" | "enrolled">[],
  now: number,
): { key: "thenYours" | "notYours" | "overYours" | "yours" | "theirs" | "either"; startsAt: string; endsAt: string; ownStartsAt: string } {
  const own = clashing.filter((other) => other.enrolled);
  const isOwn = own.length > 0;
  const other = (isOwn ? own : [...clashing]).reduce((first, next) => (Date.parse(next.startsAt) < Date.parse(first.startsAt) ? next : first));
  const lead = Date.parse(other.startsAt) - Date.parse(lesson.startsAt);
  const earlier = lead < 0 ? other : lesson;
  const times = { startsAt: earlier.startsAt, endsAt: lessonEnd(earlier).toISOString(), ownStartsAt: other.startsAt };
  if (lead === 0) return { key: "either", ...times };
  if (!isOwn) return { key: "theirs", ...times };
  if (lead < 0) return { key: "yours", ...times };
  if (now >= lessonOpensAt(other.startsAt).getTime()) return { key: "overYours", ...times };
  return { key: lessonEnd(other).getTime() > lessonEnd(lesson).getTime() ? "thenYours" : "notYours", ...times };
}

/**
 * Another lesson of his own that goes on from before this one until after it: «Занятие» shows that one all the time and this one never, and
 * its window promised «Вход — во вкладке «Занятие», с 16:35». Null — this one has its minute there. `clashing` — `clashingLessons` of it.
 */
export function hidesFromTab<T extends Pick<ScheduleLessonDto, "startsAt" | "durationMinutes" | "enrolled">>(
  lesson: Pick<ScheduleLessonDto, "startsAt" | "durationMinutes" | "enrolled">,
  clashing: readonly T[],
): T | null {
  if (!lesson.enrolled) return null;
  const covers = (other: T) => other.enrolled && Date.parse(other.startsAt) < Date.parse(lesson.startsAt) && lessonEnd(other).getTime() >= lessonEnd(lesson).getTime();
  return clashing.find(covers) ?? null;
}

/**
 * «Ты уже ждёшь ответа:» / «Открытое занятие» / «Логарифмические уравнения, 16:05–17:35»: a name of two parts takes lines of its own in
 * the warning, divided at its dot as everywhere; a short one stays in the sentence.
 */
export function clashLine(sentence: string, name: string): string {
  const lines = name.replace(/[ \u00a0]· /, "\n");
  return keepTimes(lines === name ? sentence : sentence.replace(name, () => `\n${lines}`).replace(" \n", "\n"));
}

/**
 * What the other lesson is called in that warning: of the same name as this one, with its leaders after it — «Математика, Игорь Соколов».
 * «В это время у тебя уже: Математика, 18:00–19:00» in the window of «Математика» named nothing (Вера, round 9).
 */
export function titleBesideSame(name: string, own: string, teacherNames: readonly string[]): string {
  return name === own && teacherNames.length > 0 ? `${name}, ${keepNames(teacherNames.join(", "), teacherNames)}` : name;
}

/**
 * The topics the name of an open lesson may say, after its first part: «Квадратные функции» of «Открытое занятие · Квадратные функции». Only of
 * one of others that is over: the server names the topics of his own ones alone. Whether it is a topic at all the library says.
 */
export function namedTopics(lesson: Pick<ScheduleLessonDto, "isOpen" | "enrolled" | "status" | "nameNearTime">): string[] {
  return lesson.isOpen && !lesson.enrolled && lesson.status === "FINISHED" ? factsOf(lesson.nameNearTime).slice(1) : [];
}

/** A day of the month against today. */
export type DayTense = "past" | "today" | "ahead";

export type StudentDay<T> = {
  /** Over the homeworks of the day. */
  first: T[];
  /** Today, under them: his own lessons that are over, by time. */
  over: T[];
  /** The last of the day: those of others that are over, by time. */
  others: T[];
  /** They stand behind one row: seven of them around his one pushed his homework under the dock. One alone is a row itself. */
  folds: boolean;
};

/**
 * A day as the student reads it, and his own always goes before that of others. Today: his lessons — the one that is on, then the ones ahead —,
 * then those of others; his homeworks; what is over of his own, in sight: behind «Прошедшие занятия (3)» with two of others his lesson of an hour
 * ago was looked for by four people, and «Сегодня — слева 2» of a tablet pointed to a closed row (round 10); at the end the others' that are over.
 * By the rule of the staff (`todayOrder`) his 16:40 stood under two running lessons of others, past the edge (Даша).
 *
 * A day that is over: what was his, then — after his homeworks — the lessons of others. There is nothing to sign up for any more, and a past day is
 * opened for one's own (six people, round 9). A day ahead is by time; of two lessons at one hour his own comes first.
 */
export function studentDay<T extends Pick<ScheduleLessonDto, "enrolled" | "status" | "startsAt">>(lessons: readonly T[], tense: DayTense): StudentDay<T> {
  const ownFirst = (list: readonly T[]) => [...list.filter((lesson) => lesson.enrolled), ...list.filter((lesson) => !lesson.enrolled)];
  if (tense === "ahead") {
    const first = [...lessons].sort((left, right) => left.startsAt.localeCompare(right.startsAt) || Number(right.enrolled) - Number(left.enrolled));
    return { first, over: [], others: [], folds: false };
  }
  const order = tense === "today" ? todayOrder(lessons) : { ahead: lessons.filter((lesson) => lesson.enrolled), over: lessons.filter((lesson) => !lesson.enrolled) };
  const others = order.over.filter((lesson) => !lesson.enrolled);
  return { first: ownFirst(order.ahead), over: order.over.filter((lesson) => lesson.enrolled), others, folds: others.length > 1 };
}

// ───────────────────────────── a lesson row ─────────────────────────────

/** What a request of the row does: the four student endpoints of 91 §3.2. */
export type ScheduleMutation = "signUp" | "cancel" | "requestJoin" | "withdrawRequest";

/**
 * The row's actions: at most one request, plus «Перейти к занятию» for an own lesson that can be entered now — from five minutes
 * before the start through the twenty minutes after the end, as on «Обзор» and in the tab «Занятие» itself.
 */
export function lessonActions(
  lesson: Pick<ScheduleLessonDto, "signup" | "enrolled" | "status" | "startsAt" | "durationMinutes" | "openForWork">,
  now: number,
): {
  mutation: ScheduleMutation | null;
  goToLesson: boolean;
} {
  const mutation: ScheduleMutation | null =
    lesson.signup === "available"
      ? "signUp"
      : lesson.signup === "enrolled"
        ? "cancel"
        : lesson.signup === "request"
          ? "requestJoin"
          : lesson.signup === "requested"
            ? "withdrawRequest"
            : null;
  const phase = lessonPhase(lesson, now);
  return { mutation, goToLesson: lesson.enrolled && phase !== null && phase !== "upcoming" };
}

/**
 * What the server has accepted, in the schedule the phone has: the window shows «Ты в списке» at once, also when the read after it
 * does not come. That read brings the rest: who else has signed up, the topics.
 */
export function withAccepted(schedule: ScheduleResponse, lessonId: string, action: ScheduleMutation): ScheduleResponse {
  const known = schedule.lessons.find((lesson) => lesson.id === lessonId);
  if (!known || isActionDone(action, known)) return schedule;
  return { ...schedule, lessons: schedule.lessons.map((lesson) => (lesson === known ? accepted(lesson, action) : lesson)) };
}

function accepted(lesson: ScheduleLessonDto, action: ScheduleMutation): ScheduleLessonDto {
  switch (action) {
    case "requestJoin":
      return { ...lesson, signup: "requested" };
    case "withdrawRequest":
      return { ...lesson, signup: signupOf({ ...lesson, signup: "request" }) };
    default: {
      const enrolled = action === "signUp";
      const next = { ...lesson, enrolled, taken: Math.max(0, lesson.taken + (enrolled ? 1 : -1)) };
      // The set the teacher has made for him goes with the sign-up, and its topics with it.
      return { ...next, topicTitles: enrolled ? next.topicTitles : [], signup: signupOf(next) };
    }
  }
}

/** The lesson stands as the action would have left it: of a request whose answer was lost the next read says that it has gone through. */
export function isActionDone(action: ScheduleMutation, lesson: Pick<ScheduleLessonDto, "enrolled" | "signup">): boolean {
  switch (action) {
    case "signUp":
      return lesson.enrolled;
    case "cancel":
      return !lesson.enrolled;
    case "requestJoin":
      return lesson.enrolled || lesson.signup === "requested";
    case "withdrawRequest":
      return lesson.signup !== "requested";
  }
}

/**
 * An own lesson that is open by its own clock while «Занятие» shows another one: at 17:36 the window of 17:40 said «Перейти к
 * занятию», and the press led to the lesson that had just ended (Софья). Null — it is the shown one, or nothing is open yet. `opensAt`
 * — when it takes the place of the other: it has begun, and the other one is out of its time; null — not any more.
 */
export function behindOther(lesson: ScheduleLessonDto, lessons: readonly ScheduleLessonDto[], now: number): { opensAt: Date | null } | null {
  if (!lessonActions(lesson, now).goToLesson) return null;
  const shown = pickNextLesson(
    lessons.filter((other) => other.enrolled),
    now,
  )?.lesson;
  if (!shown || shown.id === lesson.id) return null;
  const opensAt = Math.max(Date.parse(lesson.startsAt), lessonEnd(shown).getTime());
  return { opensAt: opensAt < lessonEnd(lesson).getTime() && opensAt > now ? new Date(opensAt) : null };
}

/**
 * When «Занятие» will show an own lesson that is ahead: five minutes before its start, or — another one of his is still being finished
 * there — at the start. The window of 17:40 promised 17:35 until that very minute, and then said 17:40 (Софья).
 */
export function opensInTab(lesson: ScheduleLessonDto, lessons: readonly ScheduleLessonDto[]): Date {
  const opensAt = lessonOpensAt(lesson.startsAt);
  return behindOther(lesson, lessons, opensAt.getTime())?.opensAt ?? opensAt;
}

/**
 * What the window of a lesson he is not in says of where it takes place — a key of `m.student.schedule`. Before a sign-up nothing did, and
 * a newcomer asked where he has to come (Марк, round 8); one that is on opens for him only when he is let in, before the request as after it.
 * Null — it is his, it is over, or he can do nothing about it any more.
 */
export function placeOfOthers(lesson: Pick<ScheduleLessonDto, "enrolled" | "signup" | "status">): "place" | "ifLetIn" | null {
  if (lesson.enrolled || lesson.status === "FINISHED") return null;
  if (lesson.signup === "request" || lesson.signup === "requested") return "ifLetIn";
  return lesson.status === "PLANNED" && (lesson.signup === "available" || lesson.signup === "full") ? "place" : null;
}

/**
 * What an own lesson that is over says of its whiteboard when there is no PDF to open: «later» — the board closes an hour after
 * the end, and only then its PDF is made; «empty» — it is closed, and a sheet with nothing on it gives none; «expired» — the PDF is
 * kept for a week. «PDF доски нет» alone was read as a fault. Null: there is one, or the lesson is not over or not his. `readAt` — when
 * the server gave the lesson: read before the board was closed, it does not know whether there is one, and nothing is said.
 */
export function boardPdfNote(
  lesson: Pick<ScheduleLessonDto, "enrolled" | "status" | "boardPdfUntil" | "startsAt" | "durationMinutes">,
  now: number,
  readAt: number = now,
): "later" | "empty" | "expired" | null {
  if (!lesson.enrolled || lesson.status !== "FINISHED" || lesson.boardPdfUntil) return null;
  const closesAt = new Date(lessonEnd(lesson).getTime() + WHITEBOARD_KEEP_AFTER_MS);
  if (now < closesAt.getTime()) return "later";
  if (now >= whiteboardPdfExpiresAt(closesAt).getTime()) return "expired";
  return readAt < closesAt.getTime() ? null : "empty";
}

/**
 * Until when the whiteboard of an own lesson that is over can still be opened: an hour after the end. «Занятие» shows the next lesson by
 * then, and nothing led to the drawing of the last one (Софья, round 8). Null — it is closed, or the lesson is not over or not his.
 */
export function boardOpenUntil(lesson: Pick<ScheduleLessonDto, "enrolled" | "status" | "startsAt" | "durationMinutes">, now: number): Date | null {
  if (!lesson.enrolled || lesson.status !== "FINISHED" || whiteboardPhase(lesson, now) !== "open") return null;
  return whiteboardWindow(lesson)?.closesAt ?? null;
}

/**
 * Why «Отменить запись» of an own lesson that is not over is grey (99 §7.3) — a key of `dict.schedule.card`: an open lesson
 * has begun, or the teacher set the lesson up himself. Null: it can be cancelled, or there is nothing to cancel (not his
 * lesson, or it is over).
 */
export function cancelBlockedReason(
  lesson: Pick<ScheduleLessonDto, "signup" | "enrolled" | "status" | "isOpen">,
): "cancelStarted" | "cancelAssigned" | null {
  if (!lesson.enrolled || lesson.status === "FINISHED" || lesson.signup === "enrolled") return null;
  return lesson.isOpen ? "cancelStarted" : "cancelAssigned";
}

/** Keys of `dict.schedule.card` a row can carry as its one label. */
export type LessonBadgeKey =
  | "statusActive"
  | "statusFinished"
  | "enrolledBadge"
  | "assignedBadge"
  | "requestBadge"
  | "requestedBadge"
  | "declinedBadge"
  | "fullBadge";

/**
 * The one state a lesson is told by. The site shows the status and the student's state side by side; here the answer to the
 * student's own request wins — «Идёт сейчас» after a press on «Попроситься» looked as if nothing had come of it — then the
 * status, then the student's state.
 */
export function lessonBadge(lesson: Pick<ScheduleLessonDto, "status" | "enrolled" | "isOpen" | "signup">): LessonBadgeKey | null {
  if (lesson.status === "FINISHED") return "statusFinished";
  if (!lesson.enrolled && lesson.signup === "requested") return "requestedBadge";
  if (!lesson.enrolled && lesson.signup === "declined") return "declinedBadge";
  if (lesson.status === "ACTIVE") return "statusActive";
  if (lesson.enrolled) return lesson.isOpen ? "enrolledBadge" : "assignedBadge";
  switch (lesson.signup) {
    case "request":
      return "requestBadge";
    case "full":
      return "fullBadge";
    default:
      return null;
  }
}

/**
 * The state a lesson ROW says at the head of its caption: `lessonBadge` without what the row shows already. «Прошло» is
 * the muted row itself (as in the staff schedule), the student's own state is a fact of its own (`ownStateOf`).
 */
export function rowBadge(lesson: Pick<ScheduleLessonDto, "status" | "enrolled" | "isOpen" | "signup">): LessonBadgeKey | null {
  const badge = lessonBadge(lesson);
  return badge === "enrolledBadge" || badge === "assignedBadge" || badge === "statusFinished" ? null : badge;
}

/**
 * «Ты в списке» of an open lesson, «Назначено учителем» of one the teacher set up; null — the lesson is not the student's. Of one that is
 * over there is neither a list nor an assignment any more: «Твоё занятие» (`past`), whichever it was.
 */
export function ownStateOf(lesson: Pick<ScheduleLessonDto, "enrolled" | "isOpen" | "status">): "enrolledBadge" | "assignedBadge" | "past" | null {
  if (!lesson.enrolled) return null;
  if (lesson.status === "FINISHED") return "past";
  return lesson.isOpen ? "enrolledBadge" : "assignedBadge";
}

/**
 * Green is of the student's own lessons, while they are not over, and of the request he waits on: the site paints «Идёт сейчас»
 * of everybody's, and the brightest rows of a day were not his. The rest are neutral.
 */
export function isGreenBadge(key: LessonBadgeKey, lesson: Pick<ScheduleLessonDto, "enrolled" | "status">): boolean {
  if (key === "requestedBadge") return true;
  return lesson.enrolled && lesson.status !== "FINISHED" && (key === "statusActive" || key === "enrolledBadge" || key === "assignedBadge");
}

export type LessonMetaTexts = {
  teacher: string;
  teachers: string;
  noTeacher: string;
  seats: string;
  /** Of a lesson without a limit: «Записано: 2, мест хватит всем». */
  seatsFree: string;
  /** … nobody has signed up for: «Мест хватит всем». */
  seatsFreeNone: string;
  /** … whose video call has fewer places than that: «Записано: 2, число мест не ограничено», and the places of the call are a line of their own (`callSeatsShort`). */
  seatsUnlimited: string;
  /** … nobody has signed up for: «Число мест не ограничено». */
  seatsUnlimitedNone: string;
};

/** Who leads it: «Ведёт …», «Ведут: …», «Ведущий пока не назначен», or nothing. A lesson that is over does not wait for one. */
export function teachersLine(
  lesson: Pick<ScheduleLessonDto, "teacherNames" | "hasTeacher" | "status">,
  texts: Pick<LessonMetaTexts, "teacher" | "teachers" | "noTeacher">,
): string | null {
  if (lesson.teacherNames.length > 1) return format(texts.teachers, { names: lesson.teacherNames.join(", ") });
  if (lesson.teacherNames.length === 1) return format(texts.teacher, { name: lesson.teacherNames[0] ?? "" });
  return lesson.hasTeacher || lesson.status === "FINISHED" ? null : texts.noTeacher;
}

/** Everything about a lesson: the leaders and, of an open one that is not over, the seats. */
export function lessonMeta(lesson: ScheduleLessonDto, texts: LessonMetaTexts): string[] {
  return known([heldLeaders(lesson, texts), seatsLine(lesson, texts)]);
}

/**
 * The seats of an open lesson, always in one way: how many of how many are taken (test people, round 4: «3/10», «Осталось мест: 1» and
 * «Записано: 2» stood in neighbouring rows, and the last two mean the opposite). Of a lesson that is over nobody counts the places.
 */
function seatsLine(
  lesson: Pick<ScheduleLessonDto, "isOpen" | "status" | "capacity" | "taken" | "callSeatsShort">,
  texts: Pick<LessonMetaTexts, "seats" | "seatsFree" | "seatsFreeNone" | "seatsUnlimited" | "seatsUnlimitedNone">,
): string | null {
  if (!lesson.isOpen || lesson.status === "FINISHED") return null;
  // «Мест хватит всем» over «В видеозвонок помещаются 11» would be two answers to one question.
  if (lesson.capacity === null && lesson.callSeatsShort) return format(lesson.taken > 0 ? texts.seatsUnlimited : texts.seatsUnlimitedNone, { taken: lesson.taken });
  if (lesson.capacity === null) return format(lesson.taken > 0 ? texts.seatsFree : texts.seatsFreeNone, { taken: lesson.taken });
  return format(texts.seats, { taken: lesson.taken, capacity: lesson.capacity });
}

/**
 * «В видеозвонок помещаются 11 учеников, место занимает тот, кто вошёл раньше»: of an open lesson that takes more people than its call
 * (the site, 26.12.2026: he should know it before he signs up, not at the door). Null — there is room, or the lesson is over.
 */
export function callSeatsLine(lesson: Pick<ScheduleLessonDto, "callSeatsShort" | "status">, locale: Locale, forms: readonly string[]): string | null {
  return lesson.callSeatsShort && lesson.status !== "FINISHED" ? plural(locale, LESSON_CALL_MAX_STUDENTS, forms) : null;
}

/** Facts in one text that is spoken, or known to stay in its line: the dot stays with the fact before it. What may wrap is a `FactLine`. */
export function joinFacts(facts: readonly (string | null)[]): string {
  return known(facts).join("\u00a0· ");
}

function known(facts: readonly (string | null)[]): string[] {
  return facts.filter((fact): fact is string => Boolean(fact));
}

/** Who leads it, for the eye: a line that is too long breaks between the people. */
function heldLeaders(lesson: ScheduleLessonDto, texts: LessonMetaTexts): string | null {
  const line = teachersLine(lesson, texts);
  return line && keepNames(line, lesson.teacherNames);
}

/** «Тема: …», «Темы: …» of an own lesson, before it and after it; null — its name says them all, or it has none. */
export function topicsLine(lesson: Pick<ScheduleLessonDto, "nameNearTime" | "topicTitles">, texts: { topicOne: string; topicsMany: string }): string | null {
  const topics = topicsBeyondTitle(lesson.nameNearTime, lesson.topicTitles);
  return topics.length === 0 ? null : format(topics.length === 1 ? texts.topicOne : texts.topicsMany, { topics: topics.join(", ") });
}

/** Words of a row besides those of the lesson's card. */
export type LessonRowTexts = Pick<TopicFactTexts, "topicMore"> & {
  /** «перенесено», and of a lesson the teacher has set «Перенесено учителем». */
  moved: string;
  movedByTeacher: string;
};

export type LessonRowFacts = {
  /** The line over the caption, in bold: the state («Идёт сейчас», with the student's own one beside it), else the student's own state. */
  lead: { facts: string[]; green: boolean } | null;
  /** What it is about and who leads it. */
  facts: string[];
  /** The figure on the right: the seats of an open lesson of others, with a limit. Null when the words say it («Мест нет»). */
  seats: { taken: number; capacity: number } | null;
};

/**
 * What a lesson row shows under its name (`studentLessonName`); every fact once, drawn by `FactLine`: the line breaks between them.
 * The whole of it (`lessonMeta`) is in its accessible name. A lesson without a limit of seats has no figure (98 §3.4): that there is
 * room for everybody is in its window. Neither has one of his own: «3/10» beside it broke its name in three, and he has his seat (Артём).
 *
 * `ownSaid` — the row stands under «Мои занятия». Everywhere else (the panel of the picked day, a list without titles) an own
 * lesson says so itself: testers took a lesson of others for theirs (97-sync-student-shell §2.6). `moved` — the teacher has moved it
 * (`useLessonMove`): the first thing under the name, and one line with the student's own state.
 */
export function lessonRowFacts(
  lesson: ScheduleLessonDto,
  texts: LessonMetaTexts & Record<LessonBadgeKey | "past", string> & LessonRowTexts,
  { ownSaid = false, moved = false }: { ownSaid?: boolean; moved?: boolean } = {},
): LessonRowFacts {
  const badge = rowBadge(lesson);
  const own = ownSaid ? null : ownStateOf(lesson);
  const lead = badge
    ? { facts: known([texts[badge], own ? texts[own] : null]), green: isGreenBadge(badge, lesson) }
    : own
      ? // Of a lesson that is over the row is muted, and a green word in it would be its brightest one.
        { facts: [texts[own]], green: own !== "past" && isGreenBadge(own, lesson) }
      : null;
  return {
    lead: moved ? movedLead(lead, own, texts) : lead,
    // The topics are of his own lessons alone, also when they are over: nineteen rows of «Мои прошедшие занятия» read «Математика» (Илья).
    facts: known([rowTopicFact(lesson, texts), heldLeaders(lesson, texts)]),
    seats:
      // He counts the places where he signs up: of his own lesson and of one that is over nobody does.
      lesson.isOpen && !lesson.enrolled && lesson.status !== "FINISHED" && lesson.capacity !== null && badge !== "fullBadge"
        ? { taken: lesson.taken, capacity: lesson.capacity }
        : null,
  };
}

/**
 * «Перенесено учителем» of a lesson the teacher has set: that he set it goes without saying then, and a line of its own for each made a
 * column of six (Илья). «Перенесено · Ты в списке» of an open one. Not green: it is news, not a state.
 */
function movedLead(lead: LessonRowFacts["lead"], own: ReturnType<typeof ownStateOf>, texts: LessonRowTexts): LessonRowFacts["lead"] {
  if (own === "assignedBadge") return { facts: [texts.movedByTeacher], green: false };
  return { facts: [capitalized(texts.moved), ...(lead?.facts ?? [])], green: false };
}

/**
 * The topics a card still has to name: none when the lesson's title says them all — an auto-title «Индивидуальное ·
 * Квадратные функции» over «Тема: Квадратные функции» is the same thing twice (design §1 rule 4).
 */
export function topicsBeyondTitle(title: string, topicTitles: readonly string[]): readonly string[] {
  const named = title.toLocaleLowerCase();
  return topicTitles.every((topic) => named.includes(topic.toLocaleLowerCase())) ? [] : topicTitles;
}

/**
 * «через 2 ч 5 мин», «через 23 ч», «через 40 мин» until a lesson; null — more than a day, which the date says already. A zero is not
 * written: «через 23 ч 0 мин» (Илья).
 */
export function countdownText(msLeft: number, texts: { inHours: string; inHoursOnly: string; inMinutes: string }): string | null {
  const { days, hours, minutes } = countdownParts(msLeft);
  if (days > 0) return null;
  if (hours === 0) return format(texts.inMinutes, { m: minutes });
  return minutes === 0 ? format(texts.inHoursOnly, { h: hours }) : format(texts.inHours, { h: hours, m: minutes });
}

/** «16:05–17:35», in the zone of the device. */
export function lessonRange(lesson: Pick<ScheduleLessonDto, "startsAt" | "durationMinutes">, locale: Locale, zone: DisplayZone): string {
  return `${formatInZone(lesson.startsAt, "time", locale, zone) ?? ""}–${formatInZone(lessonEnd(lesson), "time", locale, zone) ?? ""}`;
}

/** When a lesson is, wherever its name stands over it: «Сегодня, 16:05–17:35», «Вт, 29 декабря, 12:00–13:00». `texts` — `dict.schedule.nextUp`. */
export function lessonWhen(
  lesson: Pick<ScheduleLessonDto, "startsAt" | "durationMinutes">,
  now: number,
  locale: Locale,
  zone: DisplayZone,
  texts: { whenToday: string; whenTomorrow: string; whenDate: string },
): string {
  const time = lessonRange(lesson, locale, zone);
  const offset = dayOffset(new Date(lesson.startsAt), new Date(now), zone);
  if (offset === 0) return format(texts.whenToday, { time });
  if (offset === 1) return format(texts.whenTomorrow, { time });
  return capitalized(format(texts.whenDate, { date: formatInZone(lesson.startsAt, "weekdayDayMonth", locale, zone) ?? "", time }));
}

/**
 * From when an own lesson that is ahead can be entered: «с 16:55» today, «завтра с 16:55», «29 декабря с 11:55» — of a lesson that is
 * not today «с 16:55» was read as in half an hour. `texts` — the three forms: «Занятие» begins its sentence with
 * them and has its own.
 */
export function entryWhen(
  startsAt: string,
  now: number,
  locale: Locale,
  zone: DisplayZone,
  texts: { today: string; tomorrow: string; date: string },
  opensAt: Date = lessonOpensAt(startsAt),
): string {
  const time = formatInZone(opensAt, "time", locale, zone) ?? "";
  const offset = dayOffset(opensAt, new Date(now), zone);
  if (offset <= 0) return format(texts.today, { time });
  if (offset === 1) return format(texts.tomorrow, { time });
  return format(texts.date, { date: formatInZone(opensAt, "dayMonth", locale, zone) ?? "", time });
}

/** End of a lesson by the schedule. */
export function lessonEnd(lesson: Pick<ScheduleLessonDto, "startsAt" | "durationMinutes">): Date {
  return new Date(new Date(lesson.startsAt).getTime() + Math.max(0, lesson.durationMinutes) * 60_000);
}

/**
 * The teacher has finished the lesson, and its end by the schedule is still ahead: «Сегодня, 16:05–17:35», «прошло» at 16:42 was untrue
 * (Кирилл, round 10). Only until that end: the server does not say when a lesson was finished, and after it nothing tells it from another one.
 */
export function endedEarly(lesson: Pick<ScheduleLessonDto, "status" | "startsAt" | "durationMinutes">, now: number): boolean {
  return lesson.status === "FINISHED" && now < lessonEnd(lesson).getTime();
}

// ───────────────────────────── days ─────────────────────────────

/** «Сегодня» / «Завтра» for the two nearest days, else null (the caller names the weekday). */
export function relativeDay(dayKey: string, now: number, zone: DisplayZone, labels: { today: string; tomorrow: string }): string | null {
  if (dayKey === zonedDayKey(now, zone)) return labels.today;
  return dayKey === zonedDayKey(nextZonedMidnight(now, zone), zone) ? labels.tomorrow : null;
}

/** Events bucketed by their device-zone day. */
export function bucketByDay<T>(items: readonly T[], instantOf: (item: T) => string, zone: DisplayZone): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const key = zonedDayKey(instantOf(item), zone);
    const list = grouped.get(key);
    if (list) list.push(item);
    else grouped.set(key, [item]);
  }
  return grouped;
}

// ───────────────────────────── month grid ─────────────────────────────

/**
 * What the page keeps at its end so that it is never shorter than it may be scrolled: the tallest card of a month and its day that it has shown, less
 * the shown one. What stands `under` the card is there anyway; only as far as a screen shows from the top of the card on (`inSight`) it has to last.
 */
export function calendarRoom({ tallest, height, under, inSight }: { tallest: number; height: number; under: number; inSight: number }): number {
  return Math.max(0, Math.min(tallest, inSight - under) - height);
}

/** A displayed month; `monthIndex` is 0–11, as in `buildMonthWeeks`. */
export type ScheduleMonth = { year: number; monthIndex: number };

/** The device-zone month an instant falls in. */
export function monthOf(now: number, zone: DisplayZone): ScheduleMonth {
  const parts = zonedParts(now, zone);
  return { year: parts.year, monthIndex: parts.month - 1 };
}

/** The month of a day key. */
export function monthOfDayKey(dayKey: string): ScheduleMonth {
  const [year = 0, month = 1] = dayKey.split("-").map(Number);
  return { year, monthIndex: month - 1 };
}

/** `delta` months later (negative = earlier); unbounded both ways, as on the site. */
export function shiftScheduleMonth(month: ScheduleMonth, delta: number): ScheduleMonth {
  const index = month.year * 12 + month.monthIndex + delta;
  return { year: Math.floor(index / 12), monthIndex: ((index % 12) + 12) % 12 };
}

export type ScheduleDayCell = {
  key: string;
  day: number;
  isToday: boolean;
  /** Of a day that is over — his own alone: a ring of others stood at nearly every one of them, and there is nothing to sign up for. */
  lessons: number;
  /** An own lesson that day (solid mark); other lessons draw a ring. */
  ownLesson: boolean;
  deadlines: number;
  /** A homework due that day is the student's to do (red diamond; all done → the calm one). */
  incomplete: boolean;
  /**
   * Nothing of that day is his to do, and something of it was sent and waits for the teacher: the green diamond (100 R5), also on a day that is
   * over. A homework with nothing left but a mistake in its statement waits for nobody: alone, it is the calm one (Илья, round 10).
   */
  withTeacher: boolean;
  /** … nothing but that mistake is left of it. */
  broken: boolean;
  /** The day is over: a lesson of it can be looked at, not signed up for (Вера took them for ones she had missed). */
  past: boolean;
};

/**
 * The weeks of a month, Monday first, with `null` where the site draws no neighbour-month day. Lessons
 * and deadlines are already bucketed by device-zone day.
 */
export function buildScheduleWeeks<T extends { status: string }>(
  month: ScheduleMonth,
  lessonsByDay: ReadonlyMap<string, readonly Pick<ScheduleLessonDto, "enrolled">[]>,
  deadlinesByDay: ReadonlyMap<string, readonly T[]>,
  todayKey: string,
  /** What the row of a homework says: nothing of it is his to do, and, of such a one, whether it waits for the teacher (`HomeworkRowWords`). */
  stateOf: (homework: T) => { settled: boolean; waits: boolean } = () => ({ settled: false, waits: false }),
): (ScheduleDayCell | null)[][] {
  return buildMonthWeeks(month.year, month.monthIndex).map((week) =>
    week.map((day) => {
      if (day === null) return null;
      const key = dayKeyOf(month.year, month.monthIndex, day);
      const past = key < todayKey;
      const lessons = (lessonsByDay.get(key) ?? []).filter((lesson) => lesson.enrolled || !past);
      const deadlines = deadlinesByDay.get(key) ?? [];
      const open = deadlines.filter((item) => item.status !== "DONE").map(stateOf);
      const incomplete = open.some((state) => !state.settled);
      return {
        key,
        day,
        isToday: key === todayKey,
        lessons: lessons.length,
        ownLesson: lessons.some((lesson) => lesson.enrolled),
        deadlines: deadlines.length,
        incomplete,
        withTeacher: !incomplete && open.some((state) => state.waits),
        broken: open.length > 0 && open.every((state) => state.settled && !state.waits),
        past,
      };
    }),
  );
}
