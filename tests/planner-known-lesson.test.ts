// The header of a lesson that is still being read (docs/qa/round-05.md): what the app has heard of it already.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/query-core";

import { knownLesson, noteNewLesson } from "@/screens/planner/shared/known-lesson";

const START = "2026-12-29T16:00:00.000Z";
const row = (id: string, nameNearTime: string, startsAt: string | null = START) => ({ id, nameNearTime, startsAt, durationMinutes: 60, status: "PLANNED" });

test("knownLesson: any list that has it will do, the latest one wins, and nothing is requested", () => {
  const client = new QueryClient();
  assert.equal(knownLesson(client, "les_1"), null);
  client.setQueryData(["planner", "listLessons", { upcoming: 30 }], { lessons: [row("les_1", "Математика")] }, { updatedAt: 1 });
  client.setQueryData(["planner", "getSchedule"], { lessons: [row("les_1", "Дроби с нуля", "2026-12-30T16:00:00.000Z")] }, { updatedAt: 2 });
  client.setQueryData(["planner", "getPlatformSchedule", { month: "2026-12" }], { lessons: [], upcoming: { lessons: [row("les_2", "Векторы")], total: 1 } });
  client.setQueryData(["teacherStudents", "listStudentLessons", "usr_vera"], { lessons: [row("les_3", "Индивидуальное", null)] });
  assert.deepEqual(knownLesson(client, "les_1"), { name: "Дроби с нуля", startsAt: "2026-12-30T16:00:00.000Z", durationMinutes: 60, status: "PLANNED" });
  assert.equal(knownLesson(client, "les_2")?.name, "Векторы");
  assert.equal(knownLesson(client, "les_3")?.startsAt, null);
  assert.equal(client.isFetching(), 0);
});

test("a lesson that has just been made is in no list yet; one the server names itself has only its time", () => {
  const client = new QueryClient();
  noteNewLesson(client, "les_new", { title: "Дроби с нуля", startsAt: START, durationMinutes: 60 });
  assert.deepEqual(knownLesson(client, "les_new"), { name: "Дроби с нуля", startsAt: START, durationMinutes: 60 });
  noteNewLesson(client, "les_auto", { startsAt: START, durationMinutes: 90 });
  assert.deepEqual(knownLesson(client, "les_auto"), { name: null, startsAt: START, durationMinutes: 90 });
});
