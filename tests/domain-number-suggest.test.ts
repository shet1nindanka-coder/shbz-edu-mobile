// Ported 1:1 from the site (tests/number-suggest.test.ts) — only the imports differ.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  NUMBER_SUGGEST_LIMIT,
  parseNumberQuery,
  suggestNearNumbers,
  suggestNumbers,
  type NumberSuggestTopic
} from "@/domain/number-suggest";

function topic(id: string, title: string, numbers: string[]): NumberSuggestTopic {
  return { id, title, homeworkNumbers: numbers.map((number) => ({ number })) };
}

const bank = [
  topic("t1", "Линейные уравнения", ["281001", "281002", "282001", "283005"]),
  topic("t2", "Производная", ["291001", "291002", "001023", "112"]),
  topic("t3", "Повторы", ["283005", "28"])
];

test("запрос — только цифры и не длиннее 20", () => {
  assert.equal(parseNumberQuery(" 2830 "), "2830");
  assert.equal(parseNumberQuery("28a"), null);
  assert.equal(parseNumberQuery("000"), "000");
  assert.equal(parseNumberQuery(""), null);
  assert.equal(parseNumberQuery(null), null);
  assert.equal(parseNumberQuery("1".repeat(21)), null);
});

test("подсказки — номера, которые начинаются с набранного, в порядке банка", () => {
  assert.deepEqual(
    suggestNumbers(bank, "281").map((item) => item.number),
    ["281001", "281002"]
  );
  assert.deepEqual(suggestNumbers(bank, "29")[0], { number: "291001", topicId: "t2", topicTitle: "Производная", level: 1 });
});

test("точное совпадение стоит первым, даже если в банке оно дальше", () => {
  assert.deepEqual(
    suggestNumbers(bank, "28").map((item) => item.number),
    ["28", "281001", "281002", "282001", "283005"]
  );
});

test("ведущие нули не мешают: «1023» находит «001023», «0010» — тоже", () => {
  assert.deepEqual(suggestNumbers(bank, "1023").map((item) => item.number), ["001023"]);
  assert.deepEqual(suggestNumbers(bank, "0010").map((item) => item.number), ["001023"]);
  // «11» — это и «112», но не «001023»: нули в начале записи не считаются набранными.
  assert.deepEqual(suggestNumbers(bank, "11").map((item) => item.number), ["112"]);
});

test("номер из двух тем показан один раз — в первой теме по порядку", () => {
  const found = suggestNumbers(bank, "283005");

  assert.equal(found.length, 1);
  assert.equal(found[0].topicId, "t1");
});

test("не больше предела, и точное совпадение в предел входит", () => {
  const many = [topic("t", "Тема", [...Array.from({ length: 20 }, (_, index) => `5${String(index).padStart(5, "0")}`), "5"])];
  const found = suggestNumbers(many, "5");

  assert.equal(found.length, NUMBER_SUGGEST_LIMIT);
  assert.equal(found[0].number, "5");
});

test("пустой и негодный запрос подсказок не даёт", () => {
  assert.deepEqual(suggestNumbers(bank, ""), []);
  assert.deepEqual(suggestNumbers(bank, "28x"), []);
  assert.deepEqual(suggestNumbers(bank, "999"), []);
});

test("«51» — это тема 51, а не «051001» темы 05, хотя тема 05 в банке раньше", () => {
  const zeroFirst = [
    topic("t05", "Тема 05", ["051001", "051002", "051003", "051004", "051005", "051006", "051007"]),
    topic("t51", "Тема 51", ["511001", "512001"])
  ];

  assert.deepEqual(
    suggestNumbers(zeroFirst, "51").map((item) => item.number),
    ["511001", "512001", "051001", "051002", "051003", "051004"]
  );
  // Набрано с нулём — только тема 05.
  assert.deepEqual(suggestNumbers(zeroFirst, "051").length, NUMBER_SUGGEST_LIMIT);
  assert.ok(suggestNumbers(zeroFirst, "051").every((item) => item.topicId === "t05"));
});

test("одни нули ищут номера, записанные с нуля", () => {
  assert.deepEqual(suggestNumbers(bank, "0").map((item) => item.number), ["001023"]);
  assert.deepEqual(suggestNumbers(bank, "00").map((item) => item.number), ["001023"]);
  assert.deepEqual(suggestNumbers(bank, "000"), []);
});

test("уровень — третья цифра шестизначного кода, у прочих номеров его нет", () => {
  assert.equal(suggestNumbers(bank, "283005")[0].level, 3);
  assert.equal(suggestNumbers(bank, "112")[0].level, null);
});

test("ноль набран самим человеком — ищем как набрано: «021» не находит 211", () => {
  const mixed = [topic("q", "Квадратные функции", ["211", "215"]), topic("p", "Проценты", ["021001", "021002"])];

  assert.deepEqual(suggestNumbers(mixed, "021").map((item) => item.number), ["021001", "021002"]);
  // Без нуля — сначала записанные так, потом совпавшие без ведущих нулей.
  assert.deepEqual(suggestNumbers(mixed, "21").map((item) => item.number), ["211", "215", "021001", "021002"]);
});

test("номера по соседству: на «021004» ничего нет — показываем 021001 и 021002", () => {
  const mixed = [topic("q", "Квадратные функции", ["211", "215"]), topic("p", "Проценты", ["021001", "021002"])];

  assert.deepEqual(suggestNumbers(mixed, "021004"), []);
  assert.deepEqual(suggestNearNumbers(mixed, "021004").map((item) => item.number), ["021001", "021002"]);
  // Совсем чужие цифры и запрос из одной-двух цифр соседей не дают.
  assert.deepEqual(suggestNearNumbers(mixed, "999"), []);
  assert.deepEqual(suggestNearNumbers(mixed, "9"), []);
  assert.deepEqual(suggestNearNumbers(mixed, "abc"), []);
});
