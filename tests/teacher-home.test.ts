// Pure model of the teacher's overview: the nearest lessons, where a row of «Требует внимания» leads, the
// pulse rows of «Ученики» (device-zone days) and the materials line.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LessonListItem, StudentAttentionItem } from "../src/api/types";
import { fixedOffsetZone } from "../src/domain/time-zone";
import { getDictionary } from "../src/i18n/get-dictionary";
import { attentionTarget, lessonAudience, materialsLine, pulseRowView, upcomingLessons } from "../src/screens/teacher/home/overview-model";

const lesson = (id: string, extra: Partial<LessonListItem> = {}): LessonListItem => ({
  id,
  title: id,
  status: "PLANNED",
  durationMinutes: 60,
  createdAt: "2026-11-10T09:00:00.000Z",
  startsAt: "2026-11-17T14:00:00.000Z",
  soloStudentName: null,
  isOpen: false,
  hasTeacher: true,
  participantsCount: 1,
  readyCount: 0,
  failedCount: 0,
  pendingCount: 1,
  canDelete: true,
  ...extra,
});

describe("overview: lessons", () => {
  it("puts the running lesson first, then the planned ones by start; drops finished and unscheduled", () => {
    const list = [
      lesson("later", { startsAt: "2026-11-18T14:00:00.000Z" }),
      lesson("soon"),
      lesson("live", { status: "ACTIVE", startsAt: "2026-11-16T08:00:00.000Z" }),
      lesson("done", { status: "FINISHED" }),
      lesson("nowhen", { startsAt: null }),
    ];
    assert.deepEqual(upcomingLessons(list).map((entry) => entry.id), ["live", "soon", "later"]);
  });

  it("names the only student of an individual lesson", () => {
    assert.equal(lessonAudience(lesson("a", { soloStudentName: "Илья" })), "Илья");
    assert.equal(lessonAudience(lesson("b", { isOpen: true })), null);
  });
});

describe("overview: «Требует внимания»", () => {
  const student = (extra: Partial<StudentAttentionItem> = {}): StudentAttentionItem => ({
    kind: "student",
    id: "s1",
    name: "Илья",
    level: "danger",
    reason: "overdue",
    overdue: null,
    review: 0,
    reviewLessonId: null,
    red: 0,
    inProgress: 0,
    ...extra,
  });

  it("opens the review of the student, a lesson board for lesson doubts, «Звонки» for the calls row", () => {
    assert.deepEqual(attentionTarget(student()), { screen: "teacher.student.review", studentId: "s1" });
    assert.deepEqual(attentionTarget(student({ reason: "review", review: 2, reviewLessonId: "les" })), { screen: "planner.lessonBoard", lessonId: "les" });
    assert.deepEqual(attentionTarget({ kind: "calls", level: "warn", due: 2, overdue: 0, names: [] }), { screen: "calls.list" });
  });
});

describe("overview: «Ученики» and «Материалы»", () => {
  const t = getDictionary("ru").teacherHome;
  const now = Date.parse("2026-11-16T09:00:00.000Z");

  it("reads a pulse row in the device zone; a lesson today wins over the activity", () => {
    const row = { id: "s", name: "Илья", redCount: 3, lastActiveAt: "2026-11-15T10:00:00.000Z", solved7: 4, streak: 2, lessonAt: null, nextLessonAt: null, homeworkDueAt: null };
    const view = pulseRowView(row, now, "ru", t.pulse, fixedOffsetZone(180));
    assert.equal(view.meta, "4 за 7 дней · вчера");
    assert.equal(view.redSpoken, "3 красных номера");
    const withLesson = pulseRowView({ ...row, lessonAt: "2026-11-16T14:00:00.000Z" }, now, "ru", t.pulse, fixedOffsetZone(180));
    assert.equal(withLesson.meta, "занятие сегодня в 17:00");
    assert.equal(pulseRowView({ ...row, lastActiveAt: null, redCount: 0 }, now, "ru", t.pulse, fixedOffsetZone(180)).redSpoken, "");
  });

  it("writes the bank in numbers with the right word forms", () => {
    assert.equal(materialsLine({ totalTopics: 12, totalNumbers: 341, totalFiles: 2 }, "ru", t.reference), "12 тем · 341 номер · 2 файла");
  });
});
