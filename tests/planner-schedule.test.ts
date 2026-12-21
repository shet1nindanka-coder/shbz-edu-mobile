// Staff «Расписание»: the month grid, «Ближайшие занятия», a lesson row's label, meta and actions, and the
// body of the create-open-lesson form (site `/teacher/schedule`; 92 R9). Days are device-zone days.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import type { ScheduleLessonDto } from "@/api/types";
import { fixedOffsetZone } from "@/domain/time-zone";
import {
  buildOpenLessonInput,
  buildStaffWeeks,
  isGreenStaffBadge,
  lessonsByDay,
  monthOf,
  monthOfDayKey,
  nearestLessonDay,
  relativeDay,
  shiftMonth,
  staffActions,
  staffBadge,
  staffLessonMeta,
  upcomingLessons,
  validateOpenLessonForm,
} from "@/screens/planner/schedule/schedule-logic";

const MSK = fixedOffsetZone(180);
const UTC = fixedOffsetZone(0);
// Tuesday 8 December 2026, 12:00 Moscow.
const NOW = Date.parse("2026-12-08T09:00:00.000Z");

function lesson(patch: Partial<ScheduleLessonDto> & { id: string }): ScheduleLessonDto {
  return {
    title: patch.id,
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
    ...patch,
  };
}

const card = {
  teacher: "Ведёт {name}",
  teachers: "Ведут: {names}",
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
  const cells = buildStaffWeeks({ year: 2026, monthIndex: 11 }, byDay, "2026-12-08", "TEACHER").flat();
  const day10 = cells.find((cell) => cell?.key === "2026-12-10");
  assert.deepEqual(day10 && { lessons: day10.lessons, ownLesson: day10.ownLesson }, { lessons: 2, ownLesson: true });
  assert.equal(cells.find((cell) => cell?.key === "2026-12-08")?.isToday, true);
  // December 2026 starts on a Tuesday: the Monday slot is empty.
  assert.equal(cells[0], null);
  const asDeveloper = buildStaffWeeks({ year: 2026, monthIndex: 11 }, byDay, "2026-12-08", "DEVELOPER").flat();
  assert.equal(asDeveloper.find((cell) => cell?.key === "2026-12-10")?.ownLesson, false);
});

test("nearestLessonDay / relativeDay: not before today; «Сегодня» and «Завтра»", () => {
  const byDay = new Map([["2026-12-01", []], ["2026-12-12", []], ["2026-12-20", []]]);
  assert.equal(nearestLessonDay(byDay, "2026-12-08"), "2026-12-12");
  assert.equal(nearestLessonDay(byDay, "2026-12-21"), null);
  const labels = { today: "Сегодня", tomorrow: "Завтра" };
  assert.equal(relativeDay("2026-12-08", NOW, MSK, labels), "Сегодня");
  assert.equal(relativeDay("2026-12-09", NOW, MSK, labels), "Завтра");
  assert.equal(relativeDay("2026-12-10", NOW, MSK, labels), null);
});

test("upcomingLessons: everything that is not over", () => {
  const list = [lesson({ id: "a", status: "FINISHED" }), lesson({ id: "b", status: "ACTIVE" }), lesson({ id: "c" })];
  assert.deepEqual(upcomingLessons(list).map((entry) => entry.id), ["b", "c"]);
});

test("staffBadge: the status wins, then «Вы ведёте» (teacher only), then «Не для записи»", () => {
  assert.equal(staffBadge(lesson({ id: "a", status: "ACTIVE", canOpenBoard: true }), "TEACHER"), "statusActive");
  assert.equal(staffBadge(lesson({ id: "a", status: "FINISHED" }), "TEACHER"), "statusFinished");
  assert.equal(staffBadge(lesson({ id: "a", canOpenBoard: true }), "TEACHER"), "ownBadge");
  assert.equal(staffBadge(lesson({ id: "a", canOpenBoard: true }), "DEVELOPER"), null);
  assert.equal(staffBadge(lesson({ id: "a", isOpen: false, canOpenBoard: true }), "DEVELOPER"), "privateBadge");
  assert.equal(staffBadge(lesson({ id: "a" }), "TEACHER"), null);
  assert.equal(isGreenStaffBadge("ownBadge"), true);
  assert.equal(isGreenStaffBadge("privateBadge"), false);
});

test("staffLessonMeta: the leaders, then the seats of an open lesson", () => {
  assert.equal(staffLessonMeta(lesson({ id: "a" }), card), "Ведёт Игорь · Занято 3 из 10");
  assert.equal(staffLessonMeta(lesson({ id: "a", teacherNames: ["Игорь", "Анна"] }), card), "Ведут: Игорь, Анна · Занято 3 из 10");
  assert.equal(staffLessonMeta(lesson({ id: "a", teacherNames: [], hasTeacher: false, capacity: null }), card), "Ведущий пока не назначен · Записано: 3");
  // A regular lesson has no seats.
  assert.equal(staffLessonMeta(lesson({ id: "a", isOpen: false }), card), "Ведёт Игорь");
});

test("staffActions: a teacher takes, joins or gives up; leaders and the developer open the board", () => {
  assert.deepEqual(staffActions(lesson({ id: "a", lead: "claim" }), "TEACHER"), ["lead"]);
  assert.deepEqual(staffActions(lesson({ id: "a", lead: "join" }), "TEACHER"), ["join"]);
  assert.deepEqual(staffActions(lesson({ id: "a", lead: "release", canOpenBoard: true }), "TEACHER"), ["release", "openBoard"]);
  assert.deepEqual(staffActions(lesson({ id: "a", lead: "own", canOpenBoard: true }), "TEACHER"), ["openBoard"]);
  assert.deepEqual(staffActions(lesson({ id: "a", lead: "taken" }), "TEACHER"), []);
  // The developer never leads (the server answers 403); he opens any board.
  assert.deepEqual(staffActions(lesson({ id: "a", lead: null, canOpenBoard: true }), "DEVELOPER"), ["openBoard"]);
});

test("open lesson form: the date is required; the body clamps and leaves defaults out", () => {
  assert.equal(validateOpenLessonForm({ startsAt: " " }), "dateRequired");
  assert.equal(validateOpenLessonForm({ startsAt: "2026-12-12T18:00" }), null);
  const state = { title: "  ", startsAt: "2026-12-12T18:00", durationMinutes: 500, capacity: 99, teacherId: "usr_t2" };
  assert.deepEqual(buildOpenLessonInput(state, "TEACHER", MSK), {
    startsAt: "2026-12-12T15:00:00.000Z",
    durationMinutes: 240,
    capacity: 30,
  });
  // Only a developer names the leader; the wall clock is the device's own.
  assert.deepEqual(buildOpenLessonInput({ ...state, title: " Разбор ЕГЭ ", capacity: 0 }, "DEVELOPER", UTC), {
    title: "Разбор ЕГЭ",
    startsAt: "2026-12-12T18:00:00.000Z",
    durationMinutes: 240,
    capacity: 1,
    teacherId: "usr_t2",
  });
});
