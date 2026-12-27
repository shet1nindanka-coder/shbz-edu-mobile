// Pure rules of the December syncs on the student's study side (93-sync-student §2.7, §2.8, S1; 97-sync-student-shell §2.6):
// the one list of «Расписание» in its seven cases, the open-lesson
// count of «С чего начать», the bar of a «Мой прогресс» topic and the week card's figures and texts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ScheduleLessonDto, StudentStreak } from "../src/api/types";
import { fixedOffsetZone } from "../src/domain/time-zone";
import { getDictionary } from "../src/i18n/get-dictionary";
import { HOME_TAB, progressBarParts, progressReturn } from "../src/screens/student/study/home-model";
import { countUpcomingOpenLessons, opensFirst, splitStudentSchedule, studentScheduleLayout } from "../src/screens/student/study/schedule-model";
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
    callSeatsShort: false,
    boardPdfUntil: null,
    manage: null,
    ...patch,
  };
}

const SAT = "2026-12-12";
const OTHER_HINT = ru.schedule.sections.canSignUpHint;
const SUN = "2026-12-13";

describe("«Расписание»: the one list of the lessons ahead (97-sync-student-shell §2.6)", () => {
  const texts = ru.schedule.sections;
  const own = (patch: Partial<ScheduleLessonDto> & { id: string }) => lesson({ enrolled: true, signup: "enrolled", ...patch });
  const layoutOf = (lessons: ScheduleLessonDto[], selected: string, options: { nextUpShown?: boolean; zone?: ReturnType<typeof fixedOffsetZone> } = {}) =>
    studentScheduleLayout(splitStudentSchedule(lessons), selected, options.zone ?? MSK, { nextUpShown: options.nextUpShown ?? true, texts });
  /** The rows of both parts: ids of lessons, «day» for the day that is open beside the list. */
  const ids = (layout: ReturnType<typeof layoutOf>) =>
    layout.list ? [...layout.list.own, ...layout.list.other].map((row) => (row.kind === "lesson" ? row.lesson.id : "day")) : null;

  it("own ahead, others ahead: one list, own first, both parts titled", () => {
    const layout = layoutOf([lesson({ id: "open" }), own({ id: "mine", startsAt: "2026-12-13T15:00:00.000Z" })], "2026-12-01");
    assert.equal(layout.openFirst, false);
    assert.deepEqual(ids(layout), ["mine", "open"]);
    assert.deepEqual(layout.parts, { own: "Мои занятия", other: "Можно записаться", otherHint: OTHER_HINT });
  });

  it("only own ahead: one list without a title", () => {
    const layout = layoutOf([own({ id: "mine" })], "2026-12-01");
    assert.equal(layout.openFirst, false);
    assert.deepEqual(ids(layout), ["mine"]);
    assert.equal(layout.parts.own, null);
  });

  it("no own ahead: the open ones stand above the month, whole — the chosen day included", () => {
    const layout = layoutOf([lesson({ id: "open-sat" }), lesson({ id: "open-sun", startsAt: "2026-12-13T15:00:00.000Z" })], SAT);
    assert.equal(layout.openFirst, true);
    assert.deepEqual(ids(layout), ["open-sat", "open-sun"]);
    assert.equal(layout.parts.other, "Можно записаться");
    // His own lessons that are over do not count as ahead.
    assert.equal(layoutOf([own({ id: "past", signup: "locked", status: "FINISHED" }), lesson({ id: "open" })], SAT).openFirst, true);
  });

  it("nothing to sign up for among the others: «Открытые занятия»", () => {
    const layout = layoutOf([own({ id: "mine" }), lesson({ id: "no", status: "ACTIVE", signup: "declined" })], "2026-12-01");
    assert.deepEqual(layout.parts, { own: "Мои занятия", other: "Открытые занятия", otherHint: null });
  });

  // Left out without a word, the lessons of the chosen day were taken for cancelled by five people of ten (26.12.2026).
  it("the lessons of the chosen day are one row that names it, in its place by time; the titles do not change with it", () => {
    const lessons = [
      own({ id: "mine-sat" }),
      own({ id: "mine-sat-2", startsAt: "2026-12-12T17:00:00.000Z" }),
      own({ id: "mine-sun", startsAt: "2026-12-13T15:00:00.000Z" }),
      lesson({ id: "open-sat" }),
    ];
    const layout = layoutOf(lessons, SAT);
    assert.deepEqual(ids(layout), ["day", "mine-sun", "day"]);
    assert.deepEqual(layout.list?.own[0], { kind: "day", dayKey: SAT, startsAt: "2026-12-12T15:00:00.000Z", count: 2 });
    assert.equal(layout.parts.own, "Мои занятия");
    assert.deepEqual(ids(layoutOf(lessons, SUN)), ["mine-sat", "mine-sat-2", "day", "open-sat"]);
    assert.deepEqual(ids(layoutOf(lessons, "2026-12-14")), ["mine-sat", "mine-sat-2", "mine-sun", "open-sat"]);
  });

  it("everything ahead is on the chosen day: both parts stay, with that row alone", () => {
    const layout = layoutOf([own({ id: "mine" }), lesson({ id: "open" })], SAT, { nextUpShown: false });
    assert.deepEqual([ids(layout), layout.empty], [["day", "day"], false]);
    assert.deepEqual(layout.parts, { own: "Мои занятия", other: "Можно записаться", otherHint: OTHER_HINT });
  });

  it("the place of the list is held for the visit: signing up does not send it under the month", () => {
    const signedUp = [own({ id: "mine" }), lesson({ id: "open", startsAt: "2026-12-13T15:00:00.000Z" })];
    const sections = splitStudentSchedule(signedUp);
    const held = studentScheduleLayout(sections, SAT, MSK, { nextUpShown: false, openFirst: true, texts });
    assert.equal(held.openFirst, true);
    // Above the month it is whole, the chosen day included.
    assert.deepEqual(ids(held), ["mine", "open"]);
    assert.equal(opensFirst(sections), false);
  });

  // Саша, round 7: with no lesson of his own ahead the two of today stood on an upright iPad twice, under the day and beside it.
  it("beside the day the list leaves it out wherever it begins", () => {
    const sections = splitStudentSchedule([lesson({ id: "open" }), lesson({ id: "later", startsAt: "2026-12-13T15:00:00.000Z" })]);
    const beside = studentScheduleLayout(sections, SAT, MSK, { nextUpShown: false, beside: true, texts });
    assert.equal(beside.openFirst, true);
    assert.deepEqual(ids(beside), ["day", "later"]);
  });

  it("only full lessons ahead are as good as none", () => {
    const layout = layoutOf([lesson({ id: "full", signup: "full" })], SAT, { nextUpShown: false });
    assert.deepEqual([layout.openFirst, layout.list, layout.empty], [false, null, true]);
  });

  it("nothing ahead is said once: by the card on top, or — without one — by the page", () => {
    const past = own({ id: "past", signup: "locked", status: "FINISHED" });
    for (const lessons of [[], [past]]) {
      const shown = layoutOf(lessons, SAT, { nextUpShown: true });
      assert.deepEqual([shown.openFirst, shown.list, shown.empty], [false, null, false]);
      const alone = layoutOf(lessons, SAT, { nextUpShown: false });
      assert.deepEqual([alone.openFirst, alone.list, alone.empty], [false, null, true]);
    }
  });

  it("reads the chosen day in the device zone", () => {
    // 23:30 Moscow on Saturday is Sunday four hours east of UTC.
    const late = own({ id: "late", startsAt: "2026-12-12T20:30:00.000Z" });
    assert.deepEqual(ids(layoutOf([late], SAT)), ["day"]);
    assert.deepEqual(ids(layoutOf([late], SUN, { zone: fixedOffsetZone(240) })), ["day"]);
    assert.deepEqual(ids(layoutOf([late], SAT, { zone: fixedOffsetZone(240) })), ["late"]);
  });
});

describe("«С чего начать»: open lessons to press for", () => {
  // Testers, 26.12.2026: 9 on the overview, 11 in the list it leads to, two of them «Мест нет».
  it("is the number of rows of «Можно записаться» with a button behind them", () => {
    const lessons = [
      lesson({ id: "ahead" }),
      lesson({ id: "ahead-full", signup: "full" }),
      lesson({ id: "mine", enrolled: true, signup: "enrolled" }),
      lesson({ id: "individual", isOpen: false, signup: null }),
      lesson({ id: "started", startsAt: "2026-12-12T11:00:00.000Z", status: "ACTIVE", signup: "request" }),
      lesson({ id: "declined", startsAt: "2026-12-12T11:00:00.000Z", status: "ACTIVE", signup: "declined" }),
      lesson({ id: "past", status: "FINISHED", signup: "closed" }),
    ];
    assert.equal(countUpcomingOpenLessons(lessons), 2);
    assert.equal(countUpcomingOpenLessons([]), 0);
  });
});

describe("«Мой прогресс»: the way back from a number", () => {
  it("finds the sheet of the topic again when the overview is in front", () => {
    assert.equal(progressReturn(null, HOME_TAB), null);
    // The page of the number is on its way, then over the overview, then gone.
    assert.equal(progressReturn("leaving", HOME_TAB), "leaving");
    assert.equal(progressReturn("leaving", null), "over");
    assert.equal(progressReturn("over", null), "over");
    assert.equal(progressReturn("over", HOME_TAB), "back");
  });

  it("forgets it when the student has gone to another section", () => {
    assert.equal(progressReturn("over", "homeworks"), null);
    assert.equal(progressReturn("leaving", "deadlines"), null);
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
