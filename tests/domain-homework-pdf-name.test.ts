// Ported from the site (tests/homework-pdf-name.test.ts): the same cases against the ported module.
// [MOBILE] fixed-offset zones replace the IANA names.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { homeworkPdfFileNames, safeFileTitle } from "@/domain/homework-pdf-name";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";

const MSK = SCHOOL_ZONE;
const VLADIVOSTOK = fixedOffsetZone(600);

test("homeworkPdfFileNames: подпись ДЗ и срок, а не дата выдачи (QA 09.12.2026)", () => {
  const info = {
    title: "ДЗ 1 · Линейные уравнения",
    deadlineAt: new Date("2026-12-12T23:59:00+03:00"),
    createdAt: new Date("2026-12-09T01:26:00+03:00"),
    timeZone: MSK
  };

  assert.deepEqual(homeworkPdfFileNames(info, false), {
    ascii: "dz-do-2026-12-12.pdf",
    utf8: "ДЗ 1 · Линейные уравнения — до 12 декабря.pdf"
  });
  assert.deepEqual(homeworkPdfFileNames(info, true), {
    ascii: "otvety-dz-do-2026-12-12.pdf",
    utf8: "Ответы — ДЗ 1 · Линейные уравнения — до 12 декабря.pdf"
  });
  // Срок — по часам скачивающего: 23:59 по Москве во Владивостоке уже 13-е.
  assert.equal(homeworkPdfFileNames({ ...info, timeZone: VLADIVOSTOK }, false).utf8.endsWith("до 13 декабря.pdf"), true);
});

test("homeworkPdfFileNames: без срока — дата выдачи по Москве, а не по UTC", () => {
  // 09.12 в 01:26 МСК — это ещё 08.12 по UTC.
  const info = { title: "ДЗ 2 · Квадратные функции", deadlineAt: null, createdAt: new Date("2026-12-09T01:26:00+03:00"), timeZone: MSK };

  assert.deepEqual(homeworkPdfFileNames(info, false), { ascii: "dz-2026-12-09.pdf", utf8: "ДЗ 2 · Квадратные функции.pdf" });
  // [MOBILE] the device zone does not move the Moscow issue day.
  assert.equal(homeworkPdfFileNames({ ...info, timeZone: fixedOffsetZone(-480) }, false).ascii, "dz-2026-12-09.pdf");
});

test("safeFileTitle: без запрещённых в имени файла символов и не длиннее 120", () => {
  assert.equal(safeFileTitle('Повтор: "дроби" / проценты?'), "Повтор дроби проценты");
  assert.equal(safeFileTitle("..скрытое"), "скрытое");
  assert.equal(safeFileTitle("а".repeat(200)).length, 121);
  // Обрезка пришлась на эмодзи: имя уходит в заголовок ответа, а половинка символа там — ошибка.
  assert.equal(safeFileTitle(`${"а".repeat(119)}😀 повторение`), `${"а".repeat(119)}…`);
});
