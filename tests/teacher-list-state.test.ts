// Pure rules of the teacher's student lists («Ученики», «Звонки»): the state ⇄ the request, the groups of
// the «что показано» sheet, the chips, the empty texts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { STUDENT_LIST_MAX, STUDENT_LIST_STEP } from "../src/domain/student-list";
import { SCHOOL_ZONE } from "../src/domain/time-zone";
import { getDictionary } from "../src/i18n/get-dictionary";
import { getMobileDictionary } from "../src/i18n/mobile";
import {
  INITIAL_STUDENT_LIST,
  consentGroups,
  studentChips,
  studentFoundLabel,
  studentGroups,
  studentListEmpty,
  studentTriggerCount,
  studentTriggerLabel,
  toStudentListQuery,
  withFirstStar,
  withMoreStudents,
  withoutStudentChip,
  withoutStudentFilters,
  withStudentChoice,
  withStudentQuery,
} from "../src/screens/teacher/students/list-state";
import { askedOf, namesakesOf, studentRowTexts } from "../src/screens/teacher/students/asked-fact";
import { withKeptRows, withNamedFavorites } from "../src/screens/teacher/students/unstarred";

const t = getDictionary("ru").students;
const options = { scopes: true, favoritesLabel: t.scope.favorites, sort: true };

describe("«Согласия родителей»: who works without the AI (test people, round 9)", () => {
  const own = { legend: "Нейросеть", any: "Любая", off: "Без нейросети" };
  const counts = { favorites: 17, all: 45, aiOff: 3 };

  it("is a group of its own with its figure, and a chip that is taken off", () => {
    const off = withStudentChoice(INITIAL_STUDENT_LIST, "ai", "off");
    const groups = consentGroups(off, "favorites", counts, t, own, options);
    assert.deepEqual(groups.map((group) => [group.key, group.value]), [["scope", "favorites"], ["ai", "off"]]);
    assert.deepEqual(groups[1]!.options.map((option) => [option.label, option.count]), [["Любая", undefined], ["Без нейросети", 3]]);
    assert.deepEqual(studentChips(groups).map((chip) => chip.key), ["ai"]);
    assert.equal(withoutStudentChip(off, "ai").ai ?? null, null);
    assert.equal(withoutStudentFilters(off).ai ?? null, null);
    assert.equal("ai" in toStudentListQuery(off), false, "the list of «Ученики» has no such filter");
  });
});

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

describe("student list: what a filter was asked for (test people, round 7)", () => {
  const now = Date.parse("2026-12-27T13:30:00.000Z");
  const row = (patch: Partial<Parameters<typeof studentRowTexts>[0]> = {}) => ({
    name: "Захар Морозов",
    email: "zahar@example.com",
    nextLessonAt: "2026-12-28T14:00:00.000Z",
    homeworkDueAt: "2026-12-31T20:59:00.000Z",
    redCount: 2,
    lastActiveAt: "2026-11-23T10:00:00.000Z",
    ...patch,
  });
  const read = (student: ReturnType<typeof row>, asked: ReturnType<typeof askedOf>, namesake = false) =>
    studentRowTexts(student, { asked, namesake, now, locale: "ru", zone: SCHOOL_ZONE }, getDictionary("ru"), getMobileDictionary("ru"));

  it("stands under the name in place of the nearest lesson", () => {
    assert.equal(read(row(), null).caption, "занятие завтра в 17:00");
    assert.equal(read(row(), "activity").caption, "занимался 23 ноября");
    assert.equal(read(row({ name: "Вера Гришина", lastActiveAt: null }), "activity").caption, "ещё не занималась");
    assert.equal(read(row(), "homework").caption, "ДЗ до 31 дек.");
    // Nothing to answer with: as without the filter.
    assert.equal(read(row({ homeworkDueAt: null }), "homework").caption, "занятие завтра в 17:00");
  });

  it("follows the login of a namesake, as the fact of every other row does (round 9), and nothing is lost for the ear", () => {
    assert.equal(read(row(), null, true).caption, "zahar@example.com · занятие завтра в 17:00");
    assert.equal(read(row(), "activity", true).caption, "zahar@example.com · занимался 23 ноября");
    assert.equal(read(row(), "activity").details, read(row(), null).details);
    assert.match(read(row({ name: "Вера Гришина", lastActiveAt: null }), "activity").details, /ещё не занималась$/);
  });

  it("a lesson with another teacher is said to be so, and only where the lesson is what is shown (round 8)", () => {
    const withOther = (asked: ReturnType<typeof askedOf>, patch: Parameters<typeof row>[0] = {}, namesake = false, locale: "ru" | "en" = "ru") => {
      const { caption, details } = studentRowTexts(row(patch), { asked, namesake, withOther: true, now, locale, zone: SCHOOL_ZONE }, getDictionary(locale), getMobileDictionary(locale));
      return [caption?.replace(/\u00a0/g, " "), details];
    };
    assert.equal(withOther(null)[0], "занятие завтра в 17:00, не у вас");
    assert.match(withOther(null)[1]!, /^занятие завтра в 17:00, с другим учителем · ДЗ до 31 дек\./);
    assert.equal(withOther(null, {}, false, "en")[0], "lesson tomorrow at 17:00, not yours");
    // The answer of a filter, the login of a namesake; the ear has it all the same.
    assert.equal(withOther("homework")[0], "ДЗ до 31 дек.");
    assert.equal(withOther(null, {}, true)[0], "zahar@example.com · занятие завтра в 17:00, не у вас");
    assert.match(withOther(null, {}, true)[1]!, /с другим учителем/);
    // No lesson: the first fact is another one.
    assert.equal(withOther(null, { nextLessonAt: null })[0], "ДЗ до 31 дек.");
  });

  it("a namesake is one of the school, not of the rows that are shown", () => {
    const rows = [{ id: "a", name: "Анастасия Кузнецова", isNamesake: true }, { id: "b", name: "Егор Лебедев" }, { id: "c", name: "Егор Лебедев" }, { id: "d", name: "Вера Гришина", isNamesake: false }];
    assert.deepEqual([...namesakesOf(rows)].sort(), ["a", "b", "c"]);
  });

  it("«Нет ДЗ в работе» asks nothing a row could answer", () => {
    assert.equal(askedOf({ activity: null, hw: "none" }), null);
    assert.equal(askedOf({ activity: null, hw: "has" }), "homework");
    assert.equal(askedOf({ activity: "inactive", hw: "has" }), "activity");
  });

  it("the number found stands on the last filter; the button keeps the size of its tab, a search has none", () => {
    const state = { ...INITIAL_STUDENT_LIST, scope: "all" as const, activity: "inactive" as const, hw: "has" as const, sort: "new" as const };
    const chips = studentChips(studentGroups(state, "all", null, t, options), 6);
    assert.deepEqual(chips.map((chip) => [chip.key, chip.count]), [["activity", undefined], ["hw", 6], ["sort", undefined]]);
    const counts = { favorites: 4, all: 15 };
    assert.equal(studentTriggerCount(state, "all", counts), 15);
    assert.equal(studentTriggerCount(INITIAL_STUDENT_LIST, "favorites", counts), 4);
    assert.equal(studentTriggerCount({ q: "ан" }, "all", counts), null);
    assert.equal(studentTriggerCount(state, null, null), null);
  });
});
