// Ported from the site (tests/person-name.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { guessNameGender, shortPersonName, shortPersonNames, splitPersonName } from "@/domain/person-name";

test("guessNameGender: род по окончанию фамилии", () => {
  assert.equal(guessNameGender("Анна Петрова"), "female");
  assert.equal(guessNameGender("Олег Смирнов"), "male");
  assert.equal(guessNameGender("Мария Ильина"), "female");
  assert.equal(guessNameGender("Пётр Ильин"), "male");
  assert.equal(guessNameGender("Елена Высоцкая"), "female");
  assert.equal(guessNameGender("Андрей Высоцкий"), "male");
  assert.equal(guessNameGender("Королёва Светлана"), "female");
});

test("guessNameGender: фамилия без рода — по имени", () => {
  assert.equal(guessNameGender("Анна Ким"), "female");
  assert.equal(guessNameGender("Тимур Ли"), "male");
  assert.equal(guessNameGender("Никита Ким"), "male");
  assert.equal(guessNameGender("Илья Шевчук"), "male");
  assert.equal(guessNameGender("Светлана"), "female");
});

test("guessNameGender: мужские имена на -а не путаются с фамилиями", () => {
  assert.equal(guessNameGender("Никита Зайцев"), "male");
  assert.equal(guessNameGender("Илья Петров"), "male");
});

test("guessNameGender: спорные и нерусские имена — без рода", () => {
  assert.equal(guessNameGender("Саша Ким"), null);
  assert.equal(guessNameGender("Женя Шевчук"), null);
  assert.equal(guessNameGender("John Smith"), null);
  assert.equal(guessNameGender(""), null);
  // Унисекс-имя, но фамилия говорит сама.
  assert.equal(guessNameGender("Саша Петрова"), "female");
});

test("shortPersonName: имя и первая буква фамилии — полного имени ребёнка по ссылке не видно", () => {
  assert.equal(shortPersonName("Илья Смирнов"), "Илья С.");
  assert.equal(shortPersonName("Александра Константинопольская-Преображенская"), "Александра К.");
  assert.equal(shortPersonName("Ян Ли"), "Ян Л.");
  assert.equal(shortPersonName("Илья Петрович Смирнов"), "Илья С.");
  assert.equal(shortPersonName("  Илья   смирнов "), "Илья С.");
  // Одно слово — это имя; вместо фамилии в скобках класс — инициала нет только у цифр.
  assert.equal(shortPersonName("Илья"), "Илья");
  assert.equal(shortPersonName("Илья 9"), "Илья");
  assert.equal(shortPersonName(""), "");
});

test("shortPersonNames: одинаковые короткие имена в группе различает начало фамилии", () => {
  assert.deepEqual(shortPersonNames(["Илья Смирнов", "Анна Котова", "Анна Крылова", "Анна Белова"]), [
    "Илья С.",
    "Анна Ко.",
    "Анна Кр.",
    "Анна Б."
  ]);
  assert.deepEqual(shortPersonNames(["Анна Ким", "Анна Кимова"]), ["Анна Ким.", "Анна Кимо."]);
  // Полных тёзок буквами не различить.
  assert.deepEqual(shortPersonNames(["Анна Котова", "Анна Котова"]), ["Анна К.", "Анна К."]);
  assert.deepEqual(shortPersonNames(["Анна Ивановна Котова", "Анна Петровна Котова"]), ["Анна К.", "Анна К."]);
  assert.deepEqual(shortPersonNames(["Аня", "Аня Котова"]), ["Аня", "Аня К."]);
});

test("splitPersonName: старые аккаунты «Фамилия Имя» не показывают фамилию вместо имени", () => {
  assert.deepEqual(splitPersonName("Смирнов Илья"), { first: "Илья", last: "Смирнов" });
  assert.deepEqual(splitPersonName("Королёва Светлана Игоревна"), { first: "Светлана", last: "Королёва" });
  assert.deepEqual(splitPersonName("Высоцкий Андрей"), { first: "Андрей", last: "Высоцкий" });
  // Имя похоже на фамилию или обе части похожи — порядок обычный.
  assert.deepEqual(splitPersonName("Марина Ким"), { first: "Марина", last: "Ким" });
  assert.deepEqual(splitPersonName("Полина Смирнова"), { first: "Полина", last: "Смирнова" });
  assert.deepEqual(splitPersonName("Константин Ли"), { first: "Константин", last: "Ли" });
  assert.deepEqual(splitPersonName("Дмитрий Шевчук"), { first: "Дмитрий", last: "Шевчук" });
});
