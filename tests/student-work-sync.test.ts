// Rules of the student's homework and «Занятие» screens added at the 21.12.2026 sync (93-sync-student §2.4,
// §2.5, §2.9; 94 R8, R25): src/screens/student/work/sync-model.ts.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { ScheduleLessonDto } from "../src/api/types";
import { SCHOOL_ZONE } from "../src/domain/time-zone";
import { getDictionary } from "../src/i18n/get-dictionary";
import { studentWork } from "../src/i18n/mobile/student-work";
import { entryWhen } from "../src/screens/student/study/schedule-model";
import {
  boardLessonId,
  canSendAgain,
  daysLeftText,
  deadlineTone,
  heldChanges,
  heldLessonLine,
  homeworkFact,
  homeworkHints,
  homeworkUrgency,
  joinAnswer,
  homeworkTitles,
  leadersLabel,
  laterOf,
  marksOrigin,
  mistakesOutOfSight,
  newestDraftId,
  lessonHeaderLine,
  lessonTimeFact,
  nextLessonLine,
  numbersByTopic,
  openRequests,
  shownMarks,
  statementPlace,
  theoryOfLesson,
  topicsToName,
  theoryOfNumber,
  theoryTopics,
  topicCount,
  requestRows,
  requestsBeside,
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

  it("one line about the marks: overdue, else where they are from, else — to one who has handed in nothing yet — how they are set", () => {
    assert.deepEqual(homeworkHints(true, null), ["overdue"]);
    assert.deepEqual(homeworkHints(false, "old"), ["oldMarks"]);
    assert.deepEqual(homeworkHints(false, null, true), ["status"]);
    // 102 · 9.12: after his first check nobody is told any more, and the line is never said beside another.
    assert.deepEqual(homeworkHints(false, null), []);
    assert.deepEqual(homeworkHints(true, null, true), ["overdue"]);
    assert.deepEqual(homeworkHints(false, "old", true), ["oldMarks"]);
  });

  // Кирилл, Илья, round 10: one fact had five sentences, up to three lines under every fresh homework.
  it("of the marks there are two sentences, whoever checks", () => {
    for (const explains of [true, false]) {
      assert.deepEqual(homeworkHints(false, "old", explains), ["oldMarks"]);
      assert.deepEqual(homeworkHints(true, "old", explains), ["overdue", "oldMarks"]);
      assert.deepEqual(homeworkHints(false, "unsent", explains), ["oldMarksSent"]);
      assert.deepEqual(homeworkHints(true, "unsent", explains), ["overdue", "oldMarksSent"]);
    }
  });

  // 102 · 2.9: a homework given today began with half a red bar for what was written in autumn.
  it("a red mark older than the homework is not shown in it; green, yellow and a red of since are", () => {
    const given = [
      { homeworkNumberId: "204", status: "RED" as const, markedBefore: true },
      { homeworkNumberId: "207", status: "GREEN" as const },
      { homeworkNumberId: "211", status: "RED" as const },
      { homeworkNumberId: "215", status: null },
    ];
    const none = new Set<string>();
    assert.deepEqual(shownMarks(given, none).map(({ homeworkNumberId, status }) => [homeworkNumberId, status]), [["204", null], ["207", "GREEN"], ["211", "RED"], ["215", null]]);
    // The raw ones stay as they came: the records of the checks go on with them.
    assert.equal(given[0].status, "RED");
    // «Перерешать: 204» of a check of this homework: its red is of it, whatever the server says of the day.
    assert.equal(shownMarks(given, new Set(["204"]))[0].status, "RED");
  });

  it("the line about old marks goes with them, and stays while a counted one is there (102 R5)", () => {
    const fresh = { latestCheckStatus: null, photosCount: 0 };
    const old = { homeworkNumberId: "n", status: "RED" as const, markedBefore: true };
    const shown = (...numbers: Parameters<typeof shownMarks>[0]) => shownMarks(numbers, new Set());
    assert.equal(marksOrigin({ ...fresh, numbers: shown(old, old, { homeworkNumberId: "m", status: null }) }), null);
    assert.equal(marksOrigin({ ...fresh, numbers: shown(old) }, true), null);
    assert.equal(marksOrigin({ ...fresh, numbers: shown(old, { homeworkNumberId: "m", status: "YELLOW" }) }), "old");
  });

  // Кирилл and his father, round 7: a homework he had not touched was overdue and red, and nothing said where the red had come from.
  it("an overdue one with marks of earlier work says both, the deadline first", () => {
    assert.deepEqual(homeworkHints(true, "old"), ["overdue", "oldMarks"]);
  });

  // Даша, round 2: the bell brought her to a homework with one more number, and nothing on the page said which.
  it("one fact under the bar: changed since the hand-in, solved before it, counted with mistakes", () => {
    const quiet = { changedAt: null, handedInAt: null, completed: false, untouched: true, attached: 0, withTeacher: 0, mistakes: 0 };
    const at = (hour: number) => `2026-12-26T${hour}:00:00.000Z`;
    assert.equal(homeworkFact(quiet), null);
    assert.equal(homeworkFact({ ...quiet, changedAt: at(12), mistakes: 2, completed: true }), "changed");
    assert.equal(homeworkFact({ ...quiet, changedAt: at(12), handedInAt: at(11), untouched: false }), "changed");
    // Handed in since: he has seen it.
    assert.equal(homeworkFact({ ...quiet, changedAt: at(12), handedInAt: at(13), untouched: false }), null);
    assert.equal(homeworkFact({ ...quiet, completed: true, mistakes: 1 }), "solvedBefore");
    // Полина, round 6: «Сдавать ничего не нужно» stood over «Сдать на проверку · 10 фото».
    assert.equal(homeworkFact({ ...quiet, completed: true, attached: 10 }), null);
    assert.equal(homeworkFact({ ...quiet, completed: true, untouched: false, handedInAt: at(11), mistakes: 1 }), "withMistakes");
    assert.equal(homeworkFact({ ...quiet, completed: true, untouched: false, handedInAt: at(11) }), null);
    // Вера, round 8: «Осталось 2 из 3» does not say that one of the two is not hers.
    assert.equal(homeworkFact({ ...quiet, untouched: false, handedInAt: at(11), withTeacher: 1, mistakes: 1 }), "withTeacher");
    // «Сдано, ждёт проверки» of the whole homework is the headline; a change made since is what the bell brought him for.
    assert.equal(homeworkFact({ ...quiet, attached: 25, waits: true, mistakes: 1 }), "waits");
    assert.equal(homeworkFact({ ...quiet, attached: 25, waits: true, handedInAt: at(11), changedAt: at(12) }), "changed");
    // 102 · 9.13: one sheet of forty — a photo on the phone and a change made since are said first, as of the whole.
    assert.equal(homeworkFact({ ...quiet, attached: 1, part: true, mistakes: 1 }), "part");
    assert.equal(homeworkFact({ ...quiet, attached: 1, part: true, handedInAt: at(11), changedAt: at(12) }), "changed");
    assert.equal(homeworkFact({ ...quiet, attached: 2, part: true, unsentMore: true }), "unsentMore");
    // Тимур, round 10: a second photo of it is not handed in, and that is what he can do.
    assert.equal(homeworkFact({ ...quiet, attached: 2, waits: true, handedInAt: at(11), changedAt: at(12), unsentMore: true }), "unsentMore");
    // Handed in: by the check, or by the newest photo of one that has no check.
    assert.deepEqual([laterOf(null, at(12)), laterOf(at(11), at(12)), laterOf(at(12), at(11)), laterOf(at(11), undefined), laterOf(undefined, null)], [at(12), at(12), at(12), at(11), null]);
  });

  it("the change breaks between its parts, not inside one, and no dot hangs at the end of a line", () => {
    assert.equal(heldChanges("добавлены № 308, 310 · убран № 211"), "добавлены\u00a0№\u00a0308, 310; убран\u00a0№\u00a0211");
    assert.equal(heldChanges("added Nos. 308, 310 · removed No. 211"), "added\u00a0Nos.\u00a0308, 310; removed\u00a0No.\u00a0211");
  });

  // Кирилл, 26.12.2026: a homework nobody has touched was red the moment it was set.
  it("marks from before the homework say so until something is handed in", () => {
    const fresh = { numbers: [{ status: "RED" as const }, { status: null }], latestCheckStatus: null, photosCount: 0 };
    assert.equal(marksOrigin(fresh), "old");
    assert.equal(marksOrigin({ ...fresh, numbers: [{ status: "GREEN" }] }), "old");
    assert.equal(marksOrigin({ ...fresh, numbers: [{ status: null }] }), null);
    assert.equal(marksOrigin({ ...fresh, latestCheckStatus: "DONE" }), null);
  });

  // Полина, round 8: ten photos attached and not handed in, and the red tiles read as the verdict on them.
  it("marks over photos that were never checked are not of those photos", () => {
    const attached = { numbers: [{ status: "RED" as const }], latestCheckStatus: null, photosCount: 10 };
    assert.equal(marksOrigin(attached), "unsent");
    assert.equal(marksOrigin({ ...attached, numbers: [{ status: null }] }), null);
    assert.equal(marksOrigin({ ...attached, latestCheckStatus: "CHECKING" }), null);
    // The teacher has marked with all of them before him: the marks are of these photos.
    assert.equal(marksOrigin({ ...attached, photosReviewed: true }), null);
  });

  // Даша, round 10: «Отметки — с прошлых работ» turned into «Отметки ставит автопроверка» the moment she pressed «Сдать», over the same red tiles.
  it("while photos wait for an answer the marks are of before, whatever was checked earlier", () => {
    const checked = { numbers: [{ status: "RED" as const }], latestCheckStatus: "DONE" as const, photosCount: 0 };
    assert.equal(marksOrigin(checked), null);
    assert.equal(marksOrigin(checked, true), "unsent");
    assert.equal(marksOrigin({ ...checked, latestCheckStatus: "CHECKING", photosCount: 1 }, true), "unsent");
    // A first photo still on the phone: «Отметки прежние» already, and nothing changes as it goes.
    assert.equal(marksOrigin({ ...checked, latestCheckStatus: null }, true), "unsent");
    assert.equal(marksOrigin({ ...checked, numbers: [{ status: null }] }, true), null);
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

  // Саша, round 6: over an equation of «Показательные уравнения» the book opened «Квадратные функции», the only file of the homework.
  it("the book opens the theory of the number on the card, and says when its topic has none", () => {
    const topics = theoryTopics("t1", numbers);
    assert.equal(theoryOfNumber(topics, numbers[0]).opens?.topicTitle, "Производная");
    assert.equal(theoryOfNumber(topics, numbers[1]).opens?.topicTitle, "Квадратные функции");
    assert.deepEqual(theoryOfNumber(topics, numbers[3]), { opens: null, absent: "Логарифмы" });
    assert.deepEqual(theoryOfNumber(topics.slice(0, 1), numbers[3]), { opens: null, absent: "Логарифмы" });
    // No number on the card yet: the only file there is, or the rows of all of them.
    assert.equal(theoryOfNumber(topics.slice(0, 1), undefined).opens?.topicId, "t1");
    assert.deepEqual(theoryOfNumber(topics, undefined), { opens: null, absent: null });
  });

  // 102 · 1.7: with neither the card said nothing, and the pupil looked for the statement further down.
  it("the statement is read in its text, in the PDF of the topic, or there is none yet", () => {
    assert.equal(statementPlace({ conditionLatex: "x^2", topicTasksFile: file }), "text");
    assert.equal(statementPlace({ conditionLatex: "x^2", topicTasksFile: null }), "text");
    assert.equal(statementPlace({ conditionLatex: null, topicTasksFile: file }), "pdf");
    assert.equal(statementPlace({ conditionLatex: " \n ", topicTasksFile: file }), "pdf");
    assert.equal(statementPlace({ conditionLatex: null, topicTasksFile: null }), "none");
    assert.equal(statementPlace({ conditionLatex: "  ", topicTasksFile: null }), "none");
  });
});

describe("what a homework opens with (round 5)", () => {
  it("the number whose question has not gone yet, of two the newer; none — the usual first one", () => {
    const drafts: Record<string, { updatedAt: number }> = { n2: { updatedAt: 5 }, n3: { updatedAt: 9 }, other: { updatedAt: 99 } };
    const draftOf = (id: string) => drafts[id] ?? null;
    assert.equal(newestDraftId(["n1", "n2", "n3"], draftOf), "n3");
    assert.equal(newestDraftId(["n1", "n2"], draftOf), "n2");
    assert.equal(newestDraftId(["n1"], draftOf), null);
  });

  it("«засчитано с ошибками» is said only of numbers that have no tile on the page", () => {
    assert.equal(mistakesOutOfSight(3, false), false);
    assert.equal(mistakesOutOfSight(6, false), false);
    assert.equal(mistakesOutOfSight(12, false), true);
    // A tablet shows them all.
    assert.equal(mistakesOutOfSight(12, true), false);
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

  it("on a phone always two lines without a dash, on a tablet one; the date stays whole (Вера, Даша, round 3)", () => {
    assert.equal(heldLessonLine("Следующее занятие — вт, 29 декабря, 12:00"), "Следующее занятие\nВт,\u00a029\u00a0декабря,\u00a012:00");
    assert.equal(heldLessonLine("Next lesson — tomorrow, 16:00"), "Next lesson\nTomorrow,\u00a016:00");
    assert.equal(heldLessonLine("Следующее занятие — сегодня, 16:40", true), "Следующее занятие\u00a0— сегодня,\u00a016:40");
    assert.equal(heldLessonLine("Сейчас занятия нет"), "Сейчас занятия нет");
  });

  it("the entry has its day: at half past four «В 16:55» of tomorrow was read as in 25 minutes (Вера, round 4)", () => {
    const line = (startsAt: string, locale: "ru" | "en" = "ru", now = NOW) => {
      const texts = studentWork[locale].lesson;
      return texts.entry.replace("{when}", entryWhen(startsAt, now, locale, zone, texts.entryWhen));
    };
    assert.equal(line("2026-11-16T14:00:00Z"), "В 16:55 здесь сами откроются задачи");
    assert.equal(line("2026-11-17T14:00:00Z"), "Завтра в 16:55 здесь сами откроются задачи");
    assert.equal(line("2026-11-21T09:00:00Z"), "21 ноября в 11:55 здесь сами откроются задачи");
    assert.equal(line("2026-11-17T14:00:00Z", "en"), "Tomorrow at 16:55 the problems will open here automatically");
    assert.equal(line("2026-11-21T09:00:00Z", "en"), "On 21 November at 11:55 the problems will open here automatically");
    // The days are those of the device: at one in the morning the lesson of the evening is today's.
    assert.equal(line("2026-11-17T14:00:00Z", "ru", Date.parse("2026-11-16T22:00:00Z")), "В 16:55 здесь сами откроются задачи");
  });

  it("only the requests that can still be answered, the earliest first (Даша, round 4)", () => {
    const row = (id: string, startsAt: string, signup: ScheduleLessonDto["signup"] = "requested") => ({ id, startsAt, durationMinutes: 90, signup, status: "ACTIVE" as const, enrolled: false });
    const rows = [row("later", "2026-11-16T08:30:00Z"), row("first", "2026-11-16T08:00:00Z"), row("free", "2026-11-16T08:00:00Z", "request"), row("closed", "2026-11-16T06:00:00Z")];
    assert.deepEqual(openRequests(rows, NOW).map((lesson) => lesson.id), ["first", "later"]);
  });

  it("every request that waits is a row, the earliest first; the newest alone until the schedule is there (Илья, round 3)", () => {
    const lesson = (id: string, startsAt: string, signup: ScheduleLessonDto["signup"] = "requested", status: ScheduleLessonDto["status"] = "ACTIVE") =>
      ({ id, startsAt, durationMinutes: 90, signup, status, enrolled: false, nameNearTime: "Математика", teacherNames: ["Игорь Соколов"] });
    const newest = { lessonId: "b", title: "Математика, понедельник 11:30", startsAt: "2026-11-16T08:30:00Z" };
    const rows = (lessons: ReturnType<typeof lesson>[] | undefined, asked: typeof newest | null = newest, now = NOW) =>
      requestRows(lessons, asked, now, { locale: "ru", zone, days: ru.planner.common.days }).map(({ lessonId, name, when }) => `${lessonId} ${name} ${when}`.replaceAll("\u00a0", " "));
    assert.deepEqual(rows(undefined), ["b Математика, понедельник 11:30 Сегодня, 11:30"]);
    assert.deepEqual(rows([lesson("b", "2026-11-16T08:30:00Z"), lesson("a", "2026-11-16T08:15:00Z"), lesson("c", "2026-11-16T08:00:00Z", "request")]), [
      "a Математика Сегодня, 11:15–12:45",
      "b Математика Сегодня, 11:30–13:00",
    ]);
    // Who is to answer (Вера, round 10); of a lesson the schedule has not heard of nobody is named.
    const leaders = (lessons: ReturnType<typeof lesson>[]) => requestRows(lessons, newest, NOW, { locale: "ru", zone, days: ru.planner.common.days }).map(({ teacherNames }) => teacherNames);
    assert.deepEqual(leaders([lesson("a", "2026-11-16T08:15:00Z")]), [["Игорь Соколов"], []]);
    // Taken back or answered a moment ago: the schedule knows better.
    for (const answer of ["request", "declined"] as const) assert.deepEqual(rows([lesson("b", "2026-11-16T08:30:00Z", answer)]), []);
    assert.deepEqual(rows([{ ...lesson("b", "2026-11-16T08:30:00Z", "locked"), enrolled: true }]), []);
    // A schedule read before the lesson closed.
    assert.deepEqual(rows([lesson("a", "2026-11-16T06:00:00Z")], null), []);
    // Asked a moment ago, and the schedule has not heard of it.
    assert.deepEqual(rows([]).length, 1);
    // Five minutes after the end the schedule has the lesson as over, and the teacher may still let him in: the request is there.
    const end = Date.parse("2026-11-16T10:00:00Z");
    assert.deepEqual(rows([lesson("b", "2026-11-16T08:30:00Z", "closed", "FINISHED")], newest, end + 5 * 60_000), ["b Математика Сегодня, 11:30–13:00"]);
    assert.deepEqual(rows([lesson("b", "2026-11-16T08:30:00Z", "closed", "FINISHED")], null, end + 25 * 60_000), []);
  });

  // Мария, round 8: the lesson was over, «Обзор» said so, and the tab went on spinning «Ждём ответа учителя».
  it("a request nobody has answered by the end is told to be over; beside one that still waits it is left out", () => {
    const lesson = (id: string, startsAt: string) => ({ id, startsAt, durationMinutes: 90, signup: "requested" as const, status: "ACTIVE" as const, enrolled: false, nameNearTime: "Математика", teacherNames: [] });
    const rows = (lessons: ReturnType<typeof lesson>[], now: number) =>
      requestRows(lessons, null, now, { locale: "ru", zone, days: ru.planner.common.days }).map(({ lessonId, over }) => [lessonId, over]);
    const [first, second] = [lesson("first", "2026-11-16T08:00:00Z"), lesson("second", "2026-11-16T08:30:00Z")];
    assert.deepEqual(rows([first, second], NOW), [["first", false], ["second", false]]);
    assert.deepEqual(rows([first, second], Date.parse("2026-11-16T09:30:00Z")), [["second", false]]);
    assert.deepEqual(rows([first, second], Date.parse("2026-11-16T09:49:00Z")), [["second", false]]);
    assert.deepEqual(rows([first], Date.parse("2026-11-16T09:30:00Z")), [["first", true]]);
    assert.deepEqual(rows([first], Date.parse("2026-11-16T09:50:00Z")), []);
    // Over his own lesson that is on: of lessons that are still on alone.
    assert.deepEqual(requestsBeside([first, second], "own", Date.parse("2026-11-16T09:30:00Z")).map(({ id }) => id), ["second"]);
    assert.deepEqual(requestsBeside([first, second], "second", NOW).map(({ id }) => id), ["first"]);
  });

  // Полина, round 10: «Тема: Линейные уравнения» here and «Темы: Системы уравнений, Линейные уравнения» on «Обзор».
  it("the next lesson names all its topics, or none when each has its row with the theory", () => {
    const [both, one] = [[{ title: "Системы" }, { title: "Дроби" }], [{ title: "Системы" }]];
    assert.deepEqual(topicsToName("Математика", ["Системы", "Дроби"], one), ["Системы", "Дроби"]);
    assert.deepEqual(topicsToName("Математика", ["Системы", "Дроби"], both), []);
    assert.deepEqual(topicsToName("Математика · Системы, Дроби", ["Системы", "Дроби"], []), []);
    assert.deepEqual(topicsToName("Математика", [], one), []);
  });

  it("the topics of the next lesson that have a theory file, at most four", () => {
    const library = ["Б", "А", "В", "Г", "Д"].map((title) => ({ title }));
    assert.deepEqual(theoryOfLesson(["А", "Нет файла", "Б", "А"], library).map((topic) => topic.title), ["А", "Б"]);
    assert.equal(theoryOfLesson(["А", "Б", "В", "Г", "Д"], library).length, 4);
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
    for (const code of ["lessonNotActive", "alreadyAccepted", "itemNotFound", "extraPartLocked", "noConsent", "uploadUnsupportedType", "uploadRejected"]) {
      assert.equal(canSendAgain(refusal(409, code)), false, code);
    }
  });
});
