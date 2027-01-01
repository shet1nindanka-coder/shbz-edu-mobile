// Pure model of the teacher's overview: what stands under the nearest lesson, where a row of «Требует внимания» leads, the
// pulse rows of «Ученики» (device-zone days), what is left of them under the rows.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LessonListItem, StudentAttentionItem } from "../src/api/types";
import { fixedOffsetZone } from "../src/domain/time-zone";
import { getDictionary } from "../src/i18n/get-dictionary";
import { format } from "../src/lib/i18n/format";
import { getMobileDictionary } from "../src/i18n/mobile";
import { describeAttentionItem } from "../src/domain/teacher-attention";
import { aheadFacts, alsoLive, attentionShown, attentionTarget, attentionTexts, attentionView, callsDetails, callsShown, inPairs, laterLessonsView, lessonEndClock, lessonHeadLines, lessonNameLines, lessonNameParts, lessonWho, pickOverviewLesson, pulseRest, pulseRowView, waitingForReview } from "../src/screens/teacher/home/overview-model";

const lesson = (id: string, extra: Partial<LessonListItem> = {}): LessonListItem => ({
  id,
  title: id,
  autoTitle: false,
  nameNearTime: id,
  status: "PLANNED",
  durationMinutes: 60,
  createdAt: "2026-11-10T09:00:00.000Z",
  startsAt: "2026-11-17T14:00:00.000Z",
  soloStudentName: null,
  isOpen: false,
  hasTeacher: true,
  leaders: [],
  participantsCount: 1,
  readyCount: 0,
  failedCount: 0,
  pendingCount: 1,
  manage: { canDelete: true, leave: null, primaryName: "Анна Петрова", hasNumbers: true },
  boardPdfUntil: null,
  ...extra,
});

describe("overview: the lessons after the nearest one (99 §7.2)", () => {
  const zone = fixedOffsetZone(180);
  const now = Date.parse("2026-11-16T09:00:00.000Z"); // 12:00
  const days = getDictionary("ru").planner.common.days;
  const solo = (id: string, name: string, startsAt: string, extra: Partial<LessonListItem> = {}) =>
    lesson(id, { autoTitle: true, title: "Математика, понедельник 12:30", nameNearTime: "Математика", soloStudentName: name, startsAt, ...extra });
  const later = (lessons: LessonListItem[]) => {
    const pick = pickOverviewLesson(lessons, now, zone);
    return pick ? laterLessonsView(pick, { now, locale: "ru", days, spanSpoken: getMobileDictionary("ru").teacher.home.spanSpoken, zone }) : null;
  };
  const next = solo("next", "Илья Смирнов", "2026-11-16T09:30:00.000Z");

  it("one more lesson today is a line with its time, from and till", () => {
    assert.deepEqual(later([solo("then", "Даша Белова", "2026-11-16T14:40:00.000Z", { durationMinutes: 45 }), next]), {
      kind: "then",
      before: false,
      id: "then",
      who: "Даша Белова",
      when: "17:40–18:25",
      whenSpoken: "17:40, до 18:25",
      note: null,
    });
  });

  it("several are rows by the time, up to four, and the rest is a number", () => {
    const today = ["10:30", "11:30", "12:30", "13:30", "14:30", "15:30"].map((time, index) => solo(`l${index + 1}`, `Ученик ${index + 1}`, `2026-11-16T${time}:00.000Z`));
    assert.deepEqual(later([next, ...today.slice(0, 4)]), {
      kind: "today",
      before: false,
      rows: [
        { id: "l1", time: "13:30–14:30", timeSpoken: "13:30, до 14:30", who: "Ученик 1", note: null },
        { id: "l2", time: "14:30–15:30", timeSpoken: "14:30, до 15:30", who: "Ученик 2", note: null },
        { id: "l3", time: "15:30–16:30", timeSpoken: "15:30, до 16:30", who: "Ученик 3", note: null },
        { id: "l4", time: "16:30–17:30", timeSpoken: "16:30, до 17:30", who: "Ученик 4", note: null },
      ],
      hidden: 0,
    });
    const many = later([next, ...today]);
    assert.ok(many?.kind === "today");
    assert.deepEqual([many.rows.length, many.hidden], [4, 2]);
  });

  it("says of a lesson with a student and no numbers that it is empty (Игорь, round 7; Анна, round 9)", () => {
    const bare = { manage: { canDelete: true, leave: null, primaryName: null, hasNumbers: false }, pendingCount: 0 };
    const noteOf = (extra: Partial<LessonListItem>, at = "2026-11-16T14:40:00.000Z") => {
      const shown = later([next, solo("a", "Егор Лебедев", at, { ...bare, ...extra })]);
      return shown?.kind === "then" ? shown.note : null;
    };
    assert.equal(noteOf({}), "noNumbers");
    // A pick is on its way or was lost: the lesson says that itself. Nobody is in it: nobody waits for numbers.
    for (const extra of [{ pendingCount: 1 }, { failedCount: 1 }, { participantsCount: 0 }, { manage: { ...bare.manage, hasNumbers: true } }]) {
      assert.equal(noteOf(extra), null, JSON.stringify(extra));
    }
    // Tomorrow is prepared in the evening; of a far day it is no news.
    const live = solo("live", "Илья Смирнов", "2026-11-16T08:30:00.000Z", { status: "ACTIVE" });
    const then = (at: string) => {
      const shown = later([live, solo("t", "Лев Орлов", at, bare)]);
      return shown?.kind === "then" ? shown.note : undefined;
    };
    assert.equal(then("2026-11-17T12:00:00.000Z"), "noNumbers");
    assert.equal(then("2026-12-08T12:00:00.000Z"), null);
  });

  it("an open lesson of today nobody has signed up for is among them, as in the schedule (Игорь, round 10)", () => {
    const open = (id: string, startsAt: string, extra: Partial<LessonListItem> = {}) =>
      lesson(id, { isOpen: true, participantsCount: 0, pendingCount: 0, nameNearTime: "Математика", startsAt, ...extra });
    const tonight = open("open", "2026-11-16T18:45:00.000Z");
    assert.deepEqual(later([tonight, next]), { kind: "then", before: false, id: "open", who: "Математика", when: "21:45–22:45", whenSpoken: "21:45, до 22:45", note: "nobody" });
    // By the start, and counted: four rows of five are shown with the last, six are four and «Ещё сегодня: 2».
    const today = ["10:30", "11:30", "12:30"].map((time, index) => solo(`l${index + 1}`, `Ученик ${index + 1}`, `2026-11-16T${time}:00.000Z`));
    const rows = later([tonight, ...today, next, open("day", "2026-11-16T12:00:00.000Z")]);
    assert.ok(rows?.kind === "today");
    assert.deepEqual([rows.rows.map((row) => row.id), rows.hidden], [["l1", "l2", "day", "l3", "open"], 0]);
    assert.deepEqual(rows.rows.map((row) => row.note), [null, null, "nobody", null, "nobody"]);
    const many = later([tonight, ...today, next, open("day", "2026-11-16T12:00:00.000Z"), open("late", "2026-11-16T19:00:00.000Z")]);
    assert.deepEqual(many?.kind === "today" && [many.rows.length, many.hidden], [4, 2]);
    // Not one that has begun, is over, was called off or is of tomorrow; «Дальше» of a running lesson leads to a lesson with somebody in it.
    const live = solo("live", "Илья Смирнов", "2026-11-16T08:30:00.000Z", { status: "ACTIVE" });
    const others = [open("begun", "2026-11-16T08:30:00.000Z", { status: "ACTIVE" }), open("over", "2026-11-16T12:00:00.000Z", { status: "FINISHED" }), open("tomorrow", "2026-11-17T06:00:00.000Z")];
    assert.equal(later([live, ...others]), null);
    assert.equal(later([...others, live, solo("t", "Лев Орлов", "2026-11-17T12:00:00.000Z")])?.kind, "then");
    // A closed lesson without students is not there, as on the site.
    assert.equal(later([next, lesson("bare", { participantsCount: 0, pendingCount: 0, startsAt: "2026-11-16T12:00:00.000Z" })]), null);
    // Before the lesson of the card it is not «Дальше»: «Ещё сегодня» has said its day, also under a lesson of tomorrow.
    const tomorrow = solo("t", "Лев Орлов", "2026-11-17T12:00:00.000Z");
    assert.deepEqual(later([tomorrow, tonight]), { kind: "then", before: true, id: "open", who: "Математика", when: "21:45–22:45", whenSpoken: "21:45, до 22:45", note: "nobody" });
    const early = open("early", "2026-11-16T09:10:00.000Z", { durationMinutes: 30 });
    assert.deepEqual(later([next, early]), { kind: "then", before: true, id: "early", who: "Математика", when: "12:10–12:40", whenSpoken: "12:10, до 12:40", note: "nobody" });
    assert.deepEqual([later([next, early, tonight])?.before, later([live, early])?.before], [true, false]);
    // With no other lesson ahead it hides nothing: it is the card, and not «Ближайших занятий нет».
    assert.deepEqual(pickOverviewLesson([tonight], now, zone), { lesson: tonight, live: false, later: [] });
    assert.equal(pickOverviewLesson(others, now, zone), null);
  });

  it("the card of a lesson ahead says with whom it is, as a running one does (Анна, round 10)", () => {
    const plain = (facts: string[]) => facts.map((fact) => fact.replace(/\u00a0/g, " "));
    assert.deepEqual(plain(aheadFacts("сегодня, 16:40", "Даша Белова")), ["сегодня, 16:40", "Даша Белова"]);
    assert.ok(aheadFacts("сегодня, 16:40", "Даша Белова").includes("Даша\u00a0Белова"));
    assert.deepEqual(plain(aheadFacts("завтра, 17:00\u00a0· номеров\u00a0пока\u00a0нет", "4 ученика")), ["завтра, 17:00", "4 ученика", "номеров пока нет"]);
    // The title is the student; the AI is picking, and the row has said with whom; nobody yet.
    assert.deepEqual(aheadFacts("завтра, 17:00", null), ["завтра, 17:00"]);
    assert.deepEqual(plain(aheadFacts("завтра, 17:00\u00a0· 4\u00a0ученика", "4 ученика")), ["завтра, 17:00", "4 ученика"]);
    assert.deepEqual(aheadFacts("сегодня, 21:45\u00a0· пока никто не записался", null), ["сегодня, 21:45", "пока никто не записался"]);
  });

  it("one over the limit is a row of its own: «Ещё сегодня: 1» was as high as the lesson it hid (test people, round 4)", () => {
    const today = ["10:30", "11:30", "12:30", "13:30", "14:30"].map((time, index) => solo(`l${index + 1}`, `Ученик ${index + 1}`, `2026-11-16T${time}:00.000Z`));
    // Tomorrow's lesson is not «сегодня», whatever its place in the answer.
    const shown = later([solo("tomorrow", "Лев Орлов", "2026-11-17T06:00:00.000Z"), next, ...today]);
    assert.ok(shown?.kind === "today");
    assert.deepEqual([shown.rows.map((row) => row.id), shown.hidden], [["l1", "l2", "l3", "l4", "l5"], 0]);
    assert.deepEqual(shown.rows.at(-1), { id: "l5", time: "17:30–18:30", timeSpoken: "17:30, до 18:30", who: "Ученик 5", note: null });
  });

  it("nothing more today: under a running lesson the nearest one of any day, under a lesson ahead nothing", () => {
    const tomorrow = solo("tomorrow", "Лев Орлов", "2026-11-17T12:00:00.000Z");
    assert.equal(later([next, tomorrow]), null);
    const live = solo("live", "Илья Смирнов", "2026-11-16T08:30:00.000Z", { status: "ACTIVE" });
    assert.deepEqual(later([live, tomorrow]), { kind: "then", before: false, id: "tomorrow", who: "Лев Орлов", when: "завтра, 15:00", whenSpoken: "завтра, 15:00", note: null });
    assert.deepEqual(later([live, solo("far", "Лев Орлов", "2026-11-20T12:00:00.000Z")]), { kind: "then", before: false, id: "far", who: "Лев Орлов", when: "пт, 20 ноября, 15:00", whenSpoken: "пт, 20 ноября, 15:00", note: null });
    assert.equal(later([live]), null);
  });

  it("calls a lesson of several, an open one and an own title by the name without the time", () => {
    assert.equal(lessonWho({ soloStudentName: "Даша Белова", nameNearTime: "Математика" }), "Даша Белова");
    assert.equal(lessonWho({ soloStudentName: null, nameNearTime: "Открытое занятие · Производная" }), "Открытое занятие · Производная");
  });

  it("a name beside the button of the card breaks at its dot on an upright tablet, a row has the whole width", () => {
    const name = "Открытое занятие · Логарифмические уравнения";
    const lines = "Открытое занятие\nЛогарифмические уравнения";
    assert.deepEqual([375, 820, 1180].map((width) => lessonHeadLines(name, width >= 768, width)), [lines, lines, name.replace(" ·", "\u00a0·")]);
    assert.equal(lessonNameLines(name, true), name.replace(" ·", "\u00a0·"));
    assert.equal(lessonHeadLines("Открытое занятие · Производная", true, 820), "Открытое занятие\u00a0· Производная");
  });

  it("a second lesson that is on right now is not lost (test people, 26.12.2026)", () => {
    const live = solo("live", "Илья Смирнов", "2026-11-16T08:30:00.000Z", { status: "ACTIVE" });
    const second = lesson("second", { status: "ACTIVE", isOpen: true, participantsCount: 3, startsAt: "2026-11-16T08:45:00.000Z" });
    const list = [
      second,
      live,
      // Open for the students, not begun; over, taking the last solutions; nobody in it; ahead; without a time.
      solo("soon", "Лев Орлов", "2026-11-16T09:04:00.000Z", { status: "ACTIVE" }),
      solo("late", "Лев Орлов", "2026-11-16T07:50:00.000Z", { status: "ACTIVE" }),
      lesson("nobody", { status: "ACTIVE", isOpen: true, participantsCount: 0, startsAt: "2026-11-16T08:45:00.000Z" }),
      next,
      lesson("nowhen", { startsAt: null }),
    ];
    const pick = pickOverviewLesson(list, now, zone);
    assert.equal(pick?.lesson.id, "live");
    assert.deepEqual(alsoLive(list, pick, now).map((entry) => entry.id), ["second"]);
    // Nothing is on: there is no «also».
    assert.deepEqual(alsoLive([next, second], pickOverviewLesson([next], now, zone), now), []);
    assert.equal(lessonEndClock({ startsAt: "2026-11-16T08:30:00.000Z", durationMinutes: 50 }, "ru", zone), "12:20");
  });

  it("leaves out what is over, has no time, or is a closed lesson with nobody in it", () => {
    const list = [
      next,
      lesson("done", { status: "FINISHED", startsAt: "2026-11-16T10:00:00.000Z" }),
      lesson("nowhen", { startsAt: null }),
      lesson("nobody", { participantsCount: 0, startsAt: "2026-11-16T11:00:00.000Z" }),
    ];
    assert.equal(later(list), null);
  });
});

describe("overview: «Требует внимания»", () => {
  it("is not on the page while there was nothing to check: «Всё проверено» praised a teacher on her first day (Ольга)", () => {
    const pulse = (...lastActiveAt: (string | null)[]) => ({ rows: lastActiveAt.map((at) => ({ lastActiveAt: at })) });
    assert.equal(attentionShown({ attention: [], pulse: pulse() }), false);
    assert.equal(attentionShown({ attention: [], pulse: pulse(null, null) }), false);
    assert.equal(attentionShown({ attention: [], pulse: pulse(null, "2026-12-27T10:00:00.000Z") }), true);
    assert.equal(attentionShown({ attention: [{}], pulse: pulse() }), true);
  });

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
    assert.deepEqual(attentionTarget(student({ reason: "review", review: 2, reviewLessonId: "les" })), { screen: "planner.lessonBoard", lessonId: "les", studentId: "s1" });
    assert.deepEqual(attentionTarget({ kind: "calls", level: "warn", due: 2, overdue: 0, names: [] }), { screen: "calls.list" });
  });

  // «На проверку» was the second line under the red «ДЗ просрочено», then up to three more facts: eleven rows were two and a half screens (round 9).
  it("what waits for the teacher has the chip, the overdue is the first fact; the rest is at most two", () => {
    const shown = attentionTexts(getDictionary("ru").teacherHome, getMobileDictionary("ru").teacher);
    const read = (item: StudentAttentionItem) => {
      const { chip, overdue, facts } = attentionView(item, describeAttentionItem(item, "ru", shown), "ru", shown);
      return [chip.tone, chip.label, overdue, ...facts].map((text) => text?.replace(/\u00a0/g, " ") ?? null);
    };
    const overdue = { count: 1, days: 3, deadlineAt: "2026-11-13T10:00:00.000Z", topicTitle: "Логарифмы", solved: 0, total: 3 };
    assert.deepEqual(read(student({ overdue, review: 4, red: 5, inProgress: 2 })), ["yellow", "на проверку · 4 номера", "ДЗ просрочено · 3 дн.", "5 номеров не решено"]);
    assert.deepEqual(read(student({ overdue: { ...overdue, count: 2 }, review: 1 })), ["yellow", "на проверку · 1 номер", "ДЗ просрочено · 3 дн.", "2 ДЗ просрочены"]);
    assert.deepEqual(read(student({ reason: "review", review: 2, red: 1 })), ["yellow", "на проверку · 2 номера", null, "1 номер не решён"]);
    // Nothing waits: the chip is what it was, and the topic and the homeworks in work are only spoken.
    assert.deepEqual(read(student({ overdue, inProgress: 2 })), ["red", "ДЗ просрочено · 3 дн.", null]);
    assert.deepEqual(read(student({ reason: "red", red: 3 })).slice(2), [null]);
  });

  it("«На проверку» counts whose work waits and how many numbers it is", () => {
    const calls = { kind: "calls" as const, level: "warn" as const, due: 2, overdue: 0, names: [] };
    const { ids, numbers } = waitingForReview([student({ review: 4 }), student({ id: "s2" }), student({ id: "s3", reason: "review", review: 1 }), calls]);
    assert.deepEqual([[...ids], numbers], [["s1", "s3"], 5]);
  });

  it("the calls row says who is overdue and whom it is time to call (test people, 26.12.2026)", () => {
    const read = (locale: "ru" | "en", overdue: number, due: number, names: string[]) =>
      callsDetails({ overdue, due, names }, getDictionary(locale).teacherHome.attention.andMore, getMobileDictionary(locale).teacher.home).replace(/\u00a0/g, " ");
    assert.equal(read("ru", 1, 3, ["Кирилл", "Софья", "Артём", "Мария"]), "просрочено: Кирилл; пора: Софья, Артём, Мария");
    assert.equal(read("en", 1, 1, ["Kirill", "Sofia"]), "overdue: Kirill; due: Sofia");
    // Three names in each part, then a number.
    assert.equal(read("ru", 4, 5, ["А", "Б", "В", "Г", "Д", "Е", "Ж", "З", "И"]), "просрочено: А, Б, В и ещё 1; пора: Д, Е, Ж и ещё 2");
    // Of one kind the names stand alone: the chip says which.
    assert.equal(read("ru", 0, 2, ["Софья", "Артём"]), "Софья, Артём");
    assert.equal(read("ru", 4, 0, ["А", "Б", "В", "Г"]), "А, Б, В и ещё 1");
    // Fewer names than overdue calls came: only those that are known.
    assert.equal(read("ru", 3, 2, ["Кирилл"]), "Кирилл");
    assert.equal(read("ru", 0, 1, []), "");
  });

  it("one overdue call is named by the chip, and the line under it has the others only (test people, round 4)", () => {
    const read = (locale: "ru" | "en", overdue: number, due: number, names: string[]) => {
      const { chip, details } = callsShown({ overdue, due, names }, getDictionary(locale).teacherHome.attention.andMore, getMobileDictionary(locale).teacher.home);
      return [chip?.replace(/\u00a0/g, " ") ?? null, details.replace(/\u00a0/g, " ")];
    };
    assert.deepEqual(read("ru", 1, 3, ["Кирилл", "Софья", "Артём", "Мария"]), ["просрочено: Кирилл", "пора: Софья, Артём, Мария"]);
    assert.deepEqual(read("en", 1, 1, ["Kirill", "Sofia"]), ["overdue: Kirill", "due: Sofia"]);
    // Two overdue, nobody else, nobody known: the chip keeps its number.
    assert.deepEqual(read("ru", 2, 1, ["Кирилл", "Лев", "Мария"]), [null, "просрочено: Кирилл, Лев; пора: Мария"]);
    assert.deepEqual(read("ru", 1, 0, ["Кирилл"]), [null, "Кирилл"]);
    assert.deepEqual(read("ru", 0, 2, ["Софья", "Артём"]), [null, "Софья, Артём"]);
    assert.deepEqual(read("ru", 1, 2, []), [null, ""]);
  });
});

describe("overview: «Ученики»", () => {
  const t = getDictionary("ru").teacherHome;
  const now = Date.parse("2026-11-16T09:00:00.000Z");

  it("reads a pulse row in the device zone; a lesson today does not hide what was done in the week (test people, round 7)", () => {
    const row = { id: "s", name: "Илья", redCount: 3, lastActiveAt: "2026-11-15T10:00:00.000Z", solved7: 4, streak: 2, lessonAt: null, nextLessonAt: null, homeworkDueAt: null };
    const view = pulseRowView(row, now, "ru", t.pulse, fixedOffsetZone(180));
    assert.equal(view.meta, "4 за 7 дней · вчера");
    assert.equal(view.redSpoken, "3 номера не решены");
    const withLesson = pulseRowView({ ...row, lessonAt: "2026-11-16T14:00:00.000Z" }, now, "ru", t.pulse, fixedOffsetZone(180));
    assert.equal(withLesson.meta, "4 за 7 дней · вчера");
    assert.equal(withLesson.metaSpoken, `${view.metaSpoken}. занятие сегодня в 17:00`);
    assert.equal(pulseRowView({ ...row, solved7: 0, lessonAt: "2026-11-16T14:00:00.000Z" }, now, "ru", t.pulse, fixedOffsetZone(180)).meta, "занятие сегодня в 17:00");
    assert.equal(pulseRowView({ ...row, lastActiveAt: null, redCount: 0 }, now, "ru", t.pulse, fixedOffsetZone(180)).redSpoken, "");
  });

  it("reads an idle row by the next lesson, else by the homework due (93 §2.6, `describePulseMeta` with `upcoming`)", () => {
    const rowTexts = getDictionary("ru").students.row;
    const zone = fixedOffsetZone(180);
    const idle = { id: "n", name: "Никита", redCount: 0, lastActiveAt: null, solved7: 0, streak: 0, lessonAt: null, nextLessonAt: "2026-11-17T14:00:00.000Z", homeworkDueAt: "2026-11-20T20:59:00.000Z" };
    const view = pulseRowView(idle, now, "ru", t.pulse, zone, rowTexts);
    assert.equal(view.meta, "занятие завтра в 17:00");
    assert.equal(view.metaSpoken, "пока без отметок, занятие завтра в 17:00");
    assert.equal(pulseRowView({ ...idle, nextLessonAt: null }, now, "ru", t.pulse, zone, rowTexts).meta, "ДЗ до 20 нояб.");
    assert.equal(pulseRowView({ ...idle, nextLessonAt: null, homeworkDueAt: null }, now, "ru", t.pulse, zone, rowTexts).meta, t.pulse.noActivity);
    // Without the row texts the old reading stays: «пока без отметок».
    assert.equal(pulseRowView(idle, now, "ru", t.pulse, zone).meta, t.pulse.noActivity);
  });

  it("an idle row has the words of the section «Ученики»: «занимался 4 дня назад» (round 10)", () => {
    const rowTexts = getDictionary("ru").students.row;
    const zone = fixedOffsetZone(180);
    const idle = { id: "k", name: "Кирилл Зайцев", redCount: 2, lastActiveAt: "2026-11-12T10:00:00.000Z", solved7: 0, streak: 0, lessonAt: null, nextLessonAt: null, homeworkDueAt: null };
    const view = pulseRowView(idle, now, "ru", t.pulse, zone, rowTexts);
    assert.equal(view.meta, "занимался 4 дня назад");
    assert.equal(view.metaSpoken, "занимался 4 дня назад");
    assert.equal(pulseRowView({ ...idle, name: "Вера Громова", lastActiveAt: "2026-11-15T10:00:00.000Z" }, now, "ru", t.pulse, zone, rowTexts).meta, "занималась вчера");
    // Beyond a month it is a day, not «больше месяца назад».
    assert.equal(pulseRowView({ ...idle, lastActiveAt: "2026-03-25T10:00:00.000Z" }, now, "ru", t.pulse, zone, rowTexts).meta, "занимался 25 марта");
    assert.equal(pulseRowView(idle, now, "en", getDictionary("en").teacherHome.pulse, zone, getDictionary("en").students.row).meta, "active 4 days ago");
    // What says more goes before it: the lesson of today, and after a week of silence the next one.
    assert.equal(pulseRowView({ ...idle, lessonAt: "2026-11-16T14:00:00.000Z" }, now, "ru", t.pulse, zone, rowTexts).meta, "занятие сегодня в 17:00");
    assert.equal(pulseRowView({ ...idle, lastActiveAt: "2026-11-01T10:00:00.000Z", nextLessonAt: "2026-11-17T14:00:00.000Z" }, now, "ru", t.pulse, zone, rowTexts).meta, "занятие завтра в 17:00");
  });

  it("says how many «Показать ещё» unfolds, and that forty of more are a part", () => {
    const pulse = (rows: number, total: number) => pulseRest({ rows: Array.from({ length: rows }), total });
    assert.equal(pulse(5, 5), null);
    assert.deepEqual(pulse(8, 9), { more: 1 });
    // Unfolding stops at forty.
    assert.deepEqual(pulse(8, 41), { more: 32 });
    assert.equal(pulse(40, 40), null);
    assert.deepEqual(pulse(40, 41), { part: { shown: 40, total: 41 } });
    assert.equal(format(t.pulse.shownPart, { shown: 40, total: 41 }), "Показаны 40 из 41. Остальные — в списке учеников, через поиск по имени.");
  });

  it("lays the rows in two columns in the order of reading", () => {
    assert.deepEqual(inPairs([1, 2, 3]), [[1, 2], [3, undefined]]);
    assert.deepEqual(inPairs([]), []);
  });
});

describe("the rows of the lessons on the overview", () => {
  it("have the kind as the title and the topic under it, a student alone; a tablet has one line", () => {
    assert.deepEqual(lessonNameParts("Открытое занятие · Логарифмические уравнения", false), { title: "Открытое занятие", facts: ["Логарифмические уравнения"] });
    // Short enough for one line of a wider place: the rows stand in one grid all the same.
    assert.deepEqual(lessonNameParts("Открытое занятие · Логика", false), { title: "Открытое занятие", facts: ["Логика"] });
    assert.deepEqual(lessonNameParts("Индивидуальное · Ручная сборка · Текстовые задачи", false).facts, ["Ручная сборка", "Текстовые задачи"]);
    assert.deepEqual(lessonNameParts("Софья Орлова", false), { title: "Софья Орлова", facts: [] });
    assert.equal(lessonNameParts("Открытое занятие · Логика", true).title.replace(/\u00a0/g, " "), "Открытое занятие · Логика");
  });
});
