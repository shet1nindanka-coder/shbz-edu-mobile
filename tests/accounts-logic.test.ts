// Pure rules of the developer's accounts screen (91-sync-developer C1–C3, §3.1; 93-sync-developer C4 — the
// students' scope «★ Избранные / Все ученики»): the list state ⇄ `listAccounts` query, the groups and chips
// of the «что показано» sheet, the trigger label, the empty texts, the teacher row caption and when the
// create form may be sent.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import { format } from "@/lib/i18n";
import {
  INITIAL_ACCOUNT_LIST,
  accountChips,
  accountTriggerCount,
  accountGroups,
  accountListEmpty,
  accountTriggerLabel,
  canSubmitAccountForm,
  hasAccountFilters,
  initialAccountList,
  teacherLessonsLine,
  teacherRowCaption,
  toAccountListQuery,
  withChoice,
  withFirstStar,
  withMore,
  withoutChip,
  withoutFilters,
  withQuery,
  withRole,
  type AccountListState,
} from "../src/screens/developer/accounts/accounts-logic";
import { chipsOf, choiceChanges, isOptionActive } from "../src/components/list-toolbar/logic";

const ru = getDictionary("ru").students;
const en = getDictionary("en").students;
const MOSCOW = SCHOOL_ZONE;
const UTC = fixedOffsetZone(0);

const state = (patch: Partial<AccountListState> = {}): AccountListState => ({ ...INITIAL_ACCOUNT_LIST, ...patch });

describe("account list query", () => {
  it("asks for the students' first portion by default and leaves the defaults out", () => {
    assert.deepEqual(toAccountListQuery(INITIAL_ACCOUNT_LIST), { role: "students" });
  });

  it("sends the trimmed search, the tab's filters, the order and the portion", () => {
    assert.deepEqual(toAccountListQuery(state({ q: "  ильи  ", activity: "active", hw: "none", sort: "new", show: 60 })), {
      role: "students",
      q: "ильи",
      activity: "active",
      hw: "none",
      sort: "new",
      show: 60,
    });
  });

  it("sends the scope only when one was picked, and only for the students", () => {
    assert.deepEqual(toAccountListQuery(state({ scope: "all" })), { role: "students", scope: "all" });
    assert.deepEqual(toAccountListQuery(state({ scope: "favorites" })), { role: "students", scope: "favorites" });
    assert.deepEqual(toAccountListQuery(state({ role: "teachers", scope: "all" })), { role: "teachers" });
  });

  it("opens from the statistics' «ушедшие» link with the activity filter and the server's scope", () => {
    assert.deepEqual(initialAccountList({ activity: "inactive" }), state({ activity: "inactive" }));
    assert.deepEqual(toAccountListQuery(initialAccountList({ activity: "inactive" })), { role: "students", activity: "inactive" });
    assert.equal(initialAccountList(), INITIAL_ACCOUNT_LIST);
  });

  it("never sends the other tab's filters", () => {
    assert.deepEqual(toAccountListQuery(state({ role: "teachers", activity: "active", hw: "has", lessons: "has" })), {
      role: "teachers",
      lessons: "has",
    });
    assert.deepEqual(toAccountListQuery(state({ lessons: "none" })), { role: "students" });
  });
});

describe("account list state", () => {
  it("keeps the search on a tab change and drops the other tab's filters, the scope and the portion", () => {
    const next = withRole(state({ q: "анна", scope: "all", activity: "inactive", hw: "has", sort: "new", show: 90 }), "teachers");
    assert.deepEqual(next, state({ role: "teachers", q: "анна", sort: "new" }));
  });

  it("returns the same state for the tab already shown", () => {
    const current = state({ show: 60 });
    assert.equal(withRole(current, "students"), current);
  });

  it("starts a new search from the first portion", () => {
    assert.deepEqual(withQuery(state({ show: 90 }), "мар"), state({ q: "мар" }));
    const same = state({ q: "мар", show: 90 });
    assert.equal(withQuery(same, "мар"), same);
  });

  it("a search keeps the picked scope: with the words erased the list is back where it was", () => {
    for (const scope of ["all", "favorites", null] as const) {
      const searched = withQuery(state({ scope }), "ильи");
      assert.equal(searched.scope, scope);
      assert.deepEqual(withQuery(searched, ""), state({ scope }));
    }
  });

  it("the first star keeps everyone on the screen (99 O11)", () => {
    // Nobody is starred and no scope was picked: the server's default is about to turn from everyone into the favorites.
    assert.deepEqual(withFirstStar(state(), 0), state({ scope: "all" }));
    // The search, the filters and the portion are not touched, and a search erased afterwards lands on everyone too.
    const searched = withFirstStar(state({ q: "ильи", activity: "active", show: 60 }), 0);
    assert.deepEqual(searched, state({ q: "ильи", activity: "active", show: 60, scope: "all" }));
    assert.equal(withQuery(searched, "").scope, "all");
    // Favorites already there, a scope he picked himself, the other tab: nothing changes.
    for (const [current, favorites] of [[state(), 1], [state({ scope: "favorites" }), 0], [state({ scope: "all" }), 0], [state({ role: "teachers" }), 0]] as const) {
      assert.equal(withFirstStar(current, favorites), current);
    }
  });

  it("applies one choice of the sheet and resets the portion", () => {
    assert.equal(withChoice(state({ show: 60 }), "activity", "inactive").activity, "inactive");
    assert.equal(withChoice(state({ show: 60 }), "activity", "inactive").show, 30);
    assert.equal(withChoice(state({ activity: "active" }), "activity", "").activity, null);
    assert.equal(withChoice(state(), "hw", "has").hw, "has");
    assert.equal(withChoice(state({ role: "teachers" }), "lessons", "none").lessons, "none");
    assert.equal(withChoice(state(), "sort", "new").sort, "new");
    assert.equal(withChoice(state({ sort: "new" }), "sort", "bogus").sort, "name");
    assert.equal(withChoice(state(), "role", "teachers").role, "teachers");
    assert.equal(withChoice(state({ show: 60 }), "scope", "all").scope, "all");
    assert.equal(withChoice(state({ show: 60 }), "scope", "all").show, 30);
    assert.equal(withChoice(state({ scope: "all" }), "scope", "favorites").scope, "favorites");
    assert.equal(withChoice(state({ scope: "all" }), "scope", "").scope, null);
    assert.equal(withChoice(state({ q: "ильи", show: 60 }), "q", "").q, "");
    assert.equal(withChoice(state({ q: "ильи", show: 60 }), "q", "").show, 30);
    const current = state();
    assert.equal(withChoice(current, "unknown", "x"), current);
  });

  it("grows the portion to the server's next one, never beyond 300", () => {
    assert.equal(withMore(state(), 60).show, 60);
    assert.equal(withMore(state({ show: 270 }), 330).show, 300);
    const current = state({ show: 60 });
    assert.equal(withMore(current, null), current);
  });

  it("resets the filters but keeps the tab and the search", () => {
    assert.deepEqual(
      withoutFilters(state({ role: "teachers", q: "ив", lessons: "has", sort: "new", show: 60 })),
      state({ role: "teachers", q: "ив" }),
    );
  });
});

describe("the «что показано» sheet", () => {
  it("offers the tabs with their totals, the students' filters and the order", () => {
    const groups = accountGroups(state(), { students: 120, teachers: 4, favorites: 3 }, ru, "favorites");
    assert.deepEqual(
      groups.map((group) => group.key),
      ["role", "scope", "activity", "hw", "sort"],
    );
    assert.deepEqual(groups[0]?.options, [
      { value: "students", label: "Ученики", count: 120 },
      { value: "teachers", label: "Учителя", count: 4 },
    ]);
    assert.equal(groups[0]?.chip, false);
    // Another tab drops the students' scope (the site's `clears`).
    assert.deepEqual(groups[0]?.clears, ["scope"]);
  });

  it("offers the students' scope: «★ Избранные · N» and «Все ученики · N», the page's answer lit, no chip", () => {
    const groups = accountGroups(state(), { students: 120, teachers: 4, favorites: 3 }, ru, "favorites");
    const scope = groups[1];
    assert.ok(scope);
    assert.equal(scope.key, "scope");
    assert.equal(scope.legend, "Какие ученики");
    assert.equal(scope.chip, false);
    assert.deepEqual(scope.options, [
      { value: "favorites", label: "★ Избранные", count: 3 },
      { value: "all", label: "Все ученики", count: 120 },
    ]);
    assert.equal(isOptionActive(scope, "favorites"), true);
    // Without favorites the server answers with everyone; a picked scope wins over the answer.
    const everyone = accountGroups(state(), null, ru, "all")[1];
    assert.ok(everyone);
    assert.equal(isOptionActive(everyone, "all"), true);
    const picked = accountGroups(state({ scope: "all" }), null, ru, "favorites")[1];
    assert.ok(picked);
    assert.equal(isOptionActive(picked, "all"), true);
    assert.deepEqual(accountChips(state({ scope: "all" }), ru), []);
  });

  it("a search covers every student: no scope is lit, and picking one drops the search", () => {
    const scope = accountGroups(state({ q: "ильи" }), null, ru, "favorites")[1];
    assert.ok(scope);
    assert.equal(scope.noneActive, true);
    assert.equal(isOptionActive(scope, "favorites"), false);
    assert.equal(isOptionActive(scope, "all"), false);
    assert.deepEqual(choiceChanges(scope, "favorites"), [
      { key: "q", value: "" },
      { key: "scope", value: "favorites" },
    ]);
    const blank = accountGroups(state({ q: "   " }), null, ru, "favorites")[1];
    assert.equal(blank?.noneActive, false);
  });

  it("names the sheet's trigger by the scope in force", () => {
    assert.equal(accountTriggerLabel(state(), "favorites", ru), "★ Избранные");
    assert.equal(accountTriggerLabel(state(), "all", ru), "Ученики");
    assert.equal(accountTriggerLabel(state({ scope: "favorites" }), null, ru), "★ Избранные");
    assert.equal(accountTriggerLabel(state({ q: "иль" }), "favorites", ru), "Ученики");
    assert.equal(accountTriggerLabel(state({ role: "teachers" }), "favorites", ru), "Учителя");
  });

  it("says «В избранном пока никого» only for the empty favorites without a search or a filter", () => {
    assert.deepEqual(accountListEmpty(state(), "favorites", 5, ru), {
      kind: "favorites",
      title: "В избранном пока никого",
      hint: ru.scope.favoritesEmptyHint,
    });
    assert.equal(accountListEmpty(state({ activity: "active" }), "favorites", 5, ru).kind, "filtered");
    assert.equal(accountListEmpty(state({ q: "иль" }), "favorites", 5, ru).kind, "notFound");
    assert.equal(accountListEmpty(state({ role: "teachers" }), "favorites", 5, ru).kind, "filtered");
    assert.equal(accountListEmpty(state({ scope: "favorites" }), null, 5, en).title, en.scope.favoritesEmptyTitle);
    // The order is not a filter: «Новые» keeps the favorites' own texts (the site's `hasActiveAccountListFilters`).
    assert.equal(accountListEmpty(state({ scope: "favorites", sort: "new" }), "favorites", 5, ru).kind, "favorites");
  });

  it("orders the empty texts like the site: no accounts, a search, the favorites, the filters", () => {
    assert.deepEqual(accountListEmpty(state({ q: "zzz", activity: "active" }), "all", 0, ru), {
      kind: "empty",
      title: ru.studentsManager.empty,
      hint: null,
    });
    // A search wins over the filters and over the order.
    for (const patch of [{ sort: "new" as const }, { activity: "inactive" as const }, { hw: "has" as const }]) {
      assert.deepEqual(accountListEmpty(state({ q: "zzz", ...patch }), "all", 5, ru), {
        kind: "notFound",
        title: ru.studentsManager.notFound,
        hint: ru.studentsManager.notFoundHint,
      });
    }
    assert.equal(accountListEmpty(state({ role: "teachers", q: "zzz" }), null, 3, en).title, en.teachersManager.notFound);
    assert.deepEqual(accountListEmpty(state({ scope: "all", hw: "none" }), "all", 5, ru), {
      kind: "filtered",
      title: ru.toolbar.emptyTitle,
      hint: ru.directory.filteredEmptyHint,
    });
    assert.deepEqual(accountListEmpty(state({ role: "teachers", lessons: "has" }), null, 3, en), {
      kind: "filtered",
      title: en.toolbar.emptyTitle,
      hint: en.directory.filteredEmptyHint,
    });
  });

  it("counts activity, homework and lessons as filters, never the order", () => {
    assert.equal(hasAccountFilters(state()), false);
    assert.equal(hasAccountFilters(state({ sort: "new" })), false);
    assert.equal(hasAccountFilters(state({ q: "иль", scope: "all" })), false);
    assert.equal(hasAccountFilters(state({ activity: "inactive" })), true);
    assert.equal(hasAccountFilters(state({ hw: "has" })), true);
    assert.equal(hasAccountFilters(state({ role: "teachers", lessons: "none" })), true);
    // The sort still shows a removable chip, but it is not what emptied the list.
    assert.equal(accountChips(state({ sort: "new" }), ru).length, 1);
  });

  it("offers the lessons filter on the teachers' tab", () => {
    const groups = accountGroups(state({ role: "teachers", lessons: "has" }), null, en);
    assert.deepEqual(
      groups.map((group) => group.key),
      ["role", "lessons", "sort"],
    );
    assert.equal(groups[1]?.value, "has");
    assert.equal(groups[0]?.options[0]?.count, undefined);
  });

  it("shows a chip for every filter that differs from its default, never for the tab", () => {
    assert.deepEqual(accountChips(state({ role: "teachers" }), ru), []);
    assert.deepEqual(accountChips(state({ activity: "active", hw: "none", sort: "new" }), ru), [
      { key: "activity", label: "Занимались за неделю" },
      { key: "hw", label: "Нет ДЗ в работе" },
      { key: "sort", label: "Сначала новые" },
    ]);
    assert.deepEqual(accountChips(state({ role: "teachers", lessons: "has" }), en), [
      { key: "lessons", label: en.directory.lessonsHas },
    ]);
    // What was found stands on the last filter, and the button keeps the size of its tab.
    assert.deepEqual(accountChips(state({ activity: "active", hw: "none", sort: "new" }), ru, 4).map((chip) => chip.count), [undefined, 4, undefined]);
    const counts = { students: 15, teachers: 3, favorites: 9 };
    assert.equal(accountTriggerCount(state({ activity: "active" }), "favorites", counts), 9);
    assert.equal(accountTriggerCount(state({ scope: "all", hw: "has" }), "all", counts), 15);
    assert.equal(accountTriggerCount(state({ role: "teachers", lessons: "has" }), null, counts), 3);
    assert.equal(accountTriggerCount(state({ q: "ан" }), "all", counts), null);
  });

  it("removes one filter by its chip", () => {
    assert.deepEqual(withoutChip(state({ activity: "active", sort: "new" }), "sort"), state({ activity: "active" }));
    assert.deepEqual(withoutChip(state({ activity: "active" }), "activity"), state());
  });

  it("builds chips of any groups by their defaults", () => {
    assert.deepEqual(
      chipsOf([
        { key: "days", legend: "", value: "7", defaultValue: "7", options: [{ value: "7", label: "week" }] },
        { key: "cat", legend: "", value: "AI", options: [{ value: "AI", label: "AI" }] },
        { key: "gone", legend: "", value: "x", options: [] },
      ]),
      [{ key: "cat", label: "AI" }],
    );
  });
});

describe("teacher row caption", () => {
  const now = Date.parse("2026-12-04T09:00:00.000Z");
  const none = getMobileDictionary("ru").accounts.row.noLessonsAhead;

  it("is one fact, in the words of the students' rows: the day of the next lesson in the display zone (test people, round 7)", () => {
    assert.equal(teacherRowCaption({ nextLessonAt: "2026-12-04T13:40:00.000Z" }, now, "ru", ru, none, MOSCOW), "занятие сегодня в 16:40");
    assert.equal(teacherRowCaption({ nextLessonAt: "2026-12-05T14:00:00.000Z" }, now, "ru", ru, none, MOSCOW), "занятие завтра в 17:00");
    assert.equal(teacherRowCaption({ nextLessonAt: "2026-12-08T15:00:00.000Z" }, now, "en", en, "", UTC), format(en.row.lessonOn, { date: "8 Dec", time: "15:00" }));
  });

  it("says in one phrase that nothing is ahead, whether there was anything before or not", () => {
    assert.equal(teacherRowCaption({ nextLessonAt: null }, now, "ru", ru, none, MOSCOW), "занятий впереди нет");
  });

  it("the sheet's line counts the lessons and names the next one", () => {
    assert.equal(
      teacherLessonsLine({ lessonCount: 1, nextLessonAt: "2026-12-05T15:00:00.000Z" }, now, "en", en, "", UTC),
      `1 lesson · ${format(en.row.lessonTomorrow, { time: "15:00" })}`,
    );
    assert.equal(teacherLessonsLine({ lessonCount: 0, nextLessonAt: null }, now, "ru", ru, none, MOSCOW), "занятий впереди нет");
    assert.equal(teacherLessonsLine({ lessonCount: 12, nextLessonAt: null }, now, "ru", ru, none, MOSCOW), "12 занятий · занятий впереди нет");
  });
});

describe("new account form", () => {
  const filled = { name: "Мария Смирнова", login: "maria2@example.com", password: "Smirnova-beku4725" };

  it("needs no teacher for either role: students are shared", () => {
    assert.equal(canSubmitAccountForm({ ...filled, role: "STUDENT" }), true);
    assert.equal(canSubmitAccountForm({ ...filled, role: "TEACHER" }), true);
  });

  it("applies the name, login and password rules to both roles", () => {
    assert.equal(canSubmitAccountForm({ ...filled, role: "TEACHER", name: "  " }), false);
    assert.equal(canSubmitAccountForm({ ...filled, role: "TEACHER", login: "" }), false);
    assert.equal(canSubmitAccountForm({ ...filled, role: "STUDENT", password: "12345678" }), false);
  });
});
