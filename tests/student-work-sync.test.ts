// Rules of the student's homework and «Занятие» screens added at the 21.12.2026 sync (93-sync-student §2.4,
// §2.5, §2.9; 94 R8, R25): src/screens/student/work/sync-model.ts.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import { SCHOOL_ZONE } from "../src/domain/time-zone";
import { getDictionary } from "../src/i18n/get-dictionary";
import {
  boardLessonId,
  canSendAgain,
  conditionInPdf,
  daysLeftText,
  deadlineTone,
  heldChanges,
  homeworkFact,
  homeworkHint,
  homeworkUrgency,
  joinAnswer,
  homeworkTitles,
  leadersLabel,
  marksAreOld,
  lessonHeaderLine,
  lessonTimeFact,
  nextLessonLine,
  numbersByTopic,
  theoryTopics,
  topicCount,
} from "../src/screens/student/work/sync-model";

const ru = getDictionary("ru");
const en = getDictionary("en");
const zone = SCHOOL_ZONE;
// 16 November 2026, 12:00 in Moscow (a Monday).
const NOW = Date.parse("2026-11-16T09:00:00Z");
const file = { id: "f", originalName: "a.pdf", mimeType: "application/pdf", size: 1, uploadedAt: "2026-11-01T00:00:00Z" };

describe("homeworkUrgency / deadlineTone", () => {
  it("today and tomorrow are urgent, later is not", () => {
    assert.deepEqual(homeworkUrgency("2026-11-16T20:59:00Z", false, NOW, zone), { days: 0, urgent: true });
    assert.deepEqual(homeworkUrgency("2026-11-17T20:59:00Z", false, NOW, zone), { days: 1, urgent: true });
    assert.deepEqual(homeworkUrgency("2026-11-18T20:59:00Z", false, NOW, zone), { days: 2, urgent: false });
  });

  it("no count for a done, overdue or undated homework", () => {
    assert.equal(homeworkUrgency("2026-11-17T20:59:00Z", true, NOW, zone), null);
    assert.equal(homeworkUrgency("2026-11-15T20:59:00Z", false, NOW, zone), null);
    assert.equal(homeworkUrgency(null, false, NOW, zone), null);
    assert.equal(homeworkUrgency("not a date", false, NOW, zone), null);
  });

  it("red wins over yellow; a far deadline is muted", () => {
    assert.equal(deadlineTone(true, null), "attention");
    assert.equal(deadlineTone(false, { days: 1, urgent: true }), "warning");
    assert.equal(deadlineTone(false, { days: 3, urgent: false }), "muted");
    assert.equal(deadlineTone(false, null), "muted");
  });

  it("days left in words (for the screen reader)", () => {
    assert.equal(daysLeftText({ days: 0, urgent: true }, ru.student.daysLeft, "ru"), "срок сегодня");
    assert.equal(daysLeftText({ days: 1, urgent: true }, ru.student.daysLeft, "ru"), "остался 1 день");
    assert.equal(daysLeftText({ days: 3, urgent: false }, ru.student.daysLeft, "ru"), "осталось 3 дня");
    assert.equal(daysLeftText({ days: 5, urgent: false }, ru.student.daysLeft, "ru"), "осталось 5 дней");
  });
});

describe("homework detail", () => {
  const numbers = [
    { homeworkNumberId: "a", topicId: "t2", topicTitle: "Производная", topicTheoryFile: null },
    { homeworkNumberId: "b", topicId: "t1", topicTitle: "Квадратные функции", topicTheoryFile: file },
    { homeworkNumberId: "c", topicId: "t2", topicTitle: "Производная", topicTheoryFile: file },
    { homeworkNumberId: "d", topicId: "t3", topicTitle: "Логарифмы", topicTheoryFile: null },
  ];

  it("one line about the marks: overdue wins, then where they are from", () => {
    assert.equal(homeworkHint(true, true), "overdue");
    assert.equal(homeworkHint(false, true), "oldMarks");
    assert.equal(homeworkHint(false, false), "status");
  });

  // Даша, round 2: the bell brought her to a homework with one more number, and nothing on the page said which.
  it("one fact under the bar: changed since the hand-in, solved before it, counted with mistakes", () => {
    const quiet = { changedAt: null, handedInAt: null, completed: false, untouched: true, mistakes: 0 };
    const at = (hour: number) => `2026-12-26T${hour}:00:00.000Z`;
    assert.equal(homeworkFact(quiet), null);
    assert.equal(homeworkFact({ ...quiet, changedAt: at(12), mistakes: 2, completed: true }), "changed");
    assert.equal(homeworkFact({ ...quiet, changedAt: at(12), handedInAt: at(11), untouched: false }), "changed");
    // Handed in since: he has seen it.
    assert.equal(homeworkFact({ ...quiet, changedAt: at(12), handedInAt: at(13), untouched: false }), null);
    assert.equal(homeworkFact({ ...quiet, completed: true, mistakes: 1 }), "solvedBefore");
    assert.equal(homeworkFact({ ...quiet, completed: true, untouched: false, handedInAt: at(11), mistakes: 1 }), "withMistakes");
    assert.equal(homeworkFact({ ...quiet, completed: true, untouched: false, handedInAt: at(11) }), null);
  });

  it("the change breaks between its parts, not inside one, and no dot hangs at the end of a line", () => {
    assert.equal(heldChanges("добавлены № 308, 310 · убран № 211"), "добавлены\u00a0№\u00a0308, 310; убран\u00a0№\u00a0211");
    assert.equal(heldChanges("added Nos. 308, 310 · removed No. 211"), "added\u00a0Nos.\u00a0308, 310; removed\u00a0No.\u00a0211");
  });

  // Кирилл, 26.12.2026: a homework nobody has touched was red the moment it was set.
  it("marks from before the homework say so until something is handed in", () => {
    const fresh = { numbers: [{ status: "RED" as const }, { status: null }], latestCheck: null, photoGallery: { total: 0 } };
    assert.equal(marksAreOld(fresh), true);
    assert.equal(marksAreOld({ ...fresh, numbers: [{ status: "GREEN" }] }), true);
    assert.equal(marksAreOld({ ...fresh, numbers: [{ status: null }] }), false);
    assert.equal(marksAreOld({ ...fresh, latestCheck: {} }), false);
    assert.equal(marksAreOld({ ...fresh, photoGallery: { total: 2 } }), false);
  });

  it("orders numbers main topic first, then by appearance", () => {
    assert.deepEqual(
      numbersByTopic("t1", numbers).map((number) => number.homeworkNumberId),
      ["b", "a", "c", "d"],
    );
    assert.deepEqual(
      numbersByTopic(null, numbers).map((number) => number.homeworkNumberId),
      ["a", "c", "b", "d"],
    );
    assert.equal(topicCount(numbers), 3);
    assert.equal(topicCount(numbers.slice(0, 1)), 1);
  });

  it("theory topics: only those with a file, main first", () => {
    assert.deepEqual(theoryTopics("t1", numbers), [
      { topicId: "t1", topicTitle: "Квадратные функции", file },
      { topicId: "t2", topicTitle: "Производная", file },
    ]);
    assert.deepEqual(theoryTopics("t3", numbers.slice(3)), []);
  });

  it("«Условие — в PDF» only without a statement and with the tasks file", () => {
    assert.equal(conditionInPdf({ conditionLatex: null, topicTasksFile: file }), true);
    assert.equal(conditionInPdf({ conditionLatex: "  ", topicTasksFile: file }), true);
    assert.equal(conditionInPdf({ conditionLatex: "x^2", topicTasksFile: file }), false);
    assert.equal(conditionInPdf({ conditionLatex: null, topicTasksFile: null }), false);
  });
});

describe("boardLessonId (94 R8)", () => {
  const active = { lessonId: "les_live", startsAt: "2026-11-16T09:00:00Z", durationMinutes: 60 };

  it("next to an active lesson: that lesson while its board is open", () => {
    assert.equal(boardLessonId({ active: active as never, openBoardLessonId: "other" }, NOW), "les_live");
    // The board closes an hour after the end.
    assert.equal(boardLessonId({ active: active as never, openBoardLessonId: "other" }, Date.parse("2026-11-16T11:00:00Z")), null);
  });

  it("without an active lesson: the server's open board", () => {
    assert.equal(boardLessonId({ active: null, openBoardLessonId: "les_soon" }, NOW), "les_soon");
    assert.equal(boardLessonId({ active: null, openBoardLessonId: null }, NOW), null);
  });
});

describe("«Занятие» texts", () => {
  const t = ru.student.lesson;

  it("next lesson today, tomorrow, later", () => {
    assert.equal(nextLessonLine("2026-11-16T14:00:00Z", NOW, "ru", zone, t), "Следующее занятие — сегодня, 17:00");
    assert.equal(nextLessonLine("2026-11-17T13:00:00Z", NOW, "ru", zone, t), "Следующее занятие — завтра, 16:00");
    assert.equal(nextLessonLine("2026-11-21T08:00:00Z", NOW, "ru", zone, t), "Следующее занятие — сб, 21 ноября, 11:00");
    assert.match(nextLessonLine("2026-11-21T08:00:00Z", NOW, "en", zone, en.student.lesson), /Sat 21 November, 11:00/);
  });

  it("leaders", () => {
    assert.equal(leadersLabel([], t), null);
    assert.equal(leadersLabel(["Анна Петрова"], t), "ведёт Анна Петрова");
    assert.equal(leadersLabel(["Анна Петрова", "Игорь Соколов"], t), "ведут Анна Петрова, Игорь Соколов");
  });

  it("the header of a lesson that is on: its name and the one topic, no day and no time", () => {
    const plain = (line: string) => line.replaceAll("\u00a0", " ");
    const item = (topicTitle: string, isExtra = false) => ({ topicTitle, isExtra });
    const line = (nameNearTime: string, items: ReturnType<typeof item>[]) => plain(lessonHeaderLine({ nameNearTime, items }));
    assert.equal(line("Математика", [item("Логарифмы"), item("Логарифмы")]), "Математика · Логарифмы");
    // Several topics are named at their numbers.
    assert.equal(line("Математика", [item("Логарифмы"), item("Дроби")]), "Математика");
    // An own title that says the topic.
    assert.equal(line("Открытое занятие · Логарифмы", [item("Логарифмы")]), "Открытое занятие · Логарифмы");
    // The extra part does not count: the student does not see it yet.
    assert.equal(line("Математика", [item("Логарифмы"), item("Дроби", true)]), "Математика · Логарифмы");
    assert.equal(line("Математика", []), "Математика");
  });

  it("the header of a homework: the words of its row, or its own name with the topics under it", () => {
    const base = { title: null, orderInTopic: 2, mainTopicTitle: "Логарифмы", topicTitle: "Логарифмы, Дроби" };
    const texts = { homeworkN: "ДЗ {n}", homeworkNTopic: "ДЗ {n} · {topic}" };
    assert.deepEqual(homeworkTitles(base, texts), { title: "ДЗ 2 · Логарифмы, Дроби" });
    assert.deepEqual(homeworkTitles({ ...base, title: " Повторение " }, texts), { title: "Повторение", subtitle: "Логарифмы, Дроби" });
    assert.deepEqual(homeworkTitles({ ...base, title: "Повторение", topicTitle: "" }, texts), { title: "Повторение", subtitle: undefined });
  });

  it("the time of an active lesson: until its end while on, else the range", () => {
    const lesson = { startsAt: "2026-11-16T08:30:00Z", endsAt: "2026-11-16T09:30:00Z" };
    assert.equal(lessonTimeFact(lesson, NOW, "ru", zone, t), "Идёт до 12:30");
    assert.equal(lessonTimeFact(lesson, Date.parse("2026-11-16T08:26:00Z"), "ru", zone, t), "11:30–12:30");
    assert.equal(lessonTimeFact(lesson, Date.parse("2026-11-16T09:40:00Z"), "ru", zone, t), "11:30–12:30");
  });
});

describe("«я в классе» until it arrives (95-sync-student §2.5)", () => {
  const refusal = (status: number, code: string, retryAfterSeconds?: number) =>
    new ApiError({ status, code: code as ConstructorParameters<typeof ApiError>[0]["code"], message: "", ...(retryAfterSeconds ? { retryAfterSeconds } : {}) });

  it("no answer, 429 and 5xx: again, not sooner than the server asked for", () => {
    assert.equal(joinAnswer(ApiError.network("нет связи")), false);
    assert.equal(joinAnswer(refusal(500, "internalError")), false);
    assert.deepEqual(joinAnswer(refusal(503, "serviceUnavailable", 5)), { waitMs: 5000 });
    assert.deepEqual(joinAnswer(refusal(429, "rateLimited", 40)), { waitMs: 40_000 });
    assert.equal(joinAnswer(new Error("что-то своё")), false);
  });

  it("any other refusal ends it", () => {
    assert.equal(joinAnswer(refusal(409, "lessonNotActive")), true);
    assert.equal(joinAnswer(refusal(404, "lessonNotFound")), true);
    assert.equal(joinAnswer(refusal(401, "sessionExpired")), true);
  });

  it("the shots of a failed hand-in go again unless a repeat cannot help", () => {
    for (const again of [ApiError.network("нет связи"), refusal(429, "rateLimited", 60), refusal(503, "serverBusy", 60), refusal(503, "queueFull", 120), refusal(409, "alreadyRunning"), refusal(500, "internalError")]) {
      assert.equal(canSendAgain(again), true, again.code);
    }
    for (const code of ["lessonNotActive", "alreadyAccepted", "itemNotFound", "extraPartLocked", "checkDisabled", "uploadUnsupportedType", "uploadRejected"]) {
      assert.equal(canSendAgain(refusal(409, code)), false, code);
    }
  });
});
