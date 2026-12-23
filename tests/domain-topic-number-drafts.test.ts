// Ported 1:1 from the site (tests/topic-number-drafts.test.ts) — only the imports differ.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { collectNumberDrafts, isUnsavedText, restoreNumberDrafts } from "@/domain/topic-number-drafts";

const item = (id: string, texts: Partial<Record<"condition" | "savedCondition" | "answer" | "savedAnswer", string>> = {}) => ({
  id,
  savedConditionLatex: texts.savedCondition ?? null,
  draftConditionLatex: texts.condition ?? texts.savedCondition ?? "",
  savedAnswerLatex: texts.savedAnswer ?? null,
  draftAnswerLatex: texts.answer ?? texts.savedAnswer ?? ""
});

test("несохранённое — это не то, что на сервере", () => {
  assert.equal(isUnsavedText("новое", null), true);
  assert.equal(isUnsavedText("новое", "старое"), true);
  assert.equal(isUnsavedText(" старое \n", "старое"), false);
  // Стёрли, но не удалили в «⋯»: на сервере текст ещё лежит, и это видно.
  assert.equal(isUnsavedText("  ", "старое"), true);
  assert.equal(isUnsavedText("  ", null), false);
});

test("набранное возвращается в поля после пересборки страницы, остальное — с сервера", () => {
  const before = [
    item("112", { savedCondition: "старое", condition: "новое условие" }),
    item("113", { savedCondition: "условие", answer: "12" }),
    item("118", { savedCondition: "без правок", savedAnswer: "5" })
  ];
  const drafts = collectNumberDrafts(before);
  assert.deepEqual([...(drafts ?? new Map()).keys()], ["112", "113"]);

  const fresh = [item("112", { savedCondition: "старое" }), item("113", { savedCondition: "условие поправили" }), item("120")];
  const restored = restoreNumberDrafts(fresh, drafts);
  assert.equal(restored[0].draftConditionLatex, "новое условие");
  assert.equal(restored[0].savedConditionLatex, "старое");
  assert.equal(restored[1].draftConditionLatex, "условие поправили");
  assert.equal(restored[1].draftAnswerLatex, "12");
  assert.deepEqual(restored[2], fresh[2]);
});

test("сохранили — помнить нечего", () => {
  assert.equal(collectNumberDrafts([item("112", { savedCondition: "то же", condition: "то же" }), item("113")]), null);
  assert.deepEqual(restoreNumberDrafts([item("112")], null), [item("112")]);
});
