// Ported from the site (tests/schedule-view.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMonthWeeks,
  calendarKeyTarget,
  countdownParts,
  dayKeyOf,
  dayOffset,
  lessonPhase,
  lessonTopicTitles,
  nearestDayKey,
  nextScheduleChangeAt,
  pickFollowingLesson,
  pickNextDeadline,
  pickNextLesson,
  withoutSelectedDay
} from "@/domain/schedule-view";
import { fixedOffsetZone } from "@/domain/time-zone";

const MSK = fixedOffsetZone(180);
const START = Date.UTC(2026, 11, 2, 15, 0); // 18:00 по Москве
const MIN = 60_000;

function lesson(overrides: Partial<{ startsAt: string; durationMinutes: number; status: string; openForWork: boolean; id: string }> = {}) {
  return {
    id: "a",
    startsAt: new Date(START).toISOString(),
    durationMinutes: 90,
    status: "PLANNED",
    openForWork: false,
    ...overrides
  };
}

test("buildMonthWeeks: недели с понедельника, без дней соседних месяцев", () => {
  // Декабрь 2026 начинается во вторник и занимает пять недель.
  const december = buildMonthWeeks(2026, 11);

  assert.equal(december.length, 5);
  assert.deepEqual(december[0], [null, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(december[4], [28, 29, 30, 31, null, null, null]);
  // Февраль 2027 начинается в понедельник и ложится ровно в четыре недели.
  assert.equal(buildMonthWeeks(2027, 1).length, 4);
  // Август 2026 начинается в субботу — шесть недель.
  assert.equal(buildMonthWeeks(2026, 7).length, 6);
  assert.equal(dayKeyOf(2026, 11, 2), "2026-12-02");
});

test("nearestDayKey: ближайший день с событиями не раньше заданного", () => {
  const keys = ["2026-12-10", "2026-11-30", "2026-12-04"];

  assert.equal(nearestDayKey(keys, "2026-12-02"), "2026-12-04");
  assert.equal(nearestDayKey(keys, "2026-12-04"), "2026-12-04");
  assert.equal(nearestDayKey(keys, "2026-12-11"), null);
});

test("dayOffset считает дни в поясе пользователя", () => {
  const now = new Date(Date.UTC(2026, 11, 2, 20, 30)); // 23:30 по Москве

  // Через час в Москве уже завтра, во Владивостоке «сейчас» и так было завтра.
  assert.equal(dayOffset(new Date(now.getTime() + 60 * MIN), now, MSK), 1);
  assert.equal(dayOffset(new Date(now.getTime() + 60 * MIN), now, fixedOffsetZone(600)), 0);
});

test("lessonPhase: вход за 5 минут до начала, досдача 20 минут после конца", () => {
  const item = lesson();
  const end = START + 90 * MIN;

  assert.equal(lessonPhase(item, START - 6 * MIN), "upcoming");
  assert.equal(lessonPhase(item, START - 5 * MIN), "entry");
  assert.equal(lessonPhase(item, START), "live");
  assert.equal(lessonPhase(item, end - 1), "live");
  // Часы браузера ушли за конец, а сервер ещё не пересобрал расписание: идёт досдача.
  assert.equal(lessonPhase(item, end + 19 * MIN), "overtime");
  assert.equal(lessonPhase(item, end + 20 * MIN), null);
});

test("lessonPhase: досрочно завершённый урок закрыт сразу, урок в досдаче — открыт", () => {
  const finishedEarly = lesson({ status: "FINISHED", openForWork: false });
  const overtime = lesson({ status: "FINISHED", openForWork: true });

  assert.equal(lessonPhase(finishedEarly, START + 30 * MIN), null);
  assert.equal(lessonPhase(overtime, START + 95 * MIN), "overtime");
});

test("pickNextLesson: идущий урок важнее досдачи, досдача — важнее будущего", () => {
  const overtime = lesson({ id: "overtime", startsAt: new Date(START - 100 * MIN).toISOString(), status: "FINISHED", openForWork: true });
  const live = lesson({ id: "live", startsAt: new Date(START - 5 * MIN).toISOString(), status: "ACTIVE", openForWork: true });
  const later = lesson({ id: "later", startsAt: new Date(START + 300 * MIN).toISOString() });
  const closed = lesson({ id: "closed", startsAt: new Date(START - 3000 * MIN).toISOString(), status: "FINISHED" });

  assert.equal(pickNextLesson([later, overtime, live, closed], START)?.lesson.id, "live");
  assert.deepEqual(
    [pickNextLesson([later, overtime, closed], START)?.lesson.id, pickNextLesson([later, overtime, closed], START)?.phase],
    ["overtime", "overtime"]
  );
  assert.equal(pickNextLesson([later, closed], START)?.phase, "upcoming");
  assert.equal(pickNextLesson([closed], START), null);
});

test("countdownParts: дни, часы и минуты, минуты округляются вверх", () => {
  assert.deepEqual(countdownParts(2 * 60 * MIN + 14 * MIN + 1), { days: 0, hours: 2, minutes: 15 });
  assert.deepEqual(countdownParts(26 * 60 * MIN), { days: 1, hours: 2, minutes: 0 });
  assert.deepEqual(countdownParts(30_000), { days: 0, hours: 0, minutes: 1 });
  assert.deepEqual(countdownParts(-5), { days: 0, hours: 0, minutes: 0 });
});

test("pickNextDeadline: ближайшее несданное ДЗ, иначе самое свежее просроченное", () => {
  const at = (minutes: number) => new Date(START + minutes * MIN).toISOString();
  const done = { id: "done", deadlineAt: at(10), status: "DONE" as const, handedIn: false };
  const soon = { id: "soon", deadlineAt: at(600), status: "IN_PROGRESS" as const, handedIn: false };
  const later = { id: "later", deadlineAt: at(5000), status: "NOT_STARTED" as const, handedIn: false };
  const missedOld = { id: "missed-old", deadlineAt: at(-9000), status: "NOT_STARTED" as const, handedIn: false };
  const missedNew = { id: "missed-new", deadlineAt: at(-60), status: "IN_PROGRESS" as const, handedIn: false };

  assert.deepEqual(pickNextDeadline([later, done, missedNew, soon], START), { item: soon, overdue: false });
  assert.deepEqual(pickNextDeadline([missedOld, done, missedNew], START), { item: missedNew, overdue: true });
  assert.equal(pickNextDeadline([done], START), null);
  // Сдано вовремя и ждёт учителя — срок не «прошёл». А до срока ДЗ на месте: по первому фото не видно, всё ли прислано.
  const begun = { ...soon, handedIn: true };
  assert.deepEqual(pickNextDeadline([later, { ...missedNew, handedIn: true }, begun], START), { item: begun, overdue: false });
  assert.equal(pickNextDeadline([{ ...missedNew, handedIn: true }], START), null);
});

test("клавиатура сетки: стрелки, начало и конец недели, соседний месяц", () => {
  // 9 декабря 2026 — среда.
  assert.equal(calendarKeyTarget("2026-12-09", "ArrowLeft"), "2026-12-08");
  assert.equal(calendarKeyTarget("2026-12-09", "ArrowRight"), "2026-12-10");
  assert.equal(calendarKeyTarget("2026-12-09", "ArrowUp"), "2026-12-02");
  assert.equal(calendarKeyTarget("2026-12-30", "ArrowDown"), "2027-01-06");
  assert.equal(calendarKeyTarget("2026-12-01", "ArrowLeft"), "2026-11-30");
  assert.equal(calendarKeyTarget("2026-12-09", "Home"), "2026-12-07");
  assert.equal(calendarKeyTarget("2026-12-09", "End"), "2026-12-13");
  // Воскресенье — конец недели, Home ведёт к понедельнику той же недели.
  assert.equal(calendarKeyTarget("2026-12-13", "Home"), "2026-12-07");
  assert.equal(calendarKeyTarget("2026-12-09", "PageUp"), "2026-11-09");
  assert.equal(calendarKeyTarget("2027-01-31", "PageDown"), "2027-02-28");
  assert.equal(calendarKeyTarget("2026-12-09", "Enter"), null);
});

test("списки под календарём не повторяют занятия выбранного дня", () => {
  const lessons = [
    { id: "a", startsAt: "2026-12-09T15:00:00.000Z" },
    { id: "b", startsAt: "2026-12-09T21:30:00.000Z" },
    { id: "c", startsAt: "2026-12-10T10:00:00.000Z" }
  ];

  // В Москве 21:30 UTC — уже 00:30 10 декабря.
  const moscow = withoutSelectedDay(lessons, "2026-12-09", MSK);
  assert.deepEqual(moscow.rest.map((lesson) => lesson.id), ["b", "c"]);
  assert.equal(moscow.hidden, 1);

  const none = withoutSelectedDay(lessons, "2026-12-20", MSK);
  assert.equal(none.hidden, 0);
  assert.equal(none.rest.length, 3);
});

test("pickFollowingLesson: второе занятие — ближайшее после следующего и меньше чем через неделю", () => {
  const DAY = 24 * 60 * MIN;
  const next = lesson({ id: "next", startsAt: new Date(START + 60 * MIN).toISOString() });
  const soon = lesson({ id: "soon", startsAt: new Date(START + 2 * DAY).toISOString() });
  const later = lesson({ id: "later", startsAt: new Date(START + 3 * DAY).toISOString() });
  const far = lesson({ id: "far", startsAt: new Date(START + 8 * DAY).toISOString() });

  assert.equal(pickFollowingLesson([far, later, soon, next], next, START)?.id, "soon");
  assert.equal(pickFollowingLesson([far, next], next, START), null);
  assert.equal(pickFollowingLesson([soon], null, START), null);
  // Следующее идёт сейчас — второе считается так же, от «сейчас».
  const live = lesson({ id: "live", startsAt: new Date(START - 10 * MIN).toISOString(), status: "ACTIVE", openForWork: true });
  assert.equal(pickFollowingLesson([live, soon], live, START)?.id, "soon");
});

test("pickFollowingLesson: открывшееся занятие не пропадает, пока карточку держит досдача прошлого (Софья, круг 5)", () => {
  const at = (minutes: number) => new Date(START + minutes * MIN).toISOString();
  // 16:05–17:35 и 17:40–18:25; сейчас 17:36 (START — 17:40).
  const previous = lesson({ id: "previous", startsAt: at(-95), durationMinutes: 90, status: "ACTIVE", openForWork: true });
  const coming = lesson({ id: "coming", startsAt: at(0), durationMinutes: 45 });
  const tomorrow = lesson({ id: "tomorrow", startsAt: at(24 * 60) });
  const lessons = [previous, coming, tomorrow];

  const shown = pickNextLesson(lessons, START - 4 * MIN);
  assert.deepEqual([shown?.lesson.id, shown?.phase], ["previous", "overtime"]);
  assert.equal(pickFollowingLesson(lessons, previous, START - 4 * MIN)?.id, "coming");
  // Началось — теперь оно в карточке, а «Потом» — завтрашнее; само себе «потом» занятие не бывает.
  assert.equal(pickNextLesson(lessons, START + MIN)?.lesson.id, "coming");
  assert.equal(pickFollowingLesson(lessons, coming, START + MIN)?.id, "tomorrow");
  // Между занятиями есть перерыв: показано ближайшее, «Потом» — следующее за ним.
  assert.equal(pickFollowingLesson([coming, tomorrow], coming, START - 4 * MIN)?.id, "tomorrow");
});

test("lessonTopicTitles: тема урока и темы набора без повторов", () => {
  const linear = { id: "t1", title: "Линейные уравнения" };
  const quadratic = { id: "t2", title: "Квадратные функции" };

  assert.deepEqual(lessonTopicTitles(null, [linear, linear, quadratic]), ["Линейные уравнения", "Квадратные функции"]);
  assert.deepEqual(lessonTopicTitles(quadratic, [linear, quadratic]), ["Квадратные функции", "Линейные уравнения"]);
  assert.deepEqual(lessonTopicTitles(null, []), []);
});

test("расписание перерисовывается к ближайшему началу или концу занятия", () => {
  const at = (minutes: number) => new Date(START + minutes * 60_000).toISOString();
  const planned = { startsAt: at(0), durationMinutes: 60, status: "PLANNED" };
  const later = { startsAt: at(120), durationMinutes: 60, status: "PLANNED" };
  const finished = { startsAt: at(-30), durationMinutes: 60, status: "FINISHED" };

  // До начала — момент начала (и раньше, чем у следующего занятия).
  assert.equal(nextScheduleChangeAt([later, planned], START - 60_000), at(0));
  // Идёт — конец по расписанию.
  assert.equal(nextScheduleChangeAt([{ ...planned, status: "ACTIVE" }], START + 10 * 60_000), at(60));
  // Завершённое (в том числе досрочно) не ждём.
  assert.equal(nextScheduleChangeAt([finished], START), null);
  assert.equal(nextScheduleChangeAt([], START), null);
  assert.equal(nextScheduleChangeAt([{ ...planned, startsAt: "bad" }], START), null);
});
