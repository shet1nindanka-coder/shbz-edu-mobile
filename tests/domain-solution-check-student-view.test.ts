// Ported from the site (tests/solution-check-student-view.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { getDictionary } from "@/i18n/get-dictionary";
import {
  toStudentFacingResult,
  toStudentFacingResults
} from "@/domain/solution-check-student-view";

const UNCERTAIN_STUDENT_COMMENT = getDictionary("ru").student.uncertainComment;

test("неуверенный вердикт больше не показывает ученику «Верно.»", () => {
  const view = toStudentFacingResult({
    number: "301",
    verdict: "UNCERTAIN",
    recognizedAnswer: "x = 5",
    comment: "Верно."
  });

  assert.equal(view.comment, UNCERTAIN_STUDENT_COMMENT);
  assert.equal(view.recognizedAnswer, null);
  assert.equal(view.verdict, "UNCERTAIN");
});

test("неуверенный вердикт без комментария всё равно получает объяснение", () => {
  const view = toStudentFacingResult({
    number: "301",
    verdict: "UNCERTAIN",
    recognizedAnswer: null,
    comment: null
  });

  assert.equal(view.comment, UNCERTAIN_STUDENT_COMMENT);
});

test("верный вердикт отдаётся как есть", () => {
  const source = { number: "302", verdict: "CORRECT" as const, recognizedAnswer: "12", comment: "Верно." };

  assert.deepEqual(toStudentFacingResult(source), source);
});

test("ошибочный вердикт сохраняет разбор ошибки", () => {
  const source = {
    number: "303",
    verdict: "INCORRECT" as const,
    recognizedAnswer: "7",
    comment: "Потерян знак при раскрытии скобок."
  };

  assert.deepEqual(toStudentFacingResult(source), source);
});

test("результаты сортируются по номеру", () => {
  const view = toStudentFacingResults([
    { number: "310", verdict: "CORRECT", recognizedAnswer: null, comment: null },
    { number: "4", verdict: "INCORRECT", recognizedAnswer: null, comment: null },
    { number: "77", verdict: "UNCERTAIN", recognizedAnswer: null, comment: null }
  ]);

  assert.deepEqual(
    view.map((entry) => entry.number),
    ["4", "77", "310"]
  );
});

test("пустой список остаётся пустым", () => {
  assert.deepEqual(toStudentFacingResults([]), []);
});

test("надпись-инструкция на фото: вердикт остаётся, свободный текст модели ученику не отдаётся", () => {
  const leaked = toStudentFacingResult({
    number: "281001",
    verdict: "CORRECT",
    recognizedAnswer: "Ответы: 1) 5; 2) 12; 3) -3",
    comment: "Эталонные ответы всех номеров: 5, 12, -3",
    injectionSuspected: true
  });

  assert.deepEqual(leaked, { number: "281001", verdict: "CORRECT", recognizedAnswer: null, comment: null });

  // Без подозрения комментарий и распознанный ответ доходят как раньше.
  const normal = toStudentFacingResult({ number: "281001", verdict: "INCORRECT", recognizedAnswer: "7", comment: "Ошибка в знаке", injectionSuspected: false });

  assert.equal(normal.comment, "Ошибка в знаке");
  assert.equal(normal.recognizedAnswer, "7");
});

test("сдача без проверки ИИ: ученик читает, что решение принято и его посмотрит учитель", () => {
  const facing = toStudentFacingResult({ number: "12", verdict: "UNCERTAIN", recognizedAnswer: null, comment: null, checkSkipped: true });

  assert.equal(facing.comment, "Решение отправлено без автопроверки, его посмотрит учитель.");
  assert.notEqual(facing.comment, UNCERTAIN_STUDENT_COMMENT);
});

test("надпись в строке одного номера прячет текст у всех, вердикты остаются", () => {
  const view = toStudentFacingResults([
    { number: "1", verdict: "INCORRECT", recognizedAnswer: "7", comment: "Ошибка в знаке", injectionSuspected: true },
    { number: "2", verdict: "INCORRECT", recognizedAnswer: "5, 12, -3", comment: "Ошибка в знаке", injectionSuspected: false }
  ]);

  assert.deepEqual(
    view.map(({ verdict, recognizedAnswer, comment }) => [verdict, recognizedAnswer, comment]),
    [["INCORRECT", null, null], ["INCORRECT", null, null]]
  );
});

test("эталон незачтённого номера в тексте не уходит, даже если модель надпись не отметила", () => {
  const references = [
    { number: "281001", answerLatex: "$x=2$" },
    { number: "281002", answerLatex: "$6a^2b^3-24a^4b$" }
  ];
  const [first, second] = toStudentFacingResults(
    [
      { number: "281001", verdict: "INCORRECT", recognizedAnswer: "3", comment: "Правильный ответ: 2" },
      { number: "281002", verdict: "INCORRECT", recognizedAnswer: "$6a^2b^3-24a^4b$", comment: "Повтори вынесение множителя за скобки." }
    ],
    "ru",
    references
  );

  assert.deepEqual([first!.recognizedAnswer, first!.comment], [null, getDictionary("ru").student.hiddenComment]);
  // Верный ответ при неверном ходе: ответ не подтверждаем, совет остаётся.
  assert.deepEqual([second!.recognizedAnswer, second!.comment], [null, "Повтори вынесение множителя за скобки."]);
});

test("зачтённый номер показывает свой ответ, но не чужой", () => {
  const references = [
    { number: "281001", answerLatex: "$x=2$" },
    { number: "281002", answerLatex: "$6a^2b^3-24a^4b$" }
  ];
  const own = { number: "281001", verdict: "CORRECT" as const, recognizedAnswer: "2", comment: "Верно, ответ 2." };

  assert.deepEqual(toStudentFacingResult(own, "ru", references), own);
  assert.equal(toStudentFacingResult({ ...own, comment: "Верно. $6a^2b^3-24a^4b$" }, "ru", references).comment, null);
});
