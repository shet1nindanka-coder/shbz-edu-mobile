// Pure rules of the student «Расписание» (site `app/(dashboard)/student/deadlines/page.tsx`,
// `components/deadlines-calendar.tsx`, `components/schedule-lesson-list.tsx`; docs/spec/91-sync-student.md
// §3.7, 97-sync-student-shell §2.6): which lessons stand in the one list and under which title, what a lesson row says and
// offers, and the month grid with the marks of lessons and homework deadlines. Days are DEVICE-zone days (91 §2.12). No React.
import type { ScheduleLessonDto } from "@/api/types";
import { keepTogether } from "@/domain/keep-together";
import { scheduleListParts, type ScheduleListParts } from "@/domain/open-lesson";
import { buildMonthWeeks, dayKeyOf, nearestDayKey, withoutSelectedDay } from "@/domain/schedule-view";
import { nextZonedMidnight, zonedDayKey, zonedParts, type DisplayZone } from "@/domain/time-zone";
import { format } from "@/lib/i18n";

// ───────────────────────────── lists ─────────────────────────────

export type StudentScheduleSections = {
  /** Lessons of the student (enrolled or assigned) — the «Следующее занятие» card picks from them. */
  own: ScheduleLessonDto[];
  /** «Мои занятия»: own lessons that are not over. */
  mine: ScheduleLessonDto[];
  /** «Можно записаться»: open lessons the student can still sign up for, ask to join, or waits on; also full ones. */
  open: ScheduleLessonDto[];
};

/**
 * The site page's split. Past lessons stay only in the calendar; a started open lesson stays among the open ones
 * while the student can ask to join it, waits for the answer, or was declined (so the outcome is seen).
 */
export function splitStudentSchedule(lessons: readonly ScheduleLessonDto[]): StudentScheduleSections {
  const own = lessons.filter((lesson) => lesson.enrolled);
  const upcoming = lessons.filter((lesson) => lesson.status !== "FINISHED");
  return {
    own,
    mine: upcoming.filter((lesson) => lesson.enrolled),
    open: upcoming.filter(
      (lesson) =>
        !lesson.enrolled &&
        (lesson.status === "PLANNED" || lesson.signup === "request" || lesson.signup === "requested" || lesson.signup === "declined"),
    ),
  };
}

export type StudentScheduleLayout = {
  /**
   * No lessons of one's own ahead but open ones exist: they stand above the month, whole and once — on a phone a newcomer
   * saw them only two screens down and thought there were none (owner, 09.12.2026).
   */
  openFirst: boolean;
  /** The titles of the two parts of the list: «Мои занятия» only when there are others too. */
  parts: ScheduleListParts;
  /** The one list, own lessons first and each part by time; null — nothing to draw. */
  list: ScheduleLessonDto[] | null;
  /** Nothing ahead and no card on top that says so: the page says it itself, once. */
  empty: boolean;
};

/**
 * The page's one list (site `app/(dashboard)/student/deadlines/page.tsx`, `DeadlinesCalendar`; 97-sync-student-shell §2.6). Under
 * the month it leaves out the chosen day: that one is inline there already. The titles are counted on everything ahead, not
 * on what is left, or a part would change its name with the picked day.
 */
export function studentScheduleLayout(
  sections: StudentScheduleSections,
  selectedKey: string,
  zone: DisplayZone,
  options: {
    /** A card on top is shown: with nothing ahead it already says «Занятий впереди нет». */
    nextUpShown: boolean;
    /** `dict.schedule.sections`. */
    texts: { mine: string; open: string; canSignUp: string; canLead: string };
  },
): StudentScheduleLayout {
  const ahead = [...sections.mine, ...sections.open];
  const parts = scheduleListParts(ahead, "STUDENT", options.texts);
  const openFirst = sections.mine.length === 0 && sections.open.length > 0;
  const rest = openFirst ? ahead : withoutSelectedDay(ahead, selectedKey, zone).rest;
  return { openFirst, parts, list: rest.length > 0 ? rest : null, empty: ahead.length === 0 && !options.nextUpShown };
}

/**
 * Open lessons ahead the student is not in yet (site `countUpcomingOpenLessons`): the «С чего начать» line
 * of the home screen. Read from the schedule response, which holds every upcoming open lesson.
 */
export function countUpcomingOpenLessons(lessons: readonly Pick<ScheduleLessonDto, "isOpen" | "enrolled" | "startsAt">[], now: number): number {
  return lessons.filter((lesson) => lesson.isOpen && !lesson.enrolled && new Date(lesson.startsAt).getTime() >= now).length;
}

// ───────────────────────────── a lesson row ─────────────────────────────

/** What a request of the row does: the four student endpoints of 91 §3.2. */
export type ScheduleMutation = "signUp" | "cancel" | "requestJoin" | "withdrawRequest";

/** The row's actions: at most one request, plus «Перейти к уроку» for an own lesson that is on now. */
export function lessonActions(lesson: Pick<ScheduleLessonDto, "signup" | "enrolled" | "status">): {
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
  return { mutation, goToLesson: lesson.enrolled && lesson.status === "ACTIVE" };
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
 * The one state a lesson is told by. The site shows the status and the student's state side by side; here the status
 * wins, then the student's state.
 */
export function lessonBadge(lesson: Pick<ScheduleLessonDto, "status" | "enrolled" | "isOpen" | "signup">): LessonBadgeKey | null {
  if (lesson.status === "ACTIVE") return "statusActive";
  if (lesson.status === "FINISHED") return "statusFinished";
  if (lesson.enrolled) return lesson.isOpen ? "enrolledBadge" : "assignedBadge";
  switch (lesson.signup) {
    case "request":
      return "requestBadge";
    case "requested":
      return "requestedBadge";
    case "declined":
      return "declinedBadge";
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

/** «Ты в списке» of an open lesson, «Назначено учителем» of one the teacher set up; null — the lesson is not the student's. */
export function ownStateOf(lesson: Pick<ScheduleLessonDto, "enrolled" | "isOpen">): "enrolledBadge" | "assignedBadge" | null {
  if (!lesson.enrolled) return null;
  return lesson.isOpen ? "enrolledBadge" : "assignedBadge";
}

/** The site paints these labels green; the rest are neutral. */
export function isGreenBadge(key: LessonBadgeKey, lesson: Pick<ScheduleLessonDto, "isOpen">): boolean {
  return key === "statusActive" || key === "requestedBadge" || (key === "enrolledBadge" && lesson.isOpen);
}

/**
 * Seats left, shown instead of «Занято N из M» when few remain for a student who is not in yet. A lesson that is over
 * has no seats to offer (95-sync-student §2.6 item 4).
 */
export function fewSeatsLeft(lesson: Pick<ScheduleLessonDto, "capacity" | "taken" | "enrolled" | "status">): number | null {
  if (lesson.enrolled || lesson.capacity === null || lesson.status === "FINISHED") return null;
  const left = Math.max(0, lesson.capacity - lesson.taken);
  return left > 0 && left <= 3 ? left : null;
}

export type LessonMetaTexts = {
  teacher: string;
  teachers: string;
  noTeacher: string;
  seats: string;
  seatsUnlimited: string;
  seatsLeft: string;
};

/** Who leads it: «Ведёт …», «Ведут: …», «Ведущий пока не назначен», or nothing. */
export function teachersLine(lesson: Pick<ScheduleLessonDto, "teacherNames" | "hasTeacher">, texts: Pick<LessonMetaTexts, "teacher" | "teachers" | "noTeacher">): string | null {
  if (lesson.teacherNames.length > 1) return format(texts.teachers, { names: lesson.teacherNames.join(", ") });
  if (lesson.teacherNames.length === 1) return format(texts.teacher, { name: lesson.teacherNames[0] ?? "" });
  return lesson.hasTeacher ? null : texts.noTeacher;
}

/** The caption of a row: the leaders and, for an open lesson, the seats (few left → «Осталось мест: N»). */
export function lessonMeta(lesson: ScheduleLessonDto, texts: LessonMetaTexts): string {
  const left = fewSeatsLeft(lesson);
  const seats = !lesson.isOpen
    ? null
    : left !== null
      ? format(texts.seatsLeft, { n: left })
      : lesson.capacity === null
        ? format(texts.seatsUnlimited, { taken: lesson.taken })
        : format(texts.seats, { taken: lesson.taken, capacity: lesson.capacity });
  return joinFacts([teachersLine(lesson, texts), seats === null ? null : keepTogether(seats)]);
}

/** Facts of one caption: the dot stays with the fact before it, so no line starts with it. */
export function joinFacts(facts: readonly (string | null)[]): string {
  return facts.filter((fact): fact is string => Boolean(fact)).join("\u00a0· ");
}

/** A longer line would not fit a small phone's row in one piece. */
const LEADER_HELD_LENGTH = 28;

/** «Ведёт Игорь Соколов» goes to the next line whole: «Идёт сейчас · Ведёт» with the name under it reads as broken off. */
function heldLeader(lesson: ScheduleLessonDto, texts: LessonMetaTexts): string | null {
  const line = teachersLine(lesson, texts);
  return line && lesson.teacherNames.length === 1 && line.length <= LEADER_HELD_LENGTH ? keepTogether(line) : line;
}

export type LessonRowFacts = {
  /**
   * The words the caption starts with, in bold: the state, else the student's own state, else «Осталось мест: 2» while a seat
   * can still be taken.
   */
  lead: { text: string; green: boolean } | null;
  /** The rest: the own state beside a running lesson, who leads it, of a lesson without a limit of seats how many signed up. */
  caption: string;
  /** The figure on the right: the seats of an open lesson. Null when the words say it («Мест нет», «Осталось мест»). */
  seats: { taken: number; capacity: number } | null;
};

/**
 * What a lesson row shows; every fact once. The whole of it (`lessonMeta`) is in its accessible name.
 *
 * `ownSaid` — the row stands under «Мои занятия». Everywhere else (the panel of the picked day, a list without titles) an own
 * lesson says so itself: testers took a lesson of others for theirs (97-sync-student-shell §2.6).
 */
export function lessonRowFacts(
  lesson: ScheduleLessonDto,
  texts: LessonMetaTexts & Record<LessonBadgeKey, string>,
  { ownSaid = false }: { ownSaid?: boolean } = {},
): LessonRowFacts {
  const badge = rowBadge(lesson);
  const own = ownSaid ? null : ownStateOf(lesson);
  const left = badge === null && lesson.isOpen ? fewSeatsLeft(lesson) : null;
  const lead = badge
    ? { text: texts[badge], green: isGreenBadge(badge, lesson) }
    : own
      ? // Of a lesson that is over the row is muted, and a green word in it would be its brightest one.
        { text: texts[own], green: isGreenBadge(own, lesson) && lesson.status !== "FINISHED" }
      : left !== null
        ? { text: format(texts.seatsLeft, { n: left }), green: false }
        : null;
  const unlimited = lesson.isOpen && lesson.capacity === null ? keepTogether(format(texts.seatsUnlimited, { taken: lesson.taken })) : null;
  return {
    lead,
    caption: joinFacts([badge && own ? keepTogether(texts[own]) : null, heldLeader(lesson, texts), unlimited]),
    seats:
      lesson.isOpen && lesson.capacity !== null && badge !== "fullBadge" && left === null
        ? { taken: lesson.taken, capacity: lesson.capacity }
        : null,
  };
}

/**
 * The topics a card still has to name: none when the lesson's title says them all — an auto-title «Индивидуальное ·
 * Квадратные функции» over «Тема: Квадратные функции» is the same thing twice (design §1 rule 4).
 */
export function topicsBeyondTitle(title: string, topicTitles: readonly string[]): readonly string[] {
  const named = title.toLocaleLowerCase();
  return topicTitles.every((topic) => named.includes(topic.toLocaleLowerCase())) ? [] : topicTitles;
}

/** End of a lesson by the schedule. */
export function lessonEnd(lesson: Pick<ScheduleLessonDto, "startsAt" | "durationMinutes">): Date {
  return new Date(new Date(lesson.startsAt).getTime() + Math.max(0, lesson.durationMinutes) * 60_000);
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
  lessons: number;
  /** An own lesson that day (solid mark); other lessons draw a ring. */
  ownLesson: boolean;
  deadlines: number;
  /** A homework due that day is not done (red diamond; all done → the calm one). */
  incomplete: boolean;
};

/**
 * The weeks of a month, Monday first, with `null` where the site draws no neighbour-month day. Lessons
 * and deadlines are already bucketed by device-zone day.
 */
export function buildScheduleWeeks(
  month: ScheduleMonth,
  lessonsByDay: ReadonlyMap<string, readonly Pick<ScheduleLessonDto, "enrolled">[]>,
  deadlinesByDay: ReadonlyMap<string, readonly { status: string }[]>,
  todayKey: string,
): (ScheduleDayCell | null)[][] {
  return buildMonthWeeks(month.year, month.monthIndex).map((week) =>
    week.map((day) => {
      if (day === null) return null;
      const key = dayKeyOf(month.year, month.monthIndex, day);
      const lessons = lessonsByDay.get(key) ?? [];
      const deadlines = deadlinesByDay.get(key) ?? [];
      return {
        key,
        day,
        isToday: key === todayKey,
        lessons: lessons.length,
        ownLesson: lessons.some((lesson) => lesson.enrolled),
        deadlines: deadlines.length,
        incomplete: deadlines.some((item) => item.status !== "DONE"),
      };
    }),
  );
}

/** The nearest day with a lesson or a deadline, not before today — the «Ближайшее — …» jump of an empty day. */
export function nearestEventDay(
  lessonsByDay: ReadonlyMap<string, unknown>,
  deadlinesByDay: ReadonlyMap<string, unknown>,
  todayKey: string,
): string | null {
  return nearestDayKey([...lessonsByDay.keys(), ...deadlinesByDay.keys()], todayKey);
}
