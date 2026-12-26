// Pure rules of the teacher's student lists («Ученики», «Звонки»): the state ⇄ the request, the groups of
// the «что показано» sheet, the chips, the empty texts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { STUDENT_LIST_MAX, STUDENT_LIST_STEP } from "../src/domain/student-list";
import { getDictionary } from "../src/i18n/get-dictionary";
import {
  INITIAL_STUDENT_LIST,
  studentChips,
  studentFoundLabel,
  studentGroups,
  studentListEmpty,
  studentTriggerLabel,
  toStudentListQuery,
  withFirstStar,
  withMoreStudents,
  withoutStudentChip,
  withoutStudentFilters,
  withStudentChoice,
  withStudentQuery,
} from "../src/screens/teacher/students/list-state";
import { withKeptRows, withNamedFavorites } from "../src/screens/teacher/students/unstarred";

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

  it("the first star names the tab «все», so the others stay (99 §7.5)", () => {
    // Nobody is a favorite yet: the list shows everyone by itself.
    assert.equal(withFirstStar(INITIAL_STUDENT_LIST, 0).scope, "all");
    const searched = { ...INITIAL_STUDENT_LIST, q: "ил", hw: "has" as const, show: STUDENT_LIST_STEP * 2 };
    assert.deepEqual(withFirstStar(searched, 0), { ...searched, scope: "all" }, "nothing else changes");
    // There are some, the tab is named already, or the answer has not come: the star changes no tab.
    assert.equal(withFirstStar(INITIAL_STUDENT_LIST, 3), INITIAL_STUDENT_LIST);
    assert.equal(withFirstStar(INITIAL_STUDENT_LIST, undefined), INITIAL_STUDENT_LIST);
    const favorites = { ...INITIAL_STUDENT_LIST, scope: "favorites" as const };
    assert.equal(withFirstStar(favorites, 0), favorites);
  });

  it("a search keeps the chosen tab: cleared, the list is where it was", () => {
    const all = withStudentChoice(INITIAL_STUDENT_LIST, "scope", "all");
    assert.equal(withStudentQuery(withStudentQuery(all, "ил"), "").scope, "all");
    assert.equal(withStudentQuery(withStudentQuery(INITIAL_STUDENT_LIST, "ил"), "").scope, null);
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

describe("a star taken off on the favorites", () => {
  const row = (id: string) => ({ id });

  it("leaves the student in his place until the list is something else", () => {
    const kept = [{ row: row("b"), at: 1 }];
    assert.deepEqual(withKeptRows([row("a"), row("c")], kept).map((entry) => entry.id), ["a", "b", "c"]);
    // Two one after another, the first of the list included.
    assert.deepEqual(withKeptRows([row("c")], [...kept, { row: row("a"), at: 0 }]).map((entry) => entry.id), ["a", "b", "c"]);
    assert.deepEqual(withKeptRows([], kept).map((entry) => entry.id), ["b"], "the last favorite");
  });

  it("gives way to the answer that has him again", () => {
    const again = { id: "b", fresh: true };
    assert.deepEqual(withKeptRows([{ id: "a", fresh: true }, again], [{ row: { id: "b", fresh: false }, at: 0 }]), [{ id: "a", fresh: true }, again]);
  });

  it("names the tab, or without the last star the default would be everyone", () => {
    assert.equal(withNamedFavorites(INITIAL_STUDENT_LIST, "favorites").scope, "favorites");
    assert.equal(withNamedFavorites(INITIAL_STUDENT_LIST, "all"), INITIAL_STUDENT_LIST);
    const all = { ...INITIAL_STUDENT_LIST, scope: "all" as const };
    assert.equal(withNamedFavorites(all, "favorites"), all);
  });
});
