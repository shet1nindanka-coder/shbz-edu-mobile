// Pure rules of the student «Расписание» (91-sync-student §3.7; site app/(dashboard)/student/deadlines/page.tsx,
// components/deadlines-calendar.tsx, components/schedule-lesson-list.tsx): the two lists, a lesson row's
// label / caption / action, device-zone days and the month grid with lesson and deadline marks.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ScheduleLessonDto } from "../src/api/types";
import { fixedOffsetZone } from "../src/domain/time-zone";
import { topicFact } from "../src/domain/student-lesson-name";
import { getDictionary } from "../src/i18n/get-dictionary";
import { format } from "../src/lib/i18n";
import { shell as shellStrings } from "../src/i18n/mobile/shell";
import { student as studentStrings } from "../src/i18n/mobile/student";
import { alsoPending, nextDeadlineOf, type DeadlineItem } from "../src/screens/student/study/deadline-model";
import { schedulePlaceOf, type SchedulePart } from "../src/screens/student/study/kept-place";
import { GALLERY_COLLAPSED_LIMIT, collapseGallery } from "../src/screens/student/work/logic";
import {
  asOfNow,
  behindOther,
  boardOpenUntil,
  boardPdfNote,
  bucketByDay,
  calendarRoom,
  buildScheduleWeeks,
  callSeatsLine,
  cancelBlockedReason,
  clashLine,
  alsoFollowing,
  clashingLessons,
  countdownText,
  endedEarly,
  entryWhen,
  hidesFromTab,
  isActionDone,
  isGreenBadge,
  joinFacts,
  lessonActions,
  lessonBadge,
  lessonEnd,
  lessonMeta,
  lessonRowFacts,
  lessonWhen,
  monthOf,
  namedTopics,
  opensInTab,
  opensInsteadOf,
  ownDays,
  monthOfDayKey,
  ownStateOf,
  placeOfOthers,
  relativeDay,
  rowBadge,
  shiftScheduleMonth,
  signUpInSight,
  signUpRows,
  splitStudentSchedule,
  studentLessonName,
  studentScheduleLayout,
  studentDay,
  teachersLine,
  titleBesideSame,
  topicsBeyondTitle,
  topicsLine,
  waitingRequests,
  withAccepted,
  type ScheduleListRow,
  type ScheduleMutation,
} from "../src/screens/student/study/schedule-model";

const ru = getDictionary("ru");
const copy = studentStrings.ru.schedule;
const card = { ...ru.schedule.card, seatsFree: copy.seatsFree, seatsFreeNone: copy.seatsFreeNone, seatsUnlimited: copy.seatsUnlimited, seatsUnlimitedNone: copy.seatsUnlimitedNone, topicMore: ru.planner.lessonBoard.topicMore, moved: copy.moved, movedByTeacher: "Перенесено учителем", past: "Твоё занятие" };
const MSK = fixedOffsetZone(180);
const NEW_YORK = fixedOffsetZone(-300);

function lesson(patch: Partial<ScheduleLessonDto> & { id: string }): ScheduleLessonDto {
  return {
    title: "Математика, суббота 18:00",
    autoTitle: true,
    nameNearTime: "Математика",
    startsAt: "2026-12-12T15:00:00.000Z",
    durationMinutes: 90,
    status: "PLANNED",
    openForWork: false,
    isOpen: true,
    hasTeacher: true,
    teacherNames: ["Анна Смирнова"],
    capacity: 10,
    taken: 4,
    signup: "available",
    enrolled: false,
    lead: null,
    canOpenBoard: false,
    otherTeacherNames: ["Анна Смирнова"],
    studentNames: [],
    topicTitles: [],
    callSeatsShort: false,
    boardPdfUntil: null,
    manage: null,
    ...patch,
  };
}

describe("the two lists under the calendar", () => {
  const lessons = [
    lesson({ id: "mine", enrolled: true, signup: "enrolled" }),
    lesson({ id: "assigned", enrolled: true, isOpen: false, signup: null }),
    lesson({ id: "mine-past", enrolled: true, signup: "locked", status: "FINISHED" }),
    lesson({ id: "mine-live", enrolled: true, signup: "locked", status: "ACTIVE" }),
    lesson({ id: "open", signup: "available" }),
    lesson({ id: "full", signup: "full" }),
    lesson({ id: "live-request", status: "ACTIVE", signup: "request" }),
    lesson({ id: "live-requested", status: "ACTIVE", signup: "requested" }),
    lesson({ id: "live-declined", status: "ACTIVE", signup: "declined" }),
    lesson({ id: "live-full", status: "ACTIVE", signup: "full" }),
    lesson({ id: "closed", status: "FINISHED", signup: "closed" }),
  ];
  const sections = splitStudentSchedule(lessons);

  it("feeds the next-up card with every own lesson, past ones included", () => {
    assert.deepEqual(sections.own.map((entry) => entry.id), ["mine", "assigned", "mine-past", "mine-live"]);
  });

  it("lists own lessons that are not over as «Мои занятия»", () => {
    assert.deepEqual(sections.mine.map((entry) => entry.id), ["mine", "assigned", "mine-live"]);
  });

  // Testers, 26.12.2026: a full lesson under «Можно записаться» cannot be signed up for; it stays in its day under the month.
  it("keeps under «Можно записаться» only what the student can ask for, waits on, or was declined at", () => {
    assert.deepEqual(sections.open.map((entry) => entry.id), ["open", "live-request", "live-requested", "live-declined"]);
  });

  // Илья, round 3: the request he had sent was nowhere on «Обзор».
  it("the requests he waits on, by time", () => {
    const at = (id: string, startsAt: string, patch: Partial<ScheduleLessonDto>) => lesson({ id, startsAt, signup: "requested", status: "ACTIVE", ...patch });
    const rows = [
      at("later", "2026-12-12T15:00:00.000Z", {}),
      at("first", "2026-12-12T14:00:00.000Z", {}),
      at("over", "2026-12-12T12:00:00.000Z", { status: "FINISHED" }),
      at("let-in", "2026-12-12T13:00:00.000Z", { enrolled: true, signup: "locked" }),
      ...lessons.filter((entry) => entry.signup !== "requested"),
    ];
    assert.deepEqual(waitingRequests(rows).map((entry) => entry.id), ["first", "later"]);
  });

  // Илья, round 3: the last lesson had to be looked for in the month, one day after another.
  it("the student's own lessons that are over: the last one first, the picked day as one row in its place", () => {
    const past = (id: string, day: number, patch: Partial<ScheduleLessonDto> = {}) =>
      lesson({ id, startsAt: `2026-12-${day}T15:00:00.000Z`, status: "FINISHED", enrolled: true, signup: "closed", ...patch });
    const split = splitStudentSchedule([past("old", 10), past("first", 23), past("second", 23, { startsAt: "2026-12-23T17:00:00.000Z" }), past("others", 24, { enrolled: false }), past("ahead", 28, { status: "PLANNED" })]);
    assert.deepEqual(split.past.map((entry) => entry.id), ["second", "first", "old"]);
    const rows = (day: string | null) =>
      studentScheduleLayout(split, day, MSK, { nextUpShown: true, texts: ru.schedule.sections }).past.map((row) => (row.kind === "lesson" ? row.lesson.id : row.dayKey));
    assert.deepEqual(rows("2026-12-26"), ["second", "first", "old"]);
    assert.deepEqual(rows("2026-12-23"), ["2026-12-23", "old"]);
    // Under another month no day is open: nothing is left out.
    assert.deepEqual(rows(null), ["second", "first", "old"]);
    assert.deepEqual(studentScheduleLayout(splitStudentSchedule([]), "2026-12-26", MSK, { nextUpShown: false, texts: ru.schedule.sections }).past, []);
  });

  // Six people, round 7: 7, 9 and 8 lessons to sign up for while one pressed the days. The titles say the whole, whatever day is picked.
  it("the rows of a list and the figure in the line of the picked day make the number of its title", () => {
    const at = (id: string, day: number, patch: Partial<ScheduleLessonDto> = {}) => lesson({ id, startsAt: `2026-12-${day}T15:00:00.000Z`, ...patch });
    const own = { enrolled: true, signup: "enrolled" } as const;
    const over = { ...own, status: "FINISHED" } as const;
    const split = splitStudentSchedule([
      at("a", 13), at("b", 13), at("c", 14), at("d", 26), at("e", 29), at("asked", 29, { status: "ACTIVE", signup: "requested" }),
      at("mine-1", 13, own), at("mine-2", 26, own), at("past-1", 9, over), at("past-2", 9, over), at("past-3", 10, over),
    ]);
    const counted = (rows: ReturnType<typeof studentScheduleLayout>["past"]) => rows.reduce((sum, row) => sum + (row.kind === "lesson" ? 1 : row.count), 0);
    for (const day of ["2026-12-09", "2026-12-13", "2026-12-14", "2026-12-26", "2026-12-29", "2026-12-30", null]) {
      const { list, past } = studentScheduleLayout(split, day, MSK, { nextUpShown: true, texts: ru.schedule.sections });
      assert.deepEqual([counted(list!.other), counted(list!.own), counted(past)], [split.open.length, split.mine.length, split.past.length], String(day));
    }
    assert.deepEqual([split.open.length, split.mine.length, split.past.length], [6, 2, 3]);
  });

  // Вера, round 7: «Ближайшее — сегодня» led her to lessons of others; hers was three days away.
  it("an empty day leads to what is the student's own: a lesson that is not over, a homework that is not done", () => {
    const mine = [lesson({ id: "mine", startsAt: "2026-12-30T21:30:00.000Z" })];
    const homework = (deadlineAt: string, status: "PENDING" | "DONE") => ({ deadlineAt, status });
    // 31 December in Moscow already.
    assert.deepEqual(Object.fromEntries(ownDays(mine, [homework("2026-12-29T17:00:00.000Z", "PENDING"), homework("2026-12-28T17:00:00.000Z", "DONE")], MSK)), { "2026-12-29": "homework", "2026-12-31": "lesson" });
    assert.equal(ownDays([], [homework("2026-12-28T17:00:00.000Z", "DONE")], MSK).size, 0);
    // Илья, round 9: the button says what is there; of both on one day — the lesson.
    assert.deepEqual([...ownDays(mine, [homework("2026-12-31T17:00:00.000Z", "PENDING")], MSK)], [["2026-12-31", "lesson"]]);
    // … and a homework that is with the teacher calls to no day.
    assert.equal(ownDays([], [homework("2026-12-29T17:00:00.000Z", "PENDING")], MSK, () => true).size, 0);
  });

  // Артём, round 9: fourteen lessons of others stood before the fold of his own past ones.
  it("under lessons of his own «Можно записаться» begins with four rows; the rest is counted in lessons", () => {
    const rows = (...counts: number[]) => counts.map((count, index): ScheduleListRow => (count === 1 ? { kind: "lesson", lesson: lesson({ id: `l${index}` }) } : { kind: "day", dayKey: "2026-12-30", startsAt: "", count }));
    const of = (list: ScheduleListRow[], whole = false) => {
      const { rows: shown, hidden } = signUpRows(list, whole);
      return [shown.length, hidden];
    };
    assert.deepEqual(of(rows(1, 1, 1, 1, 1, 1, 1, 1)), [4, 4]);
    // The line of the day that is left out stands for several.
    assert.deepEqual(of(rows(1, 1, 1, 1, 1, 3)), [4, 4]);
    assert.deepEqual(of(rows(1, 1, 1, 1, 1, 1), true), [6, 0]);
    // One row alone is not worth another one.
    assert.deepEqual(of(rows(1, 1, 1, 1, 1)), [5, 0]);
    assert.deepEqual(of([]), [0, 0]);
  });

  // Мария, Кирилл, Полина, round 9.
  it("a day that is over: his own first, those of others apart, folded from two on", () => {
    const of = (...enrolled: boolean[]) => {
      const { first, over, others, folds } = studentDay(enrolled.map((mine, index) => ({ id: index, enrolled: mine, status: "FINISHED" as const, startsAt: "" })), "past");
      assert.deepEqual(over, []);
      return [first.map(({ id }) => id), others.map(({ id }) => id), folds];
    };
    assert.deepEqual(of(false, true, false), [[1], [0, 2], true]);
    assert.deepEqual(of(true, false), [[0], [1], false]);
    assert.deepEqual(of(false, false), [[], [0, 1], true]);
    assert.deepEqual(of(), [[], [], false]);
  });

  // Тимур, round 4: a page of lessons, and no word whether one of them was his.
  it("says that none of the lessons ahead is his own, unless the card on top does", () => {
    const layout = (rows: ScheduleLessonDto[], nextUpShown = false) => studentScheduleLayout(splitStudentSchedule(rows), null, MSK, { nextUpShown, texts: ru.schedule.sections });
    assert.equal(layout([lesson({ id: "open" })]).noneOwn, true);
    assert.equal(layout([lesson({ id: "open" })], true).noneOwn, false);
    assert.equal(layout([lesson({ id: "open" }), lesson({ id: "mine", enrolled: true, signup: "enrolled" })]).noneOwn, false);
    // Nothing at all is ahead: another line says it.
    assert.deepEqual([layout([]).noneOwn, layout([]).empty], [false, true]);
  });
});

// Саша, round 5: nine hours without a connection, and the lesson was still «Идёт сейчас», with a live «Попроситься на занятие».
describe("the lessons as the clock has them", () => {
  // 18:00 – 19:30 in Moscow, read before it.
  const others = lesson({ id: "others" });
  const own = lesson({ id: "own", enrolled: true, signup: "enrolled" });
  const taught = lesson({ id: "taught", enrolled: true, isOpen: false, signup: null });
  const at = (time: string, ...lessons: ScheduleLessonDto[]) => asOfNow(lessons, Date.parse(`2026-12-12T${time}:00.000Z`)).map(({ status, signup }) => `${status} ${signup}`);

  it("one that has begun is on, one whose time is out is over", () => {
    assert.deepEqual(at("14:59", others, own, taught), ["PLANNED available", "PLANNED enrolled", "PLANNED null"]);
    assert.deepEqual(at("15:00", others, own, taught), ["ACTIVE request", "ACTIVE locked", "ACTIVE null"]);
    assert.deepEqual(at("16:30", others, own, taught), ["FINISHED closed", "FINISHED locked", "FINISHED null"]);
    const full = lesson({ id: "full", taken: 10, signup: "full" });
    const waits = lesson({ id: "waits", status: "ACTIVE", signup: "requested" });
    const declined = lesson({ id: "declined", status: "ACTIVE", signup: "declined" });
    assert.deepEqual(at("15:30", full, waits, declined), ["ACTIVE full", "ACTIVE requested", "ACTIVE declined"]);
    assert.deepEqual(at("16:30", full, waits, declined), ["FINISHED closed", "FINISHED closed", "FINISHED closed"]);
  });

  it("keeps what the server has moved ahead of the clock, and the array while nothing has moved", () => {
    assert.deepEqual(at("15:30", lesson({ id: "early", status: "FINISHED", signup: "closed" })), ["FINISHED closed"]);
    const lessons = [others, own];
    assert.equal(asOfNow(lessons, Date.parse("2026-12-12T14:00:00.000Z")), lessons);
  });

  it("what is over leaves «Можно записаться» and has no button; his own goes to the past ones", () => {
    const now = Date.parse("2026-12-13T01:00:00.000Z");
    const split = splitStudentSchedule(asOfNow([lesson({ id: "on", status: "ACTIVE", signup: "request" }), own], now));
    assert.deepEqual([split.open, split.mine, split.past.map(({ id }) => id)], [[], [], ["own"]]);
    const [over] = asOfNow([lesson({ id: "on", status: "ACTIVE", signup: "request" })], now);
    assert.deepEqual(lessonActions(over!, now), { mutation: null, goToLesson: false });
    assert.equal(lessonBadge(over!), "statusFinished");
  });

  it("an own lesson can be entered for twenty minutes after its end, also when no answer has come since", () => {
    const goes = (time: string) => {
      const now = Date.parse(`2026-12-12T${time}:00.000Z`);
      return lessonActions(asOfNow([own], now)[0]!, now).goToLesson;
    };
    assert.deepEqual([goes("16:49"), goes("16:50")], [true, false]);
  });
});

// The maintainer, round 5: the connection went as soon as the server had answered, and the window said «Записываем…» for good.
describe("what the server has accepted, in the schedule the phone has", () => {
  const after = (action: ScheduleMutation, patch: Partial<ScheduleLessonDto>) => {
    const schedule = { serverNow: "2026-12-12T12:00:00.000Z", lessons: [lesson({ id: "a", ...patch }), lesson({ id: "b" })] };
    const next = withAccepted(schedule, "a", action);
    assert.equal(next.lessons[1], schedule.lessons[1]);
    const [{ enrolled, taken, signup, topicTitles }] = next.lessons as [ScheduleLessonDto];
    return [enrolled, taken, signup, topicTitles.length];
  };

  it("a sign-up and its cancellation move the seats, a request does not", () => {
    assert.deepEqual(after("signUp", {}), [true, 5, "enrolled", 0]);
    assert.deepEqual(after("cancel", { enrolled: true, signup: "enrolled", taken: 10, topicTitles: ["Дроби"] }), [false, 9, "available", 0]);
    assert.deepEqual(after("requestJoin", { status: "ACTIVE", signup: "request" }), [false, 4, "requested", 0]);
    assert.deepEqual(after("withdrawRequest", { status: "ACTIVE", signup: "requested" }), [false, 4, "request", 0]);
    assert.deepEqual(after("withdrawRequest", { status: "ACTIVE", signup: "requested", taken: 10 }), [false, 10, "full", 0]);
  });

  it("leaves a schedule that has it already, or has not the lesson", () => {
    const schedule = { serverNow: "2026-12-12T12:00:00.000Z", lessons: [lesson({ id: "a", enrolled: true, signup: "enrolled" })] };
    assert.equal(withAccepted(schedule, "a", "signUp"), schedule);
    assert.equal(withAccepted(schedule, "z", "signUp"), schedule);
  });

  it("knows of a request whose answer was lost that it has gone through", () => {
    const done = (action: ScheduleMutation, patch: Partial<ScheduleLessonDto>) => isActionDone(action, lesson({ id: "a", ...patch }));
    assert.deepEqual([done("signUp", {}), done("signUp", { enrolled: true, signup: "enrolled" })], [false, true]);
    assert.deepEqual([done("cancel", { enrolled: true, signup: "enrolled" }), done("cancel", {})], [false, true]);
    assert.deepEqual([done("requestJoin", { signup: "request" }), done("requestJoin", { signup: "requested" })], [false, true]);
    assert.deepEqual([done("withdrawRequest", { signup: "requested" }), done("withdrawRequest", { signup: "request" })], [false, true]);
  });
});

describe("a lesson row", () => {
  // 12 December 2026, 17:00 in Moscow: an hour before the lesson of the fixture.
  const BEFORE = Date.parse("2026-12-12T14:00:00.000Z");

  it("offers the site's actions by the signup state", () => {
    const mutationOf = (patch: Partial<ScheduleLessonDto>) => lessonActions(lesson({ id: "a", ...patch }), BEFORE).mutation;
    assert.equal(mutationOf({ signup: "available" }), "signUp");
    assert.equal(mutationOf({ signup: "enrolled", enrolled: true }), "cancel");
    assert.equal(mutationOf({ signup: "request", status: "ACTIVE" }), "requestJoin");
    assert.equal(mutationOf({ signup: "requested", status: "ACTIVE" }), "withdrawRequest");
    for (const signup of ["full", "declined", "locked", "closed"] as const) assert.equal(mutationOf({ signup }), null, signup);
  });

  it("«Перейти к занятию» of an own lesson: from five minutes before the start through twenty minutes after the end", () => {
    // 18:00 – 19:30 in Moscow.
    const goes = (at: string, patch: Partial<ScheduleLessonDto> = {}) =>
      lessonActions(lesson({ id: "a", enrolled: true, signup: "locked", ...patch }), Date.parse(`2026-12-12T${at}:00.000Z`)).goToLesson;
    assert.equal(goes("14:54"), false);
    assert.equal(goes("14:55"), true);
    assert.equal(goes("15:30", { status: "ACTIVE" }), true);
    assert.equal(goes("16:49", { status: "FINISHED", openForWork: true }), true);
    assert.equal(goes("16:51", { status: "FINISHED" }), false);
    // Finished early by the teacher; and a lesson of others is never entered from here.
    assert.equal(goes("15:30", { status: "FINISHED" }), false);
    assert.equal(goes("15:30", { status: "ACTIVE", enrolled: false, signup: "request" }), false);
  });

  it("an own lesson that is over says what became of its board: the PDF comes when the board closes, an hour after the end", () => {
    const note = (at: string, patch: Partial<ScheduleLessonDto> = {}) =>
      boardPdfNote(lesson({ id: "a", enrolled: true, signup: "locked", status: "FINISHED", ...patch }), Date.parse(at));
    assert.equal(note("2026-12-12T17:29:00.000Z"), "later");
    // Closed, and no PDF: there was nothing on it (Илья, Саша, round 3: «PDF доски нет» was taken for a fault).
    assert.equal(note("2026-12-12T17:30:00.000Z"), "empty");
    // The PDF is kept for a week from then.
    assert.equal(note("2026-12-19T17:29:00.000Z"), "empty");
    assert.equal(note("2026-12-19T17:30:00.000Z"), "expired");
    assert.equal(note("2026-12-14T17:30:00.000Z", { boardPdfUntil: "2026-12-19T17:30:00.000Z" }), null);
    assert.equal(note("2026-12-12T17:29:00.000Z", { enrolled: false, signup: "closed" }), null);
    assert.equal(note("2026-12-12T15:30:00.000Z", { status: "ACTIVE" }), null);
    // Without a connection: read before the board was closed, the lesson cannot know whether there is one (Саша, round 5).
    const over = lesson({ id: "a", enrolled: true, signup: "locked", status: "FINISHED" });
    assert.equal(boardPdfNote(over, Date.parse("2026-12-12T20:00:00.000Z"), Date.parse("2026-12-12T17:29:00.000Z")), null);
    assert.equal(boardPdfNote(over, Date.parse("2026-12-12T20:00:00.000Z"), Date.parse("2026-12-12T17:30:00.000Z")), "empty");
  });

  // Софья, round 5: at 17:36 the window of 17:40 said «Перейти к занятию», and the press led to the lesson that had just ended.
  it("says when a lesson opens while «Занятие» still shows the one before it", () => {
    const first = lesson({ id: "first", enrolled: true, signup: "locked", startsAt: "2026-12-12T13:05:00.000Z", durationMinutes: 90 });
    const second = lesson({ id: "second", enrolled: true, signup: "enrolled", startsAt: "2026-12-12T14:40:00.000Z", durationMinutes: 60 });
    const others = lesson({ id: "others", startsAt: "2026-12-12T13:00:00.000Z", durationMinutes: 120 });
    const at = (time: string, shown = second, all: ScheduleLessonDto[] = [first, second, others]) => {
      const now = Date.parse(`2026-12-12T${time}:00.000Z`);
      const lessons = asOfNow(all, now);
      const behind = behindOther(lessons.find(({ id }) => id === shown.id) ?? shown, lessons, now);
      return behind && (behind.opensAt?.toISOString().slice(11, 16) ?? "never");
    };
    // It is not open by its own clock yet.
    assert.equal(at("14:34"), null);
    assert.equal(at("14:36"), "14:40");
    assert.equal(at("14:40"), null);
    // The first one's twenty minutes go on, and the tab has gone over to the second.
    assert.equal(at("14:41", first), "never");
    assert.equal(at("14:36", first), null);
    // … and the promise before that is the same moment, not «с 17:35» that turns into 17:40 when he comes.
    const opens = (all: ScheduleLessonDto[]) => opensInTab(second, all).toISOString().slice(11, 16);
    assert.deepEqual([opens([first, second, others]), opens([second, others])], ["14:40", "14:35"]);
    assert.equal(opens([lesson({ ...first, status: "FINISHED" }), second]), "14:35");
    // Two at one hour: the one that began first is shown until its end.
    const beside = lesson({ ...second, id: "beside", startsAt: "2026-12-12T14:00:00.000Z", durationMinutes: 90 });
    assert.equal(at("14:10", beside, [first, beside]), "14:35");
    assert.equal(at("14:36", second, [second, others]), null);
  });

  // Илья, round 5: «через 23 ч 0 мин».
  it("the countdown writes no zeros", () => {
    const texts = (locale: "ru" | "en") => ({ ...getDictionary(locale).schedule.nextUp, inHoursOnly: getDictionary(locale).planner.lessonBoard.live.inHours });
    const left = (hours: number, minutes: number, locale: "ru" | "en" = "ru") => countdownText((hours * 60 + minutes) * 60_000, texts(locale));
    assert.deepEqual([left(23, 0), left(1, 0), left(0, 59), left(2, 5)], ["через 23 ч", "через 1 ч", "через 59 мин", "через 2 ч 5 мин"]);
    assert.deepEqual([left(23, 0, "en"), left(0, 59, "en")], ["in 23 h", "in 59 min"]);
    assert.equal(left(24, 0), null);
  });

  it("names the student's other lessons that go at the same time; touching ends are no clash", () => {
    const at = (id: string, startsAt: string, patch: Partial<ScheduleLessonDto> = {}) => lesson({ id, startsAt: `2026-12-12T${startsAt}:00.000Z`, enrolled: true, signup: "enrolled", ...patch });
    const wanted = lesson({ id: "wanted" });
    const lessons = [
      wanted,
      at("inside", "15:30", { durationMinutes: 30 }),
      at("begins-before", "14:00"),
      at("ends-at-its-start", "13:30"),
      at("starts-at-its-end", "16:30"),
      at("over", "15:00", { status: "FINISHED" }),
      at("others", "15:00", { enrolled: false, signup: "available" }),
    ];
    assert.deepEqual(clashingLessons(wanted, lessons).map((entry) => entry.id), ["begins-before", "inside"]);
    // Илья, round 3: two requests for one hour, and no word of it. The own ones come first; an answered request is none.
    const asked = at("asked", "13:45", { enrolled: false, signup: "requested", status: "ACTIVE" });
    const more = [...lessons, asked, at("declined", "14:30", { enrolled: false, signup: "declined", status: "ACTIVE" }), at("asked-over", "14:30", { enrolled: false, signup: "requested", status: "FINISHED" })];
    assert.deepEqual(clashingLessons(wanted, more).map((entry) => entry.id), ["begins-before", "inside", "asked"]);
    // An own lesson does not clash with itself.
    assert.deepEqual(clashingLessons(lessons[1]!, lessons).map((entry) => entry.id), []);
    // The name of the other one is not torn: it breaks at its dot (Илья, round 3 again).
    const said = (name: string) => clashLine(`Ты уже ждёшь ответа: ${name}, 16:05–17:35`, name).replaceAll("\u00a0", "_");
    assert.equal(said("Открытое занятие · Логарифмические уравнения"), "Ты уже ждёшь ответа:\nОткрытое занятие\nЛогарифмические уравнения,_16:05–17:35");
    assert.equal(said("Математика"), "Ты уже ждёшь ответа: Математика,_16:05–17:35");
  });

  // Кирилл, round 6: «откроется то, что началось раньше», and he had to compare 15:50 with 16:05 himself.
  it("says which of two lessons at one hour «Занятие» will open", () => {
    const at = (time: string, enrolled: boolean, durationMinutes = 60) => ({ startsAt: `2026-12-12T${time}:00.000Z`, enrolled, durationMinutes });
    const own = at("15:05", true);
    const now = Date.parse("2026-12-12T13:00:00.000Z");
    const says = (lesson: ReturnType<typeof at>, others: ReturnType<typeof at>[]) => {
      const { key, startsAt } = opensInsteadOf(lesson, others, now);
      return `${key} ${startsAt.slice(11, 16)}`;
    };
    assert.equal(says(at("14:50", false), [own]), "thenYours 14:50");
    assert.equal(says(at("15:30", false), [own]), "yours 15:05");
    // Two that begin together: nothing is promised.
    assert.equal(says(at("15:05", false), [own]), "either 15:05");
    // With several the earliest; one he waits to be let into only while he has none of his own.
    assert.equal(says(at("14:50", false), [own, at("14:40", true)]), "yours 14:40");
    assert.equal(says(at("14:50", false), [own, at("14:40", false)]), "thenYours 14:50");
    // Мария, round 7: «откроется это» after the name of the other one was read as that one. The time is said, from either side the same.
    assert.equal(says(at("14:50", false), [at("14:40", false)]), "theirs 14:40");
    assert.equal(says(at("14:40", false), [at("14:50", false)]), "theirs 14:40");
    // Даша, round 8: «откроется это, а не твоё», and nothing of what becomes of hers. It is over before the tab is free: it never opens.
    const text = (lesson: ReturnType<typeof at>, others: ReturnType<typeof at>[], moment: number = now) => {
      const { key, startsAt, endsAt, ownStartsAt } = opensInsteadOf(lesson, others, moment);
      const [time, end, ownAt] = [startsAt, endsAt, ownStartsAt].map((value) => value.slice(11, 16));
      return format(copy.opens[key], { place: "Во вкладке «Занятие»", time: time!, end: end!, own: ownAt! });
    };
    assert.equal(text(at("13:05", false, 90), [at("13:40", true, 50)]), "Во вкладке «Занятие» до 14:35 будет то, что с 13:05. Твоё, с 13:40, не откроется.");
    assert.equal(text(at("13:05", false, 90), [at("13:40", true, 55)]), "Во вкладке «Занятие» до 14:35 будет то, что с 13:05. Твоё, с 13:40, не откроется.");
    assert.equal(text(at("13:05", false, 90), [at("13:40", true, 60)]), "Во вкладке «Занятие» до 14:35 будет то, что с 13:05. Твоё, с 13:40, — после него.");
    // The check of that round: hers was open already, five minutes before its start, with her numbers behind the window.
    const opened = Date.parse("2026-12-12T13:35:00.000Z");
    for (const minutes of [50, 60]) {
      assert.equal(text(at("13:05", false, 90), [at("13:40", true, minutes)], opened), "Во вкладке «Занятие» до 14:35 вместо твоего будет то, что с 13:05. Сданное останется.");
    }
    assert.match(text(at("13:05", false, 90), [at("13:40", true, 50)], opened - 1), /не откроется/);
  });

  it("an own lesson that another own one covers never comes up in «Занятие», and does not promise it", () => {
    const at = (time: string, durationMinutes: number, enrolled = true) => ({ startsAt: `2026-12-12T${time}:00.000Z`, durationMinutes, enrolled });
    const short = at("13:40", 40);
    assert.equal(hidesFromTab(short, [at("13:05", 90)])?.startsAt, "2026-12-12T13:05:00.000Z");
    // Its last minutes are its own; it begins first; the other one is not his; it is not his itself.
    assert.equal(hidesFromTab(short, [at("13:05", 70)]), null);
    assert.equal(hidesFromTab(short, [at("13:40", 90)]), null);
    assert.equal(hidesFromTab(short, [at("13:05", 90, false)]), null);
    assert.equal(hidesFromTab({ ...short, enrolled: false }, [at("13:05", 90)]), null);
  });

  // Марк, Глеб, round 8: where does it take place? Nothing said it before the sign-up, nor while one waits for the answer.
  it("a lesson he is not in says where it takes place, for as long as something can come of it", () => {
    const of = (patch: Partial<ScheduleLessonDto>) => placeOfOthers(lesson({ id: "x", ...patch }));
    assert.deepEqual([of({ signup: "available" }), of({ signup: "full" })], ["place", "place"]);
    assert.deepEqual([of({ signup: "request", status: "ACTIVE" }), of({ signup: "requested", status: "ACTIVE" })], ["ifLetIn", "ifLetIn"]);
    assert.deepEqual([of({ signup: "declined", status: "ACTIVE" }), of({ signup: "full", status: "ACTIVE" }), of({ signup: "closed", status: "FINISHED" })], [null, null, null]);
    assert.equal(of({ signup: "enrolled", enrolled: true }), null);
  });

  // Софья, round 8: «Занятие» shows the next lesson, and the board with her drawing has an hour to live.
  it("the board of an own lesson that is over opens from its window until it closes", () => {
    const until = (at: string, patch: Partial<ScheduleLessonDto> = {}) =>
      boardOpenUntil(lesson({ id: "a", enrolled: true, signup: "locked", status: "FINISHED", ...patch }), Date.parse(at))?.toISOString() ?? null;
    assert.equal(until("2026-12-12T17:29:00.000Z"), "2026-12-12T17:30:00.000Z");
    assert.equal(until("2026-12-12T17:30:00.000Z"), null);
    assert.equal(until("2026-12-12T17:00:00.000Z", { enrolled: false, signup: "closed" }), null);
    // While it is on, «Перейти к занятию» leads to the page that has the board.
    assert.equal(until("2026-12-12T16:00:00.000Z", { status: "ACTIVE" }), null);
  });

  // Тимур, Мария, round 10: › pressed twice at one place, and the second press fell on a lesson.
  it("the page is never shorter than it may be scrolled while months and days change, and keeps no more than that", () => {
    const room = (height: number, under = 0, tallest = 680) => calendarRoom({ tallest, height, under, inSight: 760 });
    // The same card; another month without its day; that month not measured yet.
    assert.deepEqual([room(680), room(380), room(0)], [0, 300, 680]);
    // What stands under the card counts only as far as it is needed.
    assert.deepEqual([room(380, 60), room(380, 200), room(380, 600)], [300, 180, 0]);
    // A day of seven unfolded lessons above the edge of the screen does not leave a screen of nothing.
    assert.equal(room(380, 0, 1400), 380);
  });

  // Даша, round 6: her 16:40 stood under two running lessons of others. Полина, Кирилл, Саша, round 10: their lesson of an hour ago was behind
  // one row with those of others.
  it("today of the student: his own lessons first, then those of others; of what is over his own in sight, the others' last", () => {
    const day = [
      lesson({ id: "over", startsAt: "2026-12-12T08:00:00.000Z", status: "FINISHED" }),
      lesson({ id: "theirs-on", startsAt: "2026-12-12T12:50:00.000Z", status: "ACTIVE" }),
      lesson({ id: "mine-on", startsAt: "2026-12-12T13:05:00.000Z", status: "ACTIVE", enrolled: true }),
      lesson({ id: "theirs-ahead", startsAt: "2026-12-12T13:20:00.000Z" }),
      lesson({ id: "mine-ahead", startsAt: "2026-12-12T13:40:00.000Z", enrolled: true }),
      lesson({ id: "mine-over", startsAt: "2026-12-12T07:00:00.000Z", status: "FINISHED", enrolled: true }),
    ];
    const order = (lessons: ScheduleLessonDto[], tense: "today" | "ahead" = "today") => {
      const { first, over, others, folds } = studentDay(lessons, tense);
      return [...[first, over, others].map((part) => part.map(({ id }) => id).join(" ")), folds];
    };
    assert.deepEqual(order(day), ["mine-on mine-ahead theirs-on theirs-ahead", "mine-over", "over", false]);
    // From two on behind one row.
    const more = lesson({ id: "over-2", startsAt: "2026-12-12T06:00:00.000Z", status: "FINISHED" });
    assert.deepEqual(order([...day, more]), ["mine-on mine-ahead theirs-on theirs-ahead", "mine-over", "over-2 over", true]);
    // In the evening the same way: what was his, then the rest.
    assert.deepEqual(order([day[0]!, day[5]!, more]), ["", "mine-over", "over-2 over", true]);
  });

  it("a day ahead is by time; of two lessons at one hour his own comes first", () => {
    const at = (id: string, startsAt: string, enrolled = false) => lesson({ id, startsAt, enrolled });
    const day = [at("early", "2026-12-14T10:00:00.000Z"), at("theirs", "2026-12-14T15:00:00.000Z"), at("mine", "2026-12-14T15:00:00.000Z", true), at("mine-late", "2026-12-14T17:00:00.000Z", true)];
    const { first, over, others, folds } = studentDay(day, "ahead");
    assert.deepEqual([first.map(({ id }) => id), over, others, folds], [["early", "mine", "theirs", "mine-late"], [], [], false]);
  });

  // Кирилл, round 10: «Сегодня, 16:05–17:35», «прошло» at 16:42.
  it("a lesson finished before its time ended early — until the end it has in the schedule", () => {
    const over = (at: string, patch: Partial<ScheduleLessonDto> = {}) => endedEarly(lesson({ id: "a", status: "FINISHED", ...patch }), Date.parse(at));
    assert.equal(over("2026-12-12T15:30:00.000Z"), true);
    assert.equal(over("2026-12-12T16:30:00.000Z"), false);
    assert.equal(over("2026-12-12T15:30:00.000Z", { status: "ACTIVE" }), false);
  });

  // Илья, round 10: after 16:00 tomorrow he has 17:00 and 18:00, and «Потом: …» named one of them.
  it("«Потом: …» counts the rest of his day, and knows whether it all goes at one hour", () => {
    const mine = (id: string, startsAt: string, patch: Partial<ScheduleLessonDto> = {}) => lesson({ id, startsAt, durationMinutes: 60, enrolled: true, ...patch });
    const next = mine("next", "2026-12-13T13:00:00.000Z");
    const following = mine("following", "2026-12-13T14:00:00.000Z");
    const rest = (...others: ScheduleLessonDto[]) => alsoFollowing(following, next.id, [next, following, ...others], MSK);
    assert.deepEqual(rest(), { count: 0, atOnce: true });
    const beside = mine("beside", "2026-12-13T14:00:00.000Z");
    const later = mine("later", "2026-12-13T15:00:00.000Z");
    assert.deepEqual(rest(beside), { count: 1, atOnce: true });
    assert.deepEqual(rest(later), { count: 1, atOnce: false });
    assert.deepEqual(rest(beside, later), { count: 2, atOnce: false });
    // Not of another day, not of others, not one that is over.
    assert.deepEqual(rest(mine("monday", "2026-12-14T14:00:00.000Z"), lesson({ id: "theirs", startsAt: "2026-12-13T14:00:00.000Z" }), mine("over", "2026-12-13T14:00:00.000Z", { status: "FINISHED" })), { count: 0, atOnce: true });
  });

  // Саша, Илья, round 6: a tablet that was split began from the top of the page.
  it("a window with another layout goes on at the part that was read", () => {
    const scroller = (scrolled: number, parts: [SchedulePart, number][]) => ({ top: 100, height: 600, scrolled, parts: parts.map(([part, top]) => ({ part, top })) });
    // Two panels: the lists are asked first, then the month.
    assert.equal(schedulePlaceOf([scroller(300, [["signUp", 150], ["past", 900]]), scroller(0, [["day", 500]])], true), "signUp");
    assert.equal(schedulePlaceOf([scroller(900, [["signUp", -400], ["past", 390]]), scroller(0, [["day", 500]])], false), "past");
    // Nothing scrolled: the day he has touched, or the top.
    assert.equal(schedulePlaceOf([scroller(0, [["signUp", 150]]), scroller(0, [["day", 500]])], true), "day");
    assert.equal(schedulePlaceOf([scroller(0, [["signUp", 150]]), scroller(0, [["day", 500]])], false), "top");
    // A part that has only come in at the lower edge is not what he reads.
    assert.equal(schedulePlaceOf([scroller(40, [["signUp", 600]])], false), "top");
    // One page: the parts in the order they stand.
    assert.equal(schedulePlaceOf([scroller(700, [["day", -200], ["signUp", 120], ["past", 1500]])], true), "signUp");
    assert.equal(schedulePlaceOf([], true), "day");
  });

  it("«Отменить запись» stands at every own lesson that is not over: a press or a cause, never neither", () => {
    const own = (patch: Partial<ScheduleLessonDto>) => lesson({ id: "x", enrolled: true, ...patch });
    const offers = (row: ScheduleLessonDto) => [lessonActions(row, BEFORE).mutation, cancelBlockedReason(row)];
    assert.deepEqual(offers(own({ signup: "enrolled" })), ["cancel", null]);
    // An open lesson that has begun; a lesson the teacher set up, before the start and while it runs.
    assert.deepEqual(offers(own({ signup: "locked", status: "ACTIVE" })), [null, "cancelStarted"]);
    assert.deepEqual(offers(own({ signup: null, isOpen: false })), [null, "cancelAssigned"]);
    assert.deepEqual(offers(own({ signup: null, isOpen: false, status: "ACTIVE" })), [null, "cancelAssigned"]);
    // Nothing to cancel: it is over, or it is not his.
    assert.deepEqual(offers(own({ signup: "locked", status: "FINISHED" })), [null, null]);
    assert.deepEqual(offers(own({ signup: null, isOpen: false, status: "FINISHED" })), [null, null]);
    for (const signup of ["available", "full", "request", "requested", "declined", "closed"] as const) {
      assert.equal(cancelBlockedReason(lesson({ id: signup, signup })), null, signup);
    }
    // A cause is one line under the button (99 O7).
    for (const dict of [ru, getDictionary("en")]) {
      for (const key of ["cancelStarted", "cancelAssigned"] as const) assert.ok(dict.schedule.card[key].length <= 36, dict.schedule.card[key]);
    }
  });

  it("carries one label: the answer to his request, the status, then the student's state", () => {
    assert.equal(lessonBadge(lesson({ id: "a", status: "ACTIVE", enrolled: true, signup: "locked" })), "statusActive");
    assert.equal(lessonBadge(lesson({ id: "b", status: "FINISHED", signup: "closed" })), "statusFinished");
    assert.equal(lessonBadge(lesson({ id: "c", enrolled: true, signup: "enrolled" })), "enrolledBadge");
    assert.equal(lessonBadge(lesson({ id: "d", enrolled: true, isOpen: false, signup: null })), "assignedBadge");
    assert.equal(lessonBadge(lesson({ id: "e", signup: "full" })), "fullBadge");
    assert.equal(lessonBadge(lesson({ id: "f", signup: "available" })), null);
    // «Попроситься» was pressed at a lesson that is on: the row says what he waits for (testers, 26.12.2026).
    assert.equal(lessonBadge(lesson({ id: "g", status: "ACTIVE", signup: "requested" })), "requestedBadge");
    assert.equal(lessonBadge(lesson({ id: "h", status: "ACTIVE", signup: "declined" })), "declinedBadge");
    assert.equal(lessonBadge(lesson({ id: "i", status: "ACTIVE", signup: "request" })), "statusActive");
    assert.equal(lessonBadge({ status: "PLANNED", enrolled: false, isOpen: true, signup: "requested" }), "requestedBadge");
    assert.equal(lessonBadge({ status: "PLANNED", enrolled: false, isOpen: true, signup: "declined" }), "declinedBadge");
    assert.equal(lessonBadge({ status: "PLANNED", enrolled: false, isOpen: true, signup: "request" }), "requestBadge");
  });

  it("the state of a row is not the student's own one: that is a fact of its own", () => {
    assert.equal(rowBadge(lesson({ id: "c", enrolled: true, signup: "enrolled" })), null);
    assert.equal(rowBadge(lesson({ id: "d", enrolled: true, isOpen: false, signup: null })), null);
    assert.equal(rowBadge(lesson({ id: "a", status: "ACTIVE", enrolled: true, signup: "locked" })), "statusActive");
    // «Прошло» is the muted row itself.
    assert.equal(rowBadge(lesson({ id: "b", status: "FINISHED", enrolled: true, signup: "closed" })), null);
    assert.equal(rowBadge(lesson({ id: "e", signup: "full" })), "fullBadge");
    assert.equal(rowBadge({ status: "PLANNED", enrolled: false, isOpen: true, signup: "requested" }), "requestedBadge");
    assert.equal(rowBadge(lesson({ id: "f", signup: "available" })), null);
  });

  // Testers, 26.12.2026: «Идёт сейчас» of everybody's lessons was the brightest thing of a day, one's own was grey.
  it("green is of the student's own lessons while they are not over, and of the request he waits on", () => {
    const own = { enrolled: true, status: "PLANNED" } as const;
    for (const key of ["statusActive", "enrolledBadge", "assignedBadge"] as const) {
      assert.equal(isGreenBadge(key, own), true, key);
      assert.equal(isGreenBadge(key, { enrolled: true, status: "FINISHED" }), false, key);
    }
    assert.equal(isGreenBadge("statusActive", { enrolled: false, status: "ACTIVE" }), false);
    assert.equal(isGreenBadge("requestedBadge", { enrolled: false, status: "ACTIVE" }), true);
    assert.equal(isGreenBadge("fullBadge", { enrolled: false, status: "PLANNED" }), false);
  });

  it("names the leaders, or says nobody leads it yet", () => {
    assert.equal(teachersLine(lesson({ id: "a" }), card), "Ведёт Анна Смирнова");
    assert.equal(teachersLine(lesson({ id: "b", teacherNames: ["Анна", "Игорь"] }), card), "Ведут: Анна, Игорь");
    assert.equal(teachersLine(lesson({ id: "c", teacherNames: [], hasTeacher: false }), card), "Ведущий пока не назначен");
    // One that is over does not wait for a leader any more.
    assert.equal(teachersLine(lesson({ id: "e", teacherNames: [], hasTeacher: false, status: "FINISHED" }), card), null);
    // The leader is a developer: nobody is named, and the lesson is not «without a leader» either.
    assert.equal(teachersLine(lesson({ id: "d", teacherNames: [], hasTeacher: true }), card), null);
  });

  // The spaces that hold a name together are not the ones a sentence is typed with.
  const plain = (text: string) => text.replaceAll("\u00a0", " ");

  // Round 4: «3/10», «Осталось мест: 1» and «Записано: 2» stood in neighbouring rows, and the last two mean the opposite.
  it("the seats of an open lesson are always how many of how many; without a limit there is room for everybody", () => {
    const meta = (patch: Partial<ScheduleLessonDto>) => lessonMeta(lesson({ id: "a", ...patch }), card).map(plain);
    assert.deepEqual(meta({}), ["Ведёт Анна Смирнова", "Занято 4 из 10"]);
    assert.deepEqual(meta({ taken: 9 }), ["Ведёт Анна Смирнова", "Занято 9 из 10"]);
    assert.deepEqual(meta({ taken: 8, enrolled: true }), ["Ведёт Анна Смирнова", "Занято 8 из 10"]);
    assert.deepEqual(meta({ capacity: null, taken: 2 }), ["Ведёт Анна Смирнова", "Записано: 2, мест хватит всем"]);
    assert.deepEqual(meta({ capacity: null, taken: 0 }), ["Ведёт Анна Смирнова", "Мест хватит всем"]);
    assert.deepEqual(meta({ isOpen: false }), ["Ведёт Анна Смирнова"]);
  });

  // The site, 26.12.2026: he should know it before he signs up, not at the door of the call.
  it("more people than the video call holds: said while the lesson is not over, and «мест хватит всем» is not", () => {
    const line = (patch: Partial<ScheduleLessonDto>) => callSeatsLine(lesson({ id: "a", ...patch }), "ru", ru.schedule.card.callSeatsForms);
    assert.equal(plain(line({ callSeatsShort: true, capacity: 30 }) ?? ""), "В видеозвонок помещаются 11 учеников, место занимает тот, кто вошёл раньше");
    assert.equal(line({ callSeatsShort: false, capacity: 30 }), null);
    assert.equal(line({ callSeatsShort: true, status: "FINISHED" }), null);
    const meta = (patch: Partial<ScheduleLessonDto>) => lessonMeta(lesson({ id: "a", callSeatsShort: true, ...patch }), card).map(plain);
    assert.deepEqual(meta({ capacity: 30 }), ["Ведёт Анна Смирнова", "Занято 4 из 30"]);
    // Вера, round 10: a bare «Записано: 2» left it open how many places there are.
    assert.deepEqual(meta({ capacity: null, taken: 2 }), ["Ведёт Анна Смирнова", "Записано: 2, число мест не ограничено"]);
    assert.deepEqual(meta({ capacity: null, taken: 0 }), ["Ведёт Анна Смирнова", "Число мест не ограничено"]);
  });

  // Илья, round 3: «Занято 2 из 10» of a lesson that was three days ago.
  it("a lesson that is over has no seats at all", () => {
    for (const patch of [{ enrolled: true }, { capacity: null }, {}]) {
      const over = lesson({ id: "a", taken: 8, status: "FINISHED", signup: "closed", topicTitles: [], ...patch });
      assert.deepEqual(lessonMeta(over, card).map(plain), ["Ведёт Анна Смирнова"]);
      const { facts, seats } = lessonRowFacts(over, card, { ownSaid: true });
      assert.deepEqual([facts.map(plain), seats], [["Ведёт Анна Смирнова"], null]);
    }
  });

  it("a row says every fact once: the state in words, the seats as a figure unless the words say them", () => {
    // Under «Мои занятия», where the title says whose lesson it is.
    const said = (patch: Partial<ScheduleLessonDto>) => {
      const { lead, facts, seats } = lessonRowFacts(lesson({ id: "x", ...patch }), card, { ownSaid: true });
      return [lead ? lead.facts : null, facts.map(plain), seats ? `${seats.taken}/${seats.capacity}` : null];
    };
    const who = ["Ведёт Анна Смирнова"];
    assert.deepEqual(said({}), [null, who, "4/10"]);
    assert.deepEqual(said({ status: "ACTIVE", signup: "request" }), [["Идёт сейчас"], who, "4/10"]);
    assert.deepEqual(said({ taken: 10, signup: "full" }), [["Мест нет"], who, null]);
    assert.deepEqual(said({ taken: 9 }), [null, who, "9/10"]);
    // Артём, round 9: «3/10» beside his own lesson broke its name in three lines. He has his seat.
    assert.deepEqual(said({ taken: 8, enrolled: true, signup: "enrolled" }), [null, who, null]);
    // 98 §3.4: a lesson without a limit has no number in the row.
    assert.deepEqual(said({ capacity: null, taken: 2, teacherNames: [], hasTeacher: false }), [null, ["Ведущий пока не назначен"], null]);
    // «Индивидуальное» is in the name now; what the lesson is about stands first (Софья, round 4).
    const own = { isOpen: false, enrolled: true, signup: null } as const;
    assert.deepEqual(said(own), [null, who, null]);
    assert.deepEqual(said({ ...own, topicTitles: ["Квадратные функции"] }), [null, ["Квадратные функции", ...who], null]);
    // Илья, round 9: nineteen past lessons, «Математика» every one of them.
    assert.deepEqual(said({ ...own, topicTitles: ["Квадратные функции"], status: "FINISHED" }), [null, ["Квадратные функции", ...who], null]);
    // Round 5: a name that says one of the topics tells the row apart, and «Ещё тема: …» took two lines under it. It is in the window.
    assert.deepEqual(said({ enrolled: true, signup: "enrolled", nameNearTime: "Открытое занятие · Системы уравнений", topicTitles: ["Системы уравнений", "Линейные уравнения"] }), [null, who, null]);
    assert.deepEqual(said({ ...own, topicTitles: ["Логарифмы", "Дроби"] }), [null, ["Логарифмы и ещё 1", ...who], null]);
    assert.equal(lessonRowFacts(lesson({ id: "y", status: "ACTIVE" }), card).lead?.green, false);
  });

  it("an own lesson says so itself wherever no title does: the panel of the day, a list of own lessons alone", () => {
    const said = (patch: Partial<ScheduleLessonDto>) => {
      const { lead, facts } = lessonRowFacts(lesson({ id: "x", ...patch }), card);
      return [lead?.facts ?? null, lead?.green ?? null, facts.map(plain)];
    };
    const who = ["Ведёт Анна Смирнова"];
    assert.deepEqual(said({ enrolled: true, signup: "enrolled" }), [["Ты в списке"], true, who]);
    // Софья, round 3: «Математика» of her own was taken for one more open lesson.
    assert.deepEqual(said({ enrolled: true, isOpen: false, signup: null }), [["Назначено учителем"], true, who]);
    // Beside a running lesson it follows the state, in the same line.
    assert.deepEqual(said({ enrolled: true, signup: "locked", status: "ACTIVE" }), [["Идёт сейчас", "Ты в списке"], true, who]);
    // A lesson that is over is muted as a whole, and nobody is in its list any more.
    assert.deepEqual(said({ enrolled: true, signup: "closed", status: "FINISHED" }), [["Твоё занятие"], false, who]);
    // … nor is it «назначено» any more, beside «Твоё занятие» of an open one (Саша, round 7).
    assert.deepEqual(said({ enrolled: true, isOpen: false, signup: null, status: "FINISHED" }), [["Твоё занятие"], false, who]);
    assert.deepEqual(said({}), [null, null, who]);
    assert.equal(ownStateOf({ enrolled: false, isOpen: true, status: "PLANNED" }), null);
  });

  // Вера, round 9: «В это время у тебя уже: Математика» in the window of «Математика».
  it("the other lesson of that hour is told apart by who leads it when it is called as this one", () => {
    assert.equal(plain(titleBesideSame("Математика", "Математика", ["Игорь Соколов"])), "Математика, Игорь Соколов");
    assert.equal(titleBesideSame("Логарифмы", "Математика", ["Игорь Соколов"]), "Логарифмы");
    assert.equal(titleBesideSame("Математика", "Математика", []), "Математика");
  });

  it("the topics in the name of an open lesson of others that is over", () => {
    const of = (patch: Partial<ScheduleLessonDto>) => namedTopics(lesson({ id: "x", nameNearTime: "Открытое занятие · Квадратные функции", status: "FINISHED", ...patch }));
    assert.deepEqual(of({}), ["Квадратные функции"]);
    for (const patch of [{ enrolled: true }, { isOpen: false }, { status: "PLANNED" }, { nameNearTime: "Математика" }] as const) assert.deepEqual(of(patch), []);
  });

  it("a line of leaders breaks between the people", () => {
    assert.deepEqual(lessonRowFacts(lesson({ id: "x", teacherNames: ["Анна Смирнова", "Игорь Соколов"] }), card).facts, ["Ведут: Анна\u00a0Смирнова, Игорь\u00a0Соколов"]);
  });

  it("the spoken line is one text", () => {
    assert.equal(joinFacts(["Ведёт Анна", null, "Занято 4 из 10"]), "Ведёт Анна\u00a0· Занято 4 из 10");
  });

  it("names the topics only when the title does not", () => {
    assert.deepEqual(topicsBeyondTitle("Индивидуальное · Квадратные функции", ["Квадратные функции"]), []);
    assert.deepEqual(topicsBeyondTitle("Математика, суббота 18:00", ["Логарифмы"]), ["Логарифмы"]);
    assert.deepEqual(topicsBeyondTitle("Индивидуальное · Логарифмы", ["Логарифмы", "Производная"]), ["Логарифмы", "Производная"]);
    assert.deepEqual(topicsBeyondTitle("Математика", []), []);
    // The same words on the card of «Обзор» and in the window of the lesson.
    const line = (nameNearTime: string, topicTitles: string[]) => topicsLine({ nameNearTime, topicTitles }, ru.schedule.nextUp);
    assert.equal(line("Математика", ["Логарифмы"]), "Тема: Логарифмы");
    assert.equal(line("Математика", ["Логарифмы", "Производная"]), "Темы: Логарифмы, Производная");
    assert.equal(line("Индивидуальное · Логарифмы", ["Логарифмы"]), null);
  });

  // Софья, round 4: «Математика» with a small «Индивидуальное» under it, beside a bold «Индивидуальное · Линейные уравнения».
  it("one name in every place: the kind of the lesson first, unless its name says it", () => {
    const name = (patch: Partial<ScheduleLessonDto>, word = "Индивидуальное") => plain(studentLessonName(lesson({ id: "x", enrolled: true, isOpen: false, ...patch }), word));
    assert.equal(name({}), "Индивидуальное · Математика");
    assert.equal(name({ nameNearTime: "Индивидуальное · Дроби" }), "Индивидуальное · Дроби");
    assert.equal(name({ nameNearTime: "Mathematics" }, studentStrings.en.schedule.individual), "One-to-one lesson · Mathematics");
    assert.equal(name({ isOpen: true, nameNearTime: "Открытое занятие · Логарифмы" }), "Открытое занятие · Логарифмы");
    const about = (nameNearTime: string, topicTitles: string[], locale: "ru" | "en" = "ru") =>
      topicFact({ nameNearTime, topicTitles }, { ...shellStrings[locale].notifications, topicMore: getDictionary(locale).planner.lessonBoard.topicMore });
    assert.equal(about("Математика", ["Логарифмы"]), "Логарифмы");
    assert.equal(about("Математика", ["Логарифмы", "Производная", "Дроби"]), "Логарифмы и ещё 2");
    assert.equal(about("Mathematics", ["Логарифмы", "Дроби"], "en"), "Логарифмы and 1 more");
    // What the name says is not said again, and the other topic goes on from it: alone it argued with the name (Полина).
    assert.equal(about("Индивидуальное · Логарифмы", ["Логарифмы", "Производная"]), "Ещё тема: Производная");
    assert.equal(about("Индивидуальное · Логарифмы", ["Логарифмы", "Производная", "Дроби"]), "Ещё темы: Производная, Дроби");
    assert.equal(about("Индивидуальное · Логарифмы", ["Логарифмы", "Производная", "Дроби"], "en"), "More topics: Производная, Дроби");
    assert.equal(about("Индивидуальное · Логарифмы", ["Логарифмы"]), null);
    assert.equal(about("Индивидуальное · Производная", ["Производная и исследование функций"]), null);
    assert.equal(about("Открытое занятие · Уравнения", ["Линейные уравнения"]), "Линейные уравнения");
    assert.equal(about("Математика", []), null);
  });

  // Илья, round 4: «перенесено» was the fourth of six lines.
  it("a lesson that was moved says so first, in one line with the student's own state", () => {
    const lead = (patch: Partial<ScheduleLessonDto>, ownSaid = false) => lessonRowFacts(lesson({ id: "x", enrolled: true, ...patch }), card, { moved: true, ownSaid }).lead;
    assert.deepEqual(lead({ isOpen: false, signup: null }), { facts: ["Перенесено учителем"], green: false });
    assert.deepEqual(lead({ signup: "enrolled" }), { facts: ["Перенесено", "Ты в списке"], green: false });
    // Under «Мои занятия» whose it is goes without saying.
    assert.deepEqual(lead({ isOpen: false, signup: null }, true), { facts: ["Перенесено"], green: false });
  });

  // Полина, round 4: which of the two lessons is it that she is about to leave?
  it("when a lesson is: the near days by their names", () => {
    const at = (now: string, locale: "ru" | "en" = "ru") => lessonWhen(lesson({ id: "a" }), Date.parse(now), locale, MSK, getDictionary(locale).schedule.nextUp);
    assert.equal(at("2026-12-12T06:00:00.000Z"), "Сегодня, 18:00–19:30");
    assert.equal(at("2026-12-11T06:00:00.000Z"), "Завтра, 18:00–19:30");
    assert.equal(at("2026-12-08T06:00:00.000Z"), "Сб, 12 декабря, 18:00–19:30");
    assert.equal(at("2026-12-08T06:00:00.000Z", "en"), "Sat 12 December, 18:00–19:30");
  });

  // Вера, round 4: «с 16:55» of tomorrow, read at 16:30.
  it("the way in has its day when it is not today", () => {
    const from = (now: string, startsAt = "2026-12-12T15:00:00.000Z") => entryWhen(startsAt, Date.parse(now), "ru", MSK, { today: copy.entryToday, tomorrow: copy.entryTomorrow, date: copy.entryDate });
    assert.equal(from("2026-12-12T06:00:00.000Z"), "с 17:55");
    assert.equal(from("2026-12-11T06:00:00.000Z"), "завтра с 17:55");
    assert.equal(from("2026-12-08T06:00:00.000Z"), "12 декабря с 17:55");
    // A lesson that begins with the day is entered on the evening before.
    assert.equal(from("2026-12-11T06:00:00.000Z", "2026-12-11T21:00:00.000Z"), "с 23:55");
    assert.equal(entryWhen("2026-12-12T15:00:00.000Z", Date.parse("2026-12-11T06:00:00.000Z"), "en", MSK, { today: "from {time}", tomorrow: studentStrings.en.schedule.entryTomorrow, date: "on {date}" }), "tomorrow from 17:55");
  });

  it("ends by the schedule, and says when it is by the day of the device", () => {
    assert.equal(lessonEnd(lesson({ id: "a" })).toISOString(), "2026-12-12T16:30:00.000Z");
    const when = (now: string, zone = MSK) => lessonWhen(lesson({ id: "a" }), Date.parse(now), "ru", zone, ru.schedule.nextUp);
    assert.equal(when("2026-12-12T06:00:00.000Z"), "Сегодня, 18:00–19:30");
    assert.equal(when("2026-12-11T06:00:00.000Z"), "Завтра, 18:00–19:30");
    assert.equal(when("2026-12-08T06:00:00.000Z"), "Сб, 12 декабря, 18:00–19:30");
    assert.equal(when("2026-12-12T06:00:00.000Z", NEW_YORK), "Сегодня, 10:00–11:30");
  });
});

describe("days of the device zone", () => {
  // 8 December 2026, 23:30 in Moscow = 20:30 UTC = 15:30 in New York.
  const now = Date.parse("2026-12-08T20:30:00.000Z");

  it("says «Сегодня» and «Завтра» by the device's calendar, else nothing", () => {
    const labels = ru.schedule.calendar;
    assert.equal(relativeDay("2026-12-08", now, MSK, labels), "Сегодня");
    assert.equal(relativeDay("2026-12-09", now, MSK, labels), "Завтра");
    assert.equal(relativeDay("2026-12-10", now, MSK, labels), null);
    assert.equal(relativeDay("2026-12-07", now, MSK, labels), null);
    // Half an hour later Moscow is in the 9th already, New York still in the 8th.
    const later = now + 60 * 60_000;
    assert.equal(relativeDay("2026-12-09", later, MSK, labels), "Сегодня");
    assert.equal(relativeDay("2026-12-08", later, NEW_YORK, labels), "Сегодня");
  });

  it("buckets events by the day they fall on in the zone", () => {
    const lessons = [lesson({ id: "late", startsAt: "2026-12-12T22:30:00.000Z" }), lesson({ id: "day", startsAt: "2026-12-12T15:00:00.000Z" })];
    assert.deepEqual([...bucketByDay(lessons, (entry) => entry.startsAt, MSK).keys()].sort(), ["2026-12-12", "2026-12-13"]);
    assert.deepEqual([...bucketByDay(lessons, (entry) => entry.startsAt, NEW_YORK).keys()], ["2026-12-12"]);
  });

  it("takes the current month from the zone", () => {
    // 30 Nov 22:00 UTC is 1 December in Moscow and still 30 November in New York.
    const edge = Date.parse("2026-11-30T22:00:00.000Z");
    assert.deepEqual(monthOf(edge, MSK), { year: 2026, monthIndex: 11 });
    assert.deepEqual(monthOf(edge, NEW_YORK), { year: 2026, monthIndex: 10 });
    assert.deepEqual(monthOfDayKey("2027-01-05"), { year: 2027, monthIndex: 0 });
  });

  it("turns months without bounds", () => {
    assert.deepEqual(shiftScheduleMonth({ year: 2026, monthIndex: 11 }, 1), { year: 2027, monthIndex: 0 });
    assert.deepEqual(shiftScheduleMonth({ year: 2026, monthIndex: 0 }, -1), { year: 2025, monthIndex: 11 });
    assert.deepEqual(shiftScheduleMonth({ year: 2026, monthIndex: 10 }, -23), { year: 2024, monthIndex: 11 });
  });
});

describe("the month grid", () => {
  const lessonsByDay = new Map([
    ["2026-12-04", [{ enrolled: false }]],
    ["2026-12-12", [{ enrolled: false }, { enrolled: true }]],
  ]);
  const deadlinesByDay = new Map([
    ["2026-12-04", [{ status: "DONE" }]],
    ["2026-12-20", [{ status: "DONE" }, { status: "IN_PROGRESS" }]],
  ]);
  const weeks = buildScheduleWeeks({ year: 2026, monthIndex: 11 }, lessonsByDay, deadlinesByDay, "2026-12-08");
  const cell = (key: string) => weeks.flat().find((entry) => entry?.key === key) ?? null;

  it("starts on Monday and leaves the neighbouring months' days empty", () => {
    // 1 December 2026 is a Tuesday.
    assert.equal(weeks[0]?.[0], null);
    assert.equal(weeks[0]?.[1]?.key, "2026-12-01");
    assert.equal(weeks.length, 5);
    assert.equal(weeks.flat().filter((entry) => entry !== null).length, 31);
  });

  it("marks lessons (solid for an own one) and deadlines (red while something is not done)", () => {
    // Six people, round 9: of a day that is over nobody signs up for a lesson of others, and a ring stood at nearly every one of them.
    assert.deepEqual(cell("2026-12-04"), { key: "2026-12-04", day: 4, isToday: false, lessons: 0, ownLesson: false, deadlines: 1, incomplete: false, withTeacher: false, broken: false, past: true });
    assert.equal(cell("2026-12-12")?.ownLesson, true);
    assert.equal(cell("2026-12-12")?.lessons, 2);
    const later = buildScheduleWeeks({ year: 2026, monthIndex: 11 }, lessonsByDay, deadlinesByDay, "2026-12-13");
    const over = later.flat().find((entry) => entry?.key === "2026-12-12");
    assert.deepEqual([over?.lessons, over?.ownLesson], [1, true]);
    assert.equal(cell("2026-12-20")?.incomplete, true);
    assert.equal(cell("2026-12-08")?.isToday, true);
    assert.equal(cell("2026-12-09")?.lessons, 0);
  });

  // Марк, round 8, on an iPad: the button moved the panel by five points, the list was before his eyes.
  it("on a tablet the way to «Можно записаться» is offered only when the list begins past the edge of the panel", () => {
    assert.deepEqual([0, 1, 7, 8].map((own) => signUpInSight(own, 1180)), [true, true, true, false]);
    assert.deepEqual([1, 2, 3].map((own) => signUpInSight(own, 820)), [true, true, false]);
  });

  // Вера, round 8: her row said «у учителя», and the day of it was red.
  it("a homework that is wholly with the teacher does not call in red; beside another one that is to be done the day does", () => {
    const of = (...homeworks: { id: string; status: string }[]) => {
      const stateOf = ({ id }: { id: string }) => ({ settled: id === "theirs" || id === "broken", waits: id === "theirs" });
      const month = buildScheduleWeeks({ year: 2026, monthIndex: 11 }, lessonsByDay, new Map([["2026-12-30", homeworks]]), "2026-12-08", stateOf);
      const day = month.flat().find((entry) => entry?.key === "2026-12-30");
      if (day?.broken) return "broken";
      return [day?.incomplete, day?.withTeacher];
    };
    // Илья, round 10: a mistake in the statement is all that is left, nobody waits for anything, and the day was green.
    assert.equal(of({ id: "broken", status: "IN_PROGRESS" }), "broken");
    assert.deepEqual(of({ id: "broken", status: "IN_PROGRESS" }, { id: "theirs", status: "IN_PROGRESS" }), [false, true]);
    assert.deepEqual(of({ id: "broken", status: "IN_PROGRESS" }, { id: "his", status: "NOT_STARTED" }), [true, false]);
    assert.deepEqual(of({ id: "theirs", status: "IN_PROGRESS" }), [false, true]);
    assert.deepEqual(of({ id: "theirs", status: "IN_PROGRESS" }, { id: "done", status: "DONE" }), [false, true]);
    assert.deepEqual(of({ id: "theirs", status: "IN_PROGRESS" }, { id: "his", status: "NOT_STARTED" }), [true, false]);
    assert.deepEqual(of({ id: "theirs", status: "DONE" }), [false, false]);
  });

  // Вера, round 4: the lessons of the days before looked like ones she had missed.
  it("a day before today is over, today is not", () => {
    assert.deepEqual(["2026-12-07", "2026-12-08", "2026-12-09"].map((key) => cell(key)?.past), [true, false, false]);
  });
});

describe("the nearest homework on top of the page", () => {
  const NOON = Date.parse("2026-12-26T09:00:00.000Z");
  const item = (id: string, deadlineAt: string, status: DeadlineItem["status"] = "NOT_STARTED") => ({ id, deadlineAt, status }) as DeadlineItem;

  // Артём, round 4: two for one Tuesday, and the page showed one.
  it("counts what stands behind it: the others of that day, or everything overdue", () => {
    const tuesday = item("a", "2026-12-29T17:00:00.000Z");
    const items = [
      tuesday,
      item("same-day", "2026-12-29T09:00:00.000Z"),
      item("done", "2026-12-29T17:00:00.000Z", "DONE"),
      item("next-day", "2026-12-29T22:00:00.000Z"),
      item("late", "2026-12-20T17:00:00.000Z"),
    ];
    assert.equal(alsoPending(items, tuesday, false, NOON, MSK), 1);
    assert.equal(alsoPending([tuesday], tuesday, false, NOON, MSK), 0);
    const late = item("late-2", "2026-12-21T17:00:00.000Z");
    assert.equal(alsoPending([late, ...items], late, true, NOON, MSK), 1);
  });

  // «сдано, ждёт проверки», or another word of the row.
  const states = (words: Record<string, "waits" | "other">) => new Map(Object.entries(words).map(([id, word]) => [id, { settled: word === "waits" }]));
  const own = (id: string, deadlineAt: string, handedIn = false) => ({ ...item(id, deadlineAt), assignmentId: id, handedIn }) as DeadlineItem;

  // Софья, round 9: «и ещё 1 ДЗ» of two she had handed in; the sent one stood before the one that was still hers to do.
  it("one that was sent gives its place to what is his to do, before its deadline too, and is not counted beside it", () => {
    const sent = own("sent", "2026-12-28T17:00:00.000Z", true);
    const later = own("later", "2026-12-30T17:00:00.000Z");
    const sameDay = own("same-day", "2026-12-30T09:00:00.000Z");
    const at = (items: DeadlineItem[], words: Parameters<typeof states>[0] | undefined, now = NOON) => {
      const { next, asking } = nextDeadlineOf(items, words && states(words), now);
      return next && [next.item.id, next.overdue, alsoPending(asking, next.item, next.overdue, now, MSK)];
    };
    assert.deepEqual(at([sent, later], { sent: "waits" }), ["later", false, 0]);
    assert.deepEqual(at([later, sameDay], { "same-day": "waits" }), ["later", false, 0]);
    assert.deepEqual(at([later, sameDay], { "same-day": "other" }), ["same-day", false, 1]);
    // An overdue one is his to do; nothing else is left — the sent one, whose row is true.
    const late = own("late", "2026-12-24T17:00:00.000Z");
    assert.deepEqual(at([sent, late], { sent: "waits" }), ["late", true, 0]);
    assert.deepEqual(at([sent], { sent: "waits" }), ["sent", false, 0]);
    // … until its deadline.
    const after = Date.parse("2026-12-29T09:00:00.000Z");
    assert.equal(at([sent], { sent: "waits" }, after), null);
    // The rows are not read yet: the deadlines know themselves what was in time.
    assert.deepEqual(at([sent, later], undefined, after), ["later", false, 0]);
    assert.equal(at([sent], undefined, after), null);
  });

  it("one that came late and waits is counted with the overdue ones no more", () => {
    const late = own("late", "2026-12-24T17:00:00.000Z");
    const other = own("other", "2026-12-23T17:00:00.000Z");
    const { next, asking } = nextDeadlineOf([late, other], states({ late: "waits" }), NOON);
    assert.deepEqual([next?.item.id, next?.overdue], ["other", true]);
    assert.equal(alsoPending(asking, other, true, NOON, MSK), 0);
  });

  it("a second photo that is on the phone alone brings an overdue homework back: it is not handed in", () => {
    const sent = own("sent", "2026-12-24T17:00:00.000Z", true);
    assert.deepEqual(nextDeadlineOf([sent], states({ sent: "other" }), NOON).next?.overdue, true);
  });
});

describe("photos already sent for a check", () => {
  const batch = (checkId: string, n: number) => ({ checkId, photos: Array.from({ length: n }, (_, index) => `${checkId}-${index}`) });

  it("shows the first twelve photos, cutting the batch that crosses the limit", () => {
    const batches = [batch("c3", 5), batch("c2", 5), batch("c1", 5)];
    const shown = collapseGallery(batches, GALLERY_COLLAPSED_LIMIT);
    assert.deepEqual(
      shown.map((entry) => [entry.checkId, entry.photos.length]),
      [
        ["c3", 5],
        ["c2", 5],
        ["c1", 2],
      ],
    );
    assert.deepEqual(collapseGallery([batch("only", 3)], GALLERY_COLLAPSED_LIMIT).map((entry) => entry.photos.length), [3]);
    assert.deepEqual(collapseGallery([batch("a", 12), batch("b", 1)], GALLERY_COLLAPSED_LIMIT).map((entry) => entry.checkId), ["a"]);
  });
});
