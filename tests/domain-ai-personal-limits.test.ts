// Ported from the site (tests/ai-personal-limits.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { studentHomeworkDailyLimit, studentLessonDailyLimit, teacherPlanDailyLimit } from "@/domain/ai-personal-limits";
import { MAX_GROUP_SIZE, MAX_PLAN_ITEMS } from "@/domain/lesson-plan";

test("личная доля при лимитах по умолчанию: заметно ниже общего, но с запасом над обычным днём", () => {
  assert.equal(studentHomeworkDailyLimit({ aiDailyLimit: 300, aiPerStudentHourlyLimit: 10 }), 30);
  assert.equal(studentLessonDailyLimit({ lessonCheckDailyLimit: 300, lessonCheckPerStudentHourlyLimit: 30 }), 80);
  assert.equal(teacherPlanDailyLimit(300), 150);
  // Полный набор занятия с пересдачей каждого номера и два полных класса у учителя помещаются.
  assert.ok(studentLessonDailyLimit({ lessonCheckDailyLimit: 300, lessonCheckPerStudentHourlyLimit: 30 }) >= MAX_PLAN_ITEMS * 2);
  assert.ok(teacherPlanDailyLimit(300) >= MAX_GROUP_SIZE * 2);
});

test("доля не выше общего лимита и не ниже часового, который разработчик поднял сам", () => {
  assert.equal(studentHomeworkDailyLimit({ aiDailyLimit: 12, aiPerStudentHourlyLimit: 10 }), 12);
  assert.equal(studentHomeworkDailyLimit({ aiDailyLimit: 300, aiPerStudentHourlyLimit: 50 }), 50);
  assert.equal(studentHomeworkDailyLimit({ aiDailyLimit: 100_000, aiPerStudentHourlyLimit: 10 }), 100);
  assert.equal(studentLessonDailyLimit({ lessonCheckDailyLimit: 40, lessonCheckPerStudentHourlyLimit: 30 }), 40);
  assert.equal(studentLessonDailyLimit({ lessonCheckDailyLimit: 100_000, lessonCheckPerStudentHourlyLimit: 30 }), 200);
  assert.equal(teacherPlanDailyLimit(20), 20);
});
