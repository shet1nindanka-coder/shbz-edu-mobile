// Lessons list and "new lesson" forms: pure rules (05 §1.1, §1.2).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import type { LessonListItem } from "@/api/types";
import { mskDate } from "@/domain/moscow-time";
import { fixedOffsetZone } from "@/domain/time-zone";
import { rowDateTime, rowDay } from "@/screens/planner/shared/row-date";
import {
  groupLessons,
  hasScheduleAdvanced,
  lessonAudience,
  lessonChips,
  lessonDateOf,
} from "@/screens/planner/lessons/lessons-list-logic";
import {
  buildAiLessonInput,
  buildManualLessonInput,
  clampDuration,
  composeStatement,
  filterByName,
  filterTopics,
  checkedMemberIds,
  currentSpeeds,
  stepDuration,
  targetQuery,
  toggleId,
} from "@/screens/planner/lessons/new-lesson-logic";

const at = (day: number, hour: number, minute = 0) => mskDate({ year: 2026, month: 11, day, hour, minute }).toISOString();
const NOW = Date.parse(at(16, 12));
// Days and times are the device's own (92 R16/R20); the tests pin the device to Moscow (UTC+3) or to UTC.
const MSK = fixedOffsetZone(180);
const UTC = fixedOffsetZone(0);

function lesson(patch: Partial<LessonListItem> & { id: string }): LessonListItem {
  return {
    title: patch.id,
    status: "PLANNED",
    durationMinutes: 60,
    createdAt: at(10, 9),
    startsAt: null,
    soloStudentName: null,
    isOpen: false,
    hasTeacher: true,
    participantsCount: 1,
    readyCount: 1,
    failedCount: 0,
    pendingCount: 0,
    canDelete: true,
    ...patch,
  };
}

test("groupLessons: today by the device day, upcoming ascending, past descending, empty sections dropped", () => {
  const sections = groupLessons(
    [
      lesson({ id: "past_old", status: "FINISHED", startsAt: at(1, 17) }),
      lesson({ id: "today_late", status: "PLANNED", startsAt: at(16, 23, 30) }),
      lesson({ id: "upcoming_far", startsAt: at(20, 16) }),
      lesson({ id: "today_finished", status: "FINISHED", startsAt: at(16, 0, 5) }),
      lesson({ id: "past_new", status: "FINISHED", startsAt: at(12, 17) }),
      lesson({ id: "upcoming_near", startsAt: at(17, 16) }),
      // Unscheduled and never finished: its date is createdAt, so it is "upcoming" although it is in the past.
      lesson({ id: "unscheduled", createdAt: at(9, 10) }),
    ],
    NOW,
    MSK,
  );
  assert.deepEqual(
    sections.map((section) => [section.key, section.lessons.map((item) => item.id)]),
    [
      ["today", ["today_finished", "today_late"]],
      ["upcoming", ["unscheduled", "upcoming_near", "upcoming_far"]],
      ["past", ["past_new", "past_old"]],
    ],
  );
  assert.deepEqual(groupLessons([lesson({ id: "only", startsAt: at(18, 10) })], NOW, MSK).map((section) => section.key), ["upcoming"]);
  assert.deepEqual(groupLessons([], NOW, MSK), []);
});

test("groupLessons: the device zone's day decides", () => {
  // 00:30 Moscow on the 17th is still the 16th in UTC: tomorrow in Moscow, today on a device in UTC.
  const lessons = [lesson({ id: "after_midnight", startsAt: at(17, 0, 30) })];
  assert.equal(groupLessons(lessons, NOW, MSK)[0]?.key, "upcoming");
  assert.equal(groupLessons(lessons, NOW, UTC)[0]?.key, "today");
});

test("lesson card facts: date, audience, chips", () => {
  assert.equal(lessonDateOf({ startsAt: at(18, 10), createdAt: at(1, 1) }), at(18, 10));
  assert.equal(lessonDateOf({ startsAt: null, createdAt: at(1, 1) }), at(1, 1));
  assert.equal(lessonAudience({ isOpen: false, participantsCount: 1, soloStudentName: "Илья" }), "Илья");
  assert.equal(lessonAudience({ isOpen: false, participantsCount: 0, soloStudentName: null }), null);
  // An open lesson says how many signed up; nobody is named.
  assert.equal(lessonAudience({ isOpen: true, participantsCount: 4, soloStudentName: null }, "записано {n}"), "записано 4");
  assert.equal(lessonAudience({ isOpen: true, participantsCount: 4, soloStudentName: null }), null);
  assert.deepEqual(lessonChips({ failedCount: 0, readyCount: 3, participantsCount: 3 }), { errors: null, selecting: null });
  // A failed participant is not "ready", so the selection chip stays next to the error chip.
  assert.deepEqual(lessonChips({ failedCount: 2, readyCount: 1, participantsCount: 3 }), { errors: 2, selecting: { ready: 1, total: 3 } });
});

test("hasScheduleAdvanced: only a forward move of the open window asks for a re-read", () => {
  const planned = { startsAt: at(16, 13), durationMinutes: 60, status: "PLANNED" as const };
  assert.equal(hasScheduleAdvanced([planned], NOW), false);
  // The lesson opens for work 5 minutes before its start.
  assert.equal(hasScheduleAdvanced([planned], Date.parse(at(16, 12, 54))), false);
  assert.equal(hasScheduleAdvanced([planned], Date.parse(at(16, 12, 55))), true);
  const active = { startsAt: at(16, 11, 30), durationMinutes: 60, status: "ACTIVE" as const };
  assert.equal(hasScheduleAdvanced([active], NOW), false);
  // …and stays open 20 minutes after its end (12:30 + 20 min).
  assert.equal(hasScheduleAdvanced([active], Date.parse(at(16, 12, 31))), false);
  assert.equal(hasScheduleAdvanced([active], Date.parse(at(16, 12, 51))), true);
  // Finished early by the teacher: the schedule still says "running", which is not a move forward.
  assert.equal(hasScheduleAdvanced([{ ...active, status: "FINISHED" as const }], NOW), false);
  // No time — nothing to follow.
  assert.equal(hasScheduleAdvanced([{ startsAt: null, durationMinutes: 60, status: "PLANNED" as const }], NOW), false);
});

test("duration: clamp to 15..240 and step by 5 on the 5-minute grid", () => {
  assert.equal(clampDuration(5), 15);
  assert.equal(clampDuration(999), 240);
  assert.equal(clampDuration(Number.NaN), 60);
  assert.equal(stepDuration(60, 1), 65);
  assert.equal(stepDuration(60, -1), 55);
  assert.equal(stepDuration(15, -1), 15);
  assert.equal(stepDuration(240, 1), 240);
  assert.equal(stepDuration(62, 1), 65);
  assert.equal(stepDuration(62, -1), 60);
});

test("filterTopics / filterByName: case-insensitive substring, empty query keeps everything", () => {
  const topics = [
    { id: "t1", title: "Линейные уравнения" },
    { id: "t2", title: "Логарифмические уравнения" },
    { id: "t3", title: "Производная" },
  ];
  assert.deepEqual(filterTopics(topics, "  УРАВН ").map((topic) => topic.id), ["t1", "t2"]);
  assert.deepEqual(filterTopics(topics, "").length, 3);
  assert.deepEqual(filterTopics(topics, "xyz"), []);
  assert.deepEqual(filterByName([{ name: "Илья Петров" }, { name: "Мария Волкова" }], "вол").map((row) => row.name), ["Мария Волкова"]);
});

test("buildAiLessonInput: trimmed texts, device wall clock → ISO, no topics (the topic is in the comment)", () => {
  const input = buildAiLessonInput(
    {
      title: "  Логарифмы  ",
      durationMinutes: 90,
      startsAt: "2026-11-18T17:00",
      teacherNote: " логарифмы, без стереометрии ",
      studentIds: ["s1"],
      speeds: { s1: 7, s2: 4 },
    },
    MSK,
  );
  assert.deepEqual(input, {
    studentIds: ["s1"],
    title: "Логарифмы",
    durationMinutes: 90,
    startsAt: "2026-11-18T14:00:00.000Z",
    teacherNote: "логарифмы, без стереометрии",
    speeds: { s1: 7 },
  });
  // The same wall clock on a device in UTC is another instant.
  assert.equal(buildAiLessonInput({ title: "", durationMinutes: 60, startsAt: "2026-11-18T17:00", teacherNote: "", studentIds: ["s1"], speeds: {} }, UTC).startsAt, "2026-11-18T17:00:00.000Z");
});

test("buildAiLessonInput: an empty title is left out; a missing time goes out empty (the server answers startsAtRequired, 94 R11)", () => {
  const input = buildAiLessonInput({ title: " ", durationMinutes: 500, startsAt: "", teacherNote: "", studentIds: ["s1"], speeds: {} }, MSK);
  assert.deepEqual(input, { studentIds: ["s1"], durationMinutes: 240, startsAt: "", teacherNote: "", speeds: { s1: null } });
});

test("buildManualLessonInput: skipPlan with the numbers in the order they were picked", () => {
  assert.deepEqual(buildManualLessonInput({ studentId: "s1", durationMinutes: 45, startsAt: "", numberIds: ["n3", "n1"] }, MSK), {
    studentIds: ["s1"],
    durationMinutes: 45,
    startsAt: "",
    teacherNote: "",
    skipPlan: true,
    numberIds: ["n3", "n1"],
  });
});

test("targetQuery: defaults left out; a search looks through everyone", () => {
  assert.deepEqual(targetQuery({ scope: null, q: "", show: null }), {});
  assert.deepEqual(targetQuery({ scope: "all", q: "", show: 60 }), { scope: "all", show: 60 });
  assert.deepEqual(targetQuery({ scope: "favorites", q: "  иль ", show: null }), { q: "иль" });
});

test("toggleId keeps the order of selection", () => {
  assert.deepEqual(toggleId(toggleId(toggleId([], "b"), "a"), "b"), ["a"]);
  assert.deepEqual(toggleId(["a"], "c"), ["a", "c"]);
});

test("composeStatement: inlined statements win only for a loaded topic", () => {
  assert.equal(composeStatement({ conditionsLoaded: true }, { id: "n1", conditionLatex: "$x$" }, { n1: "other" }), "$x$");
  assert.equal(composeStatement({ conditionsLoaded: true }, { id: "n1", conditionLatex: null }, { n1: "other" }), null);
  assert.equal(composeStatement({ conditionsLoaded: false }, { id: "n1", conditionLatex: null }, { n1: "$y$" }), "$y$");
  assert.equal(composeStatement({ conditionsLoaded: false }, { id: "n1", conditionLatex: null }, undefined), null);
});

test("checkedMemberIds: every current member is checked unless the teacher unchecked them", () => {
  const cached = [{ id: "s1" }, { id: "s2" }];
  assert.deepEqual(checkedMemberIds(cached, []), ["s1", "s2"]);
  assert.deepEqual(checkedMemberIds(cached, ["s2"]), ["s1"]);
  // The fresh answer replaces the cached one while the form is open: a new member is checked, a removed
  // one is not sent, the teacher's own uncheck survives.
  const fresh = [{ id: "s2" }, { id: "s3" }];
  assert.deepEqual(checkedMemberIds(fresh, []), ["s2", "s3"]);
  assert.deepEqual(checkedMemberIds(fresh, ["s2"]), ["s3"]);
  assert.deepEqual(checkedMemberIds(fresh, ["s1"]), ["s2", "s3"]);
});

test("currentSpeeds: the current profile speed unless the teacher picked one for this lesson", () => {
  const cached = [{ id: "s1", name: "A", speed: 4 }, { id: "s2", name: "B", speed: null }];
  assert.deepEqual(currentSpeeds(cached, {}), { s1: 4, s2: null });
  // The profile speed changed since the cached answer: the untouched field follows it.
  const fresh = [{ id: "s1", name: "A", speed: 7 }, { id: "s2", name: "B", speed: 3 }, { id: "s3", name: "C", speed: 9 }];
  assert.deepEqual(currentSpeeds(fresh, {}), { s1: 7, s2: 3, s3: 9 });
  // A pick wins, including an explicit "not set"; picks of students no longer listed are dropped.
  assert.deepEqual(currentSpeeds(fresh, { s1: 2, s2: null, gone: 5 }), { s1: 2, s2: null, s3: 9 });
});

// The text diet (glass-over-paper §1a "Dates are short"): «17 нояб., 12:00», no year inside the current one.
test("rowDateTime: a short day and month inside the current year of the device zone, the full date outside it", () => {
  const now = Date.parse("2026-11-24T09:00:00.000Z");
  assert.equal(rowDateTime("2026-11-17T09:00:00.000Z", now, "ru", MSK), "17 нояб., 12:00");
  assert.equal(rowDateTime("2026-09-03T14:30:00.000Z", now, "ru", MSK), "3 сент., 17:30");
  assert.equal(rowDateTime("2026-05-05T06:00:00.000Z", now, "ru", MSK), "5 мая, 09:00");
  assert.equal(rowDateTime("2026-11-17T09:00:00.000Z", now, "en", MSK), "17 Nov, 12:00");
  // The same instant on a device in UTC.
  assert.equal(rowDateTime("2026-11-17T09:00:00.000Z", now, "ru", UTC), "17 нояб., 09:00");
  // Another year: the caption keeps it.
  assert.equal(rowDateTime("2025-11-17T09:00:00.000Z", now, "ru", MSK), "17.11.2025, 12:00");
  // 31 December 22:30 UTC is already 1 January in Moscow, still 2026 in UTC.
  assert.equal(rowDateTime("2026-12-31T22:30:00.000Z", now, "ru", MSK), "01.01.2027, 01:30");
  assert.equal(rowDateTime("2026-12-31T22:30:00.000Z", now, "ru", UTC), "31 дек., 22:30");
});

test("rowDay: the shared short month, null for a missing date", () => {
  assert.equal(rowDay("2026-02-07T09:00:00.000Z", "ru", MSK), "7 февр.");
  assert.equal(rowDay("2026-06-30T09:00:00.000Z", "ru", MSK), "30 июн.");
  assert.equal(rowDay("", "ru", MSK), null);
});
