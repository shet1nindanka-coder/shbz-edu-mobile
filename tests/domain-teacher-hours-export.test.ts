// Ported from the site (tests/teacher-hours-export.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { getDictionary } from "@/i18n/get-dictionary";
import type { HoursSummary } from "@/domain/teacher-hours";
import { buildHoursLessonsSheet, buildHoursSummarySheet, type HoursExportLesson } from "@/domain/teacher-hours-export";
import { excelDaySerial } from "@/domain/xlsx";

const ru = getDictionary("ru").planner.statistics.hours.export;
const en = getDictionary("en").planner.statistics.hours.export;

function bucket(minutes: number, lessons: number) {
  return { minutes, lessons };
}

const summary: HoursSummary = {
  rows: [
    { id: "t1", name: "Анна", isDeveloper: false, group: bucket(90, 1), individual: bucket(60, 1), total: bucket(150, 2) },
    { id: "dev", name: "Дима", isDeveloper: true, group: bucket(0, 0), individual: bucket(30, 1), total: bucket(30, 1) }
  ],
  idleTeachers: [{ id: "t3", name: "Вера" }],
  total: { group: bucket(210, 2), individual: bucket(90, 2), all: bucket(300, 4) },
  previous: { group: bucket(0, 0), individual: bucket(60, 1), all: bucket(60, 1) },
  withoutLeader: bucket(120, 1),
  notCredited: { absent: bucket(60, 1), unmarked: bucket(0, 0), empty: bucket(90, 1) },
  live: 0
};

test("buildHoursSummarySheet: учителя, ноль у тех, кто не вёл, без ведущего, итог и не засчитанное", () => {
  const sheet = buildHoursSummarySheet({ summary, rangeLabel: "1 декабря 2026 г. — 10 декабря 2026 г.", texts: ru });

  assert.equal(sheet.name, "По учителям");
  assert.equal(sheet.headerRow, 3);
  assert.equal(sheet.autoFilter, false);
  assert.deepEqual(sheet.rows[0], ["Часы занятий: 1 декабря 2026 г. — 10 декабря 2026 г."]);
  const h = (hours: number) => ({ decimal: hours });

  assert.deepEqual(sheet.rows.slice(3), [
    ["Анна", h(1.5), 1, h(1), 1, h(2.5), 2],
    ["Дима (разработчик)", h(0), 0, h(0.5), 1, h(0.5), 1],
    ["Вера", h(0), 0, h(0), 0, h(0), 0],
    ["Без ведущего", "", "", "", "", h(2), 1],
    ["Итого по платформе", h(3.5), 2, h(1.5), 2, h(5), 4],
    [],
    ["Не засчитано: никто не пришёл", "", "", "", "", h(1), 1],
    ["Не засчитано: никто не записался", "", "", "", "", h(1.5), 1]
  ]);
  // Жирные — заголовок и итог.
  assert.deepEqual(sheet.boldRows, [1, 8]);
});

function lesson(overrides: Partial<HoursExportLesson>): HoursExportLesson {
  return {
    id: "l",
    date: excelDaySerial(20_797),
    time: "18:00",
    title: "Математика, суббота 18:00",
    url: "https://shbz-edu.ru/developer/lessons/l",
    format: "individual",
    credit: "credited",
    minutes: 60,
    enrolled: 1,
    present: 1,
    leaders: [{ id: "t1", name: "Анна" }],
    ...overrides
  };
}

test("buildHoursLessonsSheet: строка на занятие у каждого ведущего, по учителю и времени, без ведущего — в конце", () => {
  const sheet = buildHoursLessonsSheet({
    lessons: [
      lesson({ id: "late", time: "19:30" }),
      lesson({
        id: "open",
        format: "group",
        time: "17:00",
        minutes: 90,
        enrolled: 3,
        present: 2,
        leaders: [
          { id: "t2", name: "Борис" },
          { id: "t1", name: "Анна" }
        ]
      }),
      lesson({ id: "absent", date: excelDaySerial(20_790), credit: "absent", present: 0 }),
      lesson({ id: "orphan", leaders: [], format: "group" })
    ],
    rangeLabel: "декабрь",
    texts: ru
  });
  const body = sheet.rows.slice(3);

  assert.equal(sheet.name, "Занятия");
  assert.equal(sheet.headerRow, 3);
  assert.deepEqual(
    body.map((row) => [row[2], row[1], row[5], row[6], row[7], row[10]]),
    [
      ["Анна", "18:00", { decimal: 0 }, "нет", "никто не пришёл", ""],
      ["Анна", "17:00", { decimal: 1.5 }, "да", "", "Борис"],
      ["Анна", "19:30", { decimal: 1 }, "да", "", ""],
      ["Борис", "17:00", { decimal: 1.5 }, "да", "", "Анна"],
      ["— без ведущего", "18:00", { decimal: 1 }, "да", "", ""]
    ]
  );
  assert.deepEqual(body[1].slice(3, 5), ["групповое", 90]);
  assert.deepEqual(body[1].slice(8, 10), [3, 2]);
});

test("лист на английском: заголовки из словаря", () => {
  const sheet = buildHoursLessonsSheet({ lessons: [lesson({})], rangeLabel: "December", texts: en });

  assert.equal(sheet.name, "Lessons");
  assert.deepEqual(sheet.rows[2].slice(0, 3), ["Date", "Start", "Teacher"]);
  assert.equal(sheet.rows[3][6], "yes");
});

test("часы на листе «Занятия» не округляются: три занятия по 50 минут дают ровно 2,5 ч, как в сводке", () => {
  const sheet = buildHoursLessonsSheet({
    lessons: [lesson({ id: "a", minutes: 50 }), lesson({ id: "b", minutes: 50, time: "19:00" }), lesson({ id: "c", minutes: 50, time: "20:00" })],
    rangeLabel: "декабрь",
    texts: ru
  });
  const total = sheet.rows.slice(3).reduce((sum, row) => sum + (row[5] as { decimal: number }).decimal, 0);

  assert.ok(Math.abs(total - 150 / 60) < 1e-9);
});
