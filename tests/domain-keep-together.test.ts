import assert from "node:assert/strict";
import { test } from "node:test";

import { breakAtDot, breakQuotes, factsOf, keepDashes, keepEnd, keepNames, keepTimes, keepTogether, keepWhen, keepLead, lineWidth, longestWordWidth, nameLines, titleFacts, titleLines } from "@/domain/keep-together";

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

test("breakAtDot: a long title breaks where its dot was, and the dot goes", () => {
  assert.equal(breakAtDot("Открытое занятие · Логарифмические уравнения", 30), "Открытое занятие\nЛогарифмические уравнения");
  assert.equal(breakAtDot(keepTimes("Открытое занятие · Логарифмические уравнения"), 30), "Открытое занятие\nЛогарифмические уравнения");
  assert.equal(breakAtDot("Индивидуальное · Пробник", 30), "Индивидуальное · Пробник");
  // Of several dots the last one up to which the text fits; a first part that is too long itself still breaks at its dot.
  assert.equal(breakAtDot("Софья · ДЗ 2 · Логарифмические уравнения", 20), "Софья · ДЗ 2\nЛогарифмические уравнения");
  assert.equal(breakAtDot("Тригонометрические уравнения · Пробник", 20), "Тригонометрические уравнения\nПробник");
  assert.equal(breakAtDot("Тригонометрические уравнения", 20), "Тригонометрические уравнения");
});

test("nameLines: a lesson is named the same way in every list, and no dot hangs", () => {
  assert.equal(nameLines("Открытое занятие · Логарифмические уравнения"), "Открытое занятие\nЛогарифмические уравнения");
  assert.equal(nameLines("Индивидуальное · Пробник"), "Индивидуальное\u00a0· Пробник");
  // Where there are two lines, a topic that needs both by itself would lose its last word.
  const long = "Открытое занятие · Производная и исследование функций";
  assert.equal(nameLines(long), "Открытое занятие\nПроизводная и исследование функций");
  assert.equal(nameLines(long, { lines: 2 }), "Открытое занятие\u00a0· Производная и исследование функций");
  assert.equal(nameLines(long, { fits: 60 }), "Открытое занятие\u00a0· Производная и исследование функций");
  // What is left after the first dot has one of its own (round 4: the kind of a lesson stands before the teacher's name of it).
  assert.equal(nameLines("Индивидуальное · Ручная сборка · Текстовые задачи"), "Индивидуальное\nРучная сборка\nТекстовые задачи");
});

/** What the title of a pushed screen has beside its buttons: a phone with «⋯» (24), an iPad with four of them (34). */
const PHONE = (window: number) => window - 2 * 16 - 44 - 12;
const IPAD = (window: number) => window - 2 * 24 - 4 * 44 - 3 * 8 - 16;
const spaces = (text: string) => text.replaceAll("\u00a0", " ");

test("titleLines: a title breaks at its dot, and the dot goes", () => {
  const open = "Открытое занятие · Производная";
  const solo = "Индивидуальное · Квадратные функции";
  for (const room of [PHONE(402), PHONE(375)]) {
    assert.equal(titleLines(open, room, 24), "Открытое занятие\nПроизводная");
    assert.equal(titleLines(solo, room, 24), "Индивидуальное\nКвадратные функции");
    assert.equal(titleLines("Домашнее задание 3 · Квадратные функции", room, 24), "Домашнее задание 3\nКвадратные функции");
  }
  // An iPad upright holds the second name in two lines, on its side both stand in one, with the dot.
  assert.equal(titleLines(solo, IPAD(820), 34), "Индивидуальное\nКвадратные функции");
  assert.equal(spaces(titleLines(open, IPAD(1194), 34)), open);
  assert.equal(spaces(titleLines(solo, IPAD(1194), 34)), solo);
  // A name with no-break spaces, as a caller may have held it.
  assert.equal(titleLines(keepTimes(open), PHONE(402), 24), "Открытое занятие\nПроизводная");
});

test("titleLines: a short lead takes the topic along, unless its word would be torn", () => {
  assert.equal(titleLines("ДЗ 2 · Логарифмические уравнения", PHONE(402), 24), "ДЗ\u00a02\u00a0·\u00a0Логарифмические уравнения");
  // The first homework of a topic has no number (102 · 1.10); «ДЗ» and “Homework” alone on a line say as little.
  assert.equal(titleLines("ДЗ · Логарифмические уравнения", PHONE(402), 24), "ДЗ\u00a0·\u00a0Логарифмические уравнения");
  assert.equal(titleLines("Homework · Logarithmic equations", PHONE(402), 24), "Homework\u00a0·\u00a0Logarithmic equations");
  assert.equal(titleLines("№ 204 · Софья Орлова", 200, 24), "№\u00a0204\u00a0·\u00a0Софья Орлова");
  // 360 pt: «ДЗ 2 · Логарифмические» is wider than the line and has no place to break.
  assert.equal(spaces(titleLines("ДЗ 2 · Логарифмические уравнения", PHONE(360), 24)), "ДЗ 2\nЛогарифмические уравнения");
});

test("titleLines: several dots, no dot, a quoted name, a text broken already", () => {
  assert.equal(titleLines("Софья Орлова · ДЗ 2 · Логарифмические уравнения", PHONE(402), 24), "Софья Орлова\u00a0· ДЗ 2\nЛогарифмические уравнения");
  assert.equal(titleLines("№ 204 · Константин Константинопольский · Пробник", PHONE(402), 24), "№\u00a0204\u00a0·\u00a0Константин Константинопольский\nПробник");
  assert.equal(titleLines("Математика, вторник 18:00", 100, 24), "Математика, вторник\u00a018:00");
  assert.equal(spaces(titleLines("Удалить занятие «Открытое занятие · Производная»?", 200, 17)), "Удалить занятие «Открытое занятие · Производная»?");
  assert.equal(titleLines("Открытое занятие\nПроизводная", 100, 24), "Открытое занятие\nПроизводная");
});

test("factsOf: a line of facts comes apart at its dots", () => {
  assert.deepEqual(factsOf("Ведёт Анна Петрова\u00a0· Записано: 2"), ["Ведёт Анна Петрова", "Записано: 2"]);
  assert.deepEqual(factsOf("сб, 19 декабря, 16:00 · 60 мин · занято 5 из 6"), ["сб, 19 декабря, 16:00", "60 мин", "занято 5 из 6"]);
  assert.deepEqual(factsOf("время не назначено"), ["время не назначено"]);
});

test("titleLines: a run that cannot break is not trusted to the last point", () => {
  assert.equal(titleLines("Homework 3 · Квадратные функции, Производная", 250, 20), "Homework\u00a03\nКвадратные функции, Производная");
  assert.equal(titleLines("ДЗ 3 · Квадратные функции, Производная", 250, 20), "ДЗ\u00a03\u00a0·\u00a0Квадратные функции, Производная");
});

test("titleFacts: a title of a row breaks between its parts, a short lead goes with the part after it", () => {
  assert.deepEqual(titleFacts("Парабола: вершина и нули · Квадратные функции"), ["Парабола: вершина и нули", "Квадратные функции"]);
  assert.deepEqual(titleFacts("Производная и исследование функций\u00a0· 2\u00a0номера"), ["Производная и исследование функций", "2\u00a0номера"]);
  assert.deepEqual(titleFacts("ДЗ · Логарифмы · выбрано 2"), ["ДЗ\u00a0·\u00a0Логарифмы", "выбрано 2"]);
  // “Homework 3” alone on a line says as little as «ДЗ 3».
  assert.deepEqual(titleFacts("Homework 3 · Quadratic functions"), ["Homework\u00a03\u00a0·\u00a0Quadratic functions"]);
  // Nothing to break at, broken already, or the dot is of a name in quotes.
  for (const title of ["Математика", "Открытое занятие\nПроизводная", "Доска «Открытое занятие · Производная»"]) assert.deepEqual(titleFacts(title), [title]);
});

test("breakQuotes: a name inside a sentence breaks at its dot", () => {
  assert.equal(breakQuotes("Доска занятия «Открытое занятие · Производная» сохранена"), "Доска занятия «Открытое\u00a0занятие\nПроизводная» сохранена");
  assert.equal(breakQuotes("The board of “Open lesson · Derivative” is saved"), "The board of “Open\u00a0lesson\nDerivative” is saved");
  assert.equal(breakQuotes("Верно: 113 · Перерешать: 121"), "Верно: 113 · Перерешать: 121");
});

test("keepLead: «ДЗ ·» takes the first word of the topic along", () => {
  assert.equal(keepLead("ДЗ · Логарифмические уравнения"), "ДЗ\u00a0·\u00a0Логарифмические уравнения");
  assert.equal(keepLead("ДЗ 2 · Логарифмы и степени"), "ДЗ\u00a02\u00a0·\u00a0Логарифмы и степени");
  assert.equal(keepLead("Логарифмы к пятнице"), "Логарифмы к пятнице");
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

test("longestWordWidth: what cannot break — a word, or the half of a double surname with its hyphen", () => {
  assert.equal(longestWordWidth("Александра Крестовоздвиженская-Оболенская", 20), lineWidth("Крестовоздвиженская-", 20));
  assert.equal(longestWordWidth("Ян\u00a0Ли", 20), lineWidth("Ян", 20));
  assert.equal(longestWordWidth("", 20), 0);
});
