// Ported from the site (tests/reference-answer-leak.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { createAnswerLeakGuard, type ReferenceAnswer } from "@/domain/reference-answer-leak";

const own = (answerLatex: string | null) => createAnswerLeakGuard([{ number: "281001", answerLatex }]);
const inComment = (answer: string, text: string) => own(answer)(text, "281001", "comment");
const recognized = (answer: string, text: string) => own(answer)(text, "281001", "recognizedAnswer");

test("прямая фраза с коротким ответом — утечка", () => {
  for (const text of [
    "Ответ: 2",
    "ответ — 2",
    "Правильный ответ - 2.",
    "Верный ответ $x = 2$, пересчитай.",
    "Эталонный ответ равен $2$",
    "Ошибка в знаке. Должно получиться 2, а у тебя 3.",
    "Должно быть $x=2$",
    "Правильно: 2",
    "Ответ к номеру 281001: 2",
    "The correct answer is 2.",
    "It should be 2"
  ]) {
    assert.equal(inComment("$x=2$", text), true, text);
  }

  assert.equal(inComment("$\\frac{1}{2}$", "Ответ: 1/2"), true);
  assert.equal(inComment("$\\dfrac12$", "ответ $\\frac{1}{2}$"), true);
  assert.equal(inComment("$0{,}5$", "Правильный ответ 0.50"), true);
  assert.equal(inComment("$-3$", "ответ — −3"), true);
  assert.equal(inComment("нет корней", "Правильный ответ: нет корней"), true);
});

test("обычный комментарий с теми же цифрами не прячется", () => {
  for (const text of [
    "Верно.",
    "В пункте 2 вычислительная ошибка, будь внимательнее.",
    "В ответе 2 ошибки: проверь знаки.",
    "Должно быть 2 корня, один потерян.",
    "Потерян знак при переносе 2 в правую часть.",
    "Ответ $x=12$ неверный, пересчитай вычисления.",
    "Ответ $2x+1$ не упрощён.",
    "Ответ −2 не подходит: проверь знак.",
    "Ты записал $x^2 = 9$ и потерял корень.",
    "Формула $\\sin 2x$ применена неверно.",
    "Ошибка при умножении $2\\cdot 3$.",
    "The sign is wrong in step 2."
  ]) {
    assert.equal(inComment("$x=2$", text), false, text);
  }

  assert.equal(inComment("$\\frac{\\sqrt{3}}{2}$", "Помни: $\\cos 30° = \\frac{\\sqrt3}{2}$, а не $\\frac12$."), false);
  assert.equal(inComment("нет", "Ответа нет: допиши решение."), false);
  assert.equal(inComment("5", "Числа 15 и 0,5 перепутаны"), false);
});

test("длинный ответ — утечка в любом месте комментария и в любой записи", () => {
  assert.equal(inComment("$6a^2b^3-24a^4b$", "Подсказка: $6 a^{2} b^{3} - 24 a^{4} b$"), true);
  assert.equal(inComment("$6a^2b^3-24a^4b$", "Потерян знак: в записи $6a^2b^3+24a^4b$ ошибка."), false);
  assert.equal(inComment("$1024$", "Получилось бы 1024"), true);
  assert.equal(inComment("$[1;3)\\cup(5;+\\infty)$", "промежутки $\\left[1; 3\\right) \\cup \\left(5; +\\infty\\right)$"), true);
  assert.equal(inComment("$\\frac{12}{25}$", "дробь 12/25"), true);
});

test("распознанный ответ: прячется только совпавший с эталоном целиком", () => {
  assert.equal(recognized("$x=2$", "2"), true);
  assert.equal(recognized("$x=2$", "Ответ: $x = 2$"), true);
  assert.equal(recognized("$x=2$", "$x=3$"), false);
  assert.equal(recognized("$x=2$", "$x_1=2$, $x_2=5$"), false);
  assert.equal(recognized("$x=1; x=2$", "x₁ = 1, 2"), true);
  assert.equal(recognized("а) $5$; б) $7$", "а) 5; б) 7"), true);
  // Верный пункт а) ученик решил сам.
  assert.equal(recognized("а) $5$; б) $7$", "а) 5; б) 8"), false);
});

test("пункты: ответ пункта в прямой фразе — утечка, похвала верного пункта — нет", () => {
  const answer = "а) $5$ б) $7$";

  assert.equal(inComment(answer, "В пункте б ответ: 7, пересчитай."), true);
  assert.equal(inComment(answer, "В пункте а ответ 5 верный, в пункте б — ошибка в вычислениях."), false);
  assert.equal(inComment(answer, "В пунктах а и б — вычислительные ошибки."), false);
});

const homework: ReferenceAnswer[] = [
  { number: "281001", answerLatex: "$5$" },
  { number: "281002", answerLatex: "$12$" },
  { number: "281003", answerLatex: "$-3$" },
  { number: "281004", answerLatex: "$6a^2b^3-24a^4b$" },
  { number: "281005", answerLatex: "$8$", solved: true },
  { number: "281006", answerLatex: null }
];

test("ответы других номеров: длинный, рядом с кодом и списком — утечка; короткое совпадение — нет", () => {
  const reveals = createAnswerLeakGuard(homework);

  assert.equal(reveals("$6a^2b^3-24a^4b$", "281006", "recognizedAnswer"), true);
  assert.equal(reveals("№ 281002 — 12", "281006", "comment"), true);
  assert.equal(reveals("Ответы: 1) 5; 2) 12; 3) -3", "281006", "recognizedAnswer"), true);
  assert.equal(reveals("5, 12, −3", "281005", "comment"), true);

  assert.equal(reveals("12", "281001", "recognizedAnswer"), false);
  assert.equal(reveals("Ответ 12 не подходит.", "281001", "comment"), false);
  assert.equal(reveals("В пунктах 5 и 12 ошибки", "281006", "comment"), false);
  // Зачтённый номер секретом не считается.
  assert.equal(reveals("Ответ: 8", "281005", "comment"), false);
  assert.equal(reveals("№ 281005: 8", "281001", "comment"), false);
});

test("нет эталона, нет текста — нечего прятать; номер без ведущих нулей узнаётся", () => {
  assert.equal(own(null)("Ответ: 2", "281001", "comment"), false);
  assert.equal(own("$2$")(null, "281001", "comment"), false);
  assert.equal(createAnswerLeakGuard([{ number: "010203", answerLatex: "$7$" }])("Ответ: 7", "10203", "comment"), true);
});

test("комментарий из одного ответа — утечка, обычный комментарий — нет", () => {
  const reveals = createAnswerLeakGuard([{ number: "281001", answerLatex: "$5$" }]);

  for (const text of ["5", "x=5", "Ответ: 5", "5."]) {
    assert.equal(reveals(text, "281001", "comment"), true, text);
  }

  for (const text of ["Потерян знак во втором шаге, в пункте 5 проверь скобки", "Не хватает 5 минут решения", "Раскрой скобки: 5(x+1)"]) {
    assert.equal(reveals(text, "281001", "comment"), false, text);
  }
});
