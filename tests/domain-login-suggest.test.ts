// Ported from the site (tests/login-suggest.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { composeStudentName, nextFreeLogin, suggestStudentLogin } from "@/domain/login-suggest";

test("suggestStudentLogin: фамилия.имя латиницей", () => {
  assert.equal(suggestStudentLogin("Мария", "Смирнова"), "smirnova.mariya");
  assert.equal(suggestStudentLogin(" Илья ", "Щербаков-Ёлкин"), "shcherbakovyolkin.ilya");
  assert.equal(suggestStudentLogin("Anna", "Lee"), "lee.anna");
  // Одна часть имени — логин из неё одной.
  assert.equal(suggestStudentLogin("Мария", ""), "mariya");
  assert.equal(suggestStudentLogin("", "Смирнова"), "smirnova");
});

test("suggestStudentLogin: из имени не собрать латиницу — «uchenik» с цифрами", () => {
  assert.equal(
    suggestStudentLogin("李", "雷", () => 0),
    "uchenik2222"
  );
  assert.match(suggestStudentLogin("", ""), /^uchenik[2-9]{4}$/);
});

test("nextFreeLogin: занятый логин получает номер", () => {
  assert.equal(nextFreeLogin("smirnova.mariya", new Set()), "smirnova.mariya");
  assert.equal(nextFreeLogin("smirnova.mariya", new Set(["smirnova.mariya"])), "smirnova.mariya2");
  assert.equal(
    nextFreeLogin("smirnova.mariya", new Set(["smirnova.mariya", "smirnova.mariya2", "smirnova.mariya3"])),
    "smirnova.mariya4"
  );
  assert.equal(nextFreeLogin("a", new Set(["a", "a2", "a3"]), 2), null);
});

test("composeStudentName: «Имя Фамилия», лишние пробелы убираются", () => {
  assert.equal(composeStudentName("  Мария ", " Смирнова  "), "Мария Смирнова");
  assert.equal(composeStudentName("Анна  Мария", "Иванова"), "Анна Мария Иванова");
  assert.equal(composeStudentName("Мария", ""), "Мария");
});
