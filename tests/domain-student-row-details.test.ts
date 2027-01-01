// Ported from the site (tests/student-row-details.test.ts): the same cases against the ported module.
// [MOBILE] fixed-offset zones replace the IANA names, and the site's `studentRowDetailsFormatter` (maps by
// student id) is `studentRowDetails` over one row's facts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  describeNextLesson,
  earliestByStudent,
  nearestOpenHomeworkDue,
  relativeDay,
  studentRowDetailParts,
  studentRowDetails,
  type StudentRowDetailFacts
} from "@/domain/student-row-details";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { en } from "@/lib/i18n/dictionaries/en";
import { ru } from "@/lib/i18n/dictionaries/ru";

// Среда, 9 декабря 2026, 10:00 по Москве.
const NOW = new Date("2026-12-09T10:00:00+03:00");
const MSK = SCHOOL_ZONE;
const VLADIVOSTOK = fixedOffsetZone(600);

/** Факты строки: между ними обычный пробел, внутри — неразрывный. */
const factsOf = (details: string) => details.split(" · ").map((fact) => fact.replaceAll("\u00a0", "_"));

const NO_FACTS: StudentRowDetailFacts = { nextLessonAt: null, homeworkDueAt: null, redCount: 0, lastActiveAt: null };

test("describeNextLesson: сегодня, завтра или дата — по дням пользователя", () => {
  assert.equal(describeNextLesson(new Date("2026-12-09T17:00:00+03:00"), NOW, "ru", MSK, ru.students.row), "занятие сегодня в 17:00");
  assert.equal(describeNextLesson(new Date("2026-12-10T17:00:00+03:00"), NOW, "ru", MSK, ru.students.row), "занятие завтра в 17:00");
  assert.equal(describeNextLesson(new Date("2026-12-12T11:00:00+03:00"), NOW, "ru", MSK, ru.students.row), "занятие 12 дек. в 11:00");
  assert.equal(describeNextLesson(new Date("2026-12-10T17:00:00+03:00"), NOW, "en", MSK, en.students.row), "lesson tomorrow at 17:00");
  // 23:30 по Москве 9-го — во Владивостоке уже 10-е: «завтра» считается в поясе пользователя.
  assert.equal(
    describeNextLesson(new Date("2026-12-09T23:30:00+03:00"), NOW, "ru", VLADIVOSTOK, ru.students.row),
    "занятие завтра в 06:30"
  );
});

test("earliestByStudent: самое раннее время каждого ученика, пустые пропускаются", () => {
  const result = earliestByStudent([
    { studentId: "a", at: new Date("2026-12-12T10:00:00Z") },
    { studentId: "a", at: new Date("2026-12-10T10:00:00Z") },
    { studentId: "b", at: null }
  ]);

  assert.deepEqual([...result.keys()], ["a"]);
  assert.equal(result.get("a")?.toISOString(), "2026-12-10T10:00:00.000Z");
});

test("studentRowDetails: занятие, ДЗ, «не решено», активность", () => {
  const a: StudentRowDetailFacts = {
    nextLessonAt: new Date("2026-12-10T17:00:00+03:00"),
    homeworkDueAt: new Date("2026-12-12T23:59:00+03:00"),
    redCount: 2,
    lastActiveAt: new Date("2026-12-08T12:00:00+03:00")
  };
  const b: StudentRowDetailFacts = { ...NO_FACTS, homeworkDueAt: new Date("2026-12-14T23:59:00+03:00") };

  // Пробелы внутри факта неразрывные: на телефоне строка переносится только между фактами.
  assert.deepEqual(factsOf(studentRowDetails(a, "Илья Смирнов", NOW, "ru", ru.students.row, MSK)), [
    "занятие_завтра_в_17:00",
    "ДЗ_до_12_дек.",
    "не_решено:_2",
    "занимался_вчера"
  ]);
  // Без отметок — срок ДЗ всё равно виден.
  assert.deepEqual(factsOf(studentRowDetails(b, "Илья Смирнов", NOW, "ru", ru.students.row, MSK)), ["ДЗ_до_14_дек."]);
  assert.equal(studentRowDetails(NO_FACTS, "Илья Смирнов", NOW, "ru", ru.students.row, MSK), "");
});

test("studentRowDetails: «занималась» у ученицы, без рода — если род не угадан", () => {
  const facts: StudentRowDetailFacts = { ...NO_FACTS, lastActiveAt: new Date("2026-12-08T12:00:00+03:00") };
  const details = (name: string) => factsOf(studentRowDetails(facts, name, NOW, "ru", ru.students.row, MSK));

  assert.deepEqual(details("Алина Котова"), ["занималась_вчера"]);
  assert.deepEqual(details("Дарья Лебедева"), ["занималась_вчера"]);
  assert.deepEqual(details("Егор Баранов"), ["занимался_вчера"]);
  assert.deepEqual(details("Саша Ким"), ["активность:_вчера"]);
  assert.deepEqual(factsOf(studentRowDetails(facts, "Алина Котова", NOW, "en", en.students.row, MSK)), ["active_yesterday"]);
});

test("nearestOpenHomeworkDue: выполненное ДЗ срока не даёт, берётся ближайшее невыполненное", () => {
  const due14 = new Date("2026-12-14T23:59:00+03:00");
  const due17 = new Date("2026-12-17T23:59:00+03:00");
  const result = nearestOpenHomeworkDue(
    [
      // Ученик a: ДЗ до 14-го решено целиком (зелёный и жёлтый), ДЗ до 17-го не начато.
      { studentId: "a", deadlineAt: due14, numberIds: ["n1", "n2"] },
      { studentId: "a", deadlineAt: due17, numberIds: ["n3"] },
      // Ученик b: в ДЗ решён только один номер из двух — ДЗ ещё висит.
      { studentId: "b", deadlineAt: due14, numberIds: ["n1", "n2"] },
      // Ученик c: всё решено — срока нет.
      { studentId: "c", deadlineAt: due14, numberIds: ["n1"] }
    ],
    new Set(["a:n1", "a:n2", "b:n1", "c:n1"])
  );

  assert.equal(result.get("a")?.getTime(), due17.getTime());
  assert.equal(result.get("b")?.getTime(), due14.getTime());
  assert.equal(result.has("c"), false);
});

// [MOBILE] cases: the phone caption (first part), the plural «N дней назад», ISO strings from a DTO.
test("studentRowDetailParts: части по порядку, первая — подпись строки на телефоне", () => {
  const facts: StudentRowDetailFacts = {
    nextLessonAt: null,
    homeworkDueAt: "2026-12-12T20:59:00.000Z",
    redCount: 1,
    lastActiveAt: "2026-12-04T12:00:00.000Z"
  };
  const parts = studentRowDetailParts(facts, "Илья Смирнов", NOW, "ru", ru.students.row, MSK);

  assert.deepEqual(parts, ["ДЗ до 12 дек.", "не решено: 1", "занимался 5 дней назад"]);
  assert.deepEqual(studentRowDetailParts(NO_FACTS, "Илья Смирнов", NOW, "ru", ru.students.row, MSK), []);
});

test("relativeDay: календарные дни пользователя, а не 24 часа", () => {
  const t = ru.students.row;

  assert.equal(relativeDay(new Date("2026-12-09T00:10:00+03:00"), NOW, "ru", MSK, t), t.today);
  assert.equal(relativeDay(new Date("2026-12-08T23:50:00+03:00"), NOW, "ru", MSK, t), t.yesterday);
  assert.equal(relativeDay(new Date("2026-12-07T12:00:00+03:00"), NOW, "en", MSK, en.students.row), "2 days ago");
});

// Round 9: «занимался 278 дней назад» — nobody counts back that far.
test("relativeDay: up to 30 days they are counted, then the date, with the year beyond 300 days", () => {
  const t = ru.students.row;
  const at = (day: string) => new Date(`${day}T12:00:00+03:00`);

  assert.equal(relativeDay(at("2026-11-09"), NOW, "ru", MSK, t), "30 дней назад");
  assert.equal(relativeDay(at("2026-11-08"), NOW, "ru", MSK, t), "8 ноября");
  assert.equal(relativeDay(at("2026-03-25"), NOW, "ru", MSK, t), "25 марта");
  assert.equal(relativeDay(at("2025-06-22"), NOW, "ru", MSK, t), "22 июня 2025");
  assert.equal(relativeDay(at("2026-03-25"), NOW, "en", MSK, en.students.row), "25 March");
});

test("describeLastActive: the same of a student, in his gender and with its preposition in English", () => {
  const old = (name: string, locale: "ru" | "en") => studentRowDetails({ ...NO_FACTS, lastActiveAt: "2026-03-25T09:00:00.000Z" }, name, NOW, locale, (locale === "ru" ? ru : en).students.row, MSK).replaceAll("\u00a0", " ");

  assert.equal(old("Владислав Рожков", "ru"), "занимался 25 марта");
  assert.equal(old("Алина Котова", "ru"), "занималась 25 марта");
  assert.equal(old("Саша Ким", "ru"), "активность: 25 марта");
  assert.equal(old("Алина Котова", "en"), "active on 25 March");
});
