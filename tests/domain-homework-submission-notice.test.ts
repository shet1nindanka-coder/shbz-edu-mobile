// Ported 1:1 from the site (tests/homework-submission-notice.test.ts) — only the imports differ; `samePageAnchor` is web only (98 §12).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { homeworkAnchor, homeworkIdFromHash, homeworkReviewHref } from "@/domain/homework-anchor";
import { checkNeedsTeacher, submissionNoticeAction, summarizeChecks, type FinishedCheck } from "@/domain/homework-submission-notice";
import { renderNotificationText } from "@/domain/notification-text";

const unread = { readAt: null };
const read = { readAt: new Date("2026-12-23T15:00:00.000Z") };
const good = { correct: 3, incorrect: 1, uncertain: 0 };
const doubtful = { correct: 3, incorrect: 0, uncertain: 1 };

test("прислал фото: строка наверху и непрочитанная — и первая, и после прочтения", () => {
  for (const existing of [null, unread, read]) {
    assert.equal(submissionNoticeAction("sent", { attachedPhotos: 1, lastCheck: null, existing }), "raise");
    assert.equal(submissionNoticeAction("sent", { attachedPhotos: 2, lastCheck: good, existing }), "raise");
  }
});

test("автопроверка: прочитанную строку поднимает, только если решать учителю", () => {
  assert.equal(submissionNoticeAction("checked", { attachedPhotos: 0, lastCheck: good, existing: read }), "update");
  assert.equal(submissionNoticeAction("checked", { attachedPhotos: 0, lastCheck: doubtful, existing: read }), "raise");
  // О решении ещё не знают — итог проверки и есть новость.
  assert.equal(submissionNoticeAction("checked", { attachedPhotos: 0, lastCheck: good, existing: unread }), "raise");
  assert.equal(submissionNoticeAction("checked", { attachedPhotos: 0, lastCheck: good, existing: null }), "raise");
});

test("ИИ не нашёл на фото ни одного номера — это тоже к учителю", () => {
  assert.equal(checkNeedsTeacher({ correct: 0, incorrect: 0, uncertain: 0 }), true);
  assert.equal(checkNeedsTeacher(good), false);
  assert.equal(checkNeedsTeacher(doubtful), true);
});

test("ученик убрал фото: число правится молча, а без единого фото строки нет", () => {
  assert.equal(submissionNoticeAction("removed", { attachedPhotos: 1, lastCheck: null, existing: unread }), "update");
  assert.equal(submissionNoticeAction("removed", { attachedPhotos: 0, lastCheck: null, existing: unread }), "remove");
  assert.equal(submissionNoticeAction("removed", { attachedPhotos: 0, lastCheck: null, existing: read }), "remove");
  assert.equal(submissionNoticeAction("removed", { attachedPhotos: 0, lastCheck: null, existing: null }), "none");
  // Проверенная партия осталась: ученик и правда присылал решение.
  assert.equal(submissionNoticeAction("removed", { attachedPhotos: 0, lastCheck: good, existing: read }), "update");
  // Строку удалила уборка старых уведомлений: ради убранного фото её не заводим.
  assert.equal(submissionNoticeAction("removed", { attachedPhotos: 1, lastCheck: null, existing: null }), "none");
});

test("учитель отметил номер: строка правится молча, а без неё ничего не появляется", () => {
  for (const existing of [unread, read]) {
    assert.equal(submissionNoticeAction("marked", { attachedPhotos: 2, lastCheck: null, existing }), "update");
    assert.equal(submissionNoticeAction("marked", { attachedPhotos: 0, lastCheck: doubtful, existing }), "update");
  }

  assert.equal(submissionNoticeAction("marked", { attachedPhotos: 2, lastCheck: null, existing: null }), "none");
});

/** Проверка: в какой час закончилась и какие вердикты поставила — «113: UNCERTAIN». */
const checkAt = (hour: number, verdicts: Record<string, string>): FinishedCheck => ({
  checkedAt: new Date(Date.UTC(2026, 11, 23, hour)),
  results: Object.entries(verdicts).map(([homeworkNumberId, verdict]) => ({ homeworkNumberId, verdict }))
});

test("решение сдают частями: в счёт идёт свежий вердикт каждого номера, а не только последняя проверка", () => {
  const first = checkAt(10, { "112": "CORRECT", "113": "UNCERTAIN", "118": "INCORRECT" });
  const second = checkAt(12, { "118": "CORRECT", "120": "CORRECT" });

  assert.deepEqual(summarizeChecks([second, first]), { correct: 3, incorrect: 0, uncertain: 1 });
  assert.deepEqual(summarizeChecks([second]), { correct: 2, incorrect: 0, uncertain: 0 });
  assert.deepEqual(summarizeChecks([]), { correct: 0, incorrect: 0, uncertain: 0 });
});

test("сомнение, после которого номер отметили, учителя не ждёт; отметка до проверки его не снимает", () => {
  const checks = [checkAt(12, { "113": "UNCERTAIN" })];
  const markedAt = (hour: number) => new Map([["113", new Date(Date.UTC(2026, 11, 23, hour))]]);

  assert.equal(summarizeChecks(checks, markedAt(13)).uncertain, 0);
  assert.equal(summarizeChecks(checks, markedAt(11)).uncertain, 1);
  assert.equal(summarizeChecks(checks, new Map([["113", null]])).uncertain, 1);
});

const params = { assignmentId: "a1", name: "Егор Кузнецов", title: null, order: 2, topics: "Логарифмы", photos: 3 };
const text = (overrides: Record<string, string | number | boolean | null> = {}, locale: "ru" | "en" = "ru") =>
  renderNotificationText("homework-submitted", { ...params, ...overrides }, locale);

test("текст: кто прислал, какое ДЗ и сколько фото ждут", () => {
  assert.deepEqual(text(), { title: "Егор Кузнецов прислал решение", body: "ДЗ 2 · Логарифмы · 3 фото ждут проверки" });
  assert.equal(text({ photos: 1 })?.body, "ДЗ 2 · Логарифмы · 1 фото ждёт проверки");
  assert.equal(text({ title: "Повторение", topics: "Логарифмы, Дроби" })?.body, "Повторение · Логарифмы, Дроби · 3 фото ждут проверки");
  assert.deepEqual(text({}, "en"), {
    title: "Егор Кузнецов sent a solution",
    body: "Homework 2 · Логарифмы · 3 photos waiting for review"
  });
});

test("текст: род по имени, а не угадали — без рода", () => {
  assert.equal(text({ name: "Мария Иванова" })?.title, "Мария Иванова прислала решение");
  assert.equal(text({ name: "Саша Ким" })?.title, "Новое решение: Саша Ким");
});

test("текст после автопроверки: нулевые части не пишутся", () => {
  assert.equal(
    text({ photos: 0, correct: 5, incorrect: 1, uncertain: 2 })?.body,
    "ДЗ 2 · Логарифмы · автопроверка: верно — 5, неверно — 1, вам на проверку — 2"
  );
  assert.equal(text({ photos: 0, correct: 5, incorrect: 0, uncertain: 0 })?.body, "ДЗ 2 · Логарифмы · автопроверка: верно — 5");
  assert.equal(
    text({ photos: 0, correct: 2, incorrect: 0, uncertain: 0, nothingFound: true })?.body,
    "ДЗ 2 · Логарифмы · автопроверка не нашла на фото номеров из этого ДЗ"
  );
  // Единственное сомнение учитель уже разобрал: говорить больше не о чем.
  assert.equal(text({ photos: 0, correct: 0, incorrect: 0, uncertain: 0 })?.body, "ДЗ 2 · Логарифмы");
  // Пришла следующая партия: важнее то, что ещё не проверено.
  assert.equal(text({ photos: 2, correct: 5, incorrect: 0, uncertain: 1 })?.body, "ДЗ 2 · Логарифмы · 2 фото ждут проверки");
});

test("текст после отметок учителя: проверять больше нечего", () => {
  assert.equal(text({ photos: 0, reviewed: true })?.body, "ДЗ 2 · Логарифмы · проверено учителем");
  assert.equal(text({ photos: 0, reviewed: true }, "en")?.body, "Homework 2 · Логарифмы · reviewed by the teacher");
  // Что решила автопроверка, важнее.
  assert.equal(text({ photos: 0, reviewed: true, correct: 4 })?.body, "ДЗ 2 · Логарифмы · автопроверка: верно — 4");
});

test("ссылка на карточку ДЗ читается обратно, чужой якорь — нет", () => {
  const href = homeworkReviewHref("/teacher", "s1", "a1");

  assert.equal(href, "/teacher/students/s1/review#homework-a1");
  assert.equal(homeworkIdFromHash(new URL(href, "https://example.com").hash), "a1");
  assert.equal(homeworkAnchor("a1"), "homework-a1");

  for (const hash of ["", "#", "#homework-", "#numbers", "#homework-%"]) {
    assert.equal(homeworkIdFromHash(hash), null, hash);
  }
});
