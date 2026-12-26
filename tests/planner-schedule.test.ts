// Staff «Расписание»: the month grid, «Ближайшие занятия», a lesson row's label, meta and actions (site
// `/teacher/schedule`; 92 R9, 93-sync-lessons §2.8). Days are device-zone days.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import type { ScheduleLessonDto } from "@/api/types";
import { fixedOffsetZone } from "@/domain/time-zone";
import {
  buildStaffWeeks,
  foldsPast,
  hasMixedLessons,
  lessonsByDay,
  monthKeyOf,
  monthOf,
  monthOfDayKey,
  nearestLessonDay,
  platformDayMarks,
  relativeDay,
  shiftMonth,
  staffBadge,
  staffDayMarks,
  staffLessonMeta,
  staffListParts,
  staffRowAction,
  staffRowName,
  staffRowSeats,
  staffRowState,
  staffSeats,
  upcomingLessons,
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
  seats: "Занято {taken} из {capacity}",
  seatsUnlimited: "Записано: {taken}",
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

test("buildStaffWeeks: lesson counts, today, and the teacher's own lessons (a developer has none)", () => {
  const own = lesson({ id: "own", startsAt: "2026-12-10T15:00:00.000Z", canOpenBoard: true, lead: "release" });
  const other = lesson({ id: "other", startsAt: "2026-12-10T17:00:00.000Z" });
  const byDay = lessonsByDay([own, other], MSK);
  const cells = buildStaffWeeks({ year: 2026, monthIndex: 11 }, staffDayMarks(byDay, "TEACHER"), "2026-12-08").flat();
  const day10 = cells.find((cell) => cell?.key === "2026-12-10");
  assert.deepEqual(day10 && { lessons: day10.lessons, ownLesson: day10.ownLesson }, { lessons: 2, ownLesson: true });
  assert.equal(cells.find((cell) => cell?.key === "2026-12-08")?.isToday, true);
  // December 2026 starts on a Tuesday: the Monday slot is empty.
  assert.equal(cells[0], null);
  // The developer's month comes as numbers per day: every mark is a ring.
  const asDeveloper = buildStaffWeeks({ year: 2026, monthIndex: 11 }, platformDayMarks({ "2026-12-10": 12 }), "2026-12-08").flat();
  const his = asDeveloper.find((cell) => cell?.key === "2026-12-10");
  assert.deepEqual(his && { lessons: his.lessons, ownLesson: his.ownLesson }, { lessons: 12, ownLesson: false });
  assert.equal(asDeveloper.find((cell) => cell?.key === "2026-12-11")?.lessons, 0);
});

test("nearestLessonDay / relativeDay: not before today; «Сегодня» and «Завтра»", () => {
  const byDay = new Map([["2026-12-01", []], ["2026-12-12", []], ["2026-12-20", []]]);
  assert.equal(nearestLessonDay(byDay.keys(), "2026-12-08"), "2026-12-12");
  assert.equal(nearestLessonDay(byDay.keys(), "2026-12-21"), null);
  // The developer's marks are of the shown month only: the day of his first upcoming lesson counts too.
  assert.equal(nearestLessonDay(["2026-10-05"], "2026-12-08", "2026-12-09"), "2026-12-09");
  assert.equal(nearestLessonDay(byDay.keys(), "2026-12-08", "2027-01-15"), "2026-12-12");
  const labels = { today: "Сегодня", tomorrow: "Завтра" };
  assert.equal(relativeDay("2026-12-08", NOW, MSK, labels), "Сегодня");
  assert.equal(relativeDay("2026-12-09", NOW, MSK, labels), "Завтра");
  assert.equal(relativeDay("2026-12-10", NOW, MSK, labels), null);
});

test("upcomingLessons: everything that is not over, without the selected day's lessons", () => {
  const list = [
    lesson({ id: "a", status: "FINISHED", startsAt: "2026-12-07T15:00:00.000Z" }),
    lesson({ id: "b", status: "ACTIVE", startsAt: "2026-12-08T08:30:00.000Z" }),
    lesson({ id: "c", startsAt: "2026-12-10T15:00:00.000Z" }),
    lesson({ id: "d", startsAt: "2026-12-10T18:00:00.000Z" }),
  ];
  // A day with nothing upcoming: the whole list, nothing hidden.
  const free = upcomingLessons(list, "2026-12-09", MSK);
  assert.deepEqual(free.lessons.map((entry) => entry.id), ["b", "c", "d"]);
  assert.equal(free.hidden, 0);
  // The selected day's lessons are in the day panel already.
  const thursday = upcomingLessons(list, "2026-12-10", MSK);
  assert.deepEqual(thursday.lessons.map((entry) => entry.id), ["b"]);
  assert.equal(thursday.hidden, 2);
  // A past day hides only lessons that are not over (a finished one is not in the list at all).
  assert.equal(upcomingLessons(list, "2026-12-07", MSK).hidden, 0);
  // The device zone decides the day: 15:00 and 18:00 UTC on 10 Dec are 11 Dec in Tokyo.
  const tokyo = fixedOffsetZone(540);
  assert.deepEqual(upcomingLessons(list, "2026-12-10", tokyo), { lessons: [list[1], list[2], list[3]], hidden: 0 });
  assert.deepEqual(upcomingLessons(list, "2026-12-11", tokyo), { lessons: [list[1]], hidden: 2 });
  // Every lesson of the list on the selected day: an empty list with something hidden («belowAllInDay»).
  const onlyThursday = upcomingLessons([list[2]!, list[3]!], "2026-12-10", MSK);
  assert.deepEqual(onlyThursday, { lessons: [], hidden: 2 });
  assert.deepEqual(upcomingLessons([list[2]!], "2026-12-10", UTC), { lessons: [], hidden: 1 });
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
  // «Вы ведёте» only in a day that has others' lessons too (98 O3), of what is over as well.
  assert.equal(staffRowState(lesson({ id: "a", canOpenBoard: true }), "TEACHER", false), null);
  assert.equal(staffRowState(lesson({ id: "a", canOpenBoard: true }), "TEACHER", true), "ownBadge");
  assert.equal(staffRowState(lesson({ id: "a", status: "FINISHED", canOpenBoard: true }), "TEACHER", true), "ownBadge");
  assert.equal(staffRowState(lesson({ id: "a", isOpen: false, canOpenBoard: true, studentNames: ["Софья"] }), "TEACHER", true), "ownBadge");
  assert.equal(staffRowState(lesson({ id: "a", isOpen: false, canOpenBoard: true }), "DEVELOPER", false), "privateBadge");
  assert.equal(staffRowState(lesson({ id: "a" }), "TEACHER", true), null);
});

test("staffListParts: two titled parts only when a teacher has both kinds; the developer has one list", () => {
  const texts = { mine: "Мои занятия", open: "Открытые занятия", canSignUp: "Можно записаться", canLead: "Можно вести" };
  const own = lesson({ id: "own", canOpenBoard: true, lead: "own" });
  const free = lesson({ id: "free", lead: "claim" });
  const full = lesson({ id: "full", lead: "taken" });
  const shape = (parts: ReturnType<typeof staffListParts<ScheduleLessonDto>>) => parts.map((part) => [part.key, part.title, part.lessons.map((entry) => entry.id)]);
  assert.deepEqual(shape(staffListParts([free, own, full], "TEACHER", texts)), [
    ["own", "Мои занятия", ["own"]],
    ["other", "Можно вести", ["free", "full"]],
  ]);
  // None of the others' can be taken: the title does not promise it.
  assert.equal(staffListParts([own, full], "TEACHER", texts)[1]?.title, "Открытые занятия");
  assert.deepEqual(shape(staffListParts([own], "TEACHER", texts)), [["all", null, ["own"]]]);
  assert.deepEqual(shape(staffListParts([free, full], "TEACHER", texts)), [["all", null, ["free", "full"]]]);
  assert.deepEqual(shape(staffListParts([free, own], "DEVELOPER", texts)), [["all", null, ["free", "own"]]]);
  assert.deepEqual(staffListParts([], "TEACHER", texts), []);
  assert.deepEqual([hasMixedLessons([own, free], "TEACHER"), hasMixedLessons([own], "TEACHER"), hasMixedLessons([own, free], "DEVELOPER")], [true, false, false]);
});

test("staffRowName: an auto-titled lesson of one student is his name, and the caption goes on to who leads it", () => {
  const solo = { id: "a", isOpen: false, autoTitle: true, title: "Математика, четверг 18:00", nameNearTime: "Математика", studentNames: ["Софья"] };
  assert.deepEqual(staffRowName(lesson(solo)), { name: "Софья", student: null });
  assert.deepEqual(staffLessonMeta(lesson(solo), "DEVELOPER", card), { caption: "Ведёт Игорь", full: "Софья · Ведёт Игорь" });
  assert.deepEqual(staffRowName(lesson({ ...solo, autoTitle: false, nameNearTime: "Подготовка" })), { name: "Подготовка", student: "Софья" });
  assert.deepEqual(staffRowName(lesson({ ...solo, studentNames: ["Софья", "Артём"] })), { name: "Математика", student: null });
  // An open lesson never names its students.
  assert.deepEqual(staffRowName(lesson({ ...solo, isOpen: true })), { name: "Математика", student: null });
});

test("staffLessonMeta: students first, then the leaders (the viewer's own lesson: only the others), then the seats", () => {
  // Someone else's open lesson.
  assert.deepEqual(staffLessonMeta(lesson({ id: "a" }), "TEACHER", card), { caption: "Ведёт Игорь", full: "Ведёт Игорь · Занято 3 из 10" });
  assert.deepEqual(staffLessonMeta(lesson({ id: "a", otherTeacherNames: ["Игорь", "Анна"] }), "DEVELOPER", card), {
    caption: "Ведут: Игорь, Анна",
    full: "Ведут: Игорь, Анна · Занято 3 из 10",
  });
  assert.deepEqual(staffLessonMeta(lesson({ id: "a", otherTeacherNames: [], hasTeacher: false, capacity: null }), "DEVELOPER", card), {
    caption: "Ведущий пока не назначен",
    full: "Ведущий пока не назначен · Записано: 3",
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
  assert.deepEqual(staffLessonMeta(lesson({ id: "a", isOpen: false, canOpenBoard: true, studentNames: ["Софья"] }), "DEVELOPER", card), {
    caption: "Софья",
    full: "Софья · Ведёт Игорь",
  });
  // An open lesson never names its students (the list is not the meta's business).
  assert.equal(staffLessonMeta(lesson({ id: "a", studentNames: ["Софья"] }), "TEACHER", card).caption, "Ведёт Игорь");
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

test("foldsPast: the finished lessons of today, from two on, while something is on or ahead", () => {
  const msk = fixedOffsetZone(180);
  const now = Date.parse("2026-12-26T13:41:00.000Z");
  const day = (...statuses: ("PLANNED" | "ACTIVE" | "FINISHED")[]) => statuses.map((status) => ({ status }));
  assert.equal(foldsPast(day("FINISHED", "FINISHED", "ACTIVE"), "2026-12-26", now, msk), true);
  assert.equal(foldsPast(day("FINISHED", "FINISHED", "PLANNED"), "2026-12-26", now, msk), true);
  assert.equal(foldsPast(day("FINISHED", "ACTIVE"), "2026-12-26", now, msk), false, "one stays in its place");
  assert.equal(foldsPast(day("FINISHED", "FINISHED"), "2026-12-26", now, msk), false, "the day is over");
  assert.equal(foldsPast(day("FINISHED", "FINISHED", "PLANNED"), "2026-12-25", now, msk), false, "another day is shown whole");
});
