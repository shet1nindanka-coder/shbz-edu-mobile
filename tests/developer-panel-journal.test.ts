// Pure decisions of the developer journal (src/screens/developer/panel/journal-logic.ts; 91-sync-developer
// C7–C8): the list state ⇄ query, the «что показано» groups and chips, the feed by the user's days and the
// texts of a row and its detail.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import type { JournalEntry } from "@/api/types";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import { createTestMock } from "@/mock/testing";
import {
  ERROR_PREVIEW_MAX,
  costText,
  durationText,
  entryActor,
  entrySubline,
  exportMimeType,
  initialJournalState,
  journalChips,
  journalDayLabel,
  journalDays,
  journalGroups,
  journalNarrowed,
  journalPeriodLabel,
  metaJson,
  toJournalExportQuery,
  toJournalQuery,
  tokensText,
  whoText,
  withJournalActor,
  withJournalChoice,
  withJournalMore,
  withJournalQuery,
  withoutJournalChip,
  withoutJournalFilters,
} from "@/screens/developer/panel/journal-logic";

const ru = getDictionary("ru").planner.journal;
const en = getDictionary("en").planner.journal;
const mru = getMobileDictionary("ru").developer.journal;
const MOSCOW = SCHOOL_ZONE;
const UTC = fixedOffsetZone(0);

test("initialJournalState: a week, everything else off; a notification's outcome and period win", () => {
  assert.deepEqual(initialJournalState(), {
    q: "",
    category: null,
    actor: null,
    action: null,
    onlyFailed: false,
    days: 7,
    show: 50,
  });
  const fromNotification = initialJournalState({ outcome: "failed", days: 1 });
  assert.equal(fromNotification.onlyFailed, true);
  assert.equal(fromNotification.days, 1);
});

test("toJournalQuery: defaults are left out; the export never sends the portion", () => {
  assert.deepEqual(toJournalQuery(initialJournalState()), {});
  const state = {
    ...initialJournalState(),
    q: "  Анна ",
    category: "AI" as const,
    actor: "usr_anna",
    action: "lesson",
    onlyFailed: true,
    days: 0,
    show: 100,
  };
  assert.deepEqual(toJournalQuery(state), {
    q: "Анна",
    category: "AI",
    actor: "usr_anna",
    action: "lesson",
    outcome: "failed",
    days: 0,
    show: 100,
  });
  const exported = toJournalExportQuery(state);
  assert.equal("show" in exported, false);
  assert.equal(exported.q, "Анна");
});

test("state changes: a new search, a choice and a chip start from the first portion", () => {
  const deep = { ...initialJournalState(), show: 150 };
  assert.equal(withJournalQuery(deep, "иван").show, 50);
  assert.equal(withJournalQuery(deep, ""), deep);
  assert.equal(withJournalChoice(deep, "days", "30").days, 30);
  assert.equal(withJournalChoice(deep, "days", "30").show, 50);
  assert.equal(withJournalChoice(deep, "days", "bogus").days, 7);
  assert.equal(withJournalChoice(deep, "category", "AUTH").category, "AUTH");
  assert.equal(withJournalChoice(deep, "category", "NOPE").category, null);
  assert.equal(withJournalChoice(deep, "outcome", "failed").onlyFailed, true);
  assert.equal(withJournalChoice(deep, "unknown", "x"), deep);

  const narrowed = withJournalActor({ ...deep, category: "AI", onlyFailed: true, action: "auth" }, "usr_anna");
  assert.equal(narrowed.actor, "usr_anna");
  assert.equal(withoutJournalChip(narrowed, "actor").actor, null);
  assert.equal(withoutJournalChip(narrowed, "action").action, null);
  assert.equal(withoutJournalChip(narrowed, "category").category, null);
  assert.equal(withoutJournalChip(narrowed, "outcome").onlyFailed, false);
  assert.equal(withoutJournalChip({ ...narrowed, days: 90 }, "days").days, 7);
  assert.equal(withoutJournalChip(narrowed, "nothing"), narrowed);
  assert.deepEqual(withoutJournalFilters(), initialJournalState());
});

test("withJournalMore: by the server's next portion, never above 500", () => {
  assert.equal(withJournalMore(initialJournalState(), 100).show, 100);
  assert.equal(withJournalMore({ ...initialJournalState(), show: 450 }, 550).show, 500);
  const state = initialJournalState();
  assert.equal(withJournalMore(state, null), state);
});

test("journalNarrowed: the search and every filter but the period narrow the feed", () => {
  assert.equal(journalNarrowed(initialJournalState({ days: 0 })), false);
  assert.equal(journalNarrowed({ ...initialJournalState(), q: " " }), false);
  assert.equal(journalNarrowed({ ...initialJournalState(), q: "анна" }), true);
  assert.equal(journalNarrowed({ ...initialJournalState(), onlyFailed: true }), true);
  assert.equal(journalNarrowed({ ...initialJournalState(), actor: "usr" }), true);
});

test("the sheet: period (no chip), category and outcome; chips for the person and the legacy action", () => {
  const groups = journalGroups(initialJournalState(), ru);
  assert.deepEqual(
    groups.map((group) => group.key),
    ["days", "category", "outcome"],
  );
  assert.deepEqual(
    groups[0]?.options.map((option) => option.label),
    ["За сутки", "За неделю", "За месяц", "За три месяца", "За всё время"],
  );
  assert.deepEqual(journalChips(initialJournalState({ days: 90 }), null, ru), []);
  const chips = journalChips({ ...initialJournalState(), category: "AI", onlyFailed: true, actor: "usr_anna", action: "auth" }, "Анна Петрова", ru);
  assert.deepEqual(
    chips.map((chip) => [chip.key, chip.label]),
    [
      ["category", "ИИ и расходы"],
      ["outcome", "Только ошибки"],
      ["actor", "Кто: Анна Петрова"],
      ["action", "Действие: auth"],
    ],
  );
  assert.equal(journalChips({ ...initialJournalState(), actor: "usr_gone" }, null, en)[0]?.label, en.actorChip.replace("{name}", "…"));
});

test("journalPeriodLabel: the site's label, a hand-made period counted in days", () => {
  assert.equal(journalPeriodLabel(7, ru, "ru", mru.periodForms), "За неделю");
  assert.equal(journalPeriodLabel(0, en, "en", getMobileDictionary("en").developer.journal.periodForms), en.periodLabels["0"]);
  assert.equal(journalPeriodLabel(14, ru, "ru", mru.periodForms), "За 14 дней");
});

const entry = (id: string, patch: Partial<JournalEntry> = {}): JournalEntry => ({
  id,
  createdAt: "2026-11-16T09:00:00.000Z",
  category: "DATA",
  action: "topic.create",
  actionLabel: null,
  outcome: "ok",
  actorId: null,
  actorName: null,
  actorRole: null,
  targetType: null,
  targetLabel: null,
  progressTarget: null,
  summary: null,
  progressRef: null,
  meta: null,
  error: null,
  model: null,
  durationMs: null,
  clientIp: null,
  inputTokens: null,
  outputTokens: null,
  costRub: null,
  planner: null,
  ...patch,
});

test("journalDayLabel / journalDays: today, yesterday, a weekday, a date of another year — by the user's days", () => {
  const now = Date.parse("2026-12-08T10:00:00.000Z");
  assert.equal(journalDayLabel(new Date("2026-12-08T01:00:00.000Z"), now, ru, "ru", MOSCOW), "Сегодня");
  assert.equal(journalDayLabel(new Date("2026-12-07T21:30:00.000Z"), now, ru, "ru", MOSCOW), "Сегодня");
  // 21:30 UTC of the 7th is still the 7th in UTC: «Вчера» there.
  assert.equal(journalDayLabel(new Date("2026-12-07T21:30:00.000Z"), now, ru, "ru", UTC), "Вчера");
  assert.equal(journalDayLabel(new Date("2026-12-03T09:00:00.000Z"), now, ru, "ru", MOSCOW), "четверг, 3 декабря");
  assert.equal(journalDayLabel(new Date("2026-12-03T09:00:00.000Z"), now, en, "en", MOSCOW), "Thursday 3 December");
  assert.equal(journalDayLabel(new Date("2025-12-03T09:00:00.000Z"), now, ru, "ru", MOSCOW), "3 декабря 2025 г.");

  const days = journalDays(
    [
      entry("a", { createdAt: "2026-12-08T09:00:00.000Z" }),
      entry("b", { createdAt: "2026-12-08T08:00:00.000Z" }),
      entry("c", { createdAt: "2026-12-07T08:00:00.000Z" }),
    ],
    now,
    ru,
    "ru",
    MOSCOW,
  );
  assert.deepEqual(
    days.map((day) => [day.key, day.label, day.entries.map((item) => item.id)]),
    [
      ["2026-12-08", "Сегодня", ["a", "b"]],
      ["2026-12-07", "Вчера", ["c"]],
    ],
  );
});

test("row texts: the actor or «Система», the object and the start of the error", () => {
  assert.equal(entryActor(entry("a"), ru), "Система");
  assert.equal(entryActor(entry("a", { actorName: "Анна" }), ru), "Анна");
  assert.equal(entrySubline(entry("a")), "");
  assert.equal(entrySubline(entry("a", { progressTarget: "Илья · № 010101 · Тема", summary: "Зелёный" })), "Илья · № 010101 · Тема · Зелёный");
  assert.equal(entrySubline(entry("a", { targetLabel: "Тема 1" })), "Тема 1");
  const long = "x".repeat(ERROR_PREVIEW_MAX + 10);
  assert.equal(entrySubline(entry("a", { error: long })), `${"x".repeat(ERROR_PREVIEW_MAX)}…`);
  assert.equal(entrySubline(entry("a", { summary: "s", error: "boom" })), "s · boom");
});

test("detail texts: who, tokens, cost, duration, meta and the export type", () => {
  assert.equal(whoText({ actorName: "Анна Петрова", actorRole: "TEACHER" }, ru), "Анна Петрова · учитель");
  assert.equal(whoText({ actorName: null, actorRole: null }, ru), "Система");
  assert.equal(tokensText({ inputTokens: 1200, outputTokens: null }), "1200 → 0");
  assert.equal(tokensText({ inputTokens: null, outputTokens: null }), null);
  assert.equal(costText("0.4", "ru"), "0,40 ₽");
  assert.equal(costText("1234.5", "ru"), "1\u00a0234,50 ₽");
  assert.equal(costText("1234.5", "en"), "1,234.50 ₽");
  assert.equal(costText(null, "ru"), null);
  assert.equal(costText("abc", "ru"), null);
  assert.equal(durationText(1234, ru, "ru"), "1,2 с");
  assert.equal(durationText(3000, en, "en"), en.durationSeconds.replace("{n}", "3"));
  assert.equal(durationText(null, ru, "ru"), null);
  assert.equal(metaJson({ count: 2, toAll: true }), '{\n  "count": 2,\n  "toAll": true\n}');
  assert.equal(exportMimeType("csv"), "text/csv");
  assert.equal(exportMimeType("json"), "application/json");
});

test("against the mock: the query built from the state selects what the state says", async () => {
  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  const all = await mock.api.developer.getJournal(toJournalQuery(initialJournalState({ days: 0 })));
  assert.ok(all.total > 0);
  assert.equal(all.show, 50);

  const failed = await mock.api.developer.getJournal(toJournalQuery({ ...initialJournalState({ days: 0 }), onlyFailed: true }));
  assert.ok(failed.total < all.total);
  assert.ok(failed.entries.every((row) => row.outcome === "failed"));

  const ai = await mock.api.developer.getJournal(toJournalQuery({ ...initialJournalState({ days: 0 }), category: "AI" }));
  assert.ok(ai.entries.every((row) => row.category === "AI"));

  const withActor = all.entries.find((row) => row.actorId !== null);
  assert.ok(withActor?.actorId);
  const mine = await mock.api.developer.getJournal(toJournalQuery(withJournalActor(initialJournalState({ days: 0 }), withActor.actorId)));
  assert.ok(mine.entries.every((row) => row.actorId === withActor.actorId));
  assert.equal(journalChips(withJournalActor(initialJournalState(), withActor.actorId), mine.actorName, ru)[0]?.label.startsWith("Кто: "), true);

  const file = await mock.api.developer.exportJournal(toJournalExportQuery(initialJournalState({ days: 0 })), "json");
  assert.match(file.fileName, /\.json$/);
});
