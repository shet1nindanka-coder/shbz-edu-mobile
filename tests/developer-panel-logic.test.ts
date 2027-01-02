// Pure decisions of the developer panel (src/screens/developer/panel/logic.ts; 91-sync-developer C4–C6): the
// «Сейчас» / «Платформа» blocks, the four counters of AI runs and their cost, the action list and the broadcast form.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import type { AiBudgetUsage, DeveloperPanelStats } from "@/api/types";
import { PANEL_ACTIONS } from "@/api/types";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import { createTestMock } from "@/mock/testing";
import { aiFailureText } from "@/screens/developer/panel/ai-failure";
import {
  PANEL_ACTION_ROWS,
  aiCostRow,
  broadcastRequest,
  budgetRows,
  canSubmitBroadcast,
  filterRecipients,
  loginShownIds,
  modelLines,
  pickedStudents,
  recipientOfEnter,
  retentionQuestionTexts,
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
const SHORT = { ...getMobileDictionary("ru").developer.status, numberForms: getDictionary("ru").topics.widgets.numberForms };

test("statSections: «Сейчас» and «Платформа» in the site's order with its notes", () => {
  const sections = statSections(stats(), ru, "ru", getDictionary("ru").planner.common.days, MOSCOW, NOW, SHORT);
  assert.deepEqual(
    sections.now.map((tile) => tile.key),
    ["queue", "aiQueue", "liveLessons", "staleChecks"],
  );
  assert.deepEqual(
    sections.platform.map((tile) => tile.key),
    ["students", "teachers", "topics", "files", "lastRetention"],
  );
  const byKey = Object.fromEntries([...sections.now, ...sections.platform].map((tile) => [tile.key, tile]));
  // Notes that only explain a figure are explanations (shown with hints on); notes with data stay hints.
  assert.deepEqual(
    [...sections.now, ...sections.platform].filter((tile) => tile.explanation).map((tile) => tile.key),
    ["queue", "aiQueue", "liveLessons"],
  );
  assert.deepEqual(
    [...sections.now, ...sections.platform].filter((tile) => tile.hint).map((tile) => tile.key),
    ["topics", "files"],
  );
  assert.equal(byKey.queue?.explanation, ru.status.queueHint);
  assert.equal(byKey.staleChecks?.explanation, undefined);
  assert.equal(byKey.staleChecks?.attention, false);
  // How many are open for work, not how many go by the timetable: the statistics count those, and the two figures argued (round 7).
  assert.deepEqual([byKey.liveLessons?.label, byKey.liveLessons?.value, byKey.liveLessons?.explanation], ["Занятий открыто", "0", "вход с 5 мин до начала и 20 мин после конца"]);
  assert.equal(byKey.topics?.hint, "49 номеров");
  // A short label keeps the figures of its row on one line; the full name is spoken.
  assert.deepEqual([byKey.files?.label, byKey.files?.spoken], ["Файлы", ru.status.files]);
  assert.equal(byKey.files?.hint, "12,0 МБ");
  assert.equal(byKey.lastRetention?.value, "ещё не выполнялся");
  assert.deepEqual(
    [...sections.now, ...sections.platform].filter((tile) => tile.wide).map((tile) => tile.key),
    ["lastRetention"],
  );

  const stale = statSections(stats({ staleChecks: 3 }), ru, "ru", getDictionary("ru").planner.common.days, MOSCOW, NOW, SHORT).now[3];
  assert.equal(stale?.explanation, ru.status.staleChecksHint);
  assert.equal(stale?.attention, true);
  // The last run in the display zone, as a short date: the year only when it is far (more than 300 days).
  const ran = statSections(stats({ lastRetentionAt: "2026-11-11T08:10:00.000Z" }), ru, "ru", getDictionary("ru").planner.common.days, MOSCOW, NOW, SHORT).platform[4];
  assert.equal(ran?.value, "11 нояб., 11:10");
  assert.equal(statSections(stats({ lastRetentionAt: "2026-11-11T08:10:00.000Z" }), en, "en", getDictionary("en").planner.common.days, UTC, NOW, SHORT).platform[4]?.value, "11 Nov, 08:10");
  assert.equal(statSections(stats({ lastRetentionAt: "2025-11-11T08:10:00.000Z" }), ru, "ru", getDictionary("ru").planner.common.days, MOSCOW, NOW, SHORT).platform[4]?.value, "11 нояб. 2025, 11:10");
  // The night of today in the words of the card beside it (round 10).
  assert.equal(statSections(stats({ lastRetentionAt: "2026-11-24T01:00:00.000Z" }), ru, "ru", getDictionary("ru").planner.common.days, MOSCOW, NOW, SHORT).platform[4]?.value, "сегодня, 04:00");
  // Two months on the other side of New Year: no year.
  const january = Date.parse("2027-01-10T14:00:00.000Z");
  assert.equal(statSections(stats({ lastRetentionAt: "2026-11-11T08:10:00.000Z" }), ru, "ru", getDictionary("ru").planner.common.days, MOSCOW, january, SHORT).platform[4]?.value, "11 нояб., 11:10");
});

test("aiCostRow: the money of the last row of «Запуски ИИ сегодня», the month under it", () => {
  const row = aiCostRow(stats(), ru, "ru");
  assert.equal(row.value, "12,50 ₽");
  assert.equal(row.hint.replace(/\s/gu, " "), "за 30 дней: 1 234 ₽");
  assert.equal(aiCostRow(stats({ aiCostDayRub: 0, aiCostMonthRub: 0 }), en, "en").value, "0 ₽");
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

test("recipientOfEnter: the only one found, or a login typed in full; among namesakes it chooses nobody (101 R28)", () => {
  const namesakes = [
    { id: "2", name: "Иван Петров", login: "ivan.petrov2" },
    { id: "1", name: "Иван Петров", login: "ivan.petrov" },
  ];
  const entered = (list: typeof students, query: string, ...picked: string[]) => recipientOfEnter(filterRecipients(list, query), query, new Set(picked))?.id ?? null;
  assert.equal(entered(students, "орл"), "d");
  assert.equal(entered(namesakes, "петров"), null);
  assert.equal(entered(namesakes, " Ivan.Petrov "), "1");
  assert.equal(entered(students, "zzz"), null);
  // Nothing is typed: a school of one pupil as well.
  assert.equal(entered([namesakes[0]!], "  "), null);
  // One of the two has been tapped, and «Найти» puts the keyboard away: the message does not go to the other one.
  assert.equal(entered(namesakes, "петров", "1"), null);
  assert.equal(entered(namesakes, "ivan.petrov", "1"), null);
  assert.equal(entered(namesakes, "ivan.petrov2", "1"), "2");
  assert.equal(entered(students, "орл", "d"), null);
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
  const sections = statSections(panel.stats, ru, "ru", getDictionary("ru").planner.common.days, MOSCOW, NOW, SHORT);
  assert.equal(sections.now.length + sections.platform.length, 9);
});

test("modelLines: a model with its figure on a line of its own; any other answer as it came", () => {
  assert.equal(modelLines("Модели отвечают, мс: gpt-6.1-sol — 640, gpt-6-luna — 410."), "Модели отвечают, мс:\ngpt-6.1-sol — 640\ngpt-6-luna — 410.");
  assert.equal(modelLines("Проверено: сайт открывается, 640 мс."), "Проверено: сайт открывается, 640 мс.");
});

test("aiFailureText: what a failed call of the AI means, the provider's text for the rest (test people, round 7)", () => {
  const t = getMobileDictionary("ru").developer.ai;
  assert.equal(aiFailureText("insufficient quota", t), "Кончилась квота у поставщика ИИ: пополните счёт");
  assert.equal(aiFailureText("Error code: 429 - insufficient_quota", t), t.quota, "not the limit of the rate");
  assert.equal(aiFailureText("You exceeded your current quota, please check your plan", t), t.quota);
  assert.equal(aiFailureText("Provider responded with статус 429: rate limit exceeded", t), t.rateLimit);
  assert.equal(aiFailureText("Request timed out", t), t.timeout);
  assert.equal(aiFailureText("503 Service Unavailable", t), t.down);
  assert.equal(aiFailureText("Invalid JSON in the answer", t), null);
  assert.equal(aiFailureText(null, t), null);
});
