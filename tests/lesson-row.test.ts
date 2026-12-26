// The row of a lesson in the lists of the staff (98 §3.5): one rule for «занятия», the overview and a student's summary.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";

import type { LessonListItem } from "@/api/types";
import { isUntimedLesson, lessonAudience, lessonChips, lessonRowMark, lessonRowView, lessonRunning } from "@/components/lesson-row/logic";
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
  const { manage } = lesson();
  assert.deepEqual(lessonChips({ manage, failedCount: 0, readyCount: 3, participantsCount: 3, pendingCount: 0 }), { errors: null, selecting: null });
  // «подбор идёт» only while a pick still runs (93-sync-lessons §1.9): a failed one is not "in progress".
  assert.deepEqual(lessonChips({ manage, failedCount: 2, readyCount: 1, participantsCount: 3, pendingCount: 0 }), { errors: 2, selecting: null });
  assert.deepEqual(lessonChips({ manage, failedCount: 1, readyCount: 1, participantsCount: 3, pendingCount: 1 }), { errors: 1, selecting: { ready: 1, total: 3 } });
  // A manual lesson of one student whose set is still empty is not «подбор идёт 0 / 1».
  assert.deepEqual(lessonChips({ manage, failedCount: 0, readyCount: 0, participantsCount: 1, pendingCount: 0 }), { errors: null, selecting: null });
  assert.equal(isUntimedLesson({ startsAt: null, status: "PLANNED" }), true);
  assert.equal(isUntimedLesson({ startsAt: null, status: "FINISHED" }), false);
  assert.equal(isUntimedLesson({ startsAt: at(18, 10), status: "PLANNED" }), false);
});

test("lessonRowMark: the first of «Идёт», the pick, «Завершено» — the last only above the fold (98 §3.5)", () => {
  const facts = { manage: lesson().manage, status: "PLANNED" as const, startsAt: at(17, 17), durationMinutes: 60, failedCount: 0, readyCount: 1, participantsCount: 1, pendingCount: 0 };
  const active = { ...facts, status: "ACTIVE" as const, startsAt: at(16, 11, 30) };
  assert.equal(lessonRowMark(facts, now, false), null);
  // Failed picks are no mark: they stand under the caption with a word, and leave the place on the right alone.
  assert.equal(lessonRowMark({ ...facts, failedCount: 2 }, now, false), null);
  assert.deepEqual(lessonRowMark({ ...active, failedCount: 2, pendingCount: 1 }, now, false), { kind: "status", status: "ACTIVE" });
  assert.deepEqual(lessonRowMark({ ...facts, readyCount: 0, pendingCount: 1 }, now, false), { kind: "selecting", ready: 0, total: 1 });
  assert.deepEqual(lessonRowMark({ ...facts, status: "FINISHED" }, now, false), { kind: "status", status: "FINISHED" });
  assert.equal(lessonRowMark({ ...facts, status: "FINISHED" }, now, true), null);
});

// Анна, round 4: the spinner of a pick that had died days ago, in the list and in the student card.
test("a lost pick is an error, not a spinner; what is still picked goes on", () => {
  const facts = lesson({ readyCount: 0, pendingCount: 1, manage: { ...lesson().manage, hasNumbers: false } });
  assert.deepEqual(lessonChips(facts, 1), { errors: 1, selecting: null });
  assert.equal(lessonRowMark(facts, now, false, 1), null);
  const row = lessonRowView(facts, { now, lost: 1, locale: "ru", t: getDictionary("ru").planner, zone });
  assert.deepEqual([row.mark, row.errors], [null, "ошибка подбора: 1"]);
  // Of three one was lost, one goes on; over a ready set of one student nothing is missing.
  const three = lesson({ participantsCount: 3, readyCount: 1, pendingCount: 2, soloStudentName: null });
  assert.deepEqual(lessonChips(three, 1), { errors: 1, selecting: { ready: 1, total: 3 } });
  assert.deepEqual(lessonChips({ ...facts, manage: lesson().manage }, 1), { errors: null, selecting: null });
});

test("«Идёт» only between the start and the end of the timetable", () => {
  const running = (start: string, clock: string, status: LessonListItem["status"] = "ACTIVE") =>
    lessonRunning({ startsAt: start, durationMinutes: 60, status }, Date.parse(clock));
  // The server opens the lesson five minutes earlier: the row still says its time.
  assert.equal(running(at(16, 12), at(16, 11, 56)), false);
  assert.equal(running(at(16, 12), at(16, 12)), true);
  // A cached list of a minute ago: the clock of the screen decides.
  assert.equal(running(at(16, 12), at(16, 12, 1), "PLANNED"), true);
  // Solutions are taken for twenty minutes more, the lesson is over.
  assert.equal(running(at(16, 12), at(16, 13, 5)), false);
  assert.equal(running(at(16, 12), at(16, 12, 30), "FINISHED"), false);
  const early = view({ status: "ACTIVE", startsAt: at(16, 12, 3), title: "Пробник", nameNearTime: "Пробник", autoTitle: false });
  assert.deepEqual([early.mark, early.meta, early.spoken.includes("Идёт")], [null, "Илья Смирнов", false]);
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

test("a mark takes the place of the audience, and the audience goes behind the time", () => {
  const own = { title: "Пробник", nameNearTime: "Пробник", autoTitle: false };
  const now1130 = { status: "ACTIVE" as const, startsAt: at(16, 11, 30) };
  const row = view({ ...own, ...now1130, failedCount: 2, participantsCount: 4, soloStudentName: null });
  assert.deepEqual(shown({ ...own, ...now1130, failedCount: 2, participantsCount: 4, soloStudentName: null }), ["Пробник", "сегодня, 11:30 · 4 ученика", "status", null]);
  assert.equal(row.errors, "ошибка подбора: 2");
  assert.ok(row.spoken.includes("Идёт") && row.spoken.includes("4 ученика") && row.spoken.includes("ошибка подбора: 2"));
  // The running lesson of one student does not lose him; unless he is the title.
  assert.deepEqual(shown({ ...own, ...now1130 }), ["Пробник", "сегодня, 11:30 · Илья Смирнов", "status", null]);
  assert.deepEqual(shown(now1130), ["Илья Смирнов", "сегодня, 11:30", "status", null]);
  assert.deepEqual(shown({ ...own, pendingCount: 1 }), ["Пробник", "завтра, 17:00 · Илья Смирнов", "selecting", null]);
  assert.deepEqual(shown({ ...own, status: "FINISHED", startsAt: at(9, 17) }), ["Пробник", "пн, 9 ноября, 17:00 · Илья Смирнов", null, "Завершено"]);
  assert.deepEqual(shown({ ...own, status: "FINISHED", startsAt: at(9, 17) }, true), ["Пробник", "пн, 9 ноября, 17:00", null, "Илья Смирнов"]);
});

test("failed picks have their own line: the student stays on the right", () => {
  const row = view({ title: "Пробник", nameNearTime: "Пробник", autoTitle: false, failedCount: 1, manage: { ...lesson().manage, hasNumbers: false } });
  assert.deepEqual([row.errors, row.mark, row.meta], ["ошибка подбора: 1", null, "Илья Смирнов"]);
  assert.equal(view().errors, null);
});

test("an edit that was refused does not make a ready lesson of one student look broken", () => {
  // «Замени 220 на что-нибудь посложнее» did not work: his set is there as it was.
  const row = view({ failedCount: 1, readyCount: 0 });
  assert.equal(row.errors, null);
  assert.ok(!row.spoken.some((part) => part.includes("ошибка") || part.includes("Ошибка")));
  // His set is empty, or there are several students and the list does not know whose is.
  assert.equal(view({ failedCount: 1, readyCount: 0, manage: { ...lesson().manage, hasNumbers: false } }).errors, "ошибка подбора: 1");
  assert.equal(view({ failedCount: 1, participantsCount: 3, soloStudentName: null }).errors, "ошибка подбора: 1");
});
