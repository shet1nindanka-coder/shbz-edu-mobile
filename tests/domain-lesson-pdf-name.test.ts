// Ported from the site (tests/lesson-pdf-name.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { lessonPdfFileNames } from "@/domain/lesson-pdf-name";

const info = {
  kind: "LESSON" as const,
  date: new Date("2026-12-22T11:58:00+03:00"),
  title: "Математика, вторник 11:58",
  studentNames: ["Илья Смирнов"]
};

test("lessonPdfFileNames: день занятия и ученик", () => {
  assert.deepEqual(lessonPdfFileNames(info, false), {
    ascii: "urok-2026-12-22.pdf",
    utf8: "Занятие 22 декабря — Илья Смирнов.pdf"
  });
  assert.deepEqual(lessonPdfFileNames(info, true), {
    ascii: "otvety-2026-12-22.pdf",
    utf8: "Ответы — Занятие 22 декабря — Илья Смирнов.pdf"
  });
});

test("lessonPdfFileNames: день — по Москве, как на раздатке, а не по UTC", () => {
  // 23.12 в 01:30 МСК — это ещё 22.12 по UTC.
  const night = lessonPdfFileNames({ ...info, date: new Date("2026-12-23T01:30:00+03:00") }, false);

  assert.deepEqual(night, { ascii: "urok-2026-12-23.pdf", utf8: "Занятие 23 декабря — Илья Смирнов.pdf" });
});

test("lessonPdfFileNames: несколько учеников — название занятия, время через точку", () => {
  const group = { ...info, studentNames: ["Илья Смирнов", "Мария Волкова"] };

  assert.equal(lessonPdfFileNames(group, false).utf8, "Занятие 22 декабря — Математика, вторник 11.58.pdf");
  assert.equal(
    lessonPdfFileNames({ ...group, title: "Повтор: дроби / проценты" }, false).utf8,
    "Занятие 22 декабря — Повтор дроби проценты.pdf"
  );
});

test("lessonPdfFileNames: у черновика ДЗ — «ДЗ», а не «Занятие»", () => {
  assert.equal(
    lessonPdfFileNames({ ...info, kind: "HOMEWORK", title: "ДЗ · Логарифмы" }, true).utf8,
    "Ответы — ДЗ 22 декабря — Илья Смирнов.pdf"
  );
});
