// Pure rules of the December sync on the student's study side (93-sync-student §2.7, §2.8, S1): the lists of
// «Расписание» (open lessons first, the selected day left out, the «Мои занятия» empty line), the open-lesson
// count of «С чего начать», the bar of a «Мой прогресс» topic and the week card's figures and texts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ScheduleLessonDto, StudentStreak } from "../src/api/types";
import { fixedOffsetZone } from "../src/domain/time-zone";
import { getDictionary } from "../src/i18n/get-dictionary";
import { progressBarParts } from "../src/screens/student/study/home-model";
import { countUpcomingOpenLessons, splitStudentSchedule, studentScheduleLayout } from "../src/screens/student/study/schedule-model";
import { streakTexts, weekFigures } from "../src/screens/student/study/streak-model";

const ru = getDictionary("ru");
const MSK = fixedOffsetZone(180);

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
    boardPdfUntil: null,
    ...patch,
  };
}

const SAT = "2026-12-12";
const SUN = "2026-12-13";

describe("«Расписание»: the lists around the month", () => {
  it("puts the open lessons above the month when there is no lesson of one's own ahead", () => {
    const sections = splitStudentSchedule([lesson({ id: "open-sat" }), lesson({ id: "open-sun", startsAt: "2026-12-13T15:00:00.000Z" })]);
    const layout = studentScheduleLayout(sections, SAT, MSK);
    assert.equal(layout.openFirst, true);
    // «Открытые» are not repeated under the month: only «Мои занятия» stay there.
    assert.deepEqual(
      layout.below.map((list) => list.id),
      ["mine"],
    );
    assert.equal(layout.below[0]?.empty, "studentMine");
  });

  it("keeps both lists under the month while an own lesson is ahead", () => {
    const sections = splitStudentSchedule([lesson({ id: "mine", enrolled: true, signup: "enrolled" }), lesson({ id: "open" })]);
    const layout = studentScheduleLayout(sections, "2026-12-01", MSK);
    assert.equal(layout.openFirst, false);
    assert.deepEqual(
      layout.below.map((list) => [list.id, list.lessons.map((entry) => entry.id), list.hidden]),
      [
        ["mine", ["mine"], 0],
        ["open", ["open"], 0],
      ],
    );
  });

  it("does not put an empty open list on top", () => {
    const layout = studentScheduleLayout(splitStudentSchedule([]), SAT, MSK);
    assert.equal(layout.openFirst, false);
    assert.deepEqual(
      layout.below.map((list) => [list.id, list.empty]),
      [
        ["mine", "studentMine"],
        ["open", "studentOpen"],
      ],
    );
  });

  it("says «впереди своих нет» when the student had lessons of his own, all of them over", () => {
    const sections = splitStudentSchedule([lesson({ id: "past", enrolled: true, signup: "locked", status: "FINISHED" })]);
    assert.equal(studentScheduleLayout(sections, SAT, MSK).below[0]?.empty, "studentMineNoneAhead");
  });

  it("leaves the lessons of the selected day out of the lists under the month", () => {
    const sections = splitStudentSchedule([
      lesson({ id: "mine-sat", enrolled: true, signup: "enrolled" }),
      lesson({ id: "mine-sun", enrolled: true, signup: "enrolled", startsAt: "2026-12-13T15:00:00.000Z" }),
      lesson({ id: "open-sat" }),
    ]);
    const layout = studentScheduleLayout(sections, SAT, MSK);
    const [mine, open] = layout.below;
    assert.deepEqual([mine?.lessons.map((entry) => entry.id), mine?.hidden], [["mine-sun"], 1]);
    // Everything of the list is on the chosen day: the list says so instead of «нет занятий».
    assert.deepEqual([open?.lessons.length, open?.hidden, open?.empty], [0, 1, "belowAllInDay"]);
    // Another day chosen: nothing is left out.
    assert.deepEqual(
      studentScheduleLayout(sections, SUN, MSK).below.map((list) => list.hidden),
      [1, 0],
    );
  });

  it("reads the selected day in the device zone", () => {
    // 23:30 Moscow on Saturday is still Saturday in Moscow, but 15:30 in New York the same Saturday.
    const late = lesson({ id: "late", enrolled: true, signup: "enrolled", startsAt: "2026-12-12T20:30:00.000Z" });
    const sections = splitStudentSchedule([late]);
    assert.equal(studentScheduleLayout(sections, SAT, MSK).below[0]?.hidden, 1);
    assert.equal(studentScheduleLayout(sections, SUN, fixedOffsetZone(240)).below[0]?.hidden, 1);
  });
});

describe("«С чего начать»: open lessons ahead", () => {
  const now = Date.parse("2026-12-12T12:00:00.000Z");

  it("counts the open lessons ahead the student is not in", () => {
    const lessons = [
      lesson({ id: "ahead" }),
      lesson({ id: "ahead-full", signup: "full" }),
      lesson({ id: "mine", enrolled: true, signup: "enrolled" }),
      lesson({ id: "individual", isOpen: false, signup: null }),
      lesson({ id: "started", startsAt: "2026-12-12T11:00:00.000Z", status: "ACTIVE", signup: "request" }),
    ];
    assert.equal(countUpcomingOpenLessons(lessons, now), 2);
  });

  it("counts a lesson that starts exactly now", () => {
    assert.equal(countUpcomingOpenLessons([lesson({ id: "now", startsAt: "2026-12-12T12:00:00.000Z" })], now), 1);
    assert.equal(countUpcomingOpenLessons([], now), 0);
  });
});

describe("«Мой прогресс»: the bar of a topic", () => {
  it("is the site's shares with the unmarked rest as the track", () => {
    assert.deepEqual(progressBarParts({ green: 1, yellow: 1, red: 2, none: 4, total: 8 }), { green: 12.5, yellow: 12.5, red: 25, none: 50 });
    const tiny = progressBarParts({ green: 0, yellow: 0, red: 1, none: 199, total: 200 });
    assert.deepEqual([tiny.red, tiny.none], [2, 98]);
    assert.deepEqual(progressBarParts({ green: 0, yellow: 0, red: 0, none: 0, total: 0 }), { green: 0, yellow: 0, red: 0, none: 100 });
  });

  it("never has a negative track when the minimum shares fill the bar", () => {
    const crowded = progressBarParts({ green: 98, yellow: 1, red: 1, none: 0, total: 100 });
    assert.ok(crowded.none >= 0);
    assert.ok(Math.abs(crowded.green + crowded.yellow + crowded.red + crowded.none - 100) < 1e-9);
  });
});

describe("the week card (§2.7)", () => {
  function streak(patch: Partial<StudentStreak>): StudentStreak {
    return {
      currentStreak: 0,
      bestStreak: 0,
      solvedToday: 0,
      solvedThisWeek: 0,
      mistakesThisWeek: 0,
      activeDaysThisWeek: 0,
      dailyActivity: [],
      ...patch,
    };
  }

  it("splits the week into «решено» (green) and «с ошибками»", () => {
    assert.deepEqual(weekFigures(streak({ solvedThisWeek: 7, mistakesThisWeek: 2 })), { solved: 5, mistakes: 2 });
    // Mistakes are part of the closed numbers: never more than them.
    assert.deepEqual(weekFigures(streak({ solvedThisWeek: 1, mistakesThisWeek: 3 })), { solved: 0, mistakes: 1 });
    assert.deepEqual(weekFigures(streak({ solvedThisWeek: 4 })), { solved: 4, mistakes: 0 });
  });

  it("says the site's week sentence", () => {
    const weekly = ru.student.weekly;
    assert.equal(streakTexts(streak({}), weekly, "ru").weekSummary, "За 7 дней ни одного номера");
    assert.equal(streakTexts(streak({ solvedThisWeek: 5 }), weekly, "ru").weekSummary, "За 7 дней решено 5");
    assert.equal(
      streakTexts(streak({ solvedThisWeek: 5, mistakesThisWeek: 2 }), weekly, "ru").weekSummary,
      "За 7 дней решено 3, с ошибками 2",
    );
  });

  it("shows the always-on line while nothing is closed today, the goal otherwise", () => {
    const weekly = ru.student.weekly;
    assert.equal(streakTexts(streak({ currentStreak: 3 }), weekly, "ru").todayAction, weekly.keepAlive);
    assert.equal(streakTexts(streak({}), weekly, "ru").todayAction, weekly.igniteToday);
    assert.equal(streakTexts(streak({ currentStreak: 3, solvedToday: 1, solvedThisWeek: 1 }), weekly, "ru").todayAction, null);
  });
});
