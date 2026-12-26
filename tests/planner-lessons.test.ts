// Lessons list: pure rules (05 §1.1; 93-sync-lessons §2.4). «Новое занятие»: tests/planner-new-lesson.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import type { LessonListItem } from "@/api/types";
import { mskDate } from "@/domain/moscow-time";
import { fixedOffsetZone } from "@/domain/time-zone";
import {
  groupLessons,
  hasOnlyPast,
  hasScheduleAdvanced,
  lessonDateOf,
  lessonListQuery,
  nextOnlyPast,
  openedLesson,
  pastPortion,
  todayHalf,
} from "@/screens/planner/lessons/lessons-list-logic";
import { checkedMemberIds } from "@/screens/planner/lessons/new-lesson-logic";

const at = (day: number, hour: number, minute = 0) => mskDate({ year: 2026, month: 11, day, hour, minute }).toISOString();
const NOW = Date.parse(at(16, 12));
// Days and times are the device's own (92 R16/R20); the tests pin the device to Moscow (UTC+3) or to UTC.
const MSK = fixedOffsetZone(180);
const UTC = fixedOffsetZone(0);

function lesson(patch: Partial<LessonListItem> & { id: string }): LessonListItem {
  return {
    title: patch.id,
    autoTitle: false,
    nameNearTime: patch.id,
    status: "PLANNED",
    durationMinutes: 60,
    createdAt: at(10, 9),
    startsAt: null,
    soloStudentName: null,
    isOpen: false,
    hasTeacher: true,
    leaders: [],
    participantsCount: 1,
    readyCount: 1,
    failedCount: 0,
    pendingCount: 0,
    manage: { canDelete: true, leave: null, primaryName: "Анна Петрова", hasNumbers: true },
    boardPdfUntil: null,
    ...patch,
  };
}

test("groupLessons: «Без времени» first (newest first), today by the device day, upcoming ascending, past descending", () => {
  const sections = groupLessons(
    [
      lesson({ id: "past_old", status: "FINISHED", startsAt: at(1, 17) }),
      lesson({ id: "today_late", status: "PLANNED", startsAt: at(16, 23, 30) }),
      lesson({ id: "upcoming_far", startsAt: at(20, 16) }),
      lesson({ id: "today_finished", status: "FINISHED", startsAt: at(16, 0, 5) }),
      lesson({ id: "past_new", status: "FINISHED", startsAt: at(12, 17) }),
      lesson({ id: "upcoming_near", startsAt: at(17, 16) }),
      // Without a time and never finished: «Без времени», whatever day it was created — even today.
      lesson({ id: "untimed_old", createdAt: at(9, 10) }),
      lesson({ id: "untimed_new", createdAt: at(16, 9) }),
      lesson({ id: "untimed_running", status: "ACTIVE", createdAt: at(12, 9) }),
      // Finished without a time (a legacy lesson): placed by its creation day.
      lesson({ id: "untimed_finished_today", status: "FINISHED", createdAt: at(16, 8) }),
      lesson({ id: "untimed_finished_old", status: "FINISHED", createdAt: at(5, 8) }),
    ],
    NOW,
    MSK,
  );
  assert.deepEqual(
    sections.map((section) => [section.key, section.lessons.map((item) => item.id)]),
    [
      ["untimed", ["untimed_new", "untimed_running", "untimed_old"]],
      // What is still ahead comes before what is over, of which the last one is the first.
      ["today", ["today_late", "untimed_finished_today", "today_finished"]],
      ["upcoming", ["upcoming_near", "upcoming_far"]],
      ["past", ["past_new", "untimed_finished_old", "past_old"]],
    ],
  );
  assert.deepEqual(groupLessons([lesson({ id: "only", startsAt: at(18, 10) })], NOW, MSK).map((section) => section.key), ["upcoming"]);
  assert.deepEqual(groupLessons([], NOW, MSK), []);
});

test("today begins with the lesson that is on, then what is ahead, then what is over (test people, round 4)", () => {
  const today = [
    lesson({ id: "12:30", status: "FINISHED", startsAt: at(16, 9, 30) }),
    lesson({ id: "13:30", status: "FINISHED", startsAt: at(16, 10, 30) }),
    lesson({ id: "running", status: "ACTIVE", startsAt: at(16, 11, 45) }),
    lesson({ id: "17:40", startsAt: at(16, 17, 40) }),
    lesson({ id: "21:00", startsAt: at(16, 21) }),
  ];
  const [untimed, day, later] = groupLessons([lesson({ id: "later", startsAt: at(18, 10) }), ...today, lesson({ id: "untimed" })], NOW, MSK);
  assert.deepEqual(day?.lessons.map((item) => item.id), ["running", "17:40", "21:00", "13:30", "12:30"]);
  assert.deepEqual([untimed?.key, later?.key], ["untimed", "upcoming"]);
  assert.deepEqual(day?.lessons.map((item) => todayHalf(item, NOW)), ["ahead", "ahead", "ahead", "over", "over"]);
});

test("today is told by the clock: the answer may be hours old when the phone is taken out again", () => {
  // Read at noon: 11:45 was on, 13:00 and 15:30 were ahead. It is 15:40 now.
  const read = [
    lesson({ id: "11:45", status: "ACTIVE", startsAt: at(16, 11, 45) }),
    lesson({ id: "13:00", startsAt: at(16, 13) }),
    lesson({ id: "15:30", startsAt: at(16, 15, 30) }),
  ];
  const later = Date.parse(at(16, 15, 40));
  const [day] = groupLessons(read, later, MSK);
  assert.deepEqual(day?.lessons.map((item) => item.id), ["15:30", "13:00", "11:45"]);
  assert.deepEqual(day?.lessons.map((item) => todayHalf(item, later)), ["ahead", "over", "over"]);
  // Finished by the teacher before its time: by the clock alone it would still be on.
  assert.equal(todayHalf(lesson({ id: "early", status: "FINISHED", startsAt: at(16, 15, 30) }), later), "over");
});

test("openedLesson: the panel of a tablet opens on the running lesson, else the next with a time, else the first row", () => {
  const untimed = lesson({ id: "untimed" });
  const running = lesson({ id: "running", status: "ACTIVE", startsAt: at(16, 11, 45) });
  const next = lesson({ id: "next", startsAt: at(16, 17) });
  const over = lesson({ id: "over", status: "FINISHED", startsAt: at(16, 9) });
  assert.equal(openedLesson([untimed, running, next, over], NOW)?.id, "running");
  assert.equal(openedLesson([untimed, next, over], NOW)?.id, "next");
  assert.equal(openedLesson([untimed, over], NOW)?.id, "untimed");
  assert.equal(openedLesson([], NOW), null);
});

test("groupLessons: the device zone's day decides", () => {
  // 00:30 Moscow on the 17th is still the 16th in UTC: tomorrow in Moscow, today on a device in UTC.
  const lessons = [lesson({ id: "after_midnight", startsAt: at(17, 0, 30) })];
  assert.equal(groupLessons(lessons, NOW, MSK)[0]?.key, "upcoming");
  assert.equal(groupLessons(lessons, NOW, UTC)[0]?.key, "today");
});

test("the date of a lesson is its start, else its creation", () => {
  assert.equal(lessonDateOf({ startsAt: at(18, 10), createdAt: at(1, 1) }), at(18, 10));
  assert.equal(lessonDateOf({ startsAt: null, createdAt: at(1, 1) }), at(1, 1));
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

test("the past lessons are asked for only when their section is open (owner 23.12.2026)", () => {
  assert.deepEqual(lessonListQuery({ upcoming: 30, past: 0 }), { upcoming: 30 });
  assert.deepEqual(lessonListQuery({ upcoming: 60, past: 30 }), { upcoming: 60, past: 30 });
  // Folded at first; what the teacher has chosen stays, folded again included.
  assert.equal(pastPortion(null, false, true), 0);
  assert.equal(pastPortion(60, false, false), 60);
  assert.equal(pastPortion(0, true, true), 0);
  // A tablet with nothing but past lessons opens them by itself: its second panel must not be empty.
  assert.equal(pastPortion(null, true, true), 30);
  assert.equal(pastPortion(null, true, false), 0);
  assert.equal(hasOnlyPast([], 4), true);
  assert.equal(hasOnlyPast([], 0), false);
  const now = groupLessons([lesson({ id: "today", startsAt: at(16, 15) })], NOW, MSK);
  assert.equal(hasOnlyPast(now, 4), false);
  assert.equal(hasOnlyPast(groupLessons([lesson({ id: "past", status: "FINISHED", startsAt: at(2, 15) })], NOW, MSK), 4), true);
});

test("a lesson that runs over midnight heads the coming ones", () => {
  // 00:15 on the 17th: the lesson of 23:30 still runs.
  const night = Date.parse(at(17, 0, 15));
  const lessons = [lesson({ id: "next_week", startsAt: at(24, 16) }), lesson({ id: "running", status: "ACTIVE", startsAt: at(16, 23, 30), durationMinutes: 90 })];
  const sections = groupLessons(lessons, night, MSK);
  assert.deepEqual(sections.map((section) => [section.key, section.lessons.map((item) => item.id)]), [["upcoming", ["running", "next_week"]]]);
});

test("the past of a tablet opens by itself once: a running lesson among the past ones does not fold it again", () => {
  const night = Date.parse(at(17, 0, 15));
  const running = lesson({ id: "running", status: "ACTIVE", startsAt: at(16, 23, 30), durationMinutes: 90 });
  // The site's server: a lesson that began before today is a past one, whether it is over or not.
  const answers = (past: boolean) => ({ sections: groupLessons(past ? [running] : [], night, MSK), pastTotal: 1 });
  // The renders of the screen, both answers cached: the section opens and nothing changes any more.
  let onlyPast = false;
  let changes = 0;
  for (let render = 0; render < 10; render += 1) {
    const shown = pastPortion(null, true, onlyPast);
    const next = nextOnlyPast(onlyPast, shown === 0 ? answers(false) : null);
    if (next !== onlyPast) changes += 1;
    onlyPast = next;
  }
  assert.deepEqual([onlyPast, changes], [true, 1]);
  // An answer without the past ones decides both ways: a lesson has been composed meanwhile.
  assert.equal(nextOnlyPast(true, { sections: groupLessons([lesson({ id: "new", startsAt: at(18, 10) })], night, MSK), pastTotal: 1 }), false);
  assert.equal(nextOnlyPast(false, { sections: [], pastTotal: 0 }), false);
});
