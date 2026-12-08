// Ported from the site (tests/name-initials.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { nameInitials } from "@/domain/name-initials";

test("nameInitials: первые буквы двух первых слов, заглавными", () => {
  assert.equal(nameInitials("Артём Тестовый"), "АТ");
  assert.equal(nameInitials("полина тестовая"), "ПТ");
  assert.equal(nameInitials("Анна Мария Иванова"), "АМ");
  assert.equal(nameInitials("ёжик Ёлкин"), "ЁЁ");
  assert.equal(nameInitials("Kirill Test"), "KT");
});

test("nameInitials: одно слово, лишние пробелы, пустое имя", () => {
  assert.equal(nameInitials("Даша"), "Д");
  assert.equal(nameInitials("  Кирилл \t  Тестовый  "), "КТ");
  assert.equal(nameInitials(""), "?");
  assert.equal(nameInitials("   "), "?");
});
