// Ported from the site (tests/person-name.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { guessNameGender } from "@/domain/person-name";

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
