// Pure rules of the teacher's student lists («Ученики», «Звонки»): the state ⇄ the request, the groups of
// the «что показано» sheet, the chips, the empty texts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { STUDENT_LIST_MAX, STUDENT_LIST_STEP } from "../src/domain/student-list";
import { getDictionary } from "../src/i18n/get-dictionary";
import { listPageOf, rememberAnswer, type ListPageQuery } from "../src/screens/teacher/students/list-page";
import {
  INITIAL_STUDENT_LIST,
  studentChips,
  studentFoundLabel,
  studentGroups,
  studentListEmpty,
  studentTriggerLabel,
  toStudentListQuery,
  withMoreStudents,
  withoutStudentChip,
  withoutStudentFilters,
  withStudentChoice,
  withStudentQuery,
} from "../src/screens/teacher/students/list-state";

const t = getDictionary("ru").students;
const options = { scopes: true, favoritesLabel: t.scope.favorites, sort: true };

describe("student list: state ⇄ request", () => {
  it("leaves the defaults out of the request", () => {
    assert.deepEqual(toStudentListQuery(INITIAL_STUDENT_LIST), {});
    const state = { scope: "all" as const, q: "  илья ", activity: "active" as const, hw: "none" as const, sort: "new" as const, show: STUDENT_LIST_STEP * 2 };
    assert.deepEqual(toStudentListQuery(state), { scope: "all", q: "илья", activity: "active", hw: "none", sort: "new", show: STUDENT_LIST_STEP * 2 });
  });

  it("a tab drops the search; every choice starts from the first portion", () => {
    const searched = withMoreStudents(withStudentQuery(INITIAL_STUDENT_LIST, "ил"), STUDENT_LIST_STEP * 2);
    assert.equal(searched.show, STUDENT_LIST_STEP * 2);
    const tab = withStudentChoice(searched, "scope", "all");
    assert.equal(tab.scope, "all");
    assert.equal(tab.q, "");
    assert.equal(tab.show, STUDENT_LIST_STEP);
    assert.equal(withStudentChoice(searched, "activity", "inactive").q, "ил", "a filter keeps the search");
    assert.equal(withStudentChoice(searched, "activity", "bogus").activity, null);
    assert.equal(withStudentChoice(searched, "nope", "x"), searched);
  });

  it("a new query restarts the portions; the same one changes nothing", () => {
    const more = withMoreStudents(INITIAL_STUDENT_LIST, STUDENT_LIST_STEP * 3);
    assert.equal(withStudentQuery(more, "").show, STUDENT_LIST_STEP * 3);
    assert.equal(withStudentQuery(more, "а").show, STUDENT_LIST_STEP);
  });

  it("«Показать ещё» never goes above the cap, and a null next portion changes nothing", () => {
    assert.equal(withMoreStudents(INITIAL_STUDENT_LIST, STUDENT_LIST_MAX + 100).show, STUDENT_LIST_MAX);
    assert.equal(withMoreStudents(INITIAL_STUDENT_LIST, null), INITIAL_STUDENT_LIST);
  });

  it("resetting the filters keeps the tab and the search; a chip resets its one filter", () => {
    const state = { ...INITIAL_STUDENT_LIST, scope: "all" as const, q: "x", activity: "active" as const, hw: "has" as const, sort: "new" as const };
    assert.deepEqual(withoutStudentFilters(state), { ...state, activity: null, hw: null, sort: "name", show: STUDENT_LIST_STEP });
    assert.equal(withoutStudentChip(state, "hw").hw, null);
    assert.equal(withoutStudentChip(state, "sort").sort, "name");
  });
});

describe("student list: the sheet, the chips and the texts", () => {
  it("builds the groups in the site's order with the counts on the tabs", () => {
    const groups = studentGroups(INITIAL_STUDENT_LIST, "favorites", { favorites: 3, all: 40 }, t, options);
    assert.deepEqual(groups.map((group) => group.key), ["scope", "activity", "hw", "sort"]);
    assert.equal(groups[0].options[0].label, `★ ${t.scope.favorites}`);
    assert.equal(groups[0].options[1].count, 40);
    assert.deepEqual(
      studentGroups(INITIAL_STUDENT_LIST, null, null, t, { scopes: false, favoritesLabel: "", sort: false }).map((group) => group.key),
      ["activity", "hw"],
    );
  });

  it("shows a chip for every filter off its default, never for the tab", () => {
    const state = { ...INITIAL_STUDENT_LIST, scope: "all" as const, activity: "active" as const, sort: "new" as const };
    const chips = studentChips(studentGroups(state, "all", null, t, options));
    assert.deepEqual(chips.map((chip) => chip.key), ["activity", "sort"]);
    assert.deepEqual(studentChips(studentGroups(INITIAL_STUDENT_LIST, "favorites", null, t, options)), []);
  });

  it("labels the trigger with the tab, or with the section when there are no tabs", () => {
    assert.equal(studentTriggerLabel("all", t, options, "Ученики"), t.scope.all);
    assert.equal(studentTriggerLabel("favorites", t, options, "Ученики"), `★ ${t.scope.favorites}`);
    assert.equal(studentTriggerLabel("all", t, { scopes: false, favoritesLabel: "" }, "Звонки"), "Звонки");
  });

  it("says why the list is empty: the search, the filters, an empty favorites tab", () => {
    assert.equal(studentListEmpty({ ...INITIAL_STUDENT_LIST, q: "zz" }, "all", t)?.title, t.scope.notFoundTitle);
    assert.equal(studentListEmpty({ ...INITIAL_STUDENT_LIST, hw: "has" }, "all", t)?.title, t.toolbar.emptyTitle);
    assert.equal(studentListEmpty(INITIAL_STUDENT_LIST, "favorites", t)?.title, t.scope.favoritesEmptyTitle);
    assert.equal(studentListEmpty(INITIAL_STUDENT_LIST, "all", t), null);
  });

  it("says «Найдено: N» only while a search or a filter is on", () => {
    assert.equal(studentFoundLabel(INITIAL_STUDENT_LIST, 12, t), null);
    assert.ok(studentFoundLabel({ ...INITIAL_STUDENT_LIST, q: "и" }, 12, t)?.includes("12"));
    assert.equal(studentFoundLabel({ ...INITIAL_STUDENT_LIST, q: "и" }, null, t), null);
  });
});

describe("a list in portions", () => {
  type Page = { students: string[] };
  const first: Page = { students: ["a"] };
  const more: Page = { students: ["a", "b"] };
  const query = (patch: Partial<ListPageQuery<Page>>): ListPageQuery<Page> => ({ data: undefined, isPlaceholderData: false, isError: false, error: null, fetchStatus: "idle", ...patch });

  it("a larger portion of the same question only spins its button", () => {
    const answered = rememberAnswer({ question: "q", data: undefined }, query({ data: first }), "q");
    assert.deepEqual(answered, { question: "q", data: first });
    const growing = listPageOf(answered, query({ data: first, isPlaceholderData: true, fetchStatus: "fetching" }), "q");
    assert.deepEqual(growing, { page: first, question: "q", switching: false, growing: true, growFailure: null });
    const grown = query({ data: more });
    assert.deepEqual(listPageOf(rememberAnswer(answered, grown, "q"), grown, "q"), { page: more, question: "q", switching: false, growing: false, growFailure: null });
  });

  it("a new question dims the rows of the previous one and keeps their key until it is answered", () => {
    const answered = { question: "q", data: first };
    const waiting = query({ data: first, isPlaceholderData: true, fetchStatus: "fetching" });
    assert.equal(rememberAnswer(answered, waiting, "other"), answered);
    assert.deepEqual(listPageOf(answered, waiting, "other"), { page: first, question: "q", switching: true, growing: false, growFailure: null });
    // It failed: the rows of another question are not an answer to it.
    assert.equal(listPageOf(answered, query({ isError: true, error: "x" }), "other").page, undefined);
  });

  it("a portion that did not arrive leaves the rows and says why", () => {
    const answered = { question: "q", data: first };
    const failed = listPageOf(answered, query({ isError: true, error: "boom" }), "q");
    assert.deepEqual(failed, { page: first, question: "q", switching: false, growing: false, growFailure: { error: "boom" } });
    // Offline the request is parked, not failed: the button must not spin until the connection is back.
    const parked = listPageOf(answered, query({ data: first, isPlaceholderData: true, fetchStatus: "paused" }), "q");
    assert.deepEqual([parked.growing, parked.growFailure], [false, { error: null }]);
    // A failed refresh of shown rows is another thing (`refreshFailureOf`), not a portion.
    assert.equal(listPageOf(answered, query({ data: first, isError: true, error: "boom" }), "q").growFailure, null);
  });
});
