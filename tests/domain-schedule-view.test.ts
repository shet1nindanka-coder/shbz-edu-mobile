// Ported from the site (tests/schedule-view.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMonthWeeks,
  countdownParts,
  dayKeyOf,
  dayOffset,
  groupByDay,
  lessonPhase,
  nearestDayKey,
  pickNextDeadline,
  pickNextLesson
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

test("dayOffset и groupByDay считают дни в поясе пользователя", () => {
  const now = new Date(Date.UTC(2026, 11, 2, 20, 30)); // 23:30 по Москве

  // Через час в Москве уже завтра, во Владивостоке «сейчас» и так было завтра.
  assert.equal(dayOffset(new Date(now.getTime() + 60 * MIN), now, MSK), 1);
  assert.equal(dayOffset(new Date(now.getTime() + 60 * MIN), now, fixedOffsetZone(600)), 0);

  const groups = groupByDay(
    [
      { id: "late", at: new Date(Date.UTC(2026, 11, 2, 21, 30)) }, // 00:30 3 декабря по Москве
      { id: "early", at: new Date(Date.UTC(2026, 11, 2, 9, 0)) },
      { id: "noon", at: new Date(Date.UTC(2026, 11, 3, 9, 0)) }
    ],
    (item) => item.at,
    MSK
  );

  assert.deepEqual(
    groups.map((group) => [group.dayKey, group.items.map((item) => item.id)]),
    [
      ["2026-12-02", ["early"]],
      ["2026-12-03", ["late", "noon"]]
    ]
  );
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
  const done = { id: "done", deadlineAt: at(10), status: "DONE" as const };
  const soon = { id: "soon", deadlineAt: at(600), status: "IN_PROGRESS" as const };
  const later = { id: "later", deadlineAt: at(5000), status: "NOT_STARTED" as const };
  const missedOld = { id: "missed-old", deadlineAt: at(-9000), status: "NOT_STARTED" as const };
  const missedNew = { id: "missed-new", deadlineAt: at(-60), status: "IN_PROGRESS" as const };

  assert.deepEqual(pickNextDeadline([later, done, missedNew, soon], START), { item: soon, overdue: false });
  assert.deepEqual(pickNextDeadline([missedOld, done, missedNew], START), { item: missedNew, overdue: true });
  assert.equal(pickNextDeadline([done], START), null);
});
