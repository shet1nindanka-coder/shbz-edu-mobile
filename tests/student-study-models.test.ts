// Pure rules of the student study screens (02 S1, S3, S4): upcoming homeworks, the state of a homework row
// of a calendar day, the streak texts and the note editor's decisions. The schedule's month and lesson rows
// are covered by tests/student-schedule-model.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ActiveLessonDto, GetHomeworksResponse, HomeworkDeadlineSummary, HomeworkSummaryDto, LessonItemDto, StudentProgressTopicDto, StudentStreak } from "../src/api/types";
import { getDictionary } from "../src/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import { markToneOf, toDeadlineItems } from "../src/screens/student/study/deadline-model";
import { countedTotal, shownTopics, unsetNumberIds, upcomingHomeworks } from "../src/screens/student/study/home-model";
import { homeworksWithNumber, lessonWord, numberInHomeworks, numberPlace, outcomeSaysMark, quotedHomeworkName, type LessonWordTexts } from "../src/screens/student/study/number-model";
import { correctedNow } from "@/domain/server-clock";
import {
  NOTE_MAX_LENGTH,
  adoptServerNote,
  initialNoteText,
  isNoteDirty,
  isSavedNote,
  isUntouchedNote,
  nextNoteMove,
  normalizeNoteDraft,
  noteEntryOf,
  noteStatus,
  type NoteEntry,
} from "../src/screens/student/study/note-model";
import { flameTexts, streakTexts, weekCells } from "../src/screens/student/study/streak-model";

const ru = getDictionary("ru");
const en = getDictionary("en");

function homework(patch: Partial<HomeworkDeadlineSummary> & { id: string }): HomeworkDeadlineSummary {
  return { title: null, orderInTopic: 1, mainTopicTitle: "Логарифмы", topicTitle: "Логарифмы", deadlineAt: "2026-11-20T20:59:00.000Z", totalNumbers: 8, solvedCount: 0, mistakesCount: 0, handedIn: false, ...patch };
}

/** A row of `listHomeworks`; `day` — when it was set, the later the newer. */
function summary(patch: Partial<HomeworkSummaryDto> & { id: string }, day = 1): HomeworkSummaryDto {
  return {
    ...homework(patch),
    topicId: "top_log",
    createdAt: `2026-11-${String(day).padStart(2, "0")}T09:00:00.000Z`,
    solvedPercent: 0,
    photosCount: 0,
    photosReviewed: false,
    sentWithoutAi: false,
    attentionRank: 2,
    latestCheckStatus: null,
    numbers: [],
    ...patch,
  };
}

describe("homeworks of the schedule", () => {
  it("drops homeworks without a deadline and builds the label in the UI language", () => {
    const items = toDeadlineItems(
      [homework({ id: "late", orderInTopic: 2 }), homework({ id: "none", deadlineAt: null }), homework({ id: "c", title: "Подготовка к контрольной" })],
      "ru",
    );
    assert.equal(items.some((item) => item.id === "none"), false);
    assert.equal(items.find((item) => item.id === "late")?.label, "ДЗ 2 · Логарифмы");
    assert.equal(items.find((item) => item.id === "c")?.label, "Подготовка к контрольной · Логарифмы");
    const english = toDeadlineItems([homework({ id: "x", orderInTopic: 3 })], "en");
    assert.equal(english[0]?.label, "Homework 3 · Логарифмы");
  });

  // Полина, round 6: «Логарифмы: работа над ошибками · Логарифмические уравнения» in one weight was read as two homeworks.
  it("the topics stand apart from a name the teacher has given, and nowhere twice", () => {
    const parts = toDeadlineItems([homework({ id: "own", title: "Подготовка к контрольной" }), homework({ id: "auto", orderInTopic: 2 })], "ru").map(({ id, name, topics }) => [id, name, topics]);
    assert.deepEqual(parts, [["auto", "ДЗ 2 · Логарифмы", null], ["own", "Подготовка к контрольной", "Логарифмы"]]);
  });

  // The server sends them in the order they were set; the list of homeworks puts the newer first, and so does the schedule.
  it("of two with one deadline the newer stands first", () => {
    assert.deepEqual(toDeadlineItems([homework({ id: "older" }), homework({ id: "newer" })], "ru").map((item) => item.id), ["newer", "older"]);
  });
});

describe("homeworks of the overview (S1)", () => {
  const items = [
    summary({ id: "done", deadlineAt: "2026-11-10T17:00:00.000Z", solvedCount: 8 }),
    summary({ id: "late", deadlineAt: "2026-11-12T17:00:00.000Z", solvedCount: 3 }),
    summary({ id: "c", deadlineAt: "2026-11-25T17:00:00.000Z" }),
    summary({ id: "a", deadlineAt: "2026-11-18T17:00:00.000Z" }),
    summary({ id: "b", deadlineAt: "2026-11-21T17:00:00.000Z" }),
    summary({ id: "d", deadlineAt: "2026-11-28T17:00:00.000Z" }),
    summary({ id: "e", deadlineAt: "2026-11-30T17:00:00.000Z" }),
  ];
  const now = Date.parse("2026-11-16T09:00:00.000Z");
  const ids = (at: number, limit?: number) => upcomingHomeworks(items, at, new Set(), new Set(), limit).upcoming.map((item) => item.id);

  // 102 · 1.8 (owner 02.01.2027): the overdue ones stood after the four, and on the page nothing said so but a red row.
  it("takes four: the overdue one first, then what is to hand in next; a done one never appears", () => {
    assert.deepEqual(ids(now), ["late", "a", "b", "c"]);
    assert.deepEqual(ids(now, 10), ["late", "a", "b", "c", "d", "e"]);
    // A deadline exactly now is still ahead; a minute later the homework is overdue and moves up.
    const edge = Date.parse("2026-11-18T17:00:00.000Z");
    assert.deepEqual(ids(edge), ["late", "a", "b", "c"]);
    assert.deepEqual(ids(edge + 60_000), ["a", "late", "b", "c"]);
  });

  // 22.12.2026: four old overdue ones had pushed the one due the day after tomorrow off the page.
  it("at most two overdue ones while something is ahead: the nearest deadline is always there", () => {
    const late = (n: number) => summary({ id: `late-${n}`, deadlineAt: `2026-11-0${n}T17:00:00.000Z` });
    const of = (list: HomeworkSummaryDto[], ...waiting: string[]) => {
      const { upcoming, more } = upcomingHomeworks(list, now, new Set(waiting));
      return [upcoming.map((item) => item.id).join(" "), more];
    };
    const four = [late(1), late(2), late(3), late(4)];
    const [a, b, c] = ["a", "b", "c"].map((id) => items.find((item) => item.id === id)!);
    assert.deepEqual(of([...four, a, b, c]), ["late-4 late-3 a b", { overdue: 4 }]);
    // No room is left empty: with one ahead there are three of them, with none all four.
    assert.deepEqual(of([...four, a]), ["late-4 late-3 late-2 a", { overdue: 4 }]);
    assert.deepEqual(of(four), ["late-4 late-3 late-2 late-1", null]);
    assert.deepEqual(of([...four, late(5)]), ["late-5 late-4 late-3 late-2", { overdue: 5 }]);
    // One without a deadline is his as well; one that is with the teacher is not, and gives its place.
    assert.deepEqual(of([...four, summary({ id: "no-deadline" }), a]), ["late-4 late-3 a no-deadline", { overdue: 4 }]);
    assert.deepEqual(of([...four, a], "a"), ["late-4 late-3 late-2 late-1", { overdue: 0 }]);
    assert.deepEqual(of([late(1), late(2), a, b], "a"), ["late-2 late-1 b a", null]);
  });

  it("keeps the order of «дз»: of two with one deadline the newer first", () => {
    assert.deepEqual(upcomingHomeworks([summary({ id: "older" }, 1), summary({ id: "newer" }, 2)], now, new Set()).upcoming.map((item) => item.id), ["newer", "older"]);
  });

  it("«Все ДЗ»: only when not every one fits, with the overdue ones of the whole list", () => {
    const more = (list: HomeworkSummaryDto[], at = now, limit?: number, withTeacher: string[] = []) => upcomingHomeworks(list, at, new Set(withTeacher), new Set(), limit).more;
    assert.deepEqual(more(items), { overdue: 0 });
    assert.deepEqual(more(items, Date.parse("2026-11-22T00:00:00.000Z")), { overdue: 3 });
    assert.equal(more(items, now, 6), null);
    assert.equal(more([]), null);
    assert.deepEqual(more(items.filter((item) => item.id !== "late")), { overdue: 0 });
    // The review of round 8: all that is left of it waits for the teacher, and the row called to him in red.
    assert.deepEqual(more(items, now, undefined, ["late"]), { overdue: 0 });
  });

  // Софья, round 9: the overdue one she had handed in stood before what was still to be done.
  it("one that waits for the teacher stands last, in time or late", () => {
    const order = (...waiting: string[]) => upcomingHomeworks(items, now, new Set(waiting), new Set(), 10).upcoming.map((item) => item.id);
    assert.deepEqual(order("a"), ["late", "b", "c", "d", "e", "a"]);
    assert.deepEqual(order("a", "late"), ["b", "c", "d", "e", "a", "late"]);
    // With four rows it gives its place to another.
    assert.deepEqual(upcomingHomeworks(items, now, new Set(["a"])).upcoming.map((item) => item.id), ["late", "b", "c", "d"]);
  });

  // Артём, round 10: two photos in his fifth homework, and «Обзор» had not a word of it.
  it("those with a photo nobody has handed in stand after the first four, two at most; «Просрочено» leads to what is not in sight", () => {
    const of = (...unsent: string[]) => {
      const { upcoming, more } = upcomingHomeworks(items, now, new Set(), new Set(unsent));
      return [upcoming.map((item) => item.id).join(" "), more];
    };
    assert.deepEqual(of(), ["late a b c", { overdue: 0 }]);
    assert.deepEqual(of("a"), ["late a b c", { overdue: 0 }]);
    assert.deepEqual(of("e"), ["late a b c e", { overdue: 0 }]);
    // Every one is in sight then: no «Все ДЗ», and no row about what is over it.
    assert.deepEqual(of("d", "e"), ["late a b c d e", null]);
    const late = (day: number) => summary({ id: `late-${day}`, deadlineAt: `2026-11-${day}T17:00:00.000Z` });
    const more = [...items, summary({ id: "f", deadlineAt: "2026-12-01T17:00:00.000Z" }), late(11), late(10)];
    const shown = upcomingHomeworks(more, now, new Set(), new Set(["f", "late-10", "e"]));
    assert.deepEqual([shown.upcoming.map((item) => item.id).join(" "), shown.more], ["late late-11 a b late-10 e", { overdue: 0 }]);
    // One of them is still out of sight.
    assert.deepEqual(upcomingHomeworks(more, now, new Set(), new Set(["e"])).more, { overdue: 3 });
  });

  it("something is left to hand in while one homework of all does not wait for the teacher", () => {
    const asks = (...waiting: string[]) => upcomingHomeworks(items, now, new Set(waiting)).asks;
    assert.equal(asks(), true);
    assert.equal(asks("a", "b", "c", "d", "late"), true);
    assert.equal(asks("a", "b", "c", "d", "e", "late"), false);
    assert.equal(upcomingHomeworks([summary({ id: "done", solvedCount: 8 })], now, new Set()).asks, false);
  });
});

// Артём, round 9: eighteen topics, three screens, and the two with red lost among them.
describe("«Мой прогресс» of a phone", () => {
  const now = Date.parse("2026-11-16T09:00:00.000Z");
  const topic = (n: number, red = 0): Pick<StudentProgressTopicDto, "counts" | "numbers"> & { id: string } => ({
    id: `t${n}`,
    counts: { green: 1, yellow: 0, red, none: 3, total: 4 + red },
    numbers: [{ id: `n${n}`, number: String(n), status: null }],
  });
  const book = (length: number, ...red: number[]) => Array.from({ length }, (_, index) => topic(index + 1, red.includes(index + 1) ? 1 : 0));
  const inHomework = (...ids: string[]) => summary({ id: "hw", numbers: ids.map((id) => ({ homeworkNumberId: id, number: id, status: null })) });
  const shown = (...args: Parameters<typeof shownTopics<ReturnType<typeof topic>>>) => {
    const { shown: rows, hidden } = shownTopics(...args);
    return [rows.map((row) => row.id).join(" "), hidden];
  };

  it("up to eight are all there", () => {
    assert.deepEqual(shown(book(8, 7), [], now), ["t1 t2 t3 t4 t5 t6 t7 t8", 0]);
    assert.deepEqual(shown([], [], now), ["", 0]);
  });

  it("of more six: those with red, then those of homeworks that are not done, then by the book — and drawn in its order", () => {
    assert.deepEqual(shown(book(9), [], now), ["t1 t2 t3 t4 t5 t6", 3]);
    assert.deepEqual(shown(book(18, 15, 9), [inHomework("n18", "n12")], now), ["t1 t2 t9 t12 t15 t18", 12]);
    // More red ones than rows: the first of them.
    assert.deepEqual(shown(book(12, 2, 4, 6, 7, 8, 9, 10), [], now), ["t2 t4 t6 t7 t8 t9", 6]);
    // A homework that is done asks for nothing.
    assert.deepEqual(shown(book(9), [{ ...inHomework("n9"), solvedCount: 8 }], now), ["t1 t2 t3 t4 t5 t6", 3]);
  });
});

describe("«засчитано 10» of «Мой прогресс» (102 · 7.16)", () => {
  const topic = (green: number, yellow: number, red = 0) => ({ counts: { green, yellow, red, none: 3, total: green + yellow + red + 3 } });

  it("green and yellow of every topic, also of those behind «Показать ещё»; nothing but red is 0, and the word stands alone", () => {
    assert.equal(countedTotal([topic(5, 0), topic(1, 2, 4), topic(0, 2)]), 10);
    const year = Array.from({ length: 20 }, () => ({ ...topic(1, 1), numbers: [] }));
    assert.equal(shownTopics(year, [], 0).shown.length, 6);
    assert.equal(countedTotal(year), 40);
    assert.equal(countedTotal([topic(0, 0, 2)]), 0);
    assert.equal(countedTotal([]), 0);
  });
});

// Полина, Даша, Саша, Софья, round 2: a red number of a homework that is done, or of none, said nothing.
describe("where a number is set", () => {
  it("names a homework in quotes by its own title, and the first one of a topic by the topic: it has no number (102 · 1.10)", () => {
    const of = (patch: Partial<HomeworkSummaryDto>) => quotedHomeworkName(summary({ id: "hw", ...patch }));
    assert.equal(of({}), "Логарифмы");
    assert.equal(of({ topicTitle: "Логарифмы, Дроби" }), "Логарифмы, Дроби");
    assert.equal(of({ title: " Подготовка к контрольной " }), "Подготовка к контрольной");
    assert.equal(of({ orderInTopic: 2 }), null);
    assert.equal(of({ orderInTopic: 2, title: "Своё" }), "Своё");
    assert.equal(of({ topicTitle: "", mainTopicTitle: undefined }), null);
  });

  const now = Date.parse("2026-11-16T09:00:00.000Z");
  const holds = (...ids: string[]) => ids.map((id) => ({ homeworkNumberId: id, number: id, status: null }));
  const list = (...assignments: HomeworkSummaryDto[]): Pick<GetHomeworksResponse, "available" | "assignments"> => ({ available: true, assignments });
  const near = summary({ id: "near", deadlineAt: "2026-11-18T17:00:00.000Z", numbers: holds("113") });
  const far = summary({ id: "far", deadlineAt: "2026-11-25T17:00:00.000Z", numbers: holds("113") }, 5);
  const done = summary({ id: "done", solvedCount: 8, numbers: holds("113", "121") }, 2);
  // The day its row in «дз» names: the newest of them first, as there.
  const doneLater = summary({ id: "doneLater", deadlineAt: "2026-11-27T17:00:00.000Z", solvedCount: 8, numbers: holds("121") }, 9);
  const item = (patch: Partial<LessonItemDto>): LessonItemDto => ({
    id: "li_1", order: 1, isExtra: false, number: "207", homeworkNumberId: "207", topicId: "top", topicTitle: "Тема", conditionLatex: null,
    result: null, submission: null, closed: false, canSubmit: true, passed: false, ...patch,
  });
  const lesson = (items: LessonItemDto[], closesAt = "2026-11-16T10:00:00.000Z"): Pick<ActiveLessonDto, "items" | "closesAt"> => ({ items, closesAt });
  const of = (id: string, status: "GREEN" | "RED" | null, homeworks: Parameters<typeof numberPlace>[1], active: Parameters<typeof numberPlace>[2] = null) => {
    const place = numberPlace({ id, status }, homeworks, active, now);
    return place && { homework: place.homework?.assignment.id ?? null, done: place.homework?.done ?? null, lesson: place.lessonItem?.id ?? null, nowhere: place.nowhere };
  };

  it("names an unfinished homework first, then the newest one that is done, whatever the mark is", () => {
    const all = list(done, far, near, doneLater);
    assert.deepEqual(of("113", "GREEN", all), { homework: "near", done: false, lesson: null, nowhere: null });
    assert.deepEqual(of("113", "RED", list(done)), { homework: "done", done: true, lesson: null, nowhere: null });
    assert.deepEqual(of("121", "GREEN", all), { homework: "doneLater", done: true, lesson: null, nowhere: null });
    assert.deepEqual(homeworksWithNumber(all.assignments, "121").map((entry) => entry.id), ["done", "doneLater"]);
  });

  // 102 · 1.8: «дз» has the overdue ones first. The number leads to the homework it can still be handed in with in time.
  it("of two unfinished ones names the one that is in time, not the overdue one", () => {
    const late = summary({ id: "late", deadlineAt: "2026-11-12T17:00:00.000Z", numbers: holds("113") });
    const noDeadline = summary({ id: "noDeadline", deadlineAt: null, numbers: holds("113") });
    assert.equal(of("113", "RED", list(late, far, near))?.homework, "near");
    assert.equal(of("113", null, list(late, noDeadline))?.homework, "noDeadline");
    assert.equal(of("113", null, list(late, done))?.homework, "late");
  });

  it("a number of no homework and no lesson is told so; of a red and of a solved one where the mark has come from", () => {
    // Илья, round 7: «Сейчас не задан» under a red one did not say where the red had come from.
    assert.deepEqual(of("127", "RED", list(near)), { homework: null, done: null, lesson: null, nowhere: "red" });
    assert.equal(of("127", null, list())?.nowhere, "unset");
    // The lesson that may be on is not read yet: «сейчас не задан» about a number of it would not be true.
    assert.equal(numberPlace({ id: "127", status: null }, list(), undefined, now)?.nowhere, null);
    // Саша, round 3: «решено» — of what?
    assert.equal(of("127", "GREEN", list(near))?.nowhere, "solved");
    // Not read yet, or the section is off: nothing is claimed.
    assert.equal(of("127", "RED", undefined), null);
    assert.equal(of("127", "RED", { available: false, assignments: [] }), null);
  });

  it("is found in the list of homeworks by its label, however it is written: their page is asked for before the number has come", () => {
    const written = summary({ id: "hw", numbers: [{ homeworkNumberId: "hn_1", number: "010203", status: "RED" }] });
    assert.deepEqual(numberInHomeworks([near, written], "10203"), { id: "hn_1", status: "RED" });
    assert.deepEqual(numberInHomeworks([near, written], "010203"), { id: "hn_1", status: "RED" });
    assert.equal(numberInHomeworks([near, written], "10204"), null);
    assert.equal(numberInHomeworks(undefined, "10203"), null);
  });

  it("the lesson that is on is named while it is on, and its closed extra part is not", () => {
    assert.deepEqual(of("207", "RED", list(near), lesson([item({})])), { homework: null, done: null, lesson: "li_1", nowhere: null });
    assert.equal(of("207", "RED", list(near), lesson([item({})], "2026-11-16T08:59:00.000Z"))?.nowhere, "red");
    const locked = lesson([item({ id: "li_main", homeworkNumberId: "204" }), item({ id: "li_extra", order: 2, isExtra: true })]);
    assert.equal(of("207", null, list(), locked)?.lesson, null);
    const open = lesson([item({ id: "li_main", homeworkNumberId: "204", passed: true }), item({ id: "li_extra", order: 2, isExtra: true })]);
    assert.equal(of("207", null, list(), open)?.lesson, "li_extra");
  });
});

// Илья, Тимур, round 7: in one group with the rest the numbers nobody had given looked like a debt.
describe("the numbers of a topic that nothing asks for", () => {
  const now = Date.parse("2026-11-16T09:00:00.000Z");
  const numbers = (["204", "207", "208", "211", "212"] as const).map((id) => ({ id, number: id, status: id === "211" ? ("RED" as const) : id === "212" ? ("GREEN" as const) : null }));
  const holds = (...ids: string[]) => ids.map((id) => ({ homeworkNumberId: id, number: id, status: null }));
  const item = (id: string, patch: Partial<LessonItemDto> = {}): LessonItemDto => ({
    id: `li_${id}`, order: 1, isExtra: false, number: id, homeworkNumberId: id, topicId: "top", topicTitle: "Тема", conditionLatex: null,
    result: null, submission: null, closed: false, canSubmit: true, passed: false, ...patch,
  });
  const homeworks = (...assignments: HomeworkSummaryDto[]) => ({ available: true, assignments });
  const active = summary({ id: "hw", totalNumbers: 2, solvedCount: 0, numbers: holds("204", "900") });
  const done = summary({ id: "done", totalNumbers: 1, solvedCount: 1, numbers: holds("207") });
  const unset = (...args: [Parameters<typeof unsetNumberIds>[1], Parameters<typeof unsetNumberIds>[2]]) => {
    const ids = unsetNumberIds({ numbers }, ...args, now);
    return ids && [...ids];
  };

  it("are the unmarked ones that stand in no unfinished homework and not on the lesson that is on", () => {
    assert.deepEqual(unset(homeworks(active, done), null), ["207", "208"]);
    const lesson = (closesAt: string, ...items: LessonItemDto[]) => ({ items, closesAt });
    assert.deepEqual(unset(homeworks(active), lesson("2026-11-16T10:00:00.000Z", item("207"))), ["208"]);
    assert.deepEqual(unset(homeworks(active), lesson("2026-11-16T08:59:00.000Z", item("207"))), ["207", "208"], "the lesson is over");
    // The extra part of the lesson is not named before it opens: here neither, or its tile would tell of it.
    assert.deepEqual(unset(homeworks(), lesson("2026-11-16T10:00:00.000Z", item("204"), item("207", { order: 2, isExtra: true }))), ["207", "208"]);
  });

  it("are not guessed while the homeworks or the lesson are not read", () => {
    assert.equal(unset(undefined, null), null);
    assert.equal(unset({ available: false, assignments: [] }, null), null);
    assert.equal(unset(homeworks(active), undefined), null);
  });
});

// Полина, Артём, Мария, round 7: the page of a yellow number said it three times, in three words.
describe("a number whose outcome is said under its statement", () => {
  const says = (patch: Partial<Parameters<typeof outcomeSaysMark>[1]>, status: Parameters<typeof outcomeSaysMark>[0] = "YELLOW") =>
    outcomeSaysMark(status, { verdict: null, lesson: null, reading: false, ...patch });

  it("needs no mark over it, and an outcome that says something else leaves the mark", () => {
    assert.equal(says({ verdict: "correctLater" }), true);
    assert.equal(says({ lesson: { tone: "YELLOW", text: "Засчитано", remark: null } }), true);
    assert.equal(says({}), false);
    assert.equal(says({ verdict: "correctLater", lesson: { tone: "waiting", text: "Проверяется…", remark: null } }), false, "the lesson speaks, and it does not say the mark");
    // The page would jump twice: the mark would go as the line comes.
    assert.equal(says({ reading: true }), true);
    assert.equal(says({ verdict: "correctLater", reading: true }, null), false, "no mark at all");
    // A green one has its own line: «решено» over «Автопроверка: верно» was twice as well.
    assert.equal(says({ verdict: "correct" }, "GREEN"), true);
    assert.equal(says({ lesson: { tone: "GREEN", text: "Принято", remark: null } }, "GREEN"), true);
    assert.equal(says({ reading: true }, "GREEN"), true);
    assert.equal(says({}, "GREEN"), false);
  });

  // Даша: 113 had «не решено» and «перерешай» on its page, and «перерешай» alone on its card in the homework.
  it("is red once as well, as on its card in the homework", () => {
    assert.equal(says({ verdict: "redo" }, "RED"), true);
    assert.equal(says({ verdict: "teacherRedo" }, "RED"), true);
    assert.equal(says({ lesson: { tone: "RED", text: "На занятии: перерешай", remark: null } }, "RED"), true);
    assert.equal(says({ reading: true }, "RED"), true);
    // Софья, round 10: 207 was handed in again on the lesson, and the old red stood over «отметку поставит учитель».
    for (const broken of [false, true]) assert.equal(says({ broken, lesson: { tone: "waiting", text: "Сдано на занятии", remark: null } }, "RED"), true);
    // Of a statement with the mistake nobody says «перерешай»; «Проверит учитель» does not say what the mark is.
    assert.equal(says({ verdict: "redo", broken: true }, "RED"), false);
    assert.equal(says({ broken: true, lesson: { tone: "RED", text: "На занятии: перерешай", remark: null } }, "RED"), false);
    assert.equal(says({ verdict: "teacher" }, "RED"), false);
    assert.equal(says({ lesson: { tone: "failed", text: "Проверка не закончилась", remark: null } }, "RED"), false);
    assert.equal(says({}, "RED"), false);
  });
});

// Софья, Полина, round 5: five minutes after «1 у учителя» the page of the number said «в твоих ДЗ его нет», and during the lesson
// «Перерешай» without a word of what was wrong.
describe("what a lesson has said of a number, on its page", () => {
  const HANDED = "2026-11-16T09:00:00.000Z";
  const now = Date.parse("2026-11-16T10:00:00.000Z");
  const texts: LessonWordTexts = {
    outcome: { accepted: "Принято", partial: "Засчитано", redo: "Перерешай", returned: "Учитель не засчитал. Спроси его", skipped: "Не успел", correct: "Верно", teacher: "Проверит учитель", unclear: "Фото не разобрали" },
    checking: "Проверяется…",
    failure: (code) => `Сорвалась: ${code}`,
    handedIn: "Сдано {when}",
    waits: "Сдано {when}, отметку поставит учитель",
    unclear: "Сдано {when}, решение не разобрали",
    redo: "На занятии: перерешай",
    when: () => "сегодня в 12:00",
  };
  type Submission = NonNullable<LessonItemDto["submission"]>;
  const submission = (patch: Partial<Submission>): Submission => ({
    id: "sub_1", itemId: "li_1", status: "DONE", verdict: "UNCERTAIN", comment: null, errorCode: null, submittedAt: HANDED, checkedAt: HANDED, checkSkipped: false, ...patch,
  });
  const wrong = submission({ verdict: "INCORRECT", comment: "Ошибка в знаке." });
  const after = (patch: Partial<Submission>, extra: { result?: LessonItemDto["result"]; status?: "GREEN" | "YELLOW" | "RED" | null; checkedAt?: string; at?: number } = {}) =>
    lessonWord(
      {
        status: extra.status ?? null,
        item: null,
        record: { lessonId: "les_1", submittedAt: HANDED, result: extra.result ?? null, submission: submission(patch), seenAt: now },
        checkedAt: extra.checkedAt ?? null,
        now: extra.at ?? now,
      },
      texts,
    );

  // «Перерешай» named by the lesson: under «не решено» of a homework it did not say whose word it is (Вера, round 6).
  it("while the lesson is on — the words and the remark of its card", () => {
    const on = (item: Pick<LessonItemDto, "result" | "submission"> & { closed?: boolean }, checkedAt: string | null = null) => lessonWord({ status: null, item, record: null, checkedAt, now }, texts);
    assert.deepEqual(on({ result: null, submission: wrong }), { tone: "RED", text: "На занятии: перерешай", remark: "Ошибка в знаке." });
    assert.equal(on({ result: "SOLVED", submission: null })?.text, "Принято");
    // One the teacher has given back after the check had counted it takes no photo any more: no «перерешай» without a button.
    assert.deepEqual(on({ result: "NOT_SOLVED", submission: submission({ verdict: "CORRECT" }), closed: true }), { tone: "RED", text: "Учитель не засчитал. Спроси его", remark: null });
    assert.equal(on({ result: "NOT_SOLVED", submission: wrong, closed: false })?.text, "На занятии: перерешай");
    // Полина: a photo was being checked, and the page said «Задан на занятии» and nothing else.
    for (const status of ["PENDING", "CHECKING"] as const) {
      assert.deepEqual(on({ result: null, submission: submission({ status, verdict: null }) }), { tone: "waiting", text: "Проверяется…", remark: null });
    }
    assert.equal(on({ result: null, submission: submission({ status: "FAILED", verdict: null, errorCode: "timeout" }) })?.text, "Сорвалась: timeout");
    assert.equal(on({ result: null, submission: null }), null);
    // A photo handed in with the homework since then: the check of it speaks.
    assert.equal(on({ result: null, submission: wrong }, "2026-11-16T09:30:00.000Z"), null);
  });

  // In a homework it had to say that it was the lesson; on the page of the number a bare «Проверит учитель» did not say when (round 10).
  it("while it is on, what waits for the teacher was handed in at the lesson, and when", () => {
    const asked = (patch: Partial<Submission>) =>
      lessonWord({ status: "RED", item: { result: null, submission: submission(patch) }, record: null, checkedAt: null, now }, texts);
    assert.deepEqual(asked({}), { tone: "waiting", text: "Сдано сегодня в 12:00, решение не разобрали", remark: null });
    assert.equal(asked({ checkSkipped: true })?.text, "Сдано сегодня в 12:00, отметку поставит учитель");
    assert.equal(asked({ verdict: "INCORRECT" })?.text, "На занятии: перерешай");
  });

  it("when it is over — who marks it, or that it is to be solved again", () => {
    // A check that could not read the photo is not one that was left out (Софья, round 7).
    assert.deepEqual(after({}), { tone: "waiting", text: "Сдано сегодня в 12:00, решение не разобрали", remark: null });
    assert.deepEqual(after({ checkSkipped: true, comment: "Проверка выключена" }), { tone: "waiting", text: "Сдано сегодня в 12:00, отметку поставит учитель", remark: null });
    assert.deepEqual(after(wrong), { tone: "RED", text: "На занятии: перерешай", remark: "Ошибка в знаке." });
    // Its check was still on, or had broken off, when the lesson was last seen.
    for (const status of ["CHECKING", "FAILED"] as const) assert.equal(after({ status, verdict: null })?.text, "Сдано сегодня в 12:00");
  });

  it("ends with a mark, with a newer check and after a week", () => {
    assert.equal(after({}, { status: "GREEN" }), null);
    assert.equal(after(wrong, { status: "YELLOW" }), null);
    assert.equal(after(wrong, { status: "RED" })?.tone, "RED");
    assert.equal(after({}, { checkedAt: "2026-11-16T09:30:00.000Z" }), null);
    assert.notEqual(after({}, { checkedAt: "2026-11-15T09:30:00.000Z" }), null);
    assert.equal(after({}, { at: Date.parse("2026-11-23T09:00:00.000Z") }), null);
    assert.equal(after({}, { result: "SKIPPED" }), null);
    assert.equal(lessonWord({ status: null, item: null, record: null, checkedAt: null, now }, texts), null);
  });
});

describe("server clock", () => {
  it("corrects the device clock by the server's", () => {
    const received = 1_000_000;
    // The device is 5 minutes behind the server.
    const serverNow = new Date(received + 300_000).toISOString();
    assert.equal(correctedNow(serverNow, received, received + 60_000), received + 360_000);
    assert.equal(correctedNow(null, received, 42), 42);
    assert.equal(correctedNow("garbage", received, 42), 42);
    assert.equal(correctedNow(serverNow, 0, 42), 42);
  });

  // Даша, round 6: the rows said «Идёт сейчас» and the card over them «Вход открыт», until the next tick of the page's clock.
  it("is never earlier than the answer that has just come", () => {
    const received = Date.parse("2026-12-27T13:40:00.400Z");
    const serverNow = "2026-12-27T13:40:00.000Z";
    // The page's clock ticked at 16:39:40 for the last time.
    assert.equal(correctedNow(serverNow, received, received - 20_400), Date.parse(serverNow));
    // An ordinary tick, after the answer.
    assert.equal(correctedNow(serverNow, received, received + 19_600), Date.parse(serverNow) + 19_600);
    // The device clock was set back by an hour: the time goes on from there and does not freeze at the answer.
    const back = received - 3_600_000;
    assert.equal(correctedNow(serverNow, received, back + 20_000) - correctedNow(serverNow, received, back), 20_000);
  });
});

describe("homework row of a calendar day", () => {
  const [late, done] = toDeadlineItems(
    [
      homework({ id: "late", deadlineAt: "2026-11-20T20:59:00.000Z", solvedCount: 3 }),
      homework({ id: "done", deadlineAt: "2026-11-21T20:59:00.000Z", solvedCount: 8 }),
    ],
    "ru",
  );

  it("turns an unfinished homework red at the instant its deadline passes; a done one never", () => {
    assert.ok(late && done);
    assert.equal(markToneOf(late, Date.parse("2026-11-20T20:58:00.000Z")), "due");
    assert.equal(markToneOf(late, Date.parse("2026-11-20T21:00:00.000Z")), "late");
    assert.equal(markToneOf(done, Date.parse("2026-12-20T00:00:00.000Z")), "done");
  });
});

describe("streak block (S1)", () => {
  function streak(patch: Partial<StudentStreak>): StudentStreak {
    return {
      currentStreak: 0,
      bestStreak: 0,
      solvedToday: 0,
      solvedThisWeek: 0,
      mistakesThisWeek: 0,
      activeDaysThisWeek: 0,
      dailyActivity: [
        { date: "2026-11-10", dayLabel: "x", count: 0 },
        { date: "2026-11-11", dayLabel: "x", count: 1 },
        { date: "2026-11-12", dayLabel: "x", count: 1 },
        { date: "2026-11-13", dayLabel: "x", count: 0 },
        { date: "2026-11-14", dayLabel: "x", count: 2 },
        { date: "2026-11-15", dayLabel: "x", count: 1 },
        { date: "2026-11-16", dayLabel: "x", count: 0 },
      ],
      ...patch,
    };
  }

  it("writes the texts of a running streak", () => {
    const texts = streakTexts(streak({ currentStreak: 3, solvedToday: 2, solvedThisWeek: 5 }), ru.student.weekly, "ru");
    assert.equal(texts.headline, "3\u00a0дня подряд");
    assert.equal(texts.solvedToday, "Сегодня сделано 2\u00a0номера");
    assert.equal(texts.goalTitle, "Цель — 10\u00a0дней подряд");
    assert.equal(texts.goalHint, "Тогда огонёк сменит цвет");
    assert.equal(texts.weekSummary, "За 7 дней решено 5");
  });

  it("writes the texts of an empty streak, in English too", () => {
    const empty = streakTexts(streak({}), ru.student.weekly, "ru");
    assert.equal(empty.headline, "Зажги первый день");
    assert.equal(empty.solvedToday, "Сегодня пока ни одного номера");
    assert.equal(empty.goalTitle, "Цель — 10\u00a0дней подряд");
    assert.equal(empty.weekSummary, "За 7 дней ни одного номера");
    const english = streakTexts(streak({ currentStreak: 1, solvedToday: 1, solvedThisWeek: 1 }), en.student.weekly, "en");
    assert.equal(english.headline, "1 day in a row");
    assert.equal(english.solvedToday, "1\u00a0problem done today");
    assert.equal(english.goalTitle, "Goal: 10 days in a row");
  });

  it("without the AI the flame is the teacher's: neither a homework nor a lesson alone lights it", () => {
    const weekly = ru.student.weekly;
    const home = getMobileDictionary("ru").student.home;
    const texts = { ofNew: { keepAlive: home.keepAliveNew, igniteToday: home.igniteNew }, atLesson: { keepAlive: home.keepAliveAtLesson, igniteToday: home.igniteAtLesson } };
    const flame = (hasHomework: boolean, byTeacher: boolean) => flameTexts(weekly, texts, { hasHomework, byTeacher });
    // With it a NEW number does: one that is counted already, handed in once more, writes no mark (102 · 5.6).
    assert.deepEqual(flame(true, false), { keepAlive: "Реши новый номер — огонёк не погаснет", igniteToday: "Реши новый номер — огонёк загорится" });
    // On a lesson an old one does too.
    assert.deepEqual(flame(false, false), { keepAlive: "Реши номер на занятии — огонёк не погаснет", igniteToday: "Реши номер на занятии — огонёк загорится" });
    for (const hasHomework of [true, false]) assert.deepEqual(flame(hasHomework, true), { keepAlive: weekly.keepAliveTeacher, igniteToday: weekly.igniteTeacher });
    assert.equal(weekly.igniteTeacher, "Огонёк загорится, когда учитель отметит номер");
  });

  it("has no next goal at the top colour", () => {
    const top = streakTexts(streak({ currentStreak: 1000 }), ru.student.weekly, "ru");
    assert.equal(top.goalTitle, "Максимальный цвет");
    assert.equal(top.goalHint, null);
  });

  it("derives the weekday labels from the dates and marks the last cell as today", () => {
    const cells = weekCells(streak({}), ru.student.weekdaysShort, ru.student.weekly);
    assert.deepEqual(cells.map((cell) => cell.label), ["Вт", "Ср", "Чт", "Пт", "Сб", "Вс", "Пн"]);
    assert.deepEqual(cells.map((cell) => cell.active), [false, true, true, false, true, true, false]);
    assert.deepEqual(cells.map((cell) => cell.isToday), [false, false, false, false, false, false, true]);
    assert.equal(cells[4]?.accessibilityLabel, "Сб: закрыто номеров — 2");
    assert.equal(cells[6]?.accessibilityLabel, "Пн: нет закрытых номеров");
    assert.equal(weekCells(streak({}), en.student.weekdaysShort, en.student.weekly)[0]?.label, "Tue");
  });
});

describe("personal note (S3)", () => {
  it("is dirty only when the trimmed draft differs from the saved value", () => {
    assert.equal(isNoteDirty("  спросить про корень ", "спросить про корень"), false);
    assert.equal(isNoteDirty("", "   "), false);
    assert.equal(isNoteDirty("", "спросить"), true);
    assert.equal(isNoteDirty("спросить!", "спросить"), true);
  });

  // Софья, 26.12.2026: after a return nothing said whether the question had arrived.
  it("a text the server has is saved on every visit, an empty field is not", () => {
    assert.equal(isSavedNote("почему минус?", "почему минус?"), true);
    assert.equal(isSavedNote(" почему минус? ", "почему минус?"), true);
    assert.equal(isSavedNote("почему минус", "почему минус?"), false);
    assert.equal(isSavedNote("", ""), false);
  });

  it("normalises a draft like the server: trim, then cut to 240", () => {
    assert.equal(normalizeNoteDraft("  abc  "), "abc");
    assert.equal(normalizeNoteDraft(` ${"я".repeat(300)} `).length, NOTE_MAX_LENGTH);
    assert.equal(normalizeNoteDraft("   "), "");
    // The site, 26.12.2026: an emoji cut by the limit goes whole, as the server keeps it, and is no change to be sent.
    const cut = `${"я".repeat(NOTE_MAX_LENGTH - 1)}😀`;
    assert.equal(normalizeNoteDraft(cut), "я".repeat(NOTE_MAX_LENGTH - 1));
    assert.equal(isNoteDirty(cut.slice(0, NOTE_MAX_LENGTH), normalizeNoteDraft(cut)), false);
  });

  it("starts the field with a draft that still waits for a connection", () => {
    assert.equal(initialNoteText("с сервера", null), "с сервера");
    assert.equal(initialNoteText("с сервера", undefined), "с сервера");
    assert.equal(initialNoteText("с сервера", "черновик"), "черновик");
    // A queued clearing is a draft too.
    assert.equal(initialNoteText("с сервера", ""), "");
  });

  it("shows one status at a time: saving, then queued, then the saved flash", () => {
    assert.equal(noteStatus({ saving: true, queued: true, savedFlash: true }), "saving");
    assert.equal(noteStatus({ saving: false, queued: true, savedFlash: true }), "queued");
    assert.equal(noteStatus({ saving: false, queued: false, savedFlash: true }), "saved");
    assert.equal(noteStatus({ saving: false, queued: false, savedFlash: false }), null);
  });

  it("a waiting draft on an online device is «retrying», not «will save when online»", () => {
    assert.equal(noteStatus({ saving: false, queued: true, savedFlash: false, online: true }), "retrying");
    assert.equal(noteStatus({ saving: false, queued: true, savedFlash: false, online: false }), "queued");
    assert.equal(noteStatus({ saving: true, queued: true, savedFlash: false, online: true }), "saving");
    assert.equal(noteStatus({ saving: false, queued: false, savedFlash: true, online: true }), "saved");
  });

  it("a question that is being written is a draft, whatever is on its way", () => {
    assert.equal(noteStatus({ held: true, saving: true, queued: true, savedFlash: false, online: true, sending: true }), "draft");
    assert.equal(noteStatus({ held: true, saving: false, queued: true, savedFlash: false, online: false }), "draft");
    const empty = { text: "", error: null, cleared: null };
    // An erased question that has not gone yet is no untouched field.
    assert.equal(isUntouchedNote({ ...empty, status: "draft" }), false);
    assert.equal(isUntouchedNote({ ...empty, status: "queued" }), false);
    assert.equal(isUntouchedNote({ ...empty, status: null }), true);
  });

  describe("what becomes of the text of an editor (102 · 5.7)", () => {
    const entry = (patch: Partial<NoteEntry>): NoteEntry => ({ note: "один", at: 5, refused: false, refusedAt: null, retryAt: null, held: false, unsure: false, ...patch });
    const held = entry({ held: true });
    const refused = entry({ refused: true });
    const move = (patch: Partial<Parameters<typeof nextNoteMove>[0]>) =>
      nextNoteMove({ draft: "один", typed: true, own: true, saved: "", server: "", entry: null, keeps: false, question: true, moment: "pause", blocked: false, ...patch });

    it("a question is kept at a pause and goes at every end; a note to oneself goes at the pause", () => {
      assert.equal(move({}), "keep");
      assert.equal(move({ entry: held, draft: "один два" }), "keep");
      assert.equal(move({ entry: entry({}), draft: "один два" }), "keep");
      for (const moment of ["done", "again", "away", "gone"] as const) assert.equal(move({ moment }), "submit", moment);
      assert.equal(move({ question: false }), "submit");
    });

    it("what lies there goes as it is, and only by the one who has put it there — or by who leaves the field", () => {
      const lies = { entry: held, typed: false } as const;
      assert.equal(move({ ...lies, keeps: true }), "none");
      for (const moment of ["done", "again", "away", "gone"] as const) assert.equal(move({ ...lies, keeps: true, moment }), "release", moment);
      assert.deepEqual((["pause", "done", "again", "away", "gone"] as const).map((moment) => move({ ...lies, own: false, moment })), ["none", "none", "release", "none", "none"]);
      // What the queue has is newer than what this editor has drawn.
      assert.equal(move({ ...lies, own: false, draft: "о", moment: "gone" }), "none");
    });

    it("the saved text put back leaves nothing to send, but for one that may have been overtaken", () => {
      const back = { draft: " старый ", saved: "старый", server: "старый" } as const;
      assert.equal(move(back), "none");
      assert.equal(move({ ...back, entry: held }), "discard");
      assert.equal(move({ ...back, entry: refused }), "discard");
      assert.equal(move({ ...back, entry: { ...held, unsure: true } }), "keep");
      assert.equal(move({ ...back, entry: entry({}), moment: "again" }), "submit");
      // … or of which the page says another thing.
      assert.equal(move({ ...back, server: "с планшета", moment: "done" }), "submit");
      assert.equal(move({ draft: "   ", moment: "again" }), "none");
    });

    it("what was refused, or has left the queue unanswered, is tried again where he has pressed or left, and only what was written here", () => {
      const rests = { typed: false } as const;
      assert.equal(move({ ...rests, entry: refused, moment: "done" }), "none");
      assert.equal(move({ ...rests, entry: refused, moment: "again" }), "submit");
      assert.equal(move({ ...rests, moment: "gone" }), "submit");
      assert.equal(move({ ...rests, own: false, moment: "gone" }), "none");
      assert.equal(move({ ...rests, entry: entry({}), moment: "again" }), "flush");
      assert.equal(move({ ...rests, entry: entry({}), moment: "done" }), "none");
    });

    it("while the wait of a `429` runs nothing goes: the text lies in the queue, refused or kept; on the way out it goes rather than being lost", () => {
      const waits = { blocked: true, moment: "again" } as const;
      assert.equal(move({ ...waits, entry: refused, draft: "один два" }), "amend");
      assert.equal(move({ ...waits, entry: refused, typed: false }), "none");
      assert.equal(move(waits), "keep");
      assert.equal(move({ ...waits, entry: held, keeps: true, typed: false }), "none");
      assert.equal(move({ ...waits, question: false }), "wait");
      assert.equal(move({ ...waits, moment: "gone" }), "submit");
      assert.equal(move({ ...waits, entry: held, keeps: true, typed: false, moment: "gone" }), "release");
    });

    it("reads the entry of the queue", () => {
      const write = { kind: "k", id: "i", userId: "u", createdAt: 1, updatedAt: 7, attempts: 0, payload: { note: "один" } };
      assert.deepEqual(noteEntryOf(write), entry({ at: 7 }));
      assert.deepEqual(noteEntryOf({ ...write, held: true }), entry({ at: 7, held: true }));
      // A try that got no answer may have arrived.
      assert.equal(noteEntryOf({ ...write, attempts: 1 })?.unsure, true);
      assert.equal(noteEntryOf({ ...write, unsure: true })?.unsure, true);
      assert.deepEqual(noteEntryOf({ ...write, refusal: { code: "rateLimited", message: null, retryAt: 9, at: 8 } }), entry({ at: 7, refused: true, refusedAt: 8, retryAt: 9 }));
      assert.equal(noteEntryOf(null), null);
    });
  });

  describe("a note that changed on the server under an open editor", () => {
    const idle = { saved: "", draft: "", writing: false, typing: false };

    it("replaces the text of an untouched field (a stale cached render followed by the refetch)", () => {
      assert.deepEqual(adoptServerNote(idle, "Заметка перед уходом"), { saved: "Заметка перед уходом", draft: "Заметка перед уходом" });
      // A note removed elsewhere empties an untouched field too.
      assert.deepEqual(adoptServerNote({ ...idle, saved: "старая", draft: "старая" }, ""), { saved: "", draft: "" });
    });

    it("keeps what the student has typed and only moves the baseline", () => {
      assert.deepEqual(adoptServerNote({ ...idle, draft: "пишу" }, "с сервера"), { saved: "с сервера", draft: "пишу" });
      // A typing pause that is still running counts as typed text, even when the draft equals the baseline again.
      assert.deepEqual(adoptServerNote({ ...idle, saved: "а", draft: "а", typing: true }, "б"), { saved: "б", draft: "а" });
    });

    it("ignores its own save coming back, so the field is never rewritten while typing", () => {
      // Saved "abc" (trimmed by the server); the field still holds the trailing space.
      assert.equal(adoptServerNote({ ...idle, saved: "abc", draft: "abc " }, "abc"), null);
      assert.equal(adoptServerNote({ ...idle, saved: "abc", draft: "abc" }, " abc "), null);
    });

    it("ignores the news while a write of this editor is in flight or queued", () => {
      assert.equal(adoptServerNote({ ...idle, draft: "новая", writing: true }, "с сервера"), null);
    });
  });
});
