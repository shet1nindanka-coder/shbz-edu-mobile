// Ported from the site (tests/dashboard-refresh.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { planRefresh, reconnectDelay, reconnectRefreshDelay, type RealtimeEvent } from "@/domain/dashboard-refresh";

const occurredAt = "2026-12-22T10:00:00Z";
const progress = (studentId: string): RealtimeEvent => ({ kind: "student-progress-changed", occurredAt, studentId });
const activity = (lessonId: string, studentId?: string): RealtimeEvent => ({ kind: "lesson-activity", occurredAt, lessonId, teacherId: "t1", studentId });
const topic: RealtimeEvent = { kind: "topic-content-changed", occurredAt };
const plan = (role: "STUDENT" | "TEACHER" | "DEVELOPER", pathname: string, event: RealtimeEvent, random = () => 0) =>
  planRefresh({ role, userId: "s1", pathname, event, random });

test("правка банка: вкладки учеников обновляются вразнобой и только там, где видны задачи", () => {
  const early = plan("STUDENT", "/student/homeworks/a1", topic, () => 0)!;
  const late = plan("STUDENT", "/student/homeworks/a1", topic, () => 0.99)!;

  assert.ok(late.delayMs - early.delayMs > 25_000);
  assert.ok(plan("STUDENT", "/student/theory", topic));
  assert.equal(plan("STUDENT", "/student/settings", topic), null);
  assert.equal(plan("STUDENT", "/student", topic), null);
  assert.ok(plan("TEACHER", "/teacher/topics/t9", topic));
  assert.equal(plan("TEACHER", "/teacher/calls", topic), null);
});

test("ученик: свои события — сразу, чужие — никогда", () => {
  assert.deepEqual(plan("STUDENT", "/student/lesson", activity("l1", "s1")), { delayMs: 1_500, minGapMs: 0 });
  assert.equal(plan("STUDENT", "/student/lesson", activity("l1", "s2")), null);
  assert.ok(plan("STUDENT", "/student/homeworks", { kind: "student-deadlines-changed", occurredAt, studentId: "s1" }));
  assert.equal(plan("STUDENT", "/student", { kind: "students-changed", occurredAt }), null);
});

test("учитель: доска своего занятия живая, чужое занятие и чужой ученик страницу не трогают", () => {
  assert.equal(plan("TEACHER", "/teacher/lessons/l1", activity("l1", "s2"))!.minGapMs, 0);
  assert.equal(plan("TEACHER", "/teacher/lessons/l1", activity("l2", "s2")), null);
  assert.ok(plan("TEACHER", "/teacher/students/s2/review", progress("s2")));
  assert.equal(plan("TEACHER", "/teacher/students/s2/review", progress("s3")), null);
  assert.equal(plan("TEACHER", "/teacher", progress("s3"))!.minGapMs, 10_000);
  assert.equal(plan("TEACHER", "/teacher/lessons/new", activity("l1", "s2")), null);
  // Завершение занятия: список занятий и вкладка ученика обновляются, хотя ученик в событии не назван.
  assert.ok(plan("TEACHER", "/teacher/lessons", activity("l1")));
  assert.ok(plan("TEACHER", "/teacher/students/s2/lessons", activity("l1")));
});

test("разработчик: действия учеников не перерисовывают обзорные страницы", () => {
  for (const page of ["/developer/panel/statistics", "/developer/topics", "/developer/panel", "/developer/panel/journal"]) {
    assert.equal(plan("DEVELOPER", page, progress("s2")), null);
    assert.equal(plan("DEVELOPER", page, activity("l1", "s2")), null);
  }

  assert.ok(plan("DEVELOPER", "/developer/students/s2", progress("s2")));
  assert.ok(plan("DEVELOPER", "/developer/lessons/l1", activity("l1", "s2")));
  assert.ok(plan("DEVELOPER", "/developer/schedule", { kind: "schedule-changed", occurredAt }));
});

test("[MOBILE] «Согласия родителей»: ответ о нейросети и новый ученик обновляют страницу, это не ученик с именем consents", () => {
  const answer: RealtimeEvent = { kind: "student-deadlines-changed", occurredAt, studentId: "s2" };
  const others: RealtimeEvent[] = [topic, progress("s2"), activity("l1", "s2"), activity("l1")];
  for (const [role, page] of [["TEACHER", "/teacher/students/consents"], ["DEVELOPER", "/developer/students/consents"]] as const) {
    assert.equal(plan(role, page, answer)?.minGapMs, 10_000);
    assert.ok(plan(role, page, { kind: "students-changed", occurredAt }));
    for (const other of others) assert.equal(plan(role, page, other), null);
  }
});

test("переподключение: пауза растёт до минуты и у всех разная, живое занятие ждёт меньше", () => {
  assert.ok(reconnectDelay(0, () => 0) < reconnectDelay(3, () => 0));
  assert.ok(reconnectDelay(50, () => 1) <= 84_000);
  assert.notEqual(reconnectDelay(1, () => 0.1), reconnectDelay(1, () => 0.9));
  assert.ok(reconnectRefreshDelay("/student/lesson", () => 1) < reconnectRefreshDelay("/student", () => 1));
});
