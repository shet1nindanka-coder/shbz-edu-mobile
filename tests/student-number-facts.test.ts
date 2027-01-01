// What is known of a number for one student before it is given to him (src/components/student-number-facts/logic.ts; test people, rounds
// 6 and 7: Игорь gave a number that the student was solving at the lesson of that hour).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { AssignBoardTopic, HomeworkNumberStatus, TeacherHomeworkAssignment, TeacherStudentLesson } from "@/api/types";
import { factsInLine, numberNote, openingTopicId, numbersOnLessons, unfinishedHomeworkNumbers, unmarkedLessonNumbers, type NumberFacts } from "@/components/student-number-facts/logic";
import { fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";

import { common } from "../src/i18n/mobile/common";
import { teacher } from "../src/i18n/mobile/teacher";

const MSK = fixedOffsetZone(180);
const NOW = Date.parse("2026-12-27T13:30:00.000Z");

describe("the topic to open on", () => {
  const topic = (id: string, title: string, statuses: (HomeworkNumberStatus | null)[]) =>
    ({ id, title, numbers: statuses.map((status, index) => ({ id: `${id}${index}`, status })) }) as unknown as AssignBoardTopic;
  const topics = [topic("first", "Линейные уравнения", [null]), topic("done", "Квадратные функции", ["GREEN", "YELLOW"]), topic("now", "Производная", ["GREEN", "RED"])];
  const current = (ids: string[], newest: string | null = null) => ({ topics: ids.map((id) => ({ id })), homeworks: newest ? [{ topic: newest }] : [] });

  it("is the one he works on now, else that of his newest homework, with something left to give; else the first", () => {
    assert.equal(openingTopicId(topics, current(["done", "now"])), "now");
    assert.equal(openingTopicId(topics, current(["gone"], "Производная")), "now");
    assert.equal(openingTopicId(topics, current(["done"], "Квадратные функции")), "first");
    assert.equal(openingTopicId(topics, null), "first");
    assert.equal(openingTopicId([], null), null);
  });

  // Анна, round 10: every linear number lay in a homework of his, and the sheet opened on two closed folds.
  it("passes over a topic whose every number he has been given: the next one of the book, then from its beginning", () => {
    const book = [...topics, topic("last", "Интеграл", [null, null])];
    const given = (...ids: string[]) => (id: string) => ids.includes(id);
    assert.equal(openingTopicId(book, current(["now"]), given()), "now");
    assert.equal(openingTopicId(book, current(["now"]), given("now1")), "last");
    assert.equal(openingTopicId(book, current(["now"]), given("now1", "last0")), "last");
    assert.equal(openingTopicId(book, current(["now"]), given("now1", "last0", "last1")), "first");
    // Another topic of his own goes before the next of the book, and so does that of his newest homework.
    assert.equal(openingTopicId(book, current(["first", "last"]), given("first0")), "last");
    assert.equal(openingTopicId(book, current(["first"], "Интеграл"), given("first0")), "last");
    assert.equal(openingTopicId(book, null, given("first0")), "now");
    // A new student works on nothing yet: the first of the book, and not the one after it.
    assert.equal(openingTopicId(book, current([]), given()), "first");
    assert.equal(openingTopicId(book, null, given()), "first");
    // Nothing is free anywhere: as it was.
    assert.equal(openingTopicId(book, current(["now"]), () => true), "now");
    assert.equal(openingTopicId([], null, given()), null);
  });
});

describe("where a number stands already", () => {
  const lesson = (startsAt: string | null, items: Record<string, string | null>) =>
    ({ startsAt, items: Object.entries(items).map(([homeworkNumberId, result]) => ({ homeworkNumberId, result })) }) as unknown as TeacherStudentLesson;

  it("a lesson of the last week that has begun and has no result for it; the latest of several", () => {
    const found = unmarkedLessonNumbers(
      [
        lesson("2026-12-25T10:00:00.000Z", { n1: null, n3: null }),
        lesson("2026-12-27T13:00:00.000Z", { n1: null, n2: "SOLVED" }),
        lesson("2026-12-19T10:00:00.000Z", { n5: null }),
        lesson(null, { n6: null }),
      ],
      NOW,
    );
    assert.deepEqual([...found].sort(), [["n1", "2026-12-27T13:00:00.000Z"], ["n3", "2026-12-25T10:00:00.000Z"]]);
  });

  // Round 8 (Анна, Ольга): the lesson for tomorrow was prepared, and «Выдать» offered its numbers as if nobody had touched them.
  it("else the nearest lesson ahead, in whatever order the lessons come", () => {
    const lessons = [
      lesson("2027-01-03T16:00:00.000Z", { ahead: null, both: null }),
      lesson("2026-12-28T16:00:00.000Z", { ahead: null, marked: "SOLVED" }),
      lesson("2026-12-27T13:00:00.000Z", { both: null }),
      lesson("2026-12-30T16:00:00.000Z", { ahead: null, both: null }),
    ];
    for (const rows of [lessons, [...lessons].reverse()]) {
      assert.deepEqual([...unmarkedLessonNumbers(rows, NOW)].sort(), [["ahead", "2026-12-28T16:00:00.000Z"], ["both", "2026-12-27T13:00:00.000Z"]]);
    }
  });

  // «Уже заданы»: a number of tomorrow's lesson is his to solve, one left unsolved yesterday is the first to be given home.
  it("a lesson that is ahead, on or without a time holds its numbers without a result; one that is over does not", () => {
    const of = (status: TeacherStudentLesson["status"], items: Record<string, string | null>) => ({ ...lesson(null, items), status });
    const held = numbersOnLessons([of("PLANNED", { a: null, done: "SOLVED" }), of("ACTIVE", { b: null }), of("FINISHED", { c: null })]);
    assert.deepEqual([...held], ["a", "b"]);
  });

  it("a homework that is over and not done; one that is ahead or done is not of this list", () => {
    const hw = (statuses: Record<string, HomeworkNumberStatus | null>, deadlineAt: string | null, handedIn = false) => {
      const numbers = Object.entries(statuses).map(([homeworkNumberId, status]) => ({ homeworkNumberId, status }));
      const solvedCount = numbers.filter(({ status }) => status === "GREEN" || status === "YELLOW").length;
      return { deadlineAt, handedIn, numbers, solvedCount, totalNumbers: numbers.length } as unknown as TeacherHomeworkAssignment;
    };
    const found = unfinishedHomeworkNumbers(
      [hw({ n1: "RED", n2: null, n3: "GREEN" }, "2026-12-25T17:00:00.000Z"), hw({ n1: "RED" }, "2026-12-20T17:00:00.000Z"), hw({ n4: "YELLOW" }, "2026-12-20T17:00:00.000Z"), hw({ n5: null }, "2027-01-02T17:00:00.000Z"), hw({ n6: null }, null), hw({ n2: null, n7: null }, "2026-12-26T17:00:00.000Z", true)],
      NOW,
    );
    // The last one was sent in time: it is not overdue, and its later deadline is the one that is named.
    const sent = { until: "2026-12-26T17:00:00.000Z", sent: true };
    assert.deepEqual([...found], [["n1", { until: "2026-12-25T17:00:00.000Z", sent: false }], ["n2", sent], ["n6", { until: null, sent: false }], ["n7", sent]]);
  });
});

describe("the line of a card", () => {
  const texts = (locale: "ru" | "en") => ({ days: getDictionary(locale).planner.common.days, facts: common[locale].numberFacts });
  const note = (facts: NumberFacts, locale: "ru" | "en" = "ru", zone = MSK) => numberNote(facts, texts(locale), locale, NOW, zone);

  const over = (until: string | null, sent = false) => ({ until, sent });

  it("names the day of the lesson and the deadline that is over", () => {
    assert.equal(note({}), null);
    assert.equal(note({ lessonAt: "2026-12-27T13:00:00.000Z" }), "На занятии сегодня, ещё без отметки");
    assert.equal(note({ lessonAt: "2026-12-26T13:00:00.000Z" }), "На занятии вчера, ещё без отметки");
    assert.equal(note({ lessonAt: "2026-12-24T13:00:00.000Z" }), "На занятии 24 дек., ещё без отметки");
    assert.equal(note({ unfinished: over("2026-12-25T17:00:00.000Z") }), "Уже в ДЗ до 25 дек., просрочено");
    assert.equal(note({ unfinished: over("2026-12-25T17:00:00.000Z", true) }), "Уже в ДЗ до 25 дек., ждёт проверки");
    assert.equal(note({ unfinished: over("2026-12-25T17:00:00.000Z", true) }, "en"), "Already in homework due 25 Dec, awaiting a check");
    assert.equal(note({ unfinished: over(null) }), "Уже в ДЗ");
    // The page «Выдать» puts the deadline that is ahead after it (Анна, round 8: «…19:00 · Уже в ДЗ до 30 дек.»).
    assert.deepEqual(factsInLine(["На занятии завтра, 19:00", "Уже в ДЗ до 30 дек."]), ["На занятии завтра, 19:00", "уже в ДЗ до 30 дек."]);
    assert.deepEqual([factsInLine([null, "Уже в ДЗ до 30 дек."]), factsInLine([null, null])], [["Уже в ДЗ до 30 дек."], []]);
    assert.equal(note({ lessonAt: "2026-12-27T13:00:00.000Z", unfinished: over("2026-12-25T17:00:00.000Z") }), "На занятии сегодня, ещё без отметки · уже в ДЗ до 25 дек., просрочено");
    assert.equal(note({ lessonAt: "2026-12-27T13:00:00.000Z", unfinished: over(null) }, "en"), "At the lesson today, not marked yet · already in homework");
  });

  it("of a lesson ahead it says when, to the hour, and nothing of a mark; held together", () => {
    assert.equal(note({ lessonAt: "2026-12-28T16:00:00.000Z" }), "На занятии завтра,\u00a019:00");
    assert.equal(note({ lessonAt: "2026-12-27T16:00:00.000Z" }), "На занятии сегодня,\u00a019:00");
    assert.equal(note({ lessonAt: "2026-12-30T09:00:00.000Z" }), "На занятии 30\u00a0дек.,\u00a012:00");
    assert.equal(note({ lessonAt: "2026-12-28T16:00:00.000Z", unfinished: over("2026-12-25T17:00:00.000Z") }), "На занятии завтра,\u00a019:00 · уже в ДЗ до 25 дек., просрочено");
    assert.equal(note({ lessonAt: "2026-12-28T16:00:00.000Z" }, "en"), "At the lesson tomorrow,\u00a019:00");
    // The moment it begins it waits for its marks.
    assert.equal(note({ lessonAt: new Date(NOW).toISOString() }), "На занятии сегодня, ещё без отметки");
  });

  it("the day is the one of the device", () => {
    // 22:00 UTC of the 26th is the 27th in Moscow already.
    assert.equal(note({ lessonAt: "2026-12-26T22:00:00.000Z" }), "На занятии сегодня, ещё без отметки");
    assert.equal(note({ lessonAt: "2026-12-26T22:00:00.000Z" }, "ru", fixedOffsetZone(0)), "На занятии вчера, ещё без отметки");
  });

  it("says it with the words of the page «Выдать»", () => {
    for (const locale of ["ru", "en"] as const) {
      const { onLesson, inOverdue, inSent, inHomework } = teacher[locale].assign as unknown as Record<string, string>;
      // Once the page reads these very keys, there is nothing to compare.
      if (onLesson !== undefined) assert.deepEqual({ onLesson, inOverdue, inSent, inHomework }, common[locale].numberFacts);
    }
  });
});
