// Ported from the site (tests/teacher-hours.test.ts): the same cases against the ported module.
// [MOBILE] The site builds dates in the process zone (TZ=Europe/Moscow); here `msk(…)` builds the same Moscow
// wall-clock instants explicitly, so the rules are checked whatever zone the machine runs in.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { statsRanges } from "@/domain/stats-period";
import {
  classifyLessons,
  formatDuration,
  isPastLessonIn,
  lessonCredit,
  lessonFormat,
  lessonLeaderIds,
  minutesToHours,
  presentCount,
  summarizeTeacherHours,
  type HoursLessonInput
} from "@/domain/teacher-hours";

/** A Moscow wall-clock instant (UTC+3, no DST); `month` is 0-based like `new Date(…)`. */
function msk(year: number, month: number, day: number, hour = 0, minute = 0) {
  return new Date(Date.UTC(year, month, day, hour - 3, minute));
}

const DAY = 24 * 60 * 60_000;
const MINUTE = 60_000;
// Четверг, 10 декабря 2026, 14:20 по Москве.
const NOW = msk(2026, 11, 10, 14, 20);
const ranges = statsRanges({ preset: "month" }, NOW);

let counter = 0;

function lesson(overrides: Partial<HoursLessonInput> = {}): HoursLessonInput {
  counter += 1;

  return {
    id: `l${counter}`,
    teacherId: "t1",
    coTeacherIds: [],
    isOpen: false,
    startsAt: new Date(NOW.getTime() - 2 * DAY),
    durationMinutes: 60,
    status: "PLANNED",
    finishedAt: null,
    attendance: ["PRESENT"],
    ...overrides
  };
}

test("lessonFormat: групповое — открытое или с несколькими учениками", () => {
  assert.equal(lessonFormat({ isOpen: false, attendance: ["PRESENT"] }), "individual");
  assert.equal(lessonFormat({ isOpen: true, attendance: ["PRESENT"] }), "group");
  assert.equal(lessonFormat({ isOpen: false, attendance: ["PRESENT", "ABSENT"] }), "group");
});

test("lessonCredit: засчитано, если пришёл хоть один; иначе — «никто не пришёл» или «не отмечено»", () => {
  assert.equal(lessonCredit(["ABSENT", "LATE"]), "credited");
  assert.equal(lessonCredit(["PRESENT"]), "credited");
  assert.equal(lessonCredit(["ABSENT", "EXCUSED"]), "absent");
  assert.equal(lessonCredit(["ABSENT", "UNKNOWN"]), "unmarked");
  assert.equal(lessonCredit([]), "empty");
  assert.equal(presentCount(["PRESENT", "LATE", "ABSENT", "UNKNOWN"]), 2);
});

test("isPastLessonIn: по расписанию, с учениками, в своём отрезке", () => {
  const now = NOW.getTime();

  assert.equal(isPastLessonIn(lesson(), ranges.current, now), true);
  // Идёт сейчас — ещё не прошло.
  assert.equal(isPastLessonIn(lesson({ startsAt: new Date(now - 10 * MINUTE) }), ranges.current, now), false);
  // Завершено досрочно — прошло.
  assert.equal(
    isPastLessonIn(lesson({ startsAt: new Date(now - 20 * MINUTE), finishedAt: new Date(now - 5 * MINUTE) }), ranges.current, now),
    true
  );
  // Открытое без записавшихся тоже прошло — в «не засчитано» как «никто не записался».
  assert.equal(isPastLessonIn(lesson({ isOpen: true, attendance: [] }), ranges.current, now), true);
  // Старый урок без времени — по моменту завершения.
  assert.equal(
    isPastLessonIn(lesson({ startsAt: null, status: "FINISHED", finishedAt: new Date(now - DAY) }), ranges.current, now),
    true
  );
  // Прошлый месяц — не в этом отрезке.
  assert.equal(isPastLessonIn(lesson({ startsAt: msk(2026, 10, 20, 18) }), ranges.current, now), false);
  assert.deepEqual(lessonLeaderIds({ teacherId: "t1", coTeacherIds: ["t2", "t1"] }), ["t1", "t2"]);
});

test("summarizeTeacherHours: каждому ведущему полностью, в итоге — один раз; группы и индивидуальные отдельно", () => {
  const summary = summarizeTeacherHours({
    lessons: [
      // Индивидуальное у t1 на 60 минут.
      lesson(),
      // Открытое на 90 минут с соведущим t2: по 1,5 ч обоим, в итоге — 1,5 ч один раз.
      lesson({ isOpen: true, durationMinutes: 90, coTeacherIds: ["t2"], attendance: ["PRESENT", "ABSENT", "UNKNOWN"] }),
      // Никто не пришёл и не отмечено — не засчитано.
      lesson({ teacherId: "t2", attendance: ["ABSENT"] }),
      lesson({ teacherId: "t2", durationMinutes: 45, attendance: ["UNKNOWN"] }),
      // Вёл разработчик — отдельной строкой.
      lesson({ teacherId: "dev", durationMinutes: 30 }),
      // Учитель удалён — без ведущего.
      lesson({ teacherId: null, isOpen: true, durationMinutes: 120 }),
      // Прошлый отрезок: 1–10 ноября.
      lesson({ startsAt: msk(2026, 10, 5, 18), durationMinutes: 60 }),
      // Позже того же числа прошлого месяца — не в сравнении.
      lesson({ startsAt: msk(2026, 10, 25, 18), durationMinutes: 60 }),
      // Идёт сейчас.
      lesson({ startsAt: new Date(NOW.getTime() - 15 * MINUTE) }),
      // Открытое, на которое никто не записался.
      lesson({ isOpen: true, durationMinutes: 50, attendance: [] })
    ],
    ranges,
    teachers: [
      { id: "t1", name: "Анна" },
      { id: "t2", name: "Борис" },
      { id: "t3", name: "Вера" }
    ],
    otherLeaders: new Map([["dev", "Разработчик"]]),
    now: NOW.getTime()
  });

  assert.deepEqual(
    summary.rows.map((row) => [row.name, row.group.minutes, row.individual.minutes, row.total.minutes, row.total.lessons, row.isDeveloper]),
    [
      ["Анна", 90, 60, 150, 2, false],
      ["Борис", 90, 0, 90, 1, false],
      ["Разработчик", 0, 30, 30, 1, true]
    ]
  );
  assert.deepEqual(summary.idleTeachers, [{ id: "t3", name: "Вера" }]);
  // Итог: 60 + 90 + 30 + 120 — без повтора открытого занятия у двух ведущих.
  assert.deepEqual(summary.total, {
    group: { minutes: 210, lessons: 2 },
    individual: { minutes: 90, lessons: 2 },
    all: { minutes: 300, lessons: 4 }
  });
  assert.deepEqual(summary.withoutLeader, { minutes: 120, lessons: 1 });
  assert.deepEqual(summary.notCredited, {
    absent: { minutes: 60, lessons: 1 },
    unmarked: { minutes: 45, lessons: 1 },
    empty: { minutes: 50, lessons: 1 }
  });
  assert.deepEqual(summary.previous.all, { minutes: 60, lessons: 1 });
  assert.equal(summary.live, 1);
});

test("classifyLessons: прошедшие занятия отрезка с форматом, зачётом и ведущими", () => {
  const items = classifyLessons(
    [lesson({ coTeacherIds: ["t2"], attendance: ["ABSENT", "ABSENT"] }), lesson({ startsAt: new Date(NOW.getTime() + DAY) })],
    ranges.current,
    NOW.getTime()
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].format, "group");
  assert.equal(items[0].credit, "absent");
  assert.deepEqual(items[0].leaderIds, ["t1", "t2"]);
});

test("minutesToHours: не больше двух знаков", () => {
  assert.equal(minutesToHours(90), 1.5);
  assert.equal(minutesToHours(45), 0.75);
  assert.equal(minutesToHours(80), 1.33);
  assert.equal(minutesToHours(0), 0);
});

test("formatDuration: точно, часами и минутами", () => {
  const texts = { hours: "{h} ч", minutes: "{m} мин", both: "{h} ч {m} мин" };

  assert.equal(formatDuration(95, texts), "1 ч 35 мин");
  assert.equal(formatDuration(120, texts), "2 ч");
  assert.equal(formatDuration(50, texts), "50 мин");
  assert.equal(formatDuration(0, texts), "0 мин");
  assert.equal(formatDuration(1440 + 30, texts), "24 ч 30 мин");
});
