// Pure rules of the developer's accounts screen (91-sync-developer C1–C3, §3.1): the list state ⇄
// `listAccounts` query, the groups and chips of the «что показано» sheet, the teacher row caption and when
// the create form may be sent.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import {
  INITIAL_ACCOUNT_LIST,
  accountChips,
  accountGroups,
  canSubmitAccountForm,
  teacherRowCaption,
  toAccountListQuery,
  withChoice,
  withMore,
  withoutChip,
  withoutFilters,
  withQuery,
  withRole,
  type AccountListState,
} from "../src/screens/developer/accounts/accounts-logic";
import { chipsOf } from "../src/screens/developer/list-toolbar-logic";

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

  it("never sends the other tab's filters", () => {
    assert.deepEqual(toAccountListQuery(state({ role: "teachers", activity: "active", hw: "has", lessons: "has" })), {
      role: "teachers",
      lessons: "has",
    });
    assert.deepEqual(toAccountListQuery(state({ lessons: "none" })), { role: "students" });
  });
});

describe("account list state", () => {
  it("keeps the search on a tab change and drops the other tab's filters and the portion", () => {
    const next = withRole(state({ q: "анна", activity: "inactive", hw: "has", sort: "new", show: 90 }), "teachers");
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

  it("applies one choice of the sheet and resets the portion", () => {
    assert.equal(withChoice(state({ show: 60 }), "activity", "inactive").activity, "inactive");
    assert.equal(withChoice(state({ show: 60 }), "activity", "inactive").show, 30);
    assert.equal(withChoice(state({ activity: "active" }), "activity", "").activity, null);
    assert.equal(withChoice(state(), "hw", "has").hw, "has");
    assert.equal(withChoice(state({ role: "teachers" }), "lessons", "none").lessons, "none");
    assert.equal(withChoice(state(), "sort", "new").sort, "new");
    assert.equal(withChoice(state({ sort: "new" }), "sort", "bogus").sort, "name");
    assert.equal(withChoice(state(), "role", "teachers").role, "teachers");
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
    const groups = accountGroups(state(), { students: 120, teachers: 4 }, ru);
    assert.deepEqual(
      groups.map((group) => group.key),
      ["role", "activity", "hw", "sort"],
    );
    assert.deepEqual(groups[0]?.options, [
      { value: "students", label: "Ученики", count: 120 },
      { value: "teachers", label: "Учителя", count: 4 },
    ]);
    assert.equal(groups[0]?.chip, false);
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
  it("counts the lessons and names the next one in the display zone", () => {
    assert.equal(
      teacherRowCaption({ lessonCount: 1, nextLessonAt: "2026-12-05T15:00:00.000Z" }, "en", en, UTC),
      `1 lesson · ${en.directory.nextLesson.replace("{date}", "5 Dec, 15:00")}`,
    );
  });

  it("says «Без занятий» for a teacher without lessons", () => {
    assert.equal(teacherRowCaption({ lessonCount: 0, nextLessonAt: null }, "ru", ru, MOSCOW), "Без занятий");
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
