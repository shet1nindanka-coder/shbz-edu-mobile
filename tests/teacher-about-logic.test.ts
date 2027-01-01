// Pure rules of «Сводка» (src/screens/teacher/card/about-logic.ts, lesson-outcome.ts) as the test people of round 7 asked for them: what
// a parent is told over the phone — was he there, does he do his homework, where does he fail — and no fact twice in other words.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { AttendanceStatus, StudentOverviewDto, TeacherHomeworkAssignment, TeacherStudentLesson } from "@/api/types";
import { SCHOOL_ZONE } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import {
  aboutHomeworks,
  aboutLessonFacts,
  aboutLessonResult,
  aboutLessons,
  daysAtSchool,
  homeworkPace,
  isNewcomer,
  isPortraitStale,
  lastCalls,
  lateHomeworks,
  latestChange,
  newcomerHomeworks,
  newcomerLesson,
  newcomerState,
  noteRules,
  noMistakesNamed,
  unsolvedNumbers,
  weekSpan,
  weeksAtSchool,
} from "@/screens/teacher/card/about-logic";
import { asksAttendance, attendanceOutcome, lessonMarks, lessonOutcome, type LessonMarks } from "@/screens/teacher/card/lesson-outcome";
import { reviewSummary, sentLate, sentToday } from "@/screens/teacher/card/review-summary";

const NOW = Date.parse("2026-12-27T13:30:00.000Z"); // Sunday, 16:30 in Moscow
const ru = { dict: getDictionary("ru"), m: getMobileDictionary("ru") };
const en = { dict: getDictionary("en"), m: getMobileDictionary("en") };
const plain = (text: string | null) => text?.replace(/\u00a0/g, " ") ?? null;

describe("«Сводка» of one who has nothing now (test people, round 9)", () => {
  it("who has never been here «ещё не занимался»; who worked before the summer has a day", () => {
    assert.equal(newcomerState(null, "Дмитрий Попов", NOW, "ru", SCHOOL_ZONE, ru), "ещё не занимался");
    assert.equal(newcomerState(null, "Алина Шевченко", NOW, "ru", SCHOOL_ZONE, ru), "ещё не занималась");
    assert.equal(plain(newcomerState("2026-03-25T15:00:00.000Z", "Дмитрий Попов", NOW, "ru", SCHOOL_ZONE, ru)), "последний раз — 25 марта");
    assert.equal(plain(newcomerState("2026-12-26T15:00:00.000Z", "Дмитрий Попов", NOW, "ru", SCHOOL_ZONE, ru)), "последний раз — вчера");
    assert.match(plain(newcomerState("2026-03-25T15:00:00.000Z", "Дмитрий Попов", NOW, "en", SCHOOL_ZONE, en))!, /^last time — .*25/);
  });

  it("the note says who reads it and that it is written without names; how it is saved stands at the field (round 10)", () => {
    const lines = [ru, en].flatMap(({ dict, m }) => [dict.students.about.notes.visibility, dict.students.about.notes.visibilityNoAi].map((site) => noteRules(site, m.teacher.card.noteNoNames)));
    assert.deepEqual(lines, [
      "Видят учителя и ИИ, ученик — нет. Пишите без имён.",
      "Видят учителя, ученик — нет. Пишите без имён.",
      "Teachers and the AI can see this, the student cannot. Leave names out.",
      "Teachers can see this, the student cannot. Leave names out.",
    ]);
  });
});

type OverviewLesson = StudentOverviewDto["current"]["lessons"][number];
type OverviewHomework = StudentOverviewDto["current"]["homeworks"][number];

const marks = (patch: Partial<LessonMarks> = {}): LessonMarks => ({ total: 7, solved: 0, partial: 0, notSolved: 0, skipped: 7, unmarked: 0, ...patch });
const seen = (date: string, patch: Partial<OverviewLesson> = {}): OverviewLesson => ({ title: null, nameNearTime: "Математика", date, topics: ["Квадратные функции"], ...marks(), ...patch });
const own = (id: string, startsAt: string | null, patch: Partial<TeacherStudentLesson> = {}): TeacherStudentLesson => ({
  id,
  participantId: `p-${id}`,
  title: "Математика",
  autoTitle: true,
  nameNearTime: "Математика",
  status: "FINISHED",
  durationMinutes: 60,
  createdAt: "2026-12-01T09:00:00.000Z",
  startsAt,
  planPending: false,
  planError: null,
  items: [],
  ...patch,
});

describe("how a lesson ended for one student", () => {
  it("asks who was there only where the results do not say it", () => {
    assert.equal(asksAttendance(marks()), true);
    assert.equal(asksAttendance(marks({ total: 0, skipped: 0 })), true);
    assert.equal(asksAttendance(marks({ solved: 1, skipped: 6 })), false);
    // Not marked yet is another thing: «итоги ещё не отмечены».
    assert.equal(asksAttendance(marks({ skipped: 0, unmarked: 7 })), false);
  });

  it("says it in the gender of the student, and of a mark that was never made that it is missing", () => {
    const say = (attendance: AttendanceStatus, name: string, found = marks(), texts = ru) => attendanceOutcome(attendance, found, name, texts);
    assert.deepEqual(say("ABSENT", "Кирилл Зайцев"), { text: "не был", toMark: false });
    assert.equal(say("ABSENT", "Софья Орлова").text, "не была");
    assert.equal(say("EXCUSED", "Кирилл Зайцев").text, "не был, по уважительной");
    assert.deepEqual(say("UNKNOWN", "Кирилл Зайцев"), { text: "посещаемость не отмечена", toMark: true });
    assert.equal(say("PRESENT", "Кирилл Зайцев").text, "был · не успел 7 из 7");
    assert.equal(say("LATE", "Софья Орлова").text, "опоздала · не успела 7 из 7");
    assert.equal(say("PRESENT", "Кирилл Зайцев", marks({ total: 0, skipped: 0 })).text, "был, без номеров");
    assert.equal(say("ABSENT", "Кирилл Зайцев", marks(), en).text, "absent");
    // A name that does not tell: the site's words without a gender.
    assert.equal(say("PRESENT", "Alex Kim").text, "присутствие · без попытки 7 из 7");
  });

  it("«Занятия» of the card: the result when there is one, else the attendance, else nothing yet", () => {
    const items = (...results: ("SOLVED" | "PARTIAL" | "NOT_SOLVED" | "SKIPPED" | null)[]) => results.map((result) => ({ result }));
    assert.equal(lessonOutcome(lessonMarks(items("SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED")), undefined, "Кирилл Зайцев", ru)?.text, "засчитано 2 из 4");
    assert.equal(lessonOutcome(lessonMarks(items("SKIPPED")), undefined, "Кирилл Зайцев", ru), null);
    assert.equal(lessonOutcome(lessonMarks([]), "ABSENT", "Кирилл Зайцев", ru)?.text, "не был");
    assert.equal(lessonOutcome(lessonMarks(items(null, null)), "PRESENT", "Кирилл Зайцев", ru)?.text, "был · без отметки 2");
  });
});

describe("«Последние занятия»", () => {
  const read = (lessons: OverviewLesson[], mine: TeacherStudentLesson[] | undefined, teacher = true) => aboutLessons(lessons, mine, { now: NOW, teacher, untitled: "Занятие" });

  it("finds the teacher's own lessons by their hour; the others are with another teacher", () => {
    const rows = read([seen("2026-12-26T14:00:00.000Z"), seen("2026-12-23T14:00:00.000Z")], [own("a", "2026-12-26T14:00:00Z")]);
    assert.deepEqual(rows.map((row) => [row.key, row.lessonId, row.withOther, row.asks]), [["a", "a", false, true], ["1", null, true, false]]);
    // His lessons are not read yet: nobody says «с другим учителем».
    assert.deepEqual(read([seen("2026-12-26T14:00:00.000Z")], undefined).map((row) => [row.lessonId, row.withOther]), [[null, false]]);
    // One without a time is dated by when it was made. A developer has every lesson, and nobody is «another».
    assert.equal(read([seen("2026-12-01T09:00:00.000Z")], [own("u", null)])[0]?.lessonId, "u");
    assert.equal(read([seen("2026-12-26T14:00:00.000Z")], [], false)[0]?.withOther, false);
  });

  it("puts in an own lesson the overview has left out: nobody has marked who was there (Егор, 22 декабря)", () => {
    const rows = read([seen("2026-12-26T14:00:00.000Z", { solved: 3, skipped: 4 }), seen("2026-12-10T14:00:00.000Z")], [own("empty", "2026-12-22T14:00:00.000Z"), own("old", "2026-12-05T14:00:00.000Z"), own("ahead", "2026-12-28T14:00:00.000Z", { status: "PLANNED" })]);
    assert.deepEqual(rows.map((row) => row.date), ["2026-12-26T14:00:00.000Z", "2026-12-22T14:00:00.000Z", "2026-12-10T14:00:00.000Z"]);
    assert.equal(rows[1]?.asks, true);
    assert.deepEqual(aboutLessonResult(rows[1]!, "UNKNOWN", "Егор Лебедев", ru), { text: "посещаемость не отмечена", toMark: true });
    // Three rows, however many there are.
    assert.equal(read([seen("2026-12-26T14:00:00.000Z"), seen("2026-12-25T14:00:00.000Z"), seen("2026-12-24T14:00:00.000Z")], [own("empty", "2026-12-23T14:00:00.000Z")]).length, 3);
  });

  it("says of an own lesson without numbers what «Занятия» does: «опоздал, без номеров» (round 10)", () => {
    const empty = seen("2026-12-22T14:00:00.000Z", marks({ total: 0, skipped: 0 }));
    const [mine] = read([empty], [own("empty", "2026-12-22T14:00:00.000Z")]);
    assert.equal(mine?.asks, true);
    assert.equal(aboutLessonResult(mine!, "LATE", "Егор Лебедев", ru).text, "опоздал, без номеров");
    assert.equal(aboutLessonResult(mine!, "ABSENT", "Егор Лебедев", ru).text, "не был");
    // Not known — what the overview knows; of a colleague's lesson nothing can be asked.
    assert.equal(aboutLessonResult(mine!, undefined, "Егор Лебедев", ru).text, "без номеров");
    const [other] = read([empty], []);
    assert.deepEqual([other?.asks, aboutLessonResult(other!, undefined, "Егор Лебедев", ru).text], [false, "без номеров"]);
  });

  it("says when, with whom and what else, never a topic its name has said already", () => {
    const [mine, other, second] = read(
      [
        seen("2026-12-27T10:30:00.000Z", { nameNearTime: "Производная", topics: ["Производная и исследование функций"] }),
        seen("2026-12-23T14:00:00.000Z"),
        seen("2026-12-22T14:00:00.000Z", { nameNearTime: "Логарифмические уравнения", topics: ["Логарифмические уравнения", "Линейные уравнения"] }),
      ],
      [own("a", "2026-12-27T10:30:00.000Z")],
    );
    assert.deepEqual(aboutLessonFacts(mine!, NOW, "ru", SCHOOL_ZONE, ru), ["сегодня, 13:30"]);
    assert.deepEqual(aboutLessonFacts(other!, NOW, "ru", SCHOOL_ZONE, ru), ["ср, 23 декабря, 17:00", "с другим учителем", "Квадратные функции"]);
    assert.deepEqual(aboutLessonFacts(second!, NOW, "ru", SCHOOL_ZONE, ru), ["вт, 22 декабря, 17:00", "с другим учителем", "Ещё тема: Линейные уравнения"]);
  });

  it("does not say «не успел» of a lesson nobody can be asked about", () => {
    const [row] = read([seen("2026-12-26T14:00:00.000Z")], undefined);
    assert.deepEqual(aboutLessonResult(row!, undefined, "Кирилл Зайцев", ru), { text: "засчитано 0 из 7", toMark: false });
    // One without numbers is in the overview because he was there.
    const [bare] = read([seen("2026-12-26T14:00:00.000Z", marks({ total: 0, skipped: 0 }))], undefined);
    assert.equal(aboutLessonResult(bare!, undefined, "Кирилл Зайцев", ru).text, "без номеров");
    // With one number done he was there.
    const [worked] = read([seen("2026-12-26T14:00:00.000Z", { solved: 5, skipped: 2 })], undefined);
    assert.equal(aboutLessonResult(worked!, undefined, "Кирилл Зайцев", ru).text, "решено 5, не успел 2 из 7");
    assert.equal(aboutLessonResult(worked!, undefined, "Софья Орлова", en).text, "5 solved, not reached 2 · 7 in total");
  });
});

// ───────────────────────────── homework ─────────────────────────────

type Batch = { checkId: string; sentAt: string };
function homework(id: string, patch: Partial<TeacherHomeworkAssignment> = {}, sent: { attachedAt?: string; batches?: string[] } = {}): TeacherHomeworkAssignment {
  const photo = (fileId: string) => ({ fileId, originalName: `${fileId}.jpg` });
  const batches: Batch[] = (sent.batches ?? []).map((sentAt, index) => ({ checkId: `${id}-${index}`, sentAt }));
  return {
    id,
    title: null,
    orderInTopic: 1,
    topicId: "t",
    mainTopicTitle: "Линейные уравнения",
    topicTitle: "Линейные уравнения",
    deadlineAt: "2026-12-31T20:59:00.000Z",
    createdAt: "2026-12-20T09:00:00.000Z",
    numbers: [],
    photos: sent.attachedAt ? [{ ...photo("p"), id: "p", createdAt: sent.attachedAt, mimeType: "image/jpeg" }] : [],
    photoGallery: {
      pending: sent.attachedAt ? [photo("p")] : [],
      newestAt: sent.attachedAt ?? null,
      reviewedAt: null,
      checked: batches.map((batch) => ({ ...batch, status: "DONE" as const, photos: [photo(batch.checkId)] })),
      total: batches.length + (sent.attachedAt ? 1 : 0),
    },
    canCancel: true,
    issuedByName: null,
    issuedByViewer: false,
    aiEdit: null,
    checks: [],
    latestCheck: null,
    handedIn: false,
    greenCount: 0,
    yellowCount: 0,
    redCount: 0,
    markedCount: 0,
    totalNumbers: 3,
    progressPercent: 0,
    solvedCount: 0,
    solvedPercent: 0,
    ...patch,
  };
}
const done = { greenCount: 3, solvedCount: 3, markedCount: 3 };

describe("homework, as «ДЗ» names it", () => {
  it("counts «в работе», not the marks of older works; the overdue ones stand apart", () => {
    const t = ru.dict.students.about;
    const { card } = ru.m.teacher;
    assert.deepEqual(homeworkPace({ total: 4, done: 1, overdue: 2 }, t, card), { calm: "выполнено 1, в работе 1", overdue: "просрочено 2" });
    assert.deepEqual(homeworkPace({ total: 2, done: 0, overdue: 2 }, t, card), { calm: "", overdue: "просрочено 2" });
    assert.deepEqual(homeworkPace({ total: 2, done: 0, overdue: 0 }, t, card), { calm: "в работе 2", overdue: null });
  });

  it("knows what came after the deadline: all of it, or the last photos alone", () => {
    const late = { deadlineAt: "2026-12-20T20:59:00.000Z" };
    assert.equal(sentLate(homework("a", late, { batches: ["2026-12-22T10:00:00.000Z"] })), "all");
    assert.equal(sentLate(homework("a", late, { batches: ["2026-12-19T10:00:00.000Z"], attachedAt: "2026-12-22T10:00:00.000Z" })), "last");
    assert.equal(sentLate(homework("a", late, { batches: ["2026-12-19T10:00:00.000Z"] })), null);
    assert.equal(sentLate(homework("a", late)), null);
    assert.equal(sentLate(homework("a", { deadlineAt: null }, { batches: ["2026-12-22T10:00:00.000Z"] })), null);
    // Two photos in time and one forgotten page: with the check switched off all three are still attached, and their gallery has one time.
    const page = (id: string, createdAt: string) => ({ id, fileId: id, originalName: `${id}.jpg`, mimeType: "image/jpeg", createdAt });
    const attached = homework("a", { ...late, photos: [page("1", "2026-12-20T16:30:00.000Z"), page("2", "2026-12-20T16:30:00.000Z"), page("3", "2026-12-20T21:10:00.000Z")] }, {});
    assert.equal(sentLate(attached), "last");
    const list = [homework("a", late, { batches: ["2026-12-22T10:00:00.000Z"] }), homework("b", {}, { batches: ["2026-12-22T10:00:00.000Z"] }), homework("c", { deadlineAt: "2026-09-01T10:00:00.000Z" }, { batches: ["2026-09-02T10:00:00.000Z"] })];
    assert.equal(lateHomeworks(list, NOW), 1, "of the last two months");
  });

  it("puts every overdue homework first, then the newest, each once; nobody has begun one without a photo", () => {
    const overview = (assignment: TeacherHomeworkAssignment, patch: Partial<OverviewHomework> = {}): OverviewHomework => ({
      topic: assignment.mainTopicTitle,
      issuedAt: assignment.createdAt,
      deadlineAt: assignment.deadlineAt,
      total: 3,
      green: 0,
      yellow: 0,
      red: 1,
      untouched: 2,
      state: "partial",
      overdue: false,
      handedIn: false,
      ...patch,
    });
    const newest = homework("new", { redCount: 1, markedCount: 1, createdAt: "2026-12-26T09:00:00.000Z", orderInTopic: 3 });
    const finished = homework("done", { ...done, createdAt: "2026-12-22T09:00:00.000Z", deadlineAt: "2026-12-24T20:59:00.000Z" }, { batches: ["2026-12-25T10:00:00.000Z"] });
    const begun = homework("begun", { createdAt: "2026-12-21T09:00:00.000Z", greenCount: 1, solvedCount: 1, markedCount: 1 }, { batches: ["2026-12-22T10:00:00.000Z"] });
    const older = homework("late-1", { createdAt: "2026-11-20T09:00:00.000Z", deadlineAt: "2026-12-01T20:59:00.000Z" });
    const later = homework("late-2", { createdAt: "2026-11-25T09:00:00.000Z", deadlineAt: "2026-12-20T20:59:00.000Z" }, { batches: ["2026-12-22T10:00:00.000Z"] });
    const rows = aboutHomeworks([overview(newest), overview(finished), overview(begun)], [newest, finished, begun, older, later], NOW, "ru", ru);
    assert.deepEqual(rows.map((row) => row.key), ["late-2", "late-1", "new", "done", "begun"]);
    assert.deepEqual(
      rows.map((row) => [row.chip.label, row.photos]),
      [["просрочено", "сдано после срока"], ["просрочено", "фото нет"], ["не начато", "фото нет"], ["выполнено", "сдано после срока"], ["в работе", null]],
    );
    assert.equal(rows[2]?.title, "ДЗ 3 · Линейные уравнения");
    // «не начато» over «не решено 1»: the red is of other work.
    assert.equal(rows[2]?.marks.red, 0);
    // An overdue one that is among the newest too is there once.
    assert.deepEqual(aboutHomeworks([overview(later, { overdue: true })], [later], NOW, "ru", ru).map((row) => row.key), ["late-2"]);
    // «ДЗ» is not read: the three of the overview, by their topics, leading nowhere.
    assert.deepEqual(
      aboutHomeworks([overview(newest)], undefined, NOW, "ru", ru).map((row) => [row.title, row.assignmentId, row.chip.label]),
      [["Линейные уравнения", null, "в работе"]],
    );
  });

  it("one that was sent in time and not looked at is «на проверку», neither overdue nor «не начато» (100 §3.1)", () => {
    const sent = homework("sent", { handedIn: true, createdAt: "2026-12-20T09:00:00.000Z", deadlineAt: "2026-12-25T20:59:00.000Z" }, { attachedAt: "2026-12-24T10:00:00.000Z" });
    const late = homework("late", { createdAt: "2026-12-19T09:00:00.000Z", deadlineAt: "2026-12-25T20:59:00.000Z" }, { attachedAt: "2026-12-26T10:00:00.000Z" });
    const overview = (assignment: TeacherHomeworkAssignment) => ({ topic: null, issuedAt: assignment.createdAt, deadlineAt: assignment.deadlineAt, total: 2, green: 0, yellow: 0, red: 0, untouched: 2, state: "untouched" as const, overdue: false, handedIn: assignment.handedIn });
    const rows = aboutHomeworks([overview(sent), overview(late)], [sent, late], NOW, "ru", ru);
    assert.deepEqual(rows.map((row) => [row.key, row.chip.label, row.chip.tone]), [["late", "просрочено", "red"], ["sent", `на проверку · ${sent.totalNumbers} ${sent.totalNumbers === 1 ? "номер" : "номера"}`, "yellow"]]);
    // Before «ДЗ» is read, by the overview alone: the same word, and «не начато» for no moment.
    assert.deepEqual(aboutHomeworks([overview(sent)], undefined, NOW, "ru", ru)[0]?.chip, { label: "на проверку · 2 номера", tone: "yellow" });
  });

  it("does not praise a boy who has sent nothing", () => {
    assert.equal(noMistakesNamed([], NOW), "notIssued");
    const over = { deadlineAt: "2026-12-26T20:59:00.000Z" };
    assert.equal(noMistakesNamed([homework("a", { redCount: 2, ...over })], NOW), "nothingSent");
    assert.equal(noMistakesNamed([homework("a", over, { batches: ["2026-11-20T10:00:00.000Z"] })], NOW), "nothingSent");
    assert.equal(noMistakesNamed([homework("a"), homework("b", {}, { attachedAt: "2026-12-20T10:00:00.000Z" }), homework("c", {}, { batches: ["2026-12-21T10:00:00.000Z"] })], NOW), "none");
    // Nobody but the teacher looks at what he sends: «Автопроверка ошибок не нашла» would be said of no check at all (100 §1 O7).
    assert.equal(noMistakesNamed([homework("b", { redCount: 1 }, { attachedAt: "2026-12-20T10:00:00.000Z" })], NOW), "unchecked");
    // Мария: «ошибок не нашла» stood beside «с ошибками 3».
    assert.equal(noMistakesNamed([homework("a", { yellowCount: 1 }, { batches: ["2026-12-20T10:00:00.000Z"] })], NOW), "unnamed");
    // The photos are removed after two weeks (`photoRetentionDays`), the checks of them stay: he did hand it in.
    const checked = { checks: [{ id: "c1", status: "DONE", error: null, createdAt: "2026-12-07T10:00:00.000Z", checkedAt: "2026-12-07T10:01:00.000Z", photos: [], results: [] }] } satisfies Partial<TeacherHomeworkAssignment>;
    assert.equal(noMistakesNamed([homework("a", checked)], NOW), "none");
    assert.equal(aboutHomeworks([], [homework("a", { ...checked, deadlineAt: "2026-12-20T20:59:00.000Z", redCount: 1 })], NOW, "ru", ru)[0]?.photos, null);
  });

  it("does not reproach one whose first deadline is still ahead (round 8: Глеб is here since this morning)", () => {
    assert.equal(noMistakesNamed([homework("a", { redCount: 2 })], NOW), "notDue");
    assert.equal(noMistakesNamed([homework("a", { deadlineAt: null })], NOW), "notDue");
    assert.equal(noMistakesNamed([homework("a"), homework("b", { deadlineAt: "2026-12-26T20:59:00.000Z" })], NOW), "nothingSent");
    // Marked by hand and done: nothing is «в работе».
    assert.equal(noMistakesNamed([homework("a", done)], NOW), "nothingSent");
  });

  it("«ДЗ»: what came today is said beside the marks that are missing, and a finished one says that it was late", () => {
    const read = (assignment: TeacherHomeworkAssignment) => {
      const { aside, arrived } = reviewSummary(assignment, NOW, "ru", ru.dict, ru.m, SCHOOL_ZONE);
      return [aside?.text ?? null, arrived];
    };
    const today = { batches: ["2026-12-27T13:21:00.000Z"] };
    assert.deepEqual(read(homework("a", { greenCount: 1, solvedCount: 1, markedCount: 1 }, today)), ["без отметки · 2 номера", "фото сегодня, 16:21"]);
    // Said once: the aside speaks of it itself.
    assert.deepEqual(read(homework("a", { redCount: 3, markedCount: 3 }, today)), ["фото сегодня, 16:21", null]);
    assert.deepEqual(read(homework("a", {}, { attachedAt: "2026-12-27T13:21:00.000Z" })), ["ИИ не проверил · фото сегодня", null]);
    assert.deepEqual(read(homework("a", done, today)), ["фото сегодня, 16:21", null]);
    assert.deepEqual(read(homework("a", { ...done, deadlineAt: "2026-12-24T20:59:00.000Z" }, today)), ["сдано после срока", "фото сегодня, 16:21"]);
    assert.deepEqual(read(homework("a", { ...done, deadlineAt: "2026-12-24T20:59:00.000Z" }, { batches: ["2026-12-23T10:00:00.000Z", "2026-12-25T10:00:00.000Z"] })), ["досдано после срока", null]);
    assert.deepEqual(read(homework("a", done, { batches: ["2026-12-23T10:00:00.000Z"] })), [null, null]);
    assert.equal(sentToday([homework("a", done), homework("b", done, today)], NOW, SCHOOL_ZONE), true);
    assert.equal(sentToday([homework("a", done, { batches: ["2026-12-26T10:00:00.000Z"] })], NOW, SCHOOL_ZONE), false);
  });
});

describe("figures and moments", () => {
  it("names the unsolved numbers of a topic, four of them", () => {
    const topic = (numbers: string[]) => [{ id: "t", numbers: [...numbers.map((number) => ({ id: number, number, status: "RED" as const })), { id: "x", number: "999", status: "GREEN" as const }] }] as never;
    assert.equal(plain(unsolvedNumbers(topic(["211", "213"]), "t", ru.m.teacher)), "№ 211, 213");
    assert.equal(plain(unsolvedNumbers(topic(["1", "2", "3", "4", "5", "6"]), "t", ru.m.teacher)), "№ 1, 2, 3, 4 и ещё 2");
    assert.equal(unsolvedNumbers(topic([]), "t", ru.m.teacher), null);
    assert.equal(unsolvedNumbers(undefined, "t", ru.m.teacher), null);
  });

  it("says under a bar which week it is, in the days of the school", () => {
    // Monday, 30 November, 00:00 in Moscow.
    const week = weekSpan("2026-11-29T21:00:00.000Z", "ru");
    assert.deepEqual([plain(week.shown), week.spoken], ["30 нояб. – 6 дек.", "30 ноября – 6 декабря"]);
    assert.equal(plain(weekSpan("2026-12-20T21:00:00.000Z", "ru").shown), "21–27 дек.");
    assert.equal(plain(weekSpan("2026-12-20T21:00:00.000Z", "en").shown), "21–27 Dec");
  });

  it("knows a summary that is older than the last mark", () => {
    const topic = (lastActivityAt: string | null) => ({ lastActivityAt }) as never;
    const changed = latestChange({ current: { topics: [topic("2026-12-27T13:00:00.000Z"), topic(null)], lessons: [], homeworks: [] }, discipline: { lastActivityAt: "2026-12-26T13:00:00.000Z" } as never });
    assert.equal(changed, "2026-12-27T13:00:00.000Z");
    assert.equal(isPortraitStale("2026-12-27T12:00:00.000Z", changed), true);
    // Written in the minute of the mark it was asked for after.
    assert.equal(isPortraitStale("2026-12-27T12:59:30.000Z", changed), false);
    assert.equal(isPortraitStale(null, changed), false);
    assert.equal(isPortraitStale("2026-12-27T12:00:00.000Z", null), false);
  });

  it("tells the last talk with the parents, and a try nobody answered only after it", () => {
    const call = (calledAt: string, reached: boolean) => ({ calledAt, reached });
    assert.deepEqual(lastCalls([]), { talkedAt: null, triedAt: null });
    assert.deepEqual(lastCalls([call("2026-12-17", false), call("2026-11-07", true), call("2026-10-01", true)]), { talkedAt: "2026-11-07", triedAt: "2026-12-17" });
    assert.deepEqual(lastCalls([call("2026-11-07", true), call("2026-11-01", false)]), { talkedAt: "2026-11-07", triedAt: null });
    assert.deepEqual(lastCalls([call("2026-12-17", false)]), { talkedAt: null, triedAt: "2026-12-17" });
  });

  it("names the first lesson of a newcomer, the teacher's own or the sooner one with somebody else", () => {
    const mine = own("a", "2026-12-30T09:00:00.000Z", { status: "PLANNED" });
    assert.deepEqual(newcomerLesson([mine], "2026-12-30T09:00:00Z", [], NOW), { at: "2026-12-30T09:00:00.000Z", lessonId: "a", name: null, withOther: false });
    assert.deepEqual(newcomerLesson([mine], "2026-12-29T09:00:00.000Z", [], NOW), { at: "2026-12-29T09:00:00.000Z", lessonId: null, name: null, withOther: true });
    // A title of its own is said, an auto-title only repeats the time under it.
    const named = own("b", "2026-12-30T09:00:00.000Z", { status: "PLANNED", autoTitle: false, title: "Открытое занятие Производная", nameNearTime: "Открытое занятие Производная" });
    assert.equal(newcomerLesson([named], null, [], NOW)?.name, "Открытое занятие Производная");
    // An open lesson nobody leads: «с другим учителем» would be untrue.
    assert.deepEqual(newcomerLesson([], "2026-12-29T09:00:00.000Z", [{ startsAt: "2026-12-29T09:00:00.000Z", isOpen: true, hasTeacher: false }], NOW), { at: "2026-12-29T09:00:00.000Z", lessonId: null, name: null, withOther: false });
    assert.equal(newcomerLesson([own("over", "2026-12-20T09:00:00.000Z")], null, [], NOW), null);
    // His lessons are not read: nobody knows whose it is.
    assert.equal(newcomerLesson(undefined, "2026-12-29T09:00:00.000Z", [], NOW), null);
  });
});

// ───────────────────────────── round 8: the first days of a student ─────────────────────────────

describe("a student who has just come", () => {
  const overview = (patch: Partial<StudentOverviewDto> = {}, lastActivityAt: string | null = null): StudentOverviewDto =>
    ({ isEmpty: false, hasWorkFacts: false, current: { topics: [], lessons: [], homeworks: [] }, discipline: { lastActivityAt }, ...patch }) as unknown as StudentOverviewDto;

  it("keeps the short page until he has begun: a homework that is given is no fact about him", () => {
    assert.equal(isNewcomer(overview({ isEmpty: true }), undefined), true);
    assert.equal(isNewcomer(overview(), []), true);
    assert.equal(isNewcomer(overview(), [own("ahead", "2026-12-29T09:00:00.000Z", { status: "PLANNED" })]), true);
    // Marked, was there, began a homework, or let one go overdue.
    assert.equal(isNewcomer(overview({ hasWorkFacts: true }), []), false);
    // Photos nobody has checked yet; a lesson that is over and not marked.
    assert.equal(isNewcomer(overview({}, "2026-12-27T10:00:00.000Z"), []), false);
    assert.equal(isNewcomer(overview(), [own("over", "2026-12-26T09:00:00.000Z")]), false);
    assert.equal(isNewcomer(overview({ current: { topics: [], lessons: [seen("2026-12-26T09:00:00.000Z")], homeworks: [] } }), null), false);
  });

  it("names what he has been given, the newest first and three at the most", () => {
    const rows = newcomerHomeworks(
      [1, 2, 3, 4].map((n) => homework(`h${n}`, { orderInTopic: n, createdAt: `2026-12-2${n}T09:00:00.000Z`, deadlineAt: n === 4 ? null : "2026-12-29T17:00:00.000Z" })),
      NOW,
      "ru",
      SCHOOL_ZONE,
      ru,
    );
    assert.deepEqual(rows.map(({ id }) => id), ["h4", "h3", "h2"]);
    assert.deepEqual(rows.map(({ facts }) => facts), [["фото нет"], ["до 29 дек.", "фото нет"], ["до 29 дек.", "фото нет"]]);
    assert.equal(rows[0]?.title, "ДЗ 4 · Линейные уравнения");
  });

  it("counts his days by those he is here for, in the zone of the device, up to a month", () => {
    assert.equal(daysAtSchool("2026-12-27T08:00:00.000Z", NOW, SCHOOL_ZONE), 1);
    // Came yesterday at 23:30.
    assert.equal(daysAtSchool("2026-12-26T20:30:00.000Z", NOW, SCHOOL_ZONE), 2);
    assert.equal(daysAtSchool("2026-11-29T09:00:00.000Z", NOW, SCHOOL_ZONE), 29);
    assert.equal(daysAtSchool("2026-11-28T09:00:00.000Z", NOW, SCHOOL_ZONE), null);
    assert.equal(daysAtSchool(undefined, NOW, SCHOOL_ZONE), null);
    // A clock that is behind the server's.
    assert.equal(daysAtSchool("2026-12-28T09:00:00.000Z", NOW, SCHOOL_ZONE), 1);
  });

  it("leaves out the weeks that had ended before he came", () => {
    const level = { solvedByWeek: [0, 0, 4, 3], weekStarts: ["2026-11-29T21:00:00.000Z", "2026-12-06T21:00:00.000Z", "2026-12-13T21:00:00.000Z", "2026-12-20T21:00:00.000Z"] };
    const counts = (createdAt?: string) => weeksAtSchool(level, createdAt).map(({ count }) => count);
    assert.deepEqual(counts(), [0, 0, 4, 3]);
    assert.deepEqual(counts("2026-09-01T09:00:00.000Z"), [0, 0, 4, 3]);
    assert.deepEqual(counts("2026-12-18T09:00:00.000Z"), [4, 3]);
    assert.deepEqual(counts("2026-12-27T09:00:00.000Z"), [3]);
    assert.deepEqual(counts("2027-01-05T09:00:00.000Z"), [3], "the present one stays, whatever the clock says");
  });
});
