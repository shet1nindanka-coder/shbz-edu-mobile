import assert from "node:assert/strict";
import { test } from "node:test";

import { keepDashes, keepEnd, keepNames, keepTimes, keepTogether, keepWhen } from "@/domain/keep-together";

test("keepTogether: a short fact goes to the next line as one", () => {
  assert.equal(keepTogether("занятий: 12"), "занятий:\u00a012");
  assert.equal(keepTogether("Занято 4 из 10"), "Занято\u00a04\u00a0из\u00a010");
});

test("keepTimes: a clock time and a dot are never alone on a line", () => {
  assert.equal(keepTimes("Математика, суббота 16:00"), "Математика, суббота\u00a016:00");
  assert.equal(keepTimes("Следующее занятие — сб, 21 ноября, 11:00"), "Следующее занятие — сб, 21 ноября,\u00a011:00");
  assert.equal(keepTimes("Открытое занятие · Производная"), "Открытое занятие\u00a0· Производная");
  assert.equal(keepTimes("срок 26 декабря в 20:00"), "срок 26 декабря\u00a0в\u00a020:00");
  assert.equal(keepTimes("Глава 12 и 100:200"), "Глава 12 и 100:200");
});

test("keepWhen: the day stays with its month and its time", () => {
  assert.equal(keepWhen("пт, 18 декабря, 18:30"), "пт, 18\u00a0декабря,\u00a018:30");
  assert.equal(keepWhen("Sat, 15 November 2025, 12:00"), "Sat, 15\u00a0November 2025,\u00a012:00");
  assert.equal(keepWhen("сегодня, 17:00"), "сегодня,\u00a017:00");
});

test("keepDashes: a dash stays with the word before it", () => {
  assert.equal(keepDashes("реши номер на занятии — огонёк загорится"), "реши номер на занятии\u00a0— огонёк загорится");
});

test("keepEnd: the last word never goes to the next line alone, and its preposition goes with it", () => {
  assert.equal(keepEnd("Сколько фото можно приложить к ДЗ за раз"), "Сколько фото можно приложить к ДЗ за\u00a0раз");
  assert.equal(keepEnd("Проверок ДЗ в день, всего"), "Проверок ДЗ в\u00a0день,\u00a0всего");
  assert.equal(keepEnd("(1 ч) — учтено во «Всего»."), "(1 ч) — учтено во\u00a0«Всего».");
  assert.equal(keepEnd("Автопроверка · Автопроверка ДЗ"), "Автопроверка · Автопроверка\u00a0ДЗ");
  assert.equal(keepEnd("№ 20–25 (часть 2, развёрнутый ответ)"), "№ 20–25 (часть 2, развёрнутый\u00a0ответ)");
  // Too long to stay in one piece in a narrow column, or nothing to break.
  assert.equal(keepEnd("Простой: предупреждение, мин"), "Простой: предупреждение, мин");
  assert.equal(keepEnd("Параллельных проверок"), "Параллельных проверок");
  assert.equal(keepEnd("Модель"), "Модель");
});

test("keepNames: the line breaks between the people; a long name breaks like any text", () => {
  assert.equal(keepNames("Ведут: Анна Петрова, Игорь Соколов", ["Анна Петрова", "Игорь Соколов", ""]), "Ведут: Анна\u00a0Петрова, Игорь\u00a0Соколов");
  assert.equal(keepNames("Ведёт Константин Константинопольский", ["Константин Константинопольский"]), "Ведёт Константин Константинопольский");
});
