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
import { getDictionary } from "../src/i18n/get-dictionary";
import { GALLERY_COLLAPSED_LIMIT, collapseGallery } from "../src/screens/student/work/logic";
import { keepTogether } from "../src/domain/keep-together";
import {
  boardPdfNote,
  bucketByDay,
  buildScheduleWeeks,
  cancelBlockedReason,
  clashingLessons,
  fewSeatsLeft,
  isGreenBadge,
  joinFacts,
  lessonActions,
  lessonBadge,
  lessonEnd,
  lessonMeta,
  lessonRowFacts,
  monthOf,
  monthOfDayKey,
  nearestEventDay,
  ownStateOf,
  relativeDay,
  rowBadge,
  shiftScheduleMonth,
  splitStudentSchedule,
  teachersLine,
  topicsBeyondTitle,
} from "../src/screens/student/study/schedule-model";

const ru = getDictionary("ru");
const card = { ...ru.schedule.card, individual: "Индивидуальное" };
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
    assert.equal(note("2026-12-12T17:29:00.000Z"), "boardPdfLater");
    assert.equal(note("2026-12-12T17:30:00.000Z"), "boardPdfNone");
    assert.equal(note("2026-12-14T17:30:00.000Z", { boardPdfUntil: "2026-12-19T17:30:00.000Z" }), null);
    assert.equal(note("2026-12-12T17:29:00.000Z", { enrolled: false, signup: "closed" }), null);
    assert.equal(note("2026-12-12T15:30:00.000Z", { status: "ACTIVE" }), null);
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
    // An own lesson does not clash with itself.
    assert.deepEqual(clashingLessons(lessons[1]!, lessons).map((entry) => entry.id), []);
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

  // The spaces that hold a fact together are not the ones a sentence is typed with.
  const plain = (text: string) => text.replaceAll("\u00a0", " ");

  it("shows the seats of an open lesson, and «Осталось мест» when three or fewer are left for a student not in yet", () => {
    assert.equal(plain(lessonMeta(lesson({ id: "a" }), card)), "Ведёт Анна Смирнова · Занято 4 из 10");
    assert.equal(plain(lessonMeta(lesson({ id: "b", capacity: null, taken: 7 }), card)), "Ведёт Анна Смирнова · Записано: 7");
    assert.equal(plain(lessonMeta(lesson({ id: "c", taken: 8 }), card)), "Ведёт Анна Смирнова · Осталось мест: 2");
    assert.equal(plain(lessonMeta(lesson({ id: "d", taken: 8, enrolled: true }), card)), "Ведёт Анна Смирнова · Занято 8 из 10");
    assert.equal(lessonMeta(lesson({ id: "e", isOpen: false }), card), "Ведёт Анна Смирнова");
    assert.equal(fewSeatsLeft(lesson({ id: "f", taken: 10 })), null);
    assert.equal(fewSeatsLeft(lesson({ id: "g", taken: 7 })), 3);
    assert.equal(fewSeatsLeft(lesson({ id: "h", taken: 6 })), null);
  });

  it("a lesson that is over offers no seats: «Занято», not «Осталось мест»", () => {
    const over = lesson({ id: "a", taken: 8, status: "FINISHED", signup: "closed" });
    assert.equal(fewSeatsLeft(over), null);
    assert.equal(plain(lessonMeta(over, card)), "Ведёт Анна Смирнова · Занято 8 из 10");
  });

  it("a row says every fact once: the state in words, the seats as a figure unless the words say them", () => {
    // Under «Мои занятия», where the title says whose lesson it is.
    const facts = (patch: Partial<ScheduleLessonDto>) => {
      const { lead, caption, seats } = lessonRowFacts(lesson({ id: "x", ...patch }), card, { ownSaid: true });
      return [lead ? plain(lead.text) : null, plain(caption), seats ? `${seats.taken}/${seats.capacity}` : null];
    };
    const who = "Ведёт Анна Смирнова";
    assert.deepEqual(facts({}), [null, who, "4/10"]);
    assert.deepEqual(facts({ status: "ACTIVE", signup: "request" }), ["Идёт сейчас", who, "4/10"]);
    assert.deepEqual(facts({ taken: 10, signup: "full" }), ["Мест нет", who, null]);
    assert.deepEqual(facts({ taken: 8 }), ["Осталось мест: 2", who, null]);
    // One who is in already, or came too late, needs no call to hurry.
    assert.deepEqual(facts({ taken: 8, enrolled: true, signup: "enrolled" }), [null, who, "8/10"]);
    assert.deepEqual(facts({ taken: 8, status: "FINISHED", signup: "closed" }), [null, who, "8/10"]);
    assert.deepEqual(facts({ capacity: null, taken: 2, teacherNames: [], hasTeacher: false }), [null, "Ведущий пока не назначен · Записано: 2", null]);
    assert.deepEqual(facts({ isOpen: false, enrolled: true, signup: null }), [null, `Индивидуальное · ${who}`, null]);
    assert.deepEqual(facts({ isOpen: false, enrolled: true, signup: null, nameNearTime: "Индивидуальное · Дроби" }), [null, who, null]);
    assert.equal(lessonRowFacts(lesson({ id: "y", status: "ACTIVE" }), card).lead?.green, false);
  });

  it("an own lesson says so itself wherever no title does: the panel of the day, a list of own lessons alone", () => {
    const facts = (patch: Partial<ScheduleLessonDto>) => {
      const { lead, caption } = lessonRowFacts(lesson({ id: "x", ...patch }), card);
      return [lead ? plain(lead.text) : null, lead?.green ?? null, plain(caption)];
    };
    const who = "Ведёт Анна Смирнова";
    assert.deepEqual(facts({ enrolled: true, signup: "enrolled" }), ["Ты в списке", true, who]);
    assert.deepEqual(facts({ enrolled: true, isOpen: false, signup: null }), ["Назначено учителем", true, who]);
    // Beside a running lesson it follows the state, in the same line.
    assert.deepEqual(facts({ enrolled: true, signup: "locked", status: "ACTIVE" }), ["Идёт сейчас · Ты в списке", true, who]);
    // A lesson that is over is muted as a whole.
    assert.deepEqual(facts({ enrolled: true, signup: "closed", status: "FINISHED" }), ["Ты в списке", false, who]);
    assert.deepEqual(facts({}), [null, null, who]);
    assert.equal(ownStateOf({ enrolled: false, isOpen: true }), null);
  });

  it("the only leader goes to the next line whole", () => {
    assert.equal(lessonRowFacts(lesson({ id: "x" }), card).caption, "Ведёт\u00a0Анна\u00a0Смирнова");
    const long = lesson({ id: "y", teacherNames: ["Александра Константинопольская"] });
    assert.equal(lessonRowFacts(long, card).caption, "Ведёт Александра Константинопольская");
  });

  it("a caption breaks between its facts, not inside them", () => {
    assert.equal(joinFacts(["Ведёт Анна", null, keepTogether("Занято 4 из 10")]), "Ведёт Анна\u00a0· Занято\u00a04\u00a0из\u00a010");
  });

  it("names the topics only when the title does not", () => {
    assert.deepEqual(topicsBeyondTitle("Индивидуальное · Квадратные функции", ["Квадратные функции"]), []);
    assert.deepEqual(topicsBeyondTitle("Математика, суббота 18:00", ["Логарифмы"]), ["Логарифмы"]);
    assert.deepEqual(topicsBeyondTitle("Индивидуальное · Логарифмы", ["Логарифмы", "Производная"]), ["Логарифмы", "Производная"]);
    assert.deepEqual(topicsBeyondTitle("Математика", []), []);
  });

  it("ends by the schedule", () => {
    assert.equal(lessonEnd(lesson({ id: "a" })).toISOString(), "2026-12-12T16:30:00.000Z");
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
    assert.deepEqual(cell("2026-12-04"), { key: "2026-12-04", day: 4, isToday: false, lessons: 1, ownLesson: false, deadlines: 1, incomplete: false });
    assert.equal(cell("2026-12-12")?.ownLesson, true);
    assert.equal(cell("2026-12-12")?.lessons, 2);
    assert.equal(cell("2026-12-20")?.incomplete, true);
    assert.equal(cell("2026-12-08")?.isToday, true);
    assert.equal(cell("2026-12-09")?.lessons, 0);
  });

  it("offers the nearest day with something on it, not before today", () => {
    assert.equal(nearestEventDay(lessonsByDay, deadlinesByDay, "2026-12-08"), "2026-12-12");
    assert.equal(nearestEventDay(lessonsByDay, deadlinesByDay, "2026-12-04"), "2026-12-04");
    assert.equal(nearestEventDay(lessonsByDay, deadlinesByDay, "2026-12-21"), null);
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
