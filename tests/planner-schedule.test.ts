// Staff «Расписание»: the month grid, «Ближайшие занятия», a lesson row's label, meta and actions (site
// `/teacher/schedule`; 92 R9, 93-sync-lessons §2.8). Days are device-zone days.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import type { LessonListItem, ScheduleLessonDto } from "@/api/types";
import { scheduleReach } from "@/domain/schedule-days";
import { fixedOffsetZone } from "@/domain/time-zone";
import {
  buildStaffWeeks,
  dayPanelOrder,
  hasMixedLessons,
  isSpanGoingOn,
  lessonsAhead,
  lessonsByDay,
  monthKeyOf,
  monthOf,
  monthOfDayKey,
  olderDayOf,
  olderLessons,
  ownClashes,
  ownNumbers,
  ownOlderLessons,
  ownSpan,
  ownTimeOf,
  platformDayMarks,
  relativeDay,
  saysOwn,
  shiftMonth,
  staffBadge,
  staffDayMarks,
  staffLegend,
  staffLessonMeta,
  staffListParts,
  staffRowAction,
  staffRowName,
  staffRowOwn,
  staffRowSeats,
  staffRowState,
  staffSeats,
  withAnsweredDay,
  withOlderMarks,
} from "@/screens/planner/schedule/schedule-logic";

const MSK = fixedOffsetZone(180);
const UTC = fixedOffsetZone(0);
// Tuesday 8 December 2026, 12:00 Moscow.
const NOW = Date.parse("2026-12-08T09:00:00.000Z");

function lesson(patch: Partial<ScheduleLessonDto> & { id: string }): ScheduleLessonDto {
  return {
    title: patch.id,
    autoTitle: false,
    nameNearTime: patch.id,
    startsAt: "2026-12-10T15:00:00.000Z",
    durationMinutes: 60,
    status: "PLANNED",
    openForWork: false,
    isOpen: true,
    hasTeacher: true,
    teacherNames: ["Игорь"],
    capacity: 10,
    taken: 3,
    signup: null,
    enrolled: false,
    lead: "join",
    canOpenBoard: false,
    otherTeacherNames: ["Игорь"],
    studentNames: [],
    topicTitles: [],
    callSeatsShort: false,
    boardPdfUntil: null,
    manage: null,
    ...patch,
  };
}

const card = {
  teacher: "Ведёт {name}",
  teachers: "Ведут: {names}",
  coTeachers: "Вместе с вами: {names}",
  noTeacher: "Ведущий пока не назначен",
  leaderAssigned: "Ведущий уже назначен",
  seats: "Занято {taken} из {capacity}",
  seatsUnlimited: "Записано: {taken}",
  led: { ledBy: "ведёт {name}", ledByMore: "ведёт {name} и ещё {n}", ledByAll: "ведут {names}", noLeader: "без ведущего", ledByDeveloper: "ведёт разработчик" },
};

test("months: the device-zone month, shifts across years, the month of a day key", () => {
  assert.deepEqual(monthOf(NOW, MSK), { year: 2026, monthIndex: 11 });
  // 31 Dec 22:30 UTC is January in Moscow, still December in UTC.
  const newYearsEve = Date.parse("2026-12-31T22:30:00.000Z");
  assert.deepEqual(monthOf(newYearsEve, MSK), { year: 2027, monthIndex: 0 });
  assert.deepEqual(monthOf(newYearsEve, UTC), { year: 2026, monthIndex: 11 });
  assert.deepEqual(shiftMonth({ year: 2026, monthIndex: 11 }, 1), { year: 2027, monthIndex: 0 });
  assert.deepEqual(shiftMonth({ year: 2026, monthIndex: 0 }, -1), { year: 2025, monthIndex: 11 });
  assert.deepEqual(monthOfDayKey("2027-03-05"), { year: 2027, monthIndex: 2 });
  assert.equal(monthKeyOf({ year: 2027, monthIndex: 2 }), "2027-03");
});

test("lessonsByDay: the device zone's day decides", () => {
  // 22:30 UTC on the 10th is the 11th in Moscow.
  const late = lesson({ id: "late", startsAt: "2026-12-10T22:30:00.000Z" });
  assert.deepEqual([...lessonsByDay([late], MSK).keys()], ["2026-12-11"]);
  assert.deepEqual([...lessonsByDay([late], UTC).keys()], ["2026-12-10"]);
});

test("buildStaffWeeks: whole weeks with the days of the neighbour months and what is marked on them (102 · 4.9)", () => {
  const december = { year: 2026, monthIndex: 11 };
  const own = lesson({ id: "own", startsAt: "2026-12-10T15:00:00.000Z", canOpenBoard: true, lead: "release" });
  const january = lesson({ id: "January", startsAt: "2027-01-02T15:00:00.000Z" });
  const weeks = buildStaffWeeks(december, staffDayMarks(lessonsByDay([own, january], MSK), "TEACHER"), "2026-12-08");
  // December 2026 starts on a Tuesday and ends on a Thursday: five weeks as before, and no empty place in them.
  assert.deepEqual(weeks.map((week) => week.length), [7, 7, 7, 7, 7]);
  const cells = weeks.flat();
  assert.deepEqual(cells.filter((cell) => cell.outside).map((cell) => cell.key), ["2026-11-30", "2027-01-01", "2027-01-02", "2027-01-03"]);
  const at = (key: string) => cells.find((cell) => cell.key === key);
  assert.deepEqual(at("2027-01-02"), { key: "2027-01-02", day: 2, isToday: false, outside: true, lessons: 1, own: 0, figure: 1 });
  assert.deepEqual(at("2026-12-10"), { key: "2026-12-10", day: 10, isToday: false, outside: false, lessons: 1, own: 1, figure: 1 });
  assert.deepEqual([at("2026-12-08")?.isToday, at("2026-12-09")?.isToday, at("2026-12-09")?.lessons], [true, false, 0]);
});

test("the number at a mark counts what the mark stands for: his own at the dot, all lessons at the ring (102 · 9.7)", () => {
  const on = (day: number, patch: Partial<ScheduleLessonDto> = {}, index = 0) => lesson({ id: `${day}-${index}`, startsAt: `2026-12-${day}T1${index}:00:00.000Z`, ...patch });
  const his = { canOpenBoard: true };
  const byDay = lessonsByDay([on(10, his, 0), on(10, his, 1), on(10, {}, 2), on(11, {}, 0), on(11, {}, 1), on(12, his, 0), on(12, {}, 1)], MSK);
  const marks = staffDayMarks(byDay, "TEACHER");
  assert.deepEqual(["2026-12-10", "2026-12-11", "2026-12-12"].map((day) => marks.get(day)), [
    { lessons: 3, own: 2, figure: 2 },
    { lessons: 2, own: 0, figure: 2 },
    // One of his own among two: the bare dot, and the ear hears both.
    { lessons: 2, own: 1, figure: 1 },
  ]);
  // The developer's month comes as numbers per day: every mark is a ring, and its number is the one of the day.
  assert.deepEqual(platformDayMarks({ "2026-12-10": 12 }).get("2026-12-10"), { lessons: 12, own: 0, figure: 12 });
  assert.deepEqual(staffDayMarks(byDay, "DEVELOPER").get("2026-12-10"), { lessons: 3, own: 0, figure: 3 });
});

test("staffLegend: only the marks the calendar has; the developer has one kind and no legend (102 · 1.13)", () => {
  const mark = (lessons: number, own: number) => ({ lessons, own, figure: own || lessons });
  assert.deepEqual(staffLegend([mark(1, 1), mark(2, 0)], "TEACHER"), { own: true, other: true });
  assert.deepEqual(staffLegend([mark(2, 2)], "TEACHER"), { own: true, other: false });
  // His own and somebody else's on one day: one dot is drawn, but the calendar holds both kinds.
  assert.deepEqual(staffLegend([mark(2, 1)], "TEACHER"), { own: true, other: true });
  assert.deepEqual(staffLegend([], "TEACHER"), { own: false, other: false });
  assert.equal(staffLegend([mark(2, 0)], "DEVELOPER"), null);
});

test("relativeDay: «Сегодня» and «Завтра»", () => {
  const labels = { today: "Сегодня", tomorrow: "Завтра" };
  assert.equal(relativeDay("2026-12-08", NOW, MSK, labels), "Сегодня");
  assert.equal(relativeDay("2026-12-09", NOW, MSK, labels), "Завтра");
  assert.equal(relativeDay("2026-12-10", NOW, MSK, labels), null);
});

test("lessonsAhead: what is over stays in the calendar", () => {
  const list = [lesson({ id: "a", status: "FINISHED" }), lesson({ id: "b", status: "ACTIVE" }), lesson({ id: "c" })];
  assert.deepEqual(lessonsAhead(list).map((entry) => entry.id), ["b", "c"]);
  assert.deepEqual(lessonsAhead([]), []);
});

test("withAnsweredDay: the developer's list is the same whatever day he has picked (102 · 1.9)", () => {
  const coming = [lesson({ id: "9th", startsAt: "2026-12-09T15:00:00.000Z" }), lesson({ id: "12th", startsAt: "2026-12-12T15:00:00.000Z" })];
  const day = [
    lesson({ id: "over", status: "FINISHED", startsAt: "2026-12-10T07:00:00.000Z" }),
    lesson({ id: "10th", startsAt: "2026-12-10T15:00:00.000Z" }),
    lesson({ id: "10th late", startsAt: "2026-12-10T17:00:00.000Z" }),
  ];
  const ids = (list: { id: string }[]) => list.map((entry) => entry.id);
  // The lessons of the day come back to their places by time; what is over is not ahead.
  assert.deepEqual(ids(withAnsweredDay(coming, day, { more: false, show: 30 })), ["9th", "10th", "10th late", "12th"]);
  assert.deepEqual(ids(withAnsweredDay([], day, { more: false, show: 30 })), ["10th", "10th late"]);
  // A portion is as long as it was asked for, or the list would grow by the lessons of every day that is pressed.
  assert.deepEqual(ids(withAnsweredDay(coming, day, { more: true, show: 2 })), ["9th", "10th"]);
  assert.deepEqual(ids(withAnsweredDay(coming, day, { more: false, show: 3 })), ["9th", "10th", "10th late"]);
  // A day after the last lesson of the portion: it comes with the next one, else nobody would see the hole before it.
  const later = [lesson({ id: "20th", startsAt: "2026-12-20T15:00:00.000Z" })];
  assert.deepEqual(ids(withAnsweredDay(coming, later, { more: true, show: 2 })), ["9th", "12th"]);
  assert.deepEqual(ids(withAnsweredDay(coming, later, { more: false, show: 30 })), ["9th", "12th", "20th"]);
  // The next portion is on its way, the answer is still the shorter one: no hole either.
  assert.deepEqual(ids(withAnsweredDay(coming, later, { more: true, show: 60 })), ["9th", "12th"]);

  // Every day he may pick gives the first three of all.
  const all = [...coming, ...lessonsAhead(day), ...later].sort((left, right) => left.startsAt.localeCompare(right.startsAt));
  for (const picked of ["2026-12-09", "2026-12-10", "2026-12-12", "2026-12-20", "2026-12-25"]) {
    const others = all.filter((entry) => !entry.startsAt.startsWith(picked));
    const answer = { coming: others.slice(0, 3), ofDay: all.filter((entry) => entry.startsAt.startsWith(picked)) };
    assert.deepEqual(ids(withAnsweredDay(answer.coming, answer.ofDay, { more: others.length > 3, show: 3 })), ["9th", "10th", "10th late"], picked);
  }
});

test("staffBadge: the status wins, then «Вы ведёте» (teacher only), then «Не для записи»", () => {
  assert.equal(staffBadge(lesson({ id: "a", status: "ACTIVE", canOpenBoard: true }), "TEACHER"), "statusActive");
  assert.equal(staffBadge(lesson({ id: "a", status: "FINISHED" }), "TEACHER"), "statusFinished");
  assert.equal(staffBadge(lesson({ id: "a", canOpenBoard: true }), "TEACHER"), "ownBadge");
  assert.equal(staffBadge(lesson({ id: "a", canOpenBoard: true }), "DEVELOPER"), null);
  assert.equal(staffBadge(lesson({ id: "a", isOpen: false, canOpenBoard: true }), "DEVELOPER"), "privateBadge");
  // A lesson with students names them instead of «Не для записи».
  assert.equal(staffBadge(lesson({ id: "a", isOpen: false, canOpenBoard: true, studentNames: ["Софья"] }), "DEVELOPER"), null);
  assert.equal(staffBadge(lesson({ id: "a" }), "TEACHER"), null);
});

test("staffRowState: the row draws the state only where it says something new", () => {
  assert.equal(staffRowState(lesson({ id: "a", status: "ACTIVE", canOpenBoard: true }), "TEACHER", true), "statusActive");
  // A lesson that is over is a muted row; the word is spoken.
  assert.equal(staffRowState(lesson({ id: "a", status: "FINISHED" }), "TEACHER", true), null);
  // «Вы ведёте» only where the day does not say it otherwise (`saysOwn`), of what is over as well.
  assert.equal(staffRowState(lesson({ id: "a", canOpenBoard: true }), "TEACHER", false), null);
  assert.equal(staffRowState(lesson({ id: "a", canOpenBoard: true }), "TEACHER", true), "ownBadge");
  assert.equal(staffRowState(lesson({ id: "a", status: "FINISHED", canOpenBoard: true }), "TEACHER", true), "ownBadge");
  assert.equal(staffRowState(lesson({ id: "a", isOpen: false, canOpenBoard: true, studentNames: ["Софья"] }), "TEACHER", true), "ownBadge");
  assert.equal(staffRowState(lesson({ id: "a", isOpen: false, canOpenBoard: true }), "DEVELOPER", false), "privateBadge");
  assert.equal(staffRowState(lesson({ id: "a" }), "TEACHER", true), null);
});

test("saysOwn: beside others' lessons and at the only lesson of a day — of several own ones the line under the date says it (102 · 4.4)", () => {
  const own = lesson({ id: "own", canOpenBoard: true });
  const other = lesson({ id: "other" });
  const says = (lessons: ScheduleLessonDto[], older = 0, role: "TEACHER" | "DEVELOPER" = "TEACHER") => saysOwn(lessons, role, lessons.length + older);
  assert.deepEqual([says([own]), says([own, other]), says([own, own]), says([own], 1), says([other, other])], [true, true, false, false, false]);
  // A row of somebody else's never gets the word (`staffRowState`), the developer's none at all.
  assert.equal(staffRowState(other, "TEACHER", says([other])), null);
  assert.equal(staffRowState(lesson({ id: "a", isOpen: true, canOpenBoard: true }), "DEVELOPER", says([own], 0, "DEVELOPER")), null);
});

test("staffRowOwn: a running lesson of his says whose it is behind its state, where the rows say it at all", () => {
  const running = lesson({ id: "own", canOpenBoard: true, status: "ACTIVE" });
  assert.deepEqual([staffRowOwn(running, "TEACHER", true), staffRowOwn(running, "TEACHER", false), staffRowOwn(running, "DEVELOPER", true)], [true, false, false]);
  assert.equal(staffRowOwn({ ...running, canOpenBoard: false }, "TEACHER", true), false);
  // Of a lesson ahead or over the word is the state itself.
  for (const status of ["PLANNED", "FINISHED"] as const) assert.equal(staffRowOwn({ ...running, status }, "TEACHER", true), false);
});

test("staffListParts: two titled parts only when a teacher has both kinds; the developer has one list", () => {
  const texts = { mine: "Мои занятия", open: "Открытые занятия", canSignUp: "Можно записаться", canLead: "Можно вести" };
  const own = lesson({ id: "own", canOpenBoard: true, lead: "own" });
  const free = lesson({ id: "free", lead: "claim" });
  const full = lesson({ id: "full", lead: "taken" });
  const shape = (parts: ReturnType<typeof staffListParts<ScheduleLessonDto>>) =>
    parts.map((part) => [part.key, part.title, part.lessons.map((entry) => entry.id)]);
  const parts = (lessons: ScheduleLessonDto[], role: "TEACHER" | "DEVELOPER" = "TEACHER") => shape(staffListParts(lessons, role, texts));
  assert.deepEqual(parts([free, own, full]), [
    ["own", "Мои занятия", ["own"]],
    ["other", "Можно вести", ["free", "full"]],
  ]);
  // None of the others' can be taken: the title does not promise it.
  assert.equal(parts([own, full])[1]?.[1], "Открытые занятия");
  assert.deepEqual(parts([own]), [["all", null, ["own"]]]);
  assert.deepEqual(parts([free, full]), [["all", null, ["free", "full"]]]);
  assert.deepEqual(parts([free, own], "DEVELOPER"), [["all", null, ["free", "own"]]]);
  assert.deepEqual(parts([]), []);
  assert.deepEqual([hasMixedLessons([own, free], "TEACHER"), hasMixedLessons([own], "TEACHER"), hasMixedLessons([own, free], "DEVELOPER")], [true, false, false]);
});

test("staffRowName: an auto-titled lesson of one student is his name, and the caption goes on to who leads it", () => {
  const solo = { id: "a", isOpen: false, autoTitle: true, title: "Математика, четверг 18:00", nameNearTime: "Математика", studentNames: ["Софья"] };
  assert.deepEqual(staffRowName(lesson(solo)), { name: "Софья", student: null });
  assert.deepEqual(staffLessonMeta(lesson(solo), "TEACHER", card), { caption: "Ведёт Игорь", full: "Софья · Ведёт Игорь" });
  assert.deepEqual(staffLessonMeta(lesson(solo), "DEVELOPER", card), { caption: "Ведёт Игорь", full: "Софья · ведёт Игорь" });
  assert.deepEqual(staffRowName(lesson({ ...solo, autoTitle: false, nameNearTime: "Подготовка" })), { name: "Подготовка", student: "Софья" });
  assert.deepEqual(staffRowName(lesson({ ...solo, studentNames: ["Софья", "Артём"] })), { name: "Математика", student: null });
  // An open lesson never names its students.
  assert.deepEqual(staffRowName(lesson({ ...solo, isOpen: true })), { name: "Математика", student: null });
});

test("staffLessonMeta: students first, then the leaders (the viewer's own lesson: only the others), then the seats", () => {
  // Someone else's open lesson.
  assert.deepEqual(staffLessonMeta(lesson({ id: "a" }), "TEACHER", card), { caption: "Ведёт Игорь", full: "Ведёт Игорь · Занято 3 из 10" });
  assert.deepEqual(staffLessonMeta(lesson({ id: "a", otherTeacherNames: ["Игорь", "Анна"] }), "TEACHER", card), {
    caption: "Ведут: Игорь, Анна",
    full: "Ведут: Игорь, Анна · Занято 3 из 10",
  });
  assert.deepEqual(staffLessonMeta(lesson({ id: "a", otherTeacherNames: [], hasTeacher: false, capacity: null }), "TEACHER", card), {
    caption: "Ведущий пока не назначен",
    full: "Ведущий пока не назначен · Записано: 3",
  });
  // A developer leads it: his name stays with the server. To a teacher a row without a caption is his own, so this one says that there
  // is a leader.
  assert.deepEqual(staffLessonMeta(lesson({ id: "a", otherTeacherNames: [], hasTeacher: true }), "TEACHER", card), {
    caption: "Ведущий уже назначен",
    full: "Ведущий уже назначен · Занято 3 из 10",
  });
  // The teacher's own open lesson: «Вместе с вами» of the others; nothing when he leads alone.
  assert.deepEqual(staffLessonMeta(lesson({ id: "a", canOpenBoard: true, otherTeacherNames: ["Игорь"] }), "TEACHER", card), {
    caption: "Вместе с вами: Игорь",
    full: "Вместе с вами: Игорь · Занято 3 из 10",
  });
  assert.deepEqual(staffLessonMeta(lesson({ id: "a", canOpenBoard: true, otherTeacherNames: [] }), "TEACHER", card), { caption: null, full: "Занято 3 из 10" });
  // A regular lesson: its students are the caption, no seats; the leaders are only spoken.
  assert.deepEqual(staffLessonMeta(lesson({ id: "a", isOpen: false, canOpenBoard: true, otherTeacherNames: ["Игорь"], studentNames: ["Софья", "Артём"] }), "TEACHER", card), {
    caption: "Софья, Артём",
    full: "Софья, Артём · Вместе с вами: Игорь",
  });
  // An open lesson never names its students (the list is not the meta's business).
  assert.equal(staffLessonMeta(lesson({ id: "a", studentNames: ["Софья"] }), "TEACHER", card).caption, "Ведёт Игорь");
});

test("staffLessonMeta: every row of the developer names who leads the lesson, after the students who are not its title", () => {
  const caption = (patch: Partial<ScheduleLessonDto>) => staffLessonMeta(lesson({ id: "a", canOpenBoard: true, ...patch }), "DEVELOPER", card).caption;
  assert.equal(caption({ isOpen: false, studentNames: ["Софья"] }), "Софья · ведёт Игорь");
  assert.equal(caption({ isOpen: false, studentNames: ["Софья", "Артём"], otherTeacherNames: ["Игорь", "Анна"] }), "Софья, Артём · ведёт Игорь и ещё 1");
  // Who the other one is, the row says aloud.
  assert.equal(staffLessonMeta(lesson({ id: "a", canOpenBoard: true, otherTeacherNames: ["Игорь", "Анна"] }), "DEVELOPER", card).full, "ведут Игорь, Анна · Занято 3 из 10");
  assert.equal(caption({}), "Ведёт Игорь");
  assert.equal(caption({ otherTeacherNames: [], hasTeacher: true }), "Ведёт разработчик");
  assert.equal(caption({ otherTeacherNames: [], hasTeacher: false }), "Без ведущего");
  assert.equal(caption({ isOpen: false, studentNames: ["Софья"], otherTeacherNames: [], hasTeacher: false }), "Софья · без ведущего");
});

test("staffSeats / staffRowSeats: only an open lesson has seats; without a limit they are words, never a lone figure", () => {
  assert.equal(staffSeats(lesson({ id: "a" }), card), "Занято 3 из 10");
  assert.equal(staffSeats(lesson({ id: "a", capacity: null }), card), "Записано: 3");
  assert.equal(staffSeats(lesson({ id: "a", isOpen: false }), card), null);
  const seats = (patch: Partial<ScheduleLessonDto>, tight = false) => staffRowSeats(lesson({ id: "a", ...patch }), tight, card);
  assert.deepEqual(seats({}), { right: { taken: 3, capacity: 10 }, caption: null });
  assert.deepEqual(seats({}, true), { right: null, caption: "Занято\u00a03\u00a0из\u00a010" });
  for (const tight of [false, true]) {
    assert.deepEqual(seats({ capacity: null }, tight), { right: null, caption: "Записано:\u00a03" });
    // Nobody yet: a lone zero is not written.
    assert.deepEqual(seats({ capacity: null, taken: 0 }, tight), { right: null, caption: null });
    assert.deepEqual(seats({ isOpen: false }, tight), { right: null, caption: null });
    assert.deepEqual(seats({ isOpen: false, capacity: null }, tight), { right: null, caption: null });
  }
});

test("staffRowAction: an own lesson opens its menu, somebody else's can be led; a developer opens any", () => {
  assert.equal(staffRowAction(lesson({ id: "a", lead: "claim" }), "TEACHER"), "lead");
  assert.equal(staffRowAction(lesson({ id: "a", lead: "join" }), "TEACHER"), "join");
  // Before, during and after the lesson alike: the list decides what a tap does, not the state of a row (99 O6).
  for (const lead of ["release", "own", null] as const) assert.equal(staffRowAction(lesson({ id: "a", lead, canOpenBoard: true }), "TEACHER"), "own");
  // A colleague's lesson that has begun, or has leaders enough: a plain row.
  assert.equal(staffRowAction(lesson({ id: "a", lead: "taken" }), "TEACHER"), null);
  assert.equal(staffRowAction(lesson({ id: "a", lead: null }), "TEACHER"), null);
  // The developer never leads (the server answers 403); he opens any board.
  assert.equal(staffRowAction(lesson({ id: "a", lead: null, canOpenBoard: true }), "DEVELOPER"), "own");
  assert.equal(staffRowAction(lesson({ id: "a", lead: "claim" }), "DEVELOPER"), null);
});

test("dayPanelOrder: today from the running lesson, what is over at the end — two and more behind the fold", () => {
  const today = (role: "TEACHER" | "DEVELOPER", ...lessons: ScheduleLessonDto[]) => {
    const { shown, folded } = dayPanelOrder(lessons, { today: true, role });
    return [shown.map((entry) => entry.id), folded.map((entry) => entry.id)];
  };
  const at = (hour: number) => `2026-12-08T${String(hour).padStart(2, "0")}:00:00.000Z`;
  const nine = lesson({ id: "9", status: "FINISHED", startsAt: at(9) });
  const ten = lesson({ id: "10", status: "FINISHED", startsAt: at(10) });
  const others = lesson({ id: "12 чужое", status: "ACTIVE", startsAt: at(12) });
  const own = lesson({ id: "13 своё", status: "ACTIVE", startsAt: at(13), canOpenBoard: true });
  const six = lesson({ id: "18", startsAt: at(18) });
  assert.deepEqual(today("TEACHER", nine, ten, others, own, six), [["13 своё", "12 чужое", "18"], ["9", "10"]]);
  // A developer has no lessons of his own.
  assert.deepEqual(today("DEVELOPER", nine, ten, others, own, six), [["12 чужое", "13 своё", "18"], ["9", "10"]]);
  assert.deepEqual(today("TEACHER", nine, own, six), [["13 своё", "18", "9"], []], "one that is over is the last row, without a fold");
  assert.deepEqual(today("TEACHER", nine, ten), [["9", "10"], []], "the day is over");
  const past = dayPanelOrder([nine, ten, six], { today: false, role: "TEACHER" });
  assert.deepEqual([past.shown.map((entry) => entry.id), past.folded], [["9", "10", "18"], []], "another day is shown whole, by time");
});

test("ownClashes: two of the teacher's own lessons at one time, each with the other", () => {
  const own = (id: string, startsAt: string, patch: Partial<ScheduleLessonDto> = {}) => lesson({ id, startsAt, canOpenBoard: true, ...patch });
  const dasha = own("Даша", "2026-12-29T13:00:00.000Z");
  const nikita = own("Никита", "2026-12-29T13:30:00.000Z");
  const after = own("18:00", "2026-12-29T14:30:00.000Z");
  const list = (lessons: ScheduleLessonDto[], role: "TEACHER" | "DEVELOPER" = "TEACHER") => [...ownClashes(lessons, role)].map(([id, others]) => [id, others.map((other) => other.id)]);
  assert.deepEqual(list([dasha, nikita, after]), [["Даша", ["Никита"]], ["Никита", ["Даша"]]]);
  // One begins when the other ends, somebody else's, one that is over: no clash.
  assert.deepEqual(list([dasha, own("17:00", "2026-12-29T14:00:00.000Z")]), []);
  assert.deepEqual(list([dasha, lesson({ id: "чужое", startsAt: "2026-12-29T13:00:00.000Z" })]), []);
  assert.deepEqual(list([dasha, { ...nikita, status: "FINISHED" }]), []);
  assert.deepEqual(list([dasha, nikita], "DEVELOPER"), []);
});

const ownAt = (startsAt: string, minutes: number, patch: Partial<ScheduleLessonDto> = {}) =>
  lesson({ id: startsAt, startsAt, durationMinutes: minutes, canOpenBoard: true, ...patch });

test("ownSpan: how many lessons the teacher leads and how long, over and ahead; the time two of them share is counted once", () => {
  const own = (hour: number, minutes: number, patch: Partial<ScheduleLessonDto> = {}) => ownAt(`2026-12-29T${hour}:00:00.000Z`, minutes, patch);
  const day = (lessons: ScheduleLessonDto[], role: "TEACHER" | "DEVELOPER" = "TEACHER") => ownSpan(lessons, role, "2026-12-29", "2026-12-29", MSK);
  assert.deepEqual(day([own(10, 60), own(12, 60, { status: "FINISHED" }), lesson({ id: "чужое", startsAt: "2026-12-29T10:00:00.000Z", durationMinutes: 90 }), own(15, 45)]), {
    lessons: 3,
    minutes: 165,
    together: false,
    held: { lessons: 1, minutes: 60 },
  });
  // Two at 16:00 are one hour, not an hour and three quarters; one inside another adds nothing, one that goes on after it adds its end.
  assert.deepEqual(day([own(13, 60), own(13, 45)]), { lessons: 2, minutes: 60, together: true, held: { lessons: 0, minutes: 0 } });
  assert.deepEqual(day([own(13, 120), own(14, 30), own(14, 90)]), { lessons: 3, minutes: 150, together: true, held: { lessons: 0, minutes: 0 } });
  // What is over is counted by the same rule; the one that is on is still ahead.
  assert.deepEqual(day([own(13, 60, { status: "FINISHED" }), own(13, 45, { status: "FINISHED" }), own(15, 30, { status: "ACTIVE" })])?.held, { lessons: 2, minutes: 60 });
  // One that begins when the other ends shares nothing with it.
  assert.equal(day([own(13, 60), own(14, 60)])?.together, false);
  assert.equal(day([lesson({ id: "чужое", startsAt: "2026-12-29T10:00:00.000Z" })]), null);
  assert.equal(day([own(10, 60), own(12, 60)], "DEVELOPER"), null);
  // The day of the device's zone: 23:30 in Moscow is the 29th there and here, 22:30 UTC is the 30th in Moscow.
  assert.equal(day([own(20, 60), own(22, 60)])?.lessons, 1);
});

test("ownTimeOf: the picked day from two lessons on, its week from Monday to Sunday, its month", () => {
  const now = Date.parse("2026-12-27T13:30:00.000Z");
  const all = [
    ownAt("2026-12-01T09:00:00.000Z", 60, { status: "FINISHED" }),
    // Monday 21 and Sunday 27 are one week, Monday 28 is the next.
    ownAt("2026-12-21T09:00:00.000Z", 60, { status: "FINISHED" }),
    ownAt("2026-12-27T09:00:00.000Z", 60, { status: "FINISHED" }),
    ownAt("2026-12-27T15:00:00.000Z", 30),
    ownAt("2026-12-28T09:00:00.000Z", 90),
    ownAt("2027-01-02T09:00:00.000Z", 45),
  ];
  const at = (dayKey: string, lessons = all) => {
    const { day, week, month } = ownTimeOf(lessons, "TEACHER", dayKey, scheduleReach(lessons, now, MSK), MSK);
    return [day, week, month].map((span) => span && [span.lessons, span.minutes]);
  };
  assert.deepEqual(at("2026-12-27"), [[2, 90], [3, 150], [5, 300]]);
  // One lesson of a day says from when to when it goes in its row; an empty day still has its week.
  assert.deepEqual(at("2026-12-21"), [null, [3, 150], [5, 300]]);
  assert.deepEqual(at("2026-12-24"), [null, [3, 150], [5, 300]]);
  // The week of 28 December goes on into January, the month does not.
  assert.deepEqual(at("2026-12-30"), [null, [2, 135], [5, 300]]);
  assert.deepEqual(at("2027-01-02"), [null, [2, 135], [1, 45]]);
  assert.deepEqual(at("2027-02-10"), [null, null, null]);
});

test("ownTimeOf: a week and a month that began before the calendar does are not summed up", () => {
  const now = Date.parse("2026-12-27T13:30:00.000Z");
  const november = [ownAt("2026-11-17T09:00:00.000Z", 60, { status: "FINISHED" }), ownAt("2026-11-18T09:00:00.000Z", 60, { status: "FINISHED" })];
  const { week, month } = ownTimeOf(november, "TEACHER", "2026-11-17", scheduleReach(november, now, MSK), MSK);
  // 45 days back is 12 November: the week of the 16th is whole, November is not.
  assert.deepEqual([week?.lessons, month], [2, null]);
  // No more than 150 lessons that are over come: the first of them may have had others before it.
  const many = Array.from({ length: 150 }, (_, index) => ownAt(new Date(Date.parse("2026-12-10T06:00:00.000Z") + index * 2 * 60 * 60_000).toISOString(), 60, { status: "FINISHED" }));
  const at = (lessons: ScheduleLessonDto[]) => ownTimeOf(lessons, "TEACHER", "2026-12-15", scheduleReach(lessons, now, MSK), MSK);
  assert.equal(at(many).month, null);
  assert.ok(at(many).week);
  assert.ok(at(many.slice(1)).month);
});

test("staffLessonMeta: who can take a lesson reads «Нужен ведущий» as its state, and hears the site's sentence", () => {
  const unled = lesson({ id: "a", hasTeacher: false, otherTeacherNames: [], capacity: null, taken: 2 });
  const claim = staffLessonMeta({ ...unled, lead: "claim" }, "TEACHER", card);
  assert.deepEqual([claim.caption, claim.full], [null, "Ведущий пока не назначен · Записано: 2"]);
  // Over, it cannot be taken any more; the developer's rows end with who leads them.
  assert.equal(staffLessonMeta({ ...unled, lead: "none" }, "TEACHER", card).caption, "Ведущий пока не назначен");
  assert.equal(staffLessonMeta({ ...unled, lead: null }, "DEVELOPER", card).caption, "Без ведущего");
});

test("isSpanGoingOn: two figures only while some of it is over and some is ahead (Игорь, round 9)", () => {
  const going = (...statuses: ScheduleLessonDto["status"][]) => {
    const span = ownSpan(statuses.map((status, index) => ownAt(`2026-12-29T${10 + index}:00:00.000Z`, 60, { status })), "TEACHER", "2026-12-29", "2026-12-29", MSK);
    return span !== null && isSpanGoingOn(span);
  };
  assert.deepEqual([going("FINISHED", "PLANNED"), going("FINISHED", "ACTIVE"), going("FINISHED", "FINISHED"), going("PLANNED", "ACTIVE")], [true, true, false, false]);
});

test("staffListParts: in «Можно вести» the lessons nobody leads come first, each part by time", () => {
  const texts = { mine: "Мои занятия", open: "Открытые занятия", canSignUp: "Можно записаться", canLead: "Можно вести" };
  const on = (day: number, patch: Partial<ScheduleLessonDto> = {}) => lesson({ id: `${day}`, startsAt: `2026-12-${day}T15:00:00.000Z`, ...patch });
  const own = on(10, { canOpenBoard: true, lead: "release" });
  const list = [own, on(11), on(12, { lead: "claim", hasTeacher: false }), on(13), on(14, { lead: "claim", hasTeacher: false })];
  const ids = (lessons: ScheduleLessonDto[], role: "TEACHER" | "DEVELOPER") => staffListParts(lessons, role, texts).map((part) => part.lessons.map((entry) => entry.id));
  assert.deepEqual(ids(list, "TEACHER"), [["10"], ["12", "14", "11", "13"]]);
  // A teacher without a lesson of his own has one list: it is opened for the same.
  assert.deepEqual(ids(list.slice(1), "TEACHER"), [["12", "14", "11", "13"]]);
  // … and says so as soon as their order is not that of time: «Пт, 1 янв.», «Сегодня», «Завтра» without a word looked broken (Светлана).
  const titled = (lessons: ScheduleLessonDto[], role: "TEACHER" | "DEVELOPER" = "TEACHER") => staffListParts(lessons, role, texts).map((part) => part.title);
  assert.deepEqual(titled(list.slice(1)), ["Можно вести"]);
  assert.deepEqual([titled(list.slice(2)), titled([on(11), on(13)]), titled(list.slice(1), "DEVELOPER")], [["Можно вести"], [null], [null]]);
  assert.deepEqual(titled([on(11, { lead: "claim" }), on(13)]), [null]);
  // The developer leads none: his list goes by time.
  assert.deepEqual(ids(list.slice(1), "DEVELOPER"), [["11", "12", "13", "14"]]);
});

// ───────────────────────────── before the calendar begins ─────────────────────────────

const held = (id: string, startsAt: string, patch: Partial<LessonListItem> = {}): LessonListItem => ({
  id,
  title: id,
  autoTitle: true,
  nameNearTime: id,
  status: "FINISHED",
  durationMinutes: 60,
  createdAt: startsAt,
  startsAt,
  soloStudentName: null,
  isOpen: false,
  hasTeacher: true,
  leaders: [],
  participantsCount: 1,
  readyCount: 0,
  failedCount: 0,
  pendingCount: 0,
  manage: { canDelete: true, leave: null, primaryName: null, hasNumbers: false },
  boardPdfUntil: null,
  ...patch,
});

test("olderLessons: a month the schedule does not hold has his own lessons of «Занятия» (Анна, round 9)", () => {
  const reach = "2026-11-14";
  const list = [
    held("today", "2026-12-28T06:00:00.000Z"),
    held("in both", "2026-11-13T16:00:00.000Z"),
    held("morning", "2026-11-13T06:00:00.000Z"),
    held("29 June late", "2026-06-29T14:00:00.000Z"),
    held("29 June", "2026-06-29T07:00:00.000Z"),
    held("ahead", "2026-12-30T07:00:00.000Z", { status: "PLANNED" }),
    held("no time", "2026-05-01T07:00:00.000Z", { startsAt: null }),
  ];
  const older = olderLessons({ lessons: list, pastTotal: 5 }, reach, [lesson({ id: "in both" })], MSK);
  assert.deepEqual([...older.byDay].map(([day, rows]) => [day, rows.map((row) => row.id)]), [
    ["2026-06-29", ["29 June", "29 June late"]],
    ["2026-11-13", ["morning"]],
  ]);
  assert.equal(older.from, null);

  // The marks: the day the schedule begins in has both.
  const marks = withOlderMarks(new Map([["2026-11-13", { lessons: 1, own: 0, figure: 1 }], ["2026-11-20", { lessons: 2, own: 0, figure: 2 }]]), older);
  assert.deepEqual([marks.get("2026-06-29"), marks.get("2026-11-13"), marks.get("2026-11-20")], [
    { lessons: 2, own: 2, figure: 2 },
    { lessons: 2, own: 1, figure: 1 },
    { lessons: 2, own: 0, figure: 2 },
  ]);
  assert.equal(withOlderMarks(marks, null), marks);

  // A day without one is a day without HIS lessons.
  assert.deepEqual(olderDayOf(older, "2026-06-30"), { kind: "own", lessons: [] });
  assert.deepEqual(olderDayOf(older, "2026-06-29"), { kind: "own", lessons: older.byDay.get("2026-06-29") });

  // June is summed up like any month whose lessons are all here.
  const june = ownTimeOf(ownOlderLessons(older), "TEACHER", "2026-06-29", older.from ?? "", MSK);
  assert.deepEqual([june.day?.lessons, june.month?.minutes, june.month?.held.lessons], [2, 120, 2]);
});

test("olderLessons: of more than 300 the days before the oldest one are out of sight", () => {
  const older = olderLessons({ lessons: [held("new", "2026-07-02T07:00:00.000Z"), held("oldest", "2026-06-29T14:00:00.000Z")], pastTotal: 301 }, "2026-11-14", [], MSK);
  // 29 June may have had another before it: neither its lesson nor its mark is shown.
  assert.equal(older.from, "2026-06-30");
  assert.deepEqual([...older.byDay.keys()], ["2026-07-02"]);
  assert.deepEqual(olderDayOf(older, "2026-06-29"), { kind: "beyond", from: "2026-06-30" });
  assert.deepEqual(olderDayOf(older, "2026-06-30"), { kind: "own", lessons: [] });
});

test("ownNumbers: what is missing in his own lesson ahead is what «Занятия» say of it (Анна, round 10)", () => {
  const manage = { canDelete: true, leave: null, primaryName: null, hasNumbers: false };
  const own = lesson({ id: "own", canOpenBoard: true, taken: 1, manage });
  const listed = (patch: Partial<LessonListItem>) => ({ id: "own", startsAt: own.startsAt, status: "PLANNED", participantsCount: 1, failedCount: 0, pendingCount: 0, readyCount: 0, manage, ...patch }) as LessonListItem;
  const at = { now: NOW, zone: MSK };
  assert.deepEqual(ownNumbers(own, listed({}), 0, at), { kind: "empty" });
  assert.deepEqual(ownNumbers(own, listed({ pendingCount: 1 }), 0, at), { kind: "selecting" });
  assert.deepEqual(ownNumbers(own, listed({ failedCount: 1 }), 0, at), { kind: "failed", failed: 1 });
  // A pick that was lost has failed.
  assert.deepEqual(ownNumbers(own, listed({ pendingCount: 1 }), 1, at), { kind: "failed", failed: 1 });
  // One set of three has failed, the others are there.
  assert.deepEqual(ownNumbers({ ...own, taken: 3, manage: { ...manage, hasNumbers: true } }, listed({ participantsCount: 3, failedCount: 1, readyCount: 2, manage: { ...manage, hasNumbers: true } }), 0, at), { kind: "failed", failed: 1 });
  // Not in that list: the plain words; not read yet: none.
  assert.deepEqual(ownNumbers(own, undefined, 0, at), { kind: "empty" });
  assert.equal(ownNumbers(own, null, 0, at), null);
  // It has numbers, it has begun, it is not his.
  assert.equal(ownNumbers({ ...own, manage: { ...manage, hasNumbers: true } }, listed({ manage: { ...manage, hasNumbers: true } }), 0, at), null);
  assert.equal(ownNumbers({ ...own, startsAt: "2026-12-08T08:30:00.000Z" }, listed({ failedCount: 1 }), 0, at), null);
  assert.equal(ownNumbers({ ...own, canOpenBoard: false, manage: null }, undefined, 0, at), null);
});
