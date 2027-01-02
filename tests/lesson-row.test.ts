// The row of a lesson in the lists of the staff (98 §3.5): one rule for «занятия», the overview and a student's summary.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";

import type { LessonListItem } from "@/api/types";
import { isUntimedLesson, lessonAudience, lessonChips, lessonLeadersFact, lessonRowMark, lessonRowView, lessonRunning, mayMissNumbers, withoutNumbers } from "@/components/lesson-row/logic";
import { mskDate } from "@/domain/moscow-time";
import { fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";

import { common } from "../src/i18n/mobile/common";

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

const texts = common.ru.lesson;
const { noNumbers } = texts;
const { until } = common.ru.schedule;
const view = (extra: Partial<LessonListItem> = {}, past = false) => lessonRowView(lesson(extra), { now, past, locale: "ru", t: getDictionary("ru").planner, noNumbers, until, texts, zone });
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
  const row = lessonRowView(facts, { now, lost: 1, locale: "ru", t: getDictionary("ru").planner, noNumbers, until, texts, zone });
  assert.deepEqual([row.mark, row.errors], [null, "ИИ не подобрал номера"]);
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
  // Until when, in place of how long (102 · 3.3).
  assert.deepEqual(view().spoken, ["завтра, 17:00", "до 18:00", "Илья Смирнов"]);
  assert.equal(view().caption.includes("до"), false);
});

// Кирилл, round 10: a lesson that was over at 16:42 still went «до 17:35».
test("a lesson finished before its time speaks no end until that end has passed; one without a time has none", () => {
  const ended = { status: "FINISHED" as const, startsAt: at(16, 11, 30) };
  assert.deepEqual(view(ended).spoken, ["сегодня, 11:30", "Илья Смирнов", "Завершено"]);
  assert.deepEqual(view({ ...ended, startsAt: at(16, 10, 30) }).spoken, ["сегодня, 10:30", "до 11:30", "Илья Смирнов", "Завершено"]);
  assert.ok(!view({ startsAt: null }).spoken.some((part) => part.startsWith("до ") || part.includes("мин")));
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
  // In one line or in two, the dot hangs at no end of them; the ear gets the plain text.
  assert.equal(row.errors, "ИИ не подобрал номера\u00a0·\u00a02\u00a0ученика");
  assert.ok(row.spoken.includes("Идёт") && row.spoken.includes("4 ученика") && row.spoken.includes("ИИ не подобрал номера · 2 ученика"));
  // The running lesson of one student does not lose him; unless he is the title.
  assert.deepEqual(shown({ ...own, ...now1130 }), ["Пробник", "сегодня, 11:30 · Илья Смирнов", "status", null]);
  assert.deepEqual(shown(now1130), ["Илья Смирнов", "сегодня, 11:30", "status", null]);
  assert.deepEqual(shown({ ...own, pendingCount: 1 }), ["Пробник", "завтра, 17:00 · Илья Смирнов", "selecting", null]);
  assert.deepEqual(shown({ ...own, status: "FINISHED", startsAt: at(9, 17) }), ["Пробник", "пн, 9 ноября, 17:00 · Илья Смирнов", null, "Завершено"]);
  assert.deepEqual(shown({ ...own, status: "FINISHED", startsAt: at(9, 17) }, true), ["Пробник", "пн, 9 ноября, 17:00", null, "Илья Смирнов"]);
});

test("failed picks have their own line: the student stays on the right", () => {
  const row = view({ title: "Пробник", nameNearTime: "Пробник", autoTitle: false, failedCount: 1, manage: { ...lesson().manage, hasNumbers: false } });
  assert.deepEqual([row.errors, row.mark, row.meta], ["ИИ не подобрал номера", null, "Илья Смирнов"]);
  assert.equal(view().errors, null);
  // What to do about it is spoken alone, and leads to the lesson: «доска занятия» of the site is the whiteboard here (102 · 1.11).
  assert.deepEqual(row.spoken.slice(-2), ["ИИ не подобрал номера", "Откройте занятие: там видно, что не получилось, и можно повторить"]);
  assert.ok(!view().spoken.some((part) => part.includes("Откройте")));
  // Without the texts of the app — the words of the site.
  const site = lessonRowView(lesson({ failedCount: 3, participantsCount: 3, soloStudentName: null }), { now, locale: "ru", t: getDictionary("ru").planner, noNumbers, until, zone });
  assert.equal(site.errors, "ошибка подбора: 3");
});

test("an edit that was refused does not make a ready lesson of one student look broken", () => {
  // «Замени 220 на что-нибудь посложнее» did not work: his set is there as it was.
  const row = view({ failedCount: 1, readyCount: 0 });
  assert.equal(row.errors, null);
  assert.ok(!row.spoken.some((part) => part.includes("ИИ не")));
  // His set is empty, or there are several students and the list does not know whose is.
  assert.equal(view({ failedCount: 1, readyCount: 0, manage: { ...lesson().manage, hasNumbers: false } }).errors, "ИИ не подобрал номера");
  assert.equal(view({ failedCount: 1, participantsCount: 3, soloStudentName: null }).errors?.replace(/\u00a0/g, " "), "ИИ не подобрал номера · 1 ученик");
});

// Игорь, round 7: the lesson of this evening was still empty, and its row read like the one of a ready lesson.
// Анна and Игорь, round 9: so was the one of tomorrow, and the evening before is when it is prepared.
// Анна, round 10: and the one of Tuesday — the list kept silent about it, and the silence read as «всё готово».
test("a lesson of the coming week that has no numbers says so", () => {
  const empty = { readyCount: 0, manage: { ...lesson().manage, hasNumbers: false } };
  const tonight = { ...empty, startsAt: at(16, 18, 30) };
  assert.deepEqual(shown(tonight), ["Илья Смирнов", "сегодня, 18:30 · номеров пока нет", null, null]);
  assert.deepEqual(view(tonight).spoken, ["сегодня, 18:30", "до 19:30", "Илья Смирнов", "номеров пока нет"]);
  assert.deepEqual(shown({ ...tonight, isOpen: true, soloStudentName: null, participantsCount: 3 }), ["Математика", "сегодня, 18:30 · номеров пока нет", null, "3 ученика"]);
  assert.equal(shown({ ...empty, startsAt: at(17, 8) })[1], "завтра, 08:00 · номеров пока нет");
  assert.equal(shown({ ...empty, startsAt: at(17, 18), isOpen: true, soloStudentName: null, participantsCount: 0 })[1], "завтра, 18:00 · пока никто не записался");
  assert.equal(shown({ ...empty, startsAt: at(18, 8) })[1], "ср, 18 ноября, 08:00 · номеров пока нет");
  assert.equal(shown({ ...empty, startsAt: at(23, 20) })[1], "пн, 23 ноября, 20:00 · номеров пока нет");
  // Nobody is there to give numbers to; the set is there; in more than a week; begun; over; without a time.
  assert.equal(shown({ ...tonight, isOpen: true, soloStudentName: null, participantsCount: 0 })[1], "сегодня, 18:30 · пока никто не записался");
  assert.equal(shown({ startsAt: at(16, 18, 30) })[1], "сегодня, 18:30");
  assert.equal(shown({ startsAt: at(17, 8) })[1], "завтра, 08:00");
  assert.equal(shown({ ...empty, startsAt: at(24, 8) })[1], "вт, 24 ноября, 08:00");
  assert.deepEqual(shown({ ...empty, status: "ACTIVE", startsAt: at(16, 11, 30) }).slice(1, 3), ["сегодня, 11:30", "status"]);
  assert.equal(shown({ ...tonight, status: "FINISHED" }, true)[1], "сегодня, 18:30");
  assert.equal(shown({ ...empty, startsAt: null })[1], "время не назначено");
  // A pick that runs, has failed or was lost is the news then.
  assert.equal(shown({ ...tonight, pendingCount: 1 })[1], "сегодня, 18:30");
  assert.equal(shown({ ...tonight, failedCount: 1 })[1], "сегодня, 18:30");
  const lost = lessonRowView(lesson({ ...tonight, pendingCount: 1 }), { now, lost: 1, locale: "ru", t: getDictionary("ru").planner, noNumbers, until, zone });
  assert.equal(lost.caption.includes("номеров"), false);
  // The days are those of the device: at 18:30 of the seventh day a zone six hours ahead is in the eighth already.
  const last = { ...empty, startsAt: at(23, 18, 30) };
  assert.ok(view(last).caption.includes("номеров"));
  const east = lessonRowView(lesson(last), { now, locale: "ru", t: getDictionary("ru").planner, noNumbers, until, zone: fixedOffsetZone(540) });
  assert.equal(east.caption.replace(/\u00a0/g, " "), "вт, 24 ноября, 00:30");
});

// Анна, round 10: of four students three had their numbers, and the fourth was found on the page of the lesson alone.
test("a lesson where only some have numbers says how many have not", () => {
  const group = { soloStudentName: null, isOpen: true, participantsCount: 4, startsAt: at(20, 16) };
  const row = (extra: Partial<LessonListItem> = {}, missing = 1, words: typeof texts | null = texts) =>
    lessonRowView(lesson({ ...group, ...extra }), { now, missing, locale: "ru", t: getDictionary("ru").planner, noNumbers, until, texts: words ?? undefined, zone });
  assert.equal(row().caption.replace(/\u00a0/g, " "), "пт, 20 ноября, 16:00 · у 1 нет номеров");
  assert.ok(row().caption.endsWith("у\u00a01\u00a0нет\u00a0номеров"));
  assert.ok(row({}, 2).spoken.includes("у 2 нет номеров"));
  for (const quiet of [row({}, 0), row({}, 1, null), row({ startsAt: at(24, 16) }), row({ startsAt: at(9, 16), status: "FINISHED" })]) assert.ok(!quiet.caption.includes("нет"));
  // The page is asked only about a lesson where it can be so.
  const asked = (extra: Partial<LessonListItem>) => mayMissNumbers(lesson({ ...group, ...extra }), now, zone);
  assert.equal(asked({}), true);
  assert.deepEqual(
    [{ participantsCount: 1 }, { manage: { ...lesson().manage, hasNumbers: false } }, { startsAt: at(24, 16) }, { startsAt: at(16, 11) }, { startsAt: null }].map(asked),
    [false, false, false, false, false],
  );
});

test("who is without numbers: not one whose pick runs, has failed or was lost, and not one who will not come", () => {
  type Participant = Parameters<typeof withoutNumbers>[0][number];
  const participant = (extra: Partial<Participant> = {}): Participant => ({
    id: "p",
    items: [],
    attendance: "UNKNOWN",
    planGeneratedAt: at(16, 10),
    planError: null,
    createdAt: at(16, 10),
    planRequestedAt: at(16, 10),
    ...extra,
  });
  const count = (...extra: Partial<Participant>[]) => withoutNumbers(extra.map(participant), now);
  assert.equal(count({}), 1);
  assert.equal(count({}, { items: [{}] as Participant["items"] }, { attendance: "PRESENT" }), 2);
  assert.equal(count({ attendance: "ABSENT" }, { attendance: "EXCUSED" }), 0);
  assert.equal(count({ planGeneratedAt: null, planError: "aiUnavailable" as Participant["planError"] }), 0);
  assert.equal(count({ planGeneratedAt: null, planRequestedAt: at(16, 11, 55) }, { planGeneratedAt: null, planRequestedAt: at(16, 10) }), 0);
});

// The developer, round 7: «чьё это?» was asked of every row, and the answer stood in the panel of the picked one alone.
test("the developer reads who leads the lesson at the end of the caption", () => {
  const anna = { id: "a", name: "Анна Петрова" };
  const row = (leaders: LessonListItem["leaders"], extra: Partial<LessonListItem> = {}, past = false) =>
    lessonRowView(lesson({ leaders, ...extra }), { now, past, locale: "ru", t: getDictionary("ru").planner, noNumbers, until, leaders: texts, zone });
  const caption = (...args: Parameters<typeof row>) => row(...args).caption.replace(/\u00a0/g, " ");
  assert.equal(caption([anna]), "завтра, 17:00 · ведёт Анна Петрова");
  assert.equal(caption([anna, { id: "i", name: "Игорь Соколов" }]), "завтра, 17:00 · ведёт Анна Петрова и ещё 1");
  assert.equal(caption([], { startsAt: at(9, 17), status: "FINISHED" }, true), "пн, 9 ноября, 17:00 · без ведущего");
  assert.equal(caption([{ id: "d", name: " " }]), "завтра, 17:00 · ведёт разработчик");
  // After everything else, and spoken; the name breaks nowhere.
  const three = { isOpen: true, soloStudentName: null, participantsCount: 3, status: "ACTIVE" as const, startsAt: at(16, 11, 30) };
  assert.equal(caption([anna], three), "сегодня, 11:30 · 3 ученика · ведёт Анна Петрова");
  assert.equal(caption([anna], { isOpen: true, soloStudentName: null, participantsCount: 0 }), "завтра, 17:00 · пока никто не записался · ведёт Анна Петрова");
  assert.equal(caption([anna], { startsAt: at(16, 18), manage: { ...lesson().manage, hasNumbers: false } }), "сегодня, 18:00 · номеров пока нет · ведёт Анна Петрова");
  assert.deepEqual(row([anna]).spoken, ["завтра, 17:00", "до 18:00", "Илья Смирнов", "ведёт Анна Петрова"]);
  assert.ok(row([anna, anna]).caption.endsWith("ведёт Анна\u00a0Петрова и\u00a0ещё\u00a01"));
  // A teacher's rows are his own: nothing is said.
  assert.equal(shown({ leaders: [anna] })[1], "завтра, 17:00");
  assert.equal(lessonLeadersFact([anna, anna, anna], common.en.lesson), "led by Анна Петрова and\u00a02\u00a0more");
  // The eye gets the first of them, the ear every one.
  assert.ok(row([anna, { id: "i", name: "Игорь Соколов" }]).spoken.includes("ведут Анна Петрова, Игорь Соколов"));
});
