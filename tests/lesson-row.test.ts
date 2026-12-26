// The row of a lesson in the lists of the staff (98 §3.5): one rule for «занятия», the overview and a student's summary.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";

import type { LessonListItem } from "@/api/types";
import { isUntimedLesson, lessonAudience, lessonChips, lessonRowMark, lessonRowView } from "@/components/lesson-row/logic";
import { mskDate } from "@/domain/moscow-time";
import { fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";

const at = (day: number, hour: number, minute = 0) => mskDate({ year: 2026, month: 11, day, hour, minute }).toISOString();
const zone = fixedOffsetZone(180);
// Monday 16 November 2026, 12:00.
const now = Date.parse(at(16, 12));

/** «Математика, вторник 17:00» of one student, tomorrow. */
function lesson(extra: Partial<LessonListItem> = {}): LessonListItem {
  return {
    id: "les",
    title: "Математика, вторник 17:00",
    autoTitle: true,
    nameNearTime: "Математика",
    status: "PLANNED",
    durationMinutes: 60,
    createdAt: at(10, 12),
    startsAt: at(17, 17),
    soloStudentName: "Илья Смирнов",
    isOpen: false,
    hasTeacher: true,
    leaders: [],
    participantsCount: 1,
    readyCount: 1,
    failedCount: 0,
    pendingCount: 0,
    manage: { canDelete: true, leave: null, primaryName: "Анна Петрова", hasNumbers: true },
    boardPdfUntil: null,
    ...extra,
  };
}

const view = (extra: Partial<LessonListItem> = {}, past = false) => lessonRowView(lesson(extra), { now, past, locale: "ru", t: getDictionary("ru").planner, zone });
/** What the eye reads, with ordinary spaces. */
const shown = (extra: Partial<LessonListItem> = {}, past = false) => {
  const row = view(extra, past);
  return [row.title, row.caption.replace(/\u00a0/g, " "), row.mark?.kind ?? null, row.meta];
};

test("audience, chips, a lesson without a time", () => {
  const students = (count: number) => `${count} уч.`;
  assert.equal(lessonAudience({ isOpen: false, participantsCount: 1, soloStudentName: "Илья" }, students), "Илья");
  // He is the title of his row already: nothing is said twice.
  assert.equal(lessonAudience({ isOpen: false, participantsCount: 1, soloStudentName: null }, students), null);
  // Several — how many, nobody is named; nobody yet is said in the caption, a zero is not written.
  assert.equal(lessonAudience({ isOpen: true, participantsCount: 4, soloStudentName: null }, students), "4 уч.");
  assert.equal(lessonAudience({ isOpen: true, participantsCount: 1, soloStudentName: null }, students), "1 уч.");
  assert.equal(lessonAudience({ isOpen: true, participantsCount: 0, soloStudentName: null }, students), null);
  assert.deepEqual(lessonChips({ failedCount: 0, readyCount: 3, participantsCount: 3, pendingCount: 0 }), { errors: null, selecting: null });
  // «подбор идёт» only while a pick still runs (93-sync-lessons §1.9): a failed one is not "in progress".
  assert.deepEqual(lessonChips({ failedCount: 2, readyCount: 1, participantsCount: 3, pendingCount: 0 }), { errors: 2, selecting: null });
  assert.deepEqual(lessonChips({ failedCount: 1, readyCount: 1, participantsCount: 3, pendingCount: 1 }), { errors: 1, selecting: { ready: 1, total: 3 } });
  // A manual lesson of one student whose set is still empty is not «подбор идёт 0 / 1».
  assert.deepEqual(lessonChips({ failedCount: 0, readyCount: 0, participantsCount: 1, pendingCount: 0 }), { errors: null, selecting: null });
  assert.equal(isUntimedLesson({ startsAt: null, status: "PLANNED" }), true);
  assert.equal(isUntimedLesson({ startsAt: null, status: "FINISHED" }), false);
  assert.equal(isUntimedLesson({ startsAt: at(18, 10), status: "PLANNED" }), false);
});

test("lessonRowMark: the first of errors, «Идёт», the pick, «Завершено» — the last only above the fold (98 §3.5)", () => {
  const facts = { status: "PLANNED" as const, failedCount: 0, readyCount: 1, participantsCount: 1, pendingCount: 0 };
  assert.equal(lessonRowMark(facts, false), null);
  assert.deepEqual(lessonRowMark({ ...facts, status: "ACTIVE", failedCount: 2 }, false), { kind: "errors", count: 2 });
  assert.deepEqual(lessonRowMark({ ...facts, status: "ACTIVE", pendingCount: 1 }, false), { kind: "status", status: "ACTIVE" });
  assert.deepEqual(lessonRowMark({ ...facts, readyCount: 0, pendingCount: 1 }, false), { kind: "selecting", ready: 0, total: 1 });
  assert.deepEqual(lessonRowMark({ ...facts, status: "FINISHED" }, false), { kind: "status", status: "FINISHED" });
  assert.equal(lessonRowMark({ ...facts, status: "FINISHED" }, true), null);
});

test("an auto-titled lesson is called by its only student, who then is not named again", () => {
  assert.deepEqual(shown(), ["Илья Смирнов", "завтра, 17:00", null, null]);
  // The time never stands alone on a line, the ear gets the plain text; the full title comes from the caller.
  assert.equal(view().caption, "завтра,\u00a017:00");
  assert.deepEqual(view().spoken, ["завтра, 17:00", "60 мин", "Илья Смирнов"]);
});

test("the teacher's own title stays, the student goes to the right", () => {
  assert.deepEqual(shown({ title: "Разбор пробника", nameNearTime: "Разбор пробника", autoTitle: false }), ["Разбор пробника", "завтра, 17:00", null, "Илья Смирнов"]);
});

test("an open lesson counts its students and says so when nobody has signed up", () => {
  const open = { isOpen: true, soloStudentName: null };
  assert.deepEqual(shown({ ...open, participantsCount: 3 }), ["Математика", "завтра, 17:00", null, "3 ученика"]);
  assert.deepEqual(shown({ ...open, participantsCount: 0 }), ["Математика", "завтра, 17:00 · пока никто не записался", null, null]);
  // Over, it has other words, and under the fold it does not say «Завершено».
  const over = { ...open, participantsCount: 0, status: "FINISHED" as const, startsAt: at(9, 17) };
  assert.deepEqual(shown(over, true), ["Математика", "пн, 9 ноября, 17:00 · никто не записался", null, null]);
  assert.deepEqual(shown(over), ["Математика", "пн, 9 ноября, 17:00 · никто не записался", null, "Завершено"]);
  assert.ok(view(over, true).spoken.includes("Завершено"));
});

test("only a lesson that still waits for its time asks for an action", () => {
  const untimed = view({ startsAt: null });
  assert.deepEqual([untimed.caption, untimed.attention], ["время не назначено", true]);
  assert.ok(untimed.spoken.includes(getDictionary("ru").planner.lessonsList.assignTime));
  const over = view({ startsAt: null, status: "FINISHED" }, true);
  assert.deepEqual([over.caption, over.attention], ["время не назначено", false]);
});

test("a mark takes the place of the audience; what it hides is spoken", () => {
  const row = view({ title: "Пробник", nameNearTime: "Пробник", autoTitle: false, status: "ACTIVE", failedCount: 2, participantsCount: 4, soloStudentName: null });
  assert.deepEqual([row.mark, row.meta], [{ kind: "errors", count: 2 }, null]);
  assert.ok(row.spoken.includes("Идёт") && row.spoken.includes("4 ученика"));
});
