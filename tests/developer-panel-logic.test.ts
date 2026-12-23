// Pure decisions of the developer panel (src/screens/developer/panel/logic.ts; 91-sync-developer C4–C6): the
// «Сейчас» / «Платформа» blocks, the four real AI budgets, the action list and the broadcast form.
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
  broadcastRequest,
  budgetRows,
  canSubmitBroadcast,
  filterRecipients,
  loginShownIds,
  pickedStudents,
  retentionQuestionTexts,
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

const NOW = Date.parse("2026-11-24T14:00:00.000Z");

test("statSections: «Сейчас» and «Платформа» in the site's order with its notes", () => {
  const sections = statSections(stats(), ru, "ru", MOSCOW, NOW);
  assert.deepEqual(
    sections.now.map((tile) => tile.key),
    ["queue", "aiQueue", "liveLessons", "staleChecks", "aiCost"],
  );
  assert.deepEqual(
    sections.platform.map((tile) => tile.key),
    ["students", "teachers", "topics", "files", "lastRetention"],
  );
  const byKey = Object.fromEntries([...sections.now, ...sections.platform].map((tile) => [tile.key, tile]));
  // Notes that only explain a figure are explanations (shown with hints on); notes with data stay hints.
  assert.deepEqual(
    [...sections.now, ...sections.platform].filter((tile) => tile.explanation).map((tile) => tile.key),
    ["queue", "aiQueue", "liveLessons", "staleChecks"],
  );
  assert.deepEqual(
    [...sections.now, ...sections.platform].filter((tile) => tile.hint).map((tile) => tile.key),
    ["aiCost", "topics", "files"],
  );
  assert.equal(byKey.queue?.explanation, ru.status.queueHint);
  assert.equal(byKey.staleChecks?.explanation, ru.status.staleChecksNone);
  assert.equal(byKey.staleChecks?.attention, false);
  assert.equal(byKey.aiCost?.value, "12,50 ₽");
  assert.equal(byKey.aiCost?.hint?.replace(/\s/gu, " "), "за 30 дней: 1 234 ₽");
  assert.equal(byKey.topics?.hint, "номеров в банке:\u00a049");
  assert.equal(byKey.files?.hint, "12,0 МБ");
  assert.equal(byKey.lastRetention?.value, "ещё не выполнялся");
  assert.deepEqual(
    [...sections.now, ...sections.platform].filter((tile) => tile.wide).map((tile) => tile.key),
    ["lastRetention"],
  );

  const stale = statSections(stats({ staleChecks: 3 }), ru, "ru", MOSCOW, NOW).now[3];
  assert.equal(stale?.explanation, ru.status.staleChecksHint);
  assert.equal(stale?.attention, true);
  // The last run in the display zone, as a short date: the year only outside the current one.
  const ran = statSections(stats({ lastRetentionAt: "2026-11-11T08:10:00.000Z" }), ru, "ru", MOSCOW, NOW).platform[4];
  assert.equal(ran?.value, "11 нояб., 11:10");
  assert.equal(statSections(stats({ lastRetentionAt: "2026-11-11T08:10:00.000Z" }), en, "en", UTC, NOW).platform[4]?.value, "11 Nov, 08:10");
  assert.equal(statSections(stats({ lastRetentionAt: "2025-11-11T08:10:00.000Z" }), ru, "ru", MOSCOW, NOW).platform[4]?.value, "11 нояб. 2025, 11:10");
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
  // The site's icons; the two new actions (availability, Telegram) after «Сбросить кэши» (93-sync-developer C2).
  assert.deepEqual(
    PANEL_ACTION_ROWS.map((row) => [row.action, row.icon]),
    [
      ["test-ai", "activity"],
      ["run-retention", "trash"],
      ["reset-ai-budget", "refresh"],
      ["unfreeze-checks", "play"],
      ["flush-caches", "refresh"],
      ["check-availability", "activity"],
      ["test-telegram", "send"],
    ],
  );
  assert.deepEqual(
    PANEL_ACTION_ROWS.slice(-2).map((row) => [row.label, ru.actions[row.label]]),
    [
      ["checkAvailability", "Проверить доступность сейчас"],
      ["testTelegram", "Тестовое сообщение в Telegram"],
    ],
  );
});

test("retentionQuestionTexts: the clean-up now names the photos, a shorter term — the present one and what goes", () => {
  const t = ru.retentionConfirm;
  assert.deepEqual(retentionQuestionTexts({ photos: 2, days: 36, previousDays: null }, t, "ru"), {
    title: "Удалить 2 фото решений?",
    description: "Это фото ДЗ и сдач на занятиях старше 36 дней. Они удалятся навсегда, вернуть их нельзя.",
    confirm: "Удалить фото",
    pending: "Удаляем…",
  });
  const shorter = retentionQuestionTexts({ photos: 5, days: 21, previousDays: 365 }, t, "ru");
  assert.deepEqual([shorter.title, shorter.confirm, shorter.pending], ["Сократить срок хранения фото до 21 дня?", "Сократить срок", "Сохраняем…"]);
  assert.equal(shorter.description, "Сейчас срок — 365 дней. Ближайшая ежедневная уборка навсегда сотрёт 5 фото решений старше нового срока.");
  // Until now nothing was deleted, and nothing is old enough yet.
  assert.equal(
    retentionQuestionTexts({ photos: 0, days: 3650, previousDays: 0 }, t, "ru").description,
    "Сейчас фото не удаляются. Фото старше нового срока пока нет, но следующие будут удаляться раньше.",
  );
  assert.ok(retentionQuestionTexts({ photos: 1, days: 1, previousDays: null }, en.retentionConfirm, "en").title.includes("1"));
});

const students = [
  { id: "a", name: "Артём Белов", login: "belov.artem@example.com" },
  { id: "d", name: "Дарья Орлова", login: "dasha@example.com" },
  { id: "i", name: "Илья Соколов", login: "ilya@example.com" },
];

test("filterRecipients: name or login, any keyboard layout, transliteration (95-sync-developer C7)", () => {
  const found = (query: string) => filterRecipients(students, query).map((student) => student.id);
  assert.deepEqual(found("dasha@"), ["d"]);
  // «ilya» typed with the Russian layout, «илья» with the English one.
  assert.deepEqual(found("шднф"), ["i"]);
  assert.deepEqual(found("bkmz"), ["i"]);
  assert.deepEqual(found("belov"), ["a"]);
  // «ё» is «е», every word has to match.
  assert.deepEqual(found("артем бел"), ["a"]);
  assert.deepEqual(found("артем орл"), []);
});

test("filterRecipients: a login typed in full comes first", () => {
  const namesakes = [
    { id: "2", name: "Иван Петров", login: "ivan.petrov2" },
    { id: "19", name: "Иван Петров", login: "ivan.petrov19" },
    { id: "1", name: "Иван Петров", login: "ivan.petrov" },
  ];
  assert.deepEqual(filterRecipients(namesakes, " Ivan.Petrov ").map((student) => student.id), ["1", "2", "19"]);
  assert.deepEqual(filterRecipients(namesakes, "ivan.petr").map((student) => student.id), ["2", "19", "1"]);
});

test("loginShownIds: namesakes always, everybody while a search is typed", () => {
  const list = [...students, { id: "d2", name: "дарья  Орлова", login: "orlova.d@example.com" }];
  assert.deepEqual([...loginShownIds(list, " ")].sort(), ["d", "d2"]);
  assert.deepEqual([...loginShownIds(students, "")], []);
  assert.equal(loginShownIds(list, "и").size, 4);
});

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
  const sections = statSections(panel.stats, ru, "ru", MOSCOW, NOW);
  assert.equal(sections.now.length + sections.platform.length, 10);
});
