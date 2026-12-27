// Pure rules of the topic edit screen: form drafts, the destructive-change confirmation, the pages and the rows of the
// statements-and-answers list, the typed texts that wait unsaved.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import type { NumbersChangePreview } from "../src/api/types";
import { getDictionary } from "../src/i18n/get-dictionary";
import { clearNumberDrafts, keepNumberDrafts, readNumberDraft } from "../src/services/number-drafts";
import {
  ANSWERS_PAGE_SIZE,
  assignedNumbers,
  canConfirmRemoval,
  clampPage,
  dangerousNumbers,
  draftedValue,
  findNumberEntry,
  hasTopicDrafts,
  isNewTopicEmpty,
  isNewTopicForm,
  isNumbersChangePreview,
  isTopicDrafts,
  missingRequiredField,
  NO_TOPIC_DRAFTS,
  numberRowView,
  numbersFieldText,
  pageCountOf,
  pageOfNumber,
  pageRange,
  pageSlice,
  previewFailureAction,
  removalConfirmation,
  typedOver,
  firstAddedNumber,
  isSameNumbersText,
  withRoomForNumber,
} from "../src/screens/content/edit/topic-edit";
import {
  clearEditorFocus,
  clearNumberOrigin,
  markNumberOpened,
  peekEditorFocus,
  peekNumberOrigin,
  requestEditorFocus,
} from "../src/screens/content/shared/editor-links";
import { openingNumberText, rememberNumberText } from "../src/screens/content/shared/number-text";

const plan = (overrides: Partial<NumbersChangePreview> = {}): NumbersChangePreview => ({
  keptCount: 4,
  added: ["130"],
  requiresConfirmation: true,
  requiresAssignedConfirmation: false,
  removed: [
    { number: "112", summary: "статус у 2 учеников", hasStudentWork: true, isAssigned: false },
    { number: "118", summary: "входит в 1 активное ДЗ", hasStudentWork: true, isAssigned: true },
    { number: "125", summary: "ничего не потеряется", hasStudentWork: false, isAssigned: false },
  ],
  ...overrides,
});

describe("«Добавить номер» of «Задачи» (разработчик, round 7)", () => {
  const list = (...numbers: string[]) => numbers.map((number) => ({ number }));

  it("puts the cursor after the last number, and that comma alone is no change", () => {
    assert.equal(withRoomForNumber("401, 402"), "401, 402, ");
    assert.equal(withRoomForNumber("401, 402, "), "401, 402, ");
    assert.equal(withRoomForNumber("401-404,\n"), "401-404, ");
    assert.equal(withRoomForNumber(""), "");
    assert.equal(isSameNumbersText("401, 402, ", "401, 402"), true);
    assert.equal(isSameNumbersText("401, 402, 403", "401, 402"), false);
  });

  it("knows the first of the numbers a save has added, and only when it has taken none away", () => {
    assert.equal(firstAddedNumber(list("401", "402"), list("401", "402", "406", "407")), "406");
    assert.equal(firstAddedNumber(list("401", "402"), list("401", "402")), null);
    assert.equal(firstAddedNumber(list("401", "402"), list("402", "406")), null);
  });
});

describe("topic edit form drafts", () => {
  it("prefills the numbers field with every number joined by a comma and a space", () => {
    assert.equal(numbersFieldText([]), "");
    assert.equal(numbersFieldText([{ number: "010203" }, { number: "12" }, { number: "13" }]), "010203, 12, 13");
  });

  it("follows the saved value until the user changes the field, and drops the draft once the saved text is typed back", () => {
    const saved = "Линейные уравнения";
    assert.equal(draftedValue(NO_TOPIC_DRAFTS, "title", saved, false), saved);
    assert.equal(typedOver(saved, saved), null);
    const drafts = { ...NO_TOPIC_DRAFTS, title: typedOver("", saved) };
    assert.equal(draftedValue(drafts, "title", saved, true), "");
    assert.equal(hasTopicDrafts(drafts), true);
    assert.equal(hasTopicDrafts(NO_TOPIC_DRAFTS), false);
  });

  it("gives a draft of another visit back only over the value it was typed over", () => {
    const drafts = { ...NO_TOPIC_DRAFTS, numbers: typedOver("110, 111", "110") };
    assert.equal(draftedValue(drafts, "numbers", "110", false), "110, 111");
    // Another developer has added 112 since: the old list would take it out again.
    assert.equal(draftedValue(drafts, "numbers", "110, 112", false), "110, 112");
    // … but a text that is being typed now is not pulled from under the fingers.
    assert.equal(draftedValue(drafts, "numbers", "110, 112", true), "110, 111");
  });

  it("reads back only its own shape", () => {
    assert.equal(isTopicDrafts({ title: null, description: { text: "а", over: "" }, numbers: null }), true);
    assert.equal(isTopicDrafts({ title: "Тема", description: null, numbers: null }), false);
    assert.equal(isTopicDrafts({ title: null, numbers: null }), false);
    assert.equal(isTopicDrafts(null), false);
    assert.equal(isNewTopicForm({ title: "", description: "", numbers: "1" }), true);
    assert.equal(isNewTopicForm({ title: "" }), false);
    assert.equal(isNewTopicEmpty({ title: " ", description: "", numbers: "\n" }), true);
  });

  it("requires the title and the numbers, not the description", () => {
    assert.equal(missingRequiredField({ title: "  ", description: "", numbers: "1-5" }), "title");
    assert.equal(missingRequiredField({ title: "Тема", description: "", numbers: " \n" }), "numbers");
    assert.equal(missingRequiredField({ title: "Тема", description: "", numbers: "1-5" }), null);
  });
});

describe("destructive change of the number set", () => {
  it("lists only removed numbers with student work", () => {
    assert.deepEqual(
      dangerousNumbers(plan()).map((entry) => entry.number),
      ["112", "118"],
    );
  });

  it("names the numbers of issued homework in the acknowledgement", () => {
    assert.deepEqual(
      assignedNumbers(plan()).map((entry) => entry.number),
      ["118"],
    );
  });

  it("gates the destructive button on the acknowledgement only when one is asked for", () => {
    assert.equal(canConfirmRemoval(plan(), false), true);
    assert.equal(canConfirmRemoval(plan({ requiresAssignedConfirmation: true }), false), false);
    assert.equal(canConfirmRemoval(plan({ requiresAssignedConfirmation: true }), true), true);
  });

  it("sends the numbers with work and the acknowledgement the user gave", () => {
    assert.deepEqual(removalConfirmation(plan(), false), { confirmNumbersRemoval: ["112", "118"], allowAssignedRemoval: false });
    assert.deepEqual(removalConfirmation(plan({ requiresAssignedConfirmation: true }), true), {
      confirmNumbersRemoval: ["112", "118"],
      allowAssignedRemoval: true,
    });
    // A tick left over from an earlier plan must not travel with a plan that does not ask for it.
    assert.equal(removalConfirmation(plan(), true).allowAssignedRemoval, false);
  });

  it("accepts a fresh preview from the error details and nothing else", () => {
    assert.equal(isNumbersChangePreview(plan()), true);
    assert.equal(isNumbersChangePreview(null), false);
    assert.equal(isNumbersChangePreview("numbersConfirm"), false);
    assert.equal(isNumbersChangePreview({ keptCount: 1, added: [], removed: [] }), false);
    assert.equal(isNumbersChangePreview({ summary: {}, lines: [] }), false);
  });

  it("stops on a refusal the save would repeat and saves anyway otherwise", () => {
    assert.equal(previewFailureAction("emptyNumbers"), "stop");
    assert.equal(previewFailureAction("numbersTwin"), "stop");
    assert.equal(previewFailureAction("topicNotFound"), "stop");
    assert.equal(previewFailureAction("rateLimited"), "saveAnyway");
    assert.equal(previewFailureAction("serviceUnavailable"), "saveAnyway");
    assert.equal(previewFailureAction("network"), "saveAnyway");
    assert.equal(previewFailureAction(undefined), "saveAnyway");
  });
});

describe("statements and answers pages", () => {
  const numbers = Array.from({ length: 23 }, (_, index) => String(index + 1));

  it("shows ten numbers per page and always has a first page", () => {
    assert.equal(ANSWERS_PAGE_SIZE, 10);
    assert.equal(pageCountOf(0), 1);
    assert.equal(pageCountOf(10), 1);
    assert.equal(pageCountOf(11), 2);
    assert.equal(pageCountOf(23), 3);
  });

  it("keeps the page inside the list after numbers are removed", () => {
    assert.equal(clampPage(0, 3), 1);
    assert.equal(clampPage(7, 3), 3);
    assert.equal(clampPage(2.9, 3), 2);
    assert.equal(clampPage(Number.NaN, 3), 1);
    assert.equal(clampPage(2, 0), 1);
  });

  it("slices the current page", () => {
    assert.deepEqual(pageSlice(numbers, 1), numbers.slice(0, 10));
    assert.deepEqual(pageSlice(numbers, 3), ["21", "22", "23"]);
    assert.deepEqual(pageSlice(numbers, 9), ["21", "22", "23"]);
    assert.deepEqual(pageSlice([], 1), []);
  });

  it("reports the shown range in 1-based positions", () => {
    assert.deepEqual(pageRange(23, 1), { start: 1, end: 10 });
    assert.deepEqual(pageRange(23, 3), { start: 21, end: 23 });
    assert.deepEqual(pageRange(23, 8), { start: 21, end: 23 });
    assert.deepEqual(pageRange(0, 1), { start: 0, end: 0 });
  });

  it("finds the page of a number by its normalised form, as the site's ?number=N does", () => {
    const entries = Array.from({ length: 23 }, (_, index) => ({ number: index === 11 ? "0012" : String(index + 1) }));
    assert.equal(pageOfNumber(entries, "1"), 1);
    assert.equal(pageOfNumber(entries, "10"), 1);
    assert.equal(pageOfNumber(entries, "11"), 2);
    // «12» is recorded as «0012»: both spellings point at the same entry.
    assert.equal(pageOfNumber(entries, "12"), 2);
    assert.equal(pageOfNumber(entries, "0012"), 2);
    assert.equal(findNumberEntry(entries, "012"), entries[11]);
    assert.equal(pageOfNumber(entries, "23"), 3);
    assert.equal(pageOfNumber(entries, "24"), null);
    assert.equal(pageOfNumber(entries, null), null);
    assert.equal(pageOfNumber(entries, "12a"), null);
    assert.equal(findNumberEntry([], "1"), null);
  });
});

describe("hand-overs between the topic editor and the number screen", () => {
  it("remembers which page of the topic opened a number until the number screen clears it", () => {
    // The number search and a link leave no mark: only then the screen offers a way to the topic of its own.
    assert.equal(peekNumberOrigin("top_a", "12"), null);
    markNumberOpened("top_a", "12", "editor");
    // A render may run twice before it commits: peeking does not consume the mark.
    assert.equal(peekNumberOrigin("top_a", "12"), "editor");
    assert.equal(peekNumberOrigin("top_a", "12"), "editor");
    assert.equal(peekNumberOrigin("top_a", "13"), null);
    assert.equal(peekNumberOrigin("top_b", "12"), null);
    markNumberOpened("top_b", "7", "topic");
    assert.equal(peekNumberOrigin("top_b", "7"), "topic");
    assert.equal(peekNumberOrigin("top_a", "12"), null);
    clearNumberOrigin();
    assert.equal(peekNumberOrigin("top_b", "7"), null);
  });

  it("hands the number to show to the editor of the same topic only", () => {
    assert.equal(peekEditorFocus("top_a"), null);
    requestEditorFocus("top_a", "0012");
    assert.equal(peekEditorFocus("top_b"), null);
    assert.equal(peekEditorFocus("top_a"), "0012");
    assert.equal(peekEditorFocus("top_a"), "0012");
    clearEditorFocus();
    assert.equal(peekEditorFocus("top_a"), null);
  });
});

describe("a row of the statements-and-answers list: only what is missing or not saved (97-sync-developer §2.7)", () => {
  const t = getDictionary("ru").topics.answerManager;
  const row = (conditionLatex: string | null, answerLatex: string | null, draft: { condition: string | null; answer: string | null } | null = null) =>
    numberRowView({ conditionLatex, answerLatex }, draft, t);

  it("says nothing when both are saved, and names what is not there", () => {
    assert.deepEqual(row("$x$", "2"), { condition: "saved", answer: "saved", parts: [], warning: false });
    assert.deepEqual(row("$x$", null).parts, ["Без ответа"]);
    assert.deepEqual(row("  ", ""), { condition: "missing", answer: "missing", parts: ["Без условия", "Без ответа"], warning: false });
  });

  it("a typed text that is not saved is a warning, whatever was saved before", () => {
    assert.deepEqual(row(null, "2", { condition: "$y$", answer: null }), { condition: "unsaved", answer: "saved", parts: ["Условие не сохранено"], warning: true });
    assert.deepEqual(row("$x$", null, { condition: null, answer: "3" }).parts, ["Ответ не сохранён"]);
    assert.deepEqual(row(null, null, { condition: "$y$", answer: null }).parts, ["Условие не сохранено", "Без ответа"]);
    // An erased statement: the students still see the saved one.
    assert.deepEqual(row("$x$", "2", { condition: "", answer: null }).parts, ["Условие не сохранено"]);
  });

  it("the same text saved meanwhile is not «не сохранено»", () => {
    assert.deepEqual(row("$y$", "2", { condition: "$y$ ", answer: null }), { condition: "saved", answer: "saved", parts: [], warning: false });
  });
});

describe("the typed text of a number (98 R31)", () => {
  const entry = { id: "n1", conditionLatex: "$x = 1$", answerLatex: null };
  beforeEach(() => clearNumberDrafts());

  it("opens with what was typed before, an erased text too, else with the saved one", () => {
    assert.equal(openingNumberText("t", entry, "condition"), "$x = 1$");
    assert.equal(openingNumberText("t", entry, "answer"), "");
    rememberNumberText("t", entry, "condition", "", entry.conditionLatex);
    assert.equal(openingNumberText("t", entry, "condition"), "");
    rememberNumberText("t", entry, "condition", "$x = 2$", entry.conditionLatex);
    assert.equal(openingNumberText("t", entry, "condition"), "$x = 2$");
  });

  it("one part keeps what waits for the other", () => {
    rememberNumberText("t", entry, "condition", "", entry.conditionLatex);
    rememberNumberText("t", entry, "answer", "2", entry.answerLatex);
    assert.deepEqual(readNumberDraft("t", "n1"), { condition: "", answer: "2" });
    // «Сохранить» of the answer: the page still holds the number as it was before.
    rememberNumberText("t", entry, "answer", "2", "2");
    assert.deepEqual(readNumberDraft("t", "n1"), { condition: "", answer: null });
  });

  it("a save, a deletion and «вернуть» leave nothing; a number that left the topic takes its text with it", () => {
    rememberNumberText("t", entry, "condition", "$x = 2$", entry.conditionLatex);
    rememberNumberText("t", entry, "condition", "$x = 1$", entry.conditionLatex);
    assert.equal(readNumberDraft("t", "n1"), null);
    rememberNumberText("t", entry, "condition", "", null);
    assert.equal(readNumberDraft("t", "n1"), null);
    rememberNumberText("t", entry, "condition", "$x = 2$", entry.conditionLatex);
    keepNumberDrafts("t", ["n2"]);
    assert.equal(openingNumberText("t", entry, "condition"), "$x = 1$");
  });
});
