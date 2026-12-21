// Ported from the site (tests/homework-deadline.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { homeworkDaysLeft, homeworkDeadlineState } from "@/domain/homework-deadline";
import { fixedOffsetZone } from "@/domain/time-zone";

const MSK = fixedOffsetZone(180);
const now = new Date("2026-12-02T09:00:00Z"); // 12:00 МСК

test("выполненное ДЗ — без отсчёта", () => {
  assert.deepEqual(homeworkDeadlineState(new Date("2026-11-30T09:00:00Z"), now, MSK, true), { tone: "done", days: 0 });
});

test("срок сегодня позже текущего часа — близкий, 0 дней", () => {
  assert.deepEqual(homeworkDeadlineState(new Date("2026-12-02T14:00:00Z"), now, MSK, false), { tone: "soon", days: 0 });
});

test("срок сегодня, но уже прошёл — просрочено сегодня", () => {
  assert.deepEqual(homeworkDeadlineState(new Date("2026-12-02T06:00:00Z"), now, MSK, false), { tone: "overdue", days: 0 });
});

test("просрочено на календарные дни, а не на сутки", () => {
  // 30.11 23:00 МСК → сейчас 02.12 12:00 МСК: два календарных дня.
  assert.deepEqual(homeworkDeadlineState(new Date("2026-11-30T20:00:00Z"), now, MSK, false), { tone: "overdue", days: 2 });
});

test("завтра и послезавтра — близкий срок, дальше — обычный", () => {
  assert.deepEqual(homeworkDeadlineState(new Date("2026-12-03T08:00:00Z"), now, MSK, false), { tone: "soon", days: 1 });
  assert.deepEqual(homeworkDeadlineState(new Date("2026-12-04T08:00:00Z"), now, MSK, false), { tone: "soon", days: 2 });
  assert.deepEqual(homeworkDeadlineState(new Date("2026-12-07T14:00:00Z"), now, MSK, false), { tone: "later", days: 5 });
});

test("дни считаются в поясе пользователя", () => {
  // 02.12 22:30 UTC: в Москве это уже 03.12 (завтра), в Лос-Анджелесе — ещё 02.12 (сегодня).
  const deadline = new Date("2026-12-02T22:30:00Z");
  assert.equal(homeworkDeadlineState(deadline, now, MSK, false).days, 1);
  assert.equal(homeworkDeadlineState(deadline, now, fixedOffsetZone(-480), false).days, 0);
});

test("ученику: осталось дней — у выполненного и просроченного отсчёта нет", () => {
  assert.equal(homeworkDaysLeft(new Date("2026-12-05T09:00:00Z"), now, MSK, true), null);
  assert.equal(homeworkDaysLeft(new Date("2026-12-01T09:00:00Z"), now, MSK, false), null);
});

test("ученику: день и меньше — предупреждение, дальше — обычный цвет", () => {
  assert.deepEqual(homeworkDaysLeft(new Date("2026-12-02T20:00:00Z"), now, MSK, false), { days: 0, urgent: true });
  assert.deepEqual(homeworkDaysLeft(new Date("2026-12-03T20:00:00Z"), now, MSK, false), { days: 1, urgent: true });
  assert.deepEqual(homeworkDaysLeft(new Date("2026-12-04T20:00:00Z"), now, MSK, false), { days: 2, urgent: false });
});
