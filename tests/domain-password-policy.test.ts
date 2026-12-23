// Ported from the site (tests/password-policy.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { isPasswordFromName, MAX_PASSWORD_LENGTH, validatePasswordStrength } from "@/domain/password-policy";

test("rejects short passwords", () => {
  assert.notEqual(validatePasswordStrength("a1b2c3"), null);
});

test("rejects passwords without digits", () => {
  assert.notEqual(validatePasswordStrength("abcdefgh"), null);
});

test("rejects passwords without letters", () => {
  assert.notEqual(validatePasswordStrength("12345678"), null);
});

test("rejects common passwords", () => {
  assert.notEqual(validatePasswordStrength("password123"), null);
});

test("accepts strong enough passwords", () => {
  assert.equal(validatePasswordStrength("shbz2026math"), null);
  assert.equal(validatePasswordStrength("Маша2010школа"), null);
});

test("rejects excessively long passwords before hashing", () => {
  assert.equal(validatePasswordStrength(`Strong1${"a".repeat(MAX_PASSWORD_LENGTH)}`), "tooLong");
});

test("слово из словаря и пара цифр — слишком простой пароль", () => {
  for (const password of ["qwerty12", "student1", "Parol2026", "teacher123", "школа2026", "Math-2026!"]) {
    assert.equal(validatePasswordStrength(password), "common", password);
  }
});

test("пароль из имени, фамилии или логина с цифрами не подходит, выданный сайтом — подходит", () => {
  const owner = { name: "Мария Смирнова", login: "smirnova.mariya2" };

  for (const password of ["Smirnova-472", "smirnova2010", "Смирнова-47", "Mariya-2010", "smirnova.mariya2"]) {
    assert.ok(isPasswordFromName(password, owner), password);
  }

  assert.equal(validatePasswordStrength("Smirnova-472", owner), "common");
  assert.equal(validatePasswordStrength("Smirnova-beku4725", owner), null);
  assert.equal(validatePasswordStrength("Ivanova-47251x", owner), null);
});
