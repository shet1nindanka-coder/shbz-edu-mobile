// Pure decisions of the developer panel (src/screens/developer/panel/logic.ts; 91-sync-developer C4–C6): the
// header chips, the «Сейчас» / «Платформа» blocks, the four real AI budgets, the action list and the broadcast form.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import type { AiBudgetUsage, DeveloperPanelStats } from "@/api/types";
import { PANEL_ACTIONS } from "@/api/types";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { createTestMock } from "@/mock/testing";
import {
  PANEL_ACTION_ROWS,
  STORAGE_WARN_BYTES,
  broadcastRequest,
  budgetRows,
  busiestBudget,
  canSubmitBroadcast,
  filterRecipients,
  panelChips,
  pickedStudents,
  shortDateTime,
  statSections,
  toggleRecipient,
} from "@/screens/developer/panel/logic";

const ru = getDictionary("ru").planner.devPanel;
const en = getDictionary("en").planner.devPanel;
const MOSCOW = SCHOOL_ZONE;
const UTC = fixedOffsetZone(0);

const stats = (patch: Partial<DeveloperPanelStats> = {}): DeveloperPanelStats => ({
  queueLength: 2,
  aiQueueLength: 1,
  liveLessons: 0,
  staleChecks: 0,
  aiCostDayRub: 12.5,
  aiCostMonthRub: 1234,
  studentsCount: 10,
  teachersCount: 3,
  topicsCount: 4,
  numbersCount: 49,
  filesCount: 57,
  filesSizeBytes: 12 * 1024 * 1024,
  lastRetentionAt: null,
  ...patch,
});

const RESET = "2026-11-17T00:00:00.000Z";
const budget = (key: AiBudgetUsage["key"], used: number, limit = 300): AiBudgetUsage => ({
  key,
  scope: (
    {
      homeworkChecks: "api:homework-checks:global",
      lessonChecks: "api:lesson-checks:global",
      plans: "api:ai-plans:global",
      portraits: "api:ai-portraits:global",
    } as const
  )[key],
  limit,
  used,
  resetAt: RESET,
});

test("budgetRows: the four counters with their own state, in the server's order; an absent list gives none", () => {
  const rows = budgetRows([budget("homeworkChecks", 300), budget("lessonChecks", 240), budget("plans", 12), budget("portraits", 0, 0)]);
  assert.deepEqual(
    rows.map((row) => [row.key, row.state, row.percent]),
    [
      ["homeworkChecks", "out", 100],
      ["lessonChecks", "warn", 80],
      ["plans", "ok", 4],
      // A zero limit is not "used up": the site's percent is 0 then.
      ["portraits", "ok", 0],
    ],
  );
  assert.deepEqual(budgetRows(undefined), []);
  // A refused attempt is counted too: the counter may exceed the limit.
  assert.equal(budgetRows([budget("homeworkChecks", 305)])[0]?.percent, 100);
});

test("busiestBudget: the highest share, the first one on a tie", () => {
  assert.equal(busiestBudget(budgetRows([budget("homeworkChecks", 3), budget("plans", 3, 10), budget("portraits", 3, 10)]))?.key, "plans");
  assert.equal(busiestBudget([]), null);
});

test("panelChips: queue green, the busiest budget yellow from 80 %, stale only when present, storage above 512 MiB", () => {
  const calm = panelChips(stats(), budgetRows([budget("homeworkChecks", 30), budget("plans", 1, 15)]), ru, "ru");
  assert.deepEqual(
    calm.map((chip) => [chip.key, chip.tone, chip.label]),
    [
      ["queue", "green", "Очередь: 2"],
      ["budget", "green", "Проверки ДЗ: 30 / 300"],
      ["storage", "muted", "Хранилище: 12.0 МБ"],
    ],
  );
  const busy = panelChips(stats({ staleChecks: 2 }), budgetRows([budget("homeworkChecks", 30), budget("plans", 12, 15)]), en, "en");
  assert.deepEqual(
    busy.map((chip) => [chip.key, chip.tone]),
    [
      ["queue", "green"],
      ["budget", "yellow"],
      ["stale", "yellow"],
      ["storage", "muted"],
    ],
  );
  assert.equal(busy[1]?.label, `${en.status.budgets.plans.label}: 12 / 15`);
  assert.equal(panelChips(stats({ filesSizeBytes: STORAGE_WARN_BYTES }), [], ru, "ru").at(-1)?.tone, "muted");
  assert.equal(panelChips(stats({ filesSizeBytes: STORAGE_WARN_BYTES + 1 }), [], ru, "ru").at(-1)?.tone, "yellow");
  assert.equal(panelChips(stats(), [], ru, "ru").length, 2);
});

test("statSections: «Сейчас» and «Платформа» in the site's order with its notes", () => {
  const sections = statSections(stats(), ru, "ru", MOSCOW);
  assert.deepEqual(
    sections.now.map((tile) => tile.key),
    ["queue", "aiQueue", "liveLessons", "staleChecks", "aiCost"],
  );
  assert.deepEqual(
    sections.platform.map((tile) => tile.key),
    ["students", "teachers", "topics", "files", "lastRetention"],
  );
  const byKey = Object.fromEntries([...sections.now, ...sections.platform].map((tile) => [tile.key, tile]));
  assert.equal(byKey.staleChecks?.hint, ru.status.staleChecksNone);
  assert.equal(byKey.staleChecks?.attention, false);
  assert.equal(byKey.aiCost?.value, "12,50 ₽");
  assert.equal(byKey.aiCost?.hint?.replace(/\s/gu, " "), "за 30 дней: 1 234 ₽");
  assert.equal(byKey.topics?.hint, "номеров в банке: 49");
  assert.equal(byKey.files?.hint, "12.0 МБ");
  assert.equal(byKey.lastRetention?.value, "ещё не выполнялся");
  assert.deepEqual(
    [...sections.now, ...sections.platform].filter((tile) => tile.wide).map((tile) => tile.key),
    ["lastRetention"],
  );

  const stale = statSections(stats({ staleChecks: 3 }), ru, "ru", MOSCOW).now[3];
  assert.equal(stale?.hint, ru.status.staleChecksHint);
  assert.equal(stale?.attention, true);
  // The last run in the display zone.
  const ran = statSections(stats({ lastRetentionAt: "2026-11-11T08:10:00.000Z" }), ru, "ru", MOSCOW).platform[4];
  assert.equal(ran?.value, "11.11.2026, 11:10");
  assert.equal(statSections(stats({ lastRetentionAt: "2026-11-11T08:10:00.000Z" }), en, "en", UTC).platform[4]?.value, "11/11/2026, 08:10");
});

test("shortDateTime: no year inside the current year, the time alone for today when asked, in the display zone", () => {
  const now = Date.parse("2026-11-24T14:00:00.000Z");
  assert.equal(shortDateTime("2026-11-23T16:33:00.000Z", now, "ru", MOSCOW), "23 нояб., 19:33");
  assert.equal(shortDateTime("2026-11-23T16:33:00.000Z", now, "en", MOSCOW), "23 Nov, 19:33");
  assert.equal(shortDateTime("2025-12-31T09:05:00.000Z", now, "ru", MOSCOW), "31 дек. 2025, 12:05");
  // Today is the zone's day: 21:30 UTC of the 23rd is already the 24th in Moscow, still the 23rd in UTC.
  assert.equal(shortDateTime("2026-11-23T21:30:00.000Z", now, "ru", MOSCOW, true), "00:30");
  assert.equal(shortDateTime("2026-11-23T21:30:00.000Z", now, "ru", UTC, true), "23 нояб., 21:30");
  assert.equal(shortDateTime("2026-11-23T21:30:00.000Z", now, "ru", MOSCOW), "24 нояб., 00:30");
  assert.equal(shortDateTime("2026-11-23T16:33:00.000Z", now, "ru", MOSCOW, true), "23 нояб., 19:33");
  assert.equal(shortDateTime("not a date", now, "ru", MOSCOW), "");
});

test("PANEL_ACTION_ROWS: every panel action once, in the site's order; only reset budget and unfreeze confirm", () => {
  assert.deepEqual(
    PANEL_ACTION_ROWS.map((row) => row.action),
    [...PANEL_ACTIONS],
  );
  assert.deepEqual(
    PANEL_ACTION_ROWS.filter((row) => row.confirm).map((row) => row.action),
    ["reset-ai-budget", "unfreeze-checks"],
  );
  for (const row of PANEL_ACTION_ROWS) {
    assert.equal(typeof ru.actions[row.label], "string");
    assert.equal(row.hint, `${row.label}Hint`);
  }
});

const students = [
  { id: "a", name: "Артём Белов" },
  { id: "d", name: "Дарья Орлова" },
  { id: "i", name: "Илья Соколов" },
];

test("filterRecipients: case-insensitive substring of the name; a blank query keeps everyone", () => {
  assert.deepEqual(filterRecipients(students, "  "), students);
  assert.deepEqual(
    filterRecipients(students, "ОРЛ").map((student) => student.id),
    ["d"],
  );
  assert.deepEqual(
    filterRecipients(students, "ов").map((student) => student.id),
    ["a", "d", "i"],
  );
  assert.deepEqual(filterRecipients(students, "zzz"), []);
});

test("toggleRecipient / pickedStudents: picks keep the list order and drop ids that left the list", () => {
  assert.deepEqual(toggleRecipient([], "i"), ["i"]);
  assert.deepEqual(toggleRecipient(["i", "a"], "i"), ["a"]);
  assert.deepEqual(
    pickedStudents(students, ["i", "gone", "a"]).map((student) => student.id),
    ["a", "i"],
  );
});

test("canSubmitBroadcast: only an empty title is held back on the phone, like the site's `required`", () => {
  assert.equal(canSubmitBroadcast(""), false);
  assert.equal(canSubmitBroadcast("   "), true);
  assert.equal(canSubmitBroadcast("Завтра занятия не будет"), true);
});

test("broadcastRequest: `toAll` without ids, `selected` with ids, a blank body is left out", () => {
  assert.deepEqual(broadcastRequest({ title: "Привет", body: "  ", mode: "all", pickedIds: ["a"] }), { title: "Привет", toAll: true });
  assert.deepEqual(broadcastRequest({ title: "Привет", body: "Подробности", mode: "selected", pickedIds: ["a", "i"] }), {
    title: "Привет",
    body: "Подробности",
    toAll: false,
    recipientIds: ["a", "i"],
  });
});

test("against the mock: a blank title and an empty selection are refused by the server with its message", async () => {
  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  const blank = await mock.api.developer.broadcast(broadcastRequest({ title: "   ", body: "", mode: "all", pickedIds: [] }));
  assert.equal(blank.ok, false);
  const nobody = await mock.api.developer.broadcast(broadcastRequest({ title: "Привет", body: "", mode: "selected", pickedIds: [] }));
  assert.equal(nobody.ok, false);
  assert.equal(nobody.message, "Заполните заголовок и выберите получателей.");

  const panel = await mock.api.developer.getPanel();
  const sent = await mock.api.developer.broadcast(
    broadcastRequest({ title: "Привет", body: "", mode: "selected", pickedIds: [panel.students[0]!.id] }),
  );
  assert.equal(sent.ok, true);
  assert.equal(sent.count, 1);

  // The panel payload feeds the pure helpers as is.
  const rows = budgetRows(panel.aiBudgets);
  assert.deepEqual(
    rows.map((row) => row.key),
    ["homeworkChecks", "lessonChecks", "plans", "portraits"],
  );
  assert.ok(panelChips(panel.stats, rows, ru, "ru").length >= 3);
  const sections = statSections(panel.stats, ru, "ru", MOSCOW);
  assert.equal(sections.now.length + sections.platform.length, 10);
});
