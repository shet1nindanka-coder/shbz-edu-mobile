// Ported from the site (tests/homework-plan-list.test.ts) — only the imports differ; the last test is the app's own.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { parseExamKind } from "@/domain/exam-kind";
import { nextFoldedShow } from "@/domain/folded-list";
import { homeworkPlanList } from "@/domain/homework-plan-list";

test("черновики ДЗ: выданные спрятаны, пока их не раскрыли, порции растут отдельно", () => {
  const closed = homeworkPlanList.parse({});

  assert.deepEqual(closed, { drafts: 30, issued: 0 });
  assert.equal(homeworkPlanList.toggleHref("/teacher/homework-plans", closed), "/teacher/homework-plans?issued=30");
  assert.equal(homeworkPlanList.toggleHref("/teacher/homework-plans", { drafts: 60, issued: 90 }), "/teacher/homework-plans?drafts=60");
  assert.equal(homeworkPlanList.nextHref("/teacher/homework-plans", closed, "drafts", 31), "/teacher/homework-plans?drafts=60");
  assert.equal(homeworkPlanList.nextHref("/teacher/homework-plans", closed, "drafts", 30), null);
});

test("parseExamKind: ОГЭ — только по точному значению, всё прочее — ЕГЭ", () => {
  assert.equal(parseExamKind("oge"), "oge");
  assert.equal(parseExamKind(undefined), "ege");
  assert.equal(parseExamKind("abc"), "ege");
  assert.equal(parseExamKind(["oge", "ege"]), "ege");
});

test("[MOBILE] nextFoldedShow: the rule of nextHref for a screen that keeps the portions in its state", () => {
  assert.equal(nextFoldedShow(30, 31), 60);
  assert.equal(nextFoldedShow(30, 30), null);
  assert.equal(nextFoldedShow(0, 5), 30);
  assert.equal(nextFoldedShow(280, 1000), 300);
  assert.equal(nextFoldedShow(300, 1000), null);
});
