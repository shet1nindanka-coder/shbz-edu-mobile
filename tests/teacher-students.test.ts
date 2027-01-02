// Pure rules of the students list forms: when a form may be sent, what the password line says, when a
// password is suggested, the credentials message, and which failures close a dialog.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError, errorText } from "../src/api/errors";
import { validatePasswordStrength } from "../src/domain/password-policy";
import { getDictionary } from "../src/i18n/get-dictionary";
import { shortPassword } from "../src/domain/short-password";
import {
  canSubmitPassword,
  canSubmitStudentForm,
  canSubmitTeacherStudentForm,
  passwordFeedback,
  shouldSuggestPassword,
  suggestedPassword,
} from "../src/screens/teacher/students/account-form";
import { deletionLines } from "../src/screens/teacher/students/deletion-lines";
import {
  buildCredentialLines,
  credentialLineText,
  credentialsMessage,
} from "../src/screens/teacher/students/credentials-message";
import { isStudentGone } from "../src/screens/teacher/students/error-text";

describe("password line under the field", () => {
  it("says nothing while the field is empty", () => {
    assert.deepEqual(passwordFeedback(""), { kind: "empty" });
  });

  it("reports the first policy problem in the site's order", () => {
    assert.deepEqual(passwordFeedback("abc1"), { kind: "problem", problem: "tooShort" });
    assert.deepEqual(passwordFeedback("12345678901"), { kind: "problem", problem: "noLetter" });
    assert.deepEqual(passwordFeedback("abcdefghij"), { kind: "problem", problem: "noDigit" });
    assert.deepEqual(passwordFeedback("Password123"), { kind: "problem", problem: "common" });
    // A dictionary word with up to four digits (95-sync-shell §2.3).
    assert.deepEqual(passwordFeedback("пароль2026"), { kind: "problem", problem: "common" });
    assert.deepEqual(passwordFeedback(`a1${"x".repeat(255)}`), { kind: "problem", problem: "tooLong" });
  });

  it("refuses a password made from the name when it knows whose password it is (95 §2.10 item 3), and says that it is the name (round 7)", () => {
    const owner = { name: "Мария Смирнова" };
    for (const password of ["Smirnova-472", "smirnova2010", "Мария2010"]) {
      assert.deepEqual(passwordFeedback(password, owner), { kind: "problem", problem: "fromName" }, password);
      assert.equal(canSubmitPassword(password, owner), false);
      assert.deepEqual(passwordFeedback(password), { kind: "ok" }, `${password} without an owner`);
    }
    assert.deepEqual(passwordFeedback("Smirnova-beku4725", owner), { kind: "ok" });
    // The login is as well known as the surname, where the form has one.
    assert.deepEqual(passwordFeedback("Sokol-2026", { ...owner, login: "sokol@example.com" }), { kind: "problem", problem: "fromName" });
    assert.deepEqual(passwordFeedback("Sokol-2026", owner), { kind: "ok" });
    // Before the name is typed there is nobody to compare with.
    assert.deepEqual(passwordFeedback("Smirnova-472", { name: "" }), { kind: "ok" });
  });

  it("accepts a password with letters and digits, Cyrillic included", () => {
    assert.deepEqual(passwordFeedback("Smirnova-beku4725"), { kind: "ok" });
    assert.deepEqual(passwordFeedback("Маша2010школа"), { kind: "ok" });
    assert.equal(canSubmitPassword("Smirnova-beku4725"), true);
    assert.equal(canSubmitPassword(""), false);
    assert.equal(canSubmitPassword("short1"), false);
  });
});

describe("add-student form", () => {
  const filled = { name: "Мария Смирнова", login: "maria2@example.com", password: "Smirnova-beku4725" };

  it("may be sent only with a name, a login and a valid password", () => {
    assert.equal(canSubmitStudentForm(filled), true);
    assert.equal(canSubmitStudentForm({ ...filled, name: "   " }), false);
    assert.equal(canSubmitStudentForm({ ...filled, login: " \t" }), false);
    assert.equal(canSubmitStudentForm({ ...filled, password: "" }), false);
    assert.equal(canSubmitStudentForm({ ...filled, password: "12345678" }), false);
  });

  it("may not be sent with a password made from the name or the login", () => {
    assert.equal(canSubmitStudentForm({ ...filled, login: "sokol@example.com", password: "Sokol-2026" }), false);
    assert.equal(canSubmitStudentForm({ ...filled, name: "Мария Смирнова", password: "Smirnova-472" }), false);
    const form = { firstName: "Мария", lastName: "Смирнова", login: "smirnova.mariya", password: "Smirnova-472" };
    assert.equal(canSubmitTeacherStudentForm(form), false);
    assert.equal(canSubmitTeacherStudentForm({ ...form, password: "Smirnova-beku4725" }), true);
    // An empty one is suggested on sending.
    assert.equal(canSubmitTeacherStudentForm({ ...form, password: "" }), true);
  });

  it("does not validate the login as an e-mail", () => {
    assert.equal(canSubmitStudentForm({ ...filled, login: "masha" }), true);
  });

  it("offers a password only for an empty field with name and login filled in", () => {
    assert.equal(shouldSuggestPassword({ ...filled, password: "" }), true);
    assert.equal(shouldSuggestPassword(filled), false);
    assert.equal(shouldSuggestPassword({ name: "", login: "maria2@example.com", password: "" }), false);
    assert.equal(shouldSuggestPassword({ name: "Мария Смирнова", login: "  ", password: "" }), false);
  });

  it("is always offered a suggestion that the form then accepts", () => {
    let seed = 7;
    const randomInt = (maxExclusive: number) => {
      seed = (seed * 31 + 11) % 9973;
      return seed % maxExclusive;
    };
    for (const name of ["Мария Смирнова", "Ян Ли", "Ilya Smirnov", "Ёж", "Вера Гришина", "x"]) {
      for (const login of ["login", "roma.smirnov", "vera@example.com"]) {
        const suggestion = shortPassword({ name, login }, randomInt);
        // No name, no capital, no dash (102 · 8.1).
        assert.match(suggestion, /^[a-z]{4}[2-9]{4}$/);
        assert.equal(validatePasswordStrength(suggestion, { name, login }), null, suggestion);
        assert.equal(canSubmitStudentForm({ name, login, password: suggestion }), true);
      }
    }
  });

  // 102 · 8.1: with the surname in it, it changed at every letter under the eye of the teacher who was copying it out.
  it("the suggestion stays while the name is typed, and goes only when the name or the login has become that word", () => {
    let drawn = 0;
    const randomInt = () => (drawn += 1) % 4;
    const first = suggestedPassword(null, { name: "В", login: "v" }, randomInt);
    assert.ok(drawn > 0);
    drawn = 0;
    for (const name of ["Ве", "Вер", "Вера", "Вера Гришина"]) assert.equal(suggestedPassword(first, { name, login: "grishina.vera" }, randomInt), first);
    assert.equal(drawn, 0);
    const word = "vera6245";
    assert.equal(suggestedPassword(word, { name: "Вер", login: "ver" }, randomInt), word);
    for (const owner of [{ name: "Вера", login: "x" }, { name: "Мария Смирнова", login: "vera" }]) {
      const next = suggestedPassword(word, owner, randomInt);
      assert.notEqual(next, word);
      assert.equal(canSubmitStudentForm({ ...owner, password: next }), true, next);
    }
  });
});

describe("credentials message", () => {
  const lines = buildCredentialLines(
    { site: "Сайт", login: "Логин", password: "Пароль" },
    { host: "shbz-edu.ru", login: "maria2@example.com", password: "Smirnova-beku4725" },
  );

  it("lists site, login and password in that order", () => {
    assert.deepEqual(
      lines.map((line) => line.id),
      ["site", "login", "password"],
    );
    assert.equal(credentialLineText(lines[1]!), "Логин: maria2@example.com");
  });

  it("joins the three lines exactly as they are displayed, under one that says what they are from", () => {
    const head = "ШБЗ Школа, приложение и сайт. Вход: Мария Смирнова";
    assert.equal(credentialsMessage(lines, head), `${head}\nСайт: shbz-edu.ru\nЛогин: maria2@example.com\nПароль: Smirnova-beku4725`);
  });

  it("copies a single line as the bare value", () => {
    assert.equal(lines[2]?.value, "Smirnova-beku4725");
  });
});

describe("deleting a student", () => {
  const texts = getDictionary("ru").students.studentsManager;

  it("says what goes and what stays, in the site's order", () => {
    assert.deepEqual(deletionLines({ homeworks: 10, photos: 27, upcomingLessons: 5, heldLessons: 3 }, texts), [
      "ДЗ: 10 — сотрутся",
      "Фото решений: 27 — сотрутся",
      "Предстоящие индивидуальные занятия: 5 — исчезнут из расписания",
      "Прошедшие занятия: 3 — останутся, часы учителей не изменятся",
    ]);
  });

  it("does not say a zero; a new account has no lines", () => {
    assert.deepEqual(deletionLines({ homeworks: 0, photos: 0, upcomingLessons: 1, heldLessons: 0 }, texts), ["Предстоящие индивидуальные занятия: 1 — исчезнут из расписания"]);
    assert.deepEqual(deletionLines({ homeworks: 0, photos: 0, upcomingLessons: 0, heldLessons: 0 }, texts), []);
  });
});

describe("mutation failures", () => {
  const gone = new ApiError({ status: 404, code: "studentNotFound", message: "Такого ученика уже нет в системе." });
  const limited = new ApiError({ status: 429, code: "rateLimited", message: "Слишком много смен пароля.", retryAfterSeconds: 240 });

  it("treats only 404 studentNotFound as 'the student is gone'", () => {
    assert.equal(isStudentGone(gone), true);
    assert.equal(isStudentGone(limited), false);
    assert.equal(isStudentGone(new Error("boom")), false);
    assert.equal(isStudentGone(null), false);
  });

  it("shows the server's message and falls back to the screen's own line", () => {
    assert.equal(errorText(gone, "fallback"), "Такого ученика уже нет в системе.");
    assert.equal(errorText(new Error("boom"), "fallback"), "fallback");
    assert.equal(errorText(undefined, "fallback"), "fallback");
  });
});
