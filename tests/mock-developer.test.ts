// Mock member `developer` (DeveloperApi): panel, settings, service actions, broadcast, journal.
// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import type { AuditLog, JournalEntry, PanelAction, RealtimeEvent, SiteSettings } from "../src/api/types";
import { AI_BUDGET_WINDOW_MS, LIMITS, PANEL_ACTIONS, RATE_LIMITS } from "../src/api/types";
import { sourcesLine } from "../src/domain/availability-sources";
import { JOURNAL_SECTIONS, journalSectionOf } from "../src/domain/journal-query";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { MOCK_COVERAGE } from "../src/mock";
import { defaultSiteSettings } from "../src/mock/fixtures/journal";
import { AUDIT_RETENTION_DAYS, MOCK_AI_PING_MS, MOCK_CHECK_PING_MS, MOCK_SHORTLIST_PING_MS, STALE_CHECK_UNFREEZE_MS, UNFROZEN_CHECK_ERROR, applySettingsPatch } from "../src/mock/members/developer";
import { AVAILABILITY_CHECK_REF } from "../src/mock/rules/jobs";
import { MONITOR_FREEZE_MS } from "../src/mock/rules/server-monitor";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);

const DEVELOPER = "dev@example.com";
const TEACHER = "teacher@example.com";
const ILYA = "ilya@example.com";

const RU = {
  developerRightsRequired: "Нужны права разработчика.",
  sessionExpired: "Сессия истекла. Войдите заново.",
  settingsSaved: "Настройки сохранены и применены — подействуют в течение 15 секунд.",
  settingsFailed: "Не удалось сохранить настройки. Применена ли миграция SiteSetting?",
  aiDisabled: "ИИ выключен или не настроен ключ/модель.",
  budgetReset: "Дневные бюджеты ИИ сброшены: проверки ДЗ, сдачи на занятии, подбор и резюме.",
  cachesFlushed: "Кэши платформы сброшены.",
  broadcastInvalid: "Заполните заголовок и выберите получателей.",
  retentionNever: "ещё не выполнялся",
};

const EN = {
  developerRightsRequired: "Developer rights are required.",
  settingsSaved: "Settings saved and applied — they take effect within 15 seconds.",
  aiDisabled: "AI is turned off or the key/model is not configured.",
  budgetReset: "Daily AI budgets reset: homework checks, lesson submissions, planning and summaries.",
  cachesFlushed: "Platform caches flushed.",
  broadcastInvalid: "Fill in the title and choose recipients.",
  retentionNever: "not run yet",
};

/** What the demo dataset starts with: the site's defaults, the calls switched on (96 R8) and thirty checks of homework an hour (102 · 10.3). */
const SEEDED_SETTINGS = { ...defaultSiteSettings(), lessonCallsMode: "all" as const, aiPerStudentHourlyLimit: 30 };

/** Awaits a rejection and returns the `ApiError`, asserting its code and status. */
async function rejects(promise: Promise<unknown>, code: AnyApiErrorCode, status: number): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, `expected ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    return error;
  }
  throw new assert.AssertionError({ message: `expected a rejection with "${code}"` });
}

/** Lets queued microtasks (realtime delivery) run. */
async function settle(): Promise<void> {
  for (let index = 0; index < 5; index += 1) await Promise.resolve();
}

async function developerMock(options: Parameters<typeof createTestMock>[0] = {}): Promise<TestMock> {
  const mock = createTestMock(options);
  await mock.signIn(DEVELOPER);
  return mock;
}

/** Journal rows with this action, oldest first. */
const auditRows = (mock: TestMock, action: string): AuditLog[] => mock.store.auditLogs.filter((row) => row.action === action);
const lastAudit = (mock: TestMock): AuditLog => mock.store.auditLogs.all().at(-1)!;
const AVAILABILITY_LABEL = "Панель: проверка доступности";

/** Every method of the member with a harmless argument — for the role checks. */
function everyCall(mock: TestMock): [string, () => Promise<unknown>][] {
  const api = mock.api.developer;
  return [
    ["getPanel", () => api.getPanel()],
    ["saveSettings", () => api.saveSettings({ aiDailyLimit: 5 })],
    ["runAction", () => api.runAction("flush-caches")],
    ["broadcast", () => api.broadcast({ title: "Привет", toAll: true })],
    ["getJournal", () => api.getJournal({})],
    ["exportJournal", () => api.exportJournal({}, "csv")],
    ["getServerMonitor", () => api.getServerMonitor()],
  ];
}

// ───────────────────────────── roles ─────────────────────────────

describe("developer: access", () => {
  it("refuses a teacher and a student with 403 developerRightsRequired and changes nothing", async () => {
    for (const login of [TEACHER, ILYA]) {
      const mock = createTestMock();
      await mock.signIn(login);
      const before = { audit: mock.store.auditLogs.count(), notifications: mock.store.notifications.count(), settings: { ...mock.store.settings } };
      for (const [name, call] of everyCall(mock)) {
        const error = await rejects(call(), "developerRightsRequired", 403);
        assert.equal(error.message, RU.developerRightsRequired, `${login} ${name}`);
      }
      assert.equal(mock.store.auditLogs.count(), before.audit);
      assert.equal(mock.store.notifications.count(), before.notifications);
      assert.deepEqual(mock.store.settings, before.settings);
    }
  });

  it("answers 401 sessionExpired without a session, and localises the role error", async () => {
    const mock = createTestMock();
    for (const [, call] of everyCall(mock)) {
      const error = await rejects(call(), "sessionExpired", 401);
      assert.equal(error.message, RU.sessionExpired);
    }
    await mock.signIn(TEACHER);
    mock.setLocale("en");
    const error = await rejects(mock.api.developer.getPanel(), "developerRightsRequired", 403);
    assert.equal(error.message, EN.developerRightsRequired);
  });

  it("honours the forced errors of the demo screen before touching the store (coverage: anyCall.forcedError)", async () => {
    assert.ok(MOCK_COVERAGE.some((row) => row.key === "anyCall.forcedError" && row.control === "forceNextError"));
    const mock = await developerMock();
    const before = mock.store.auditLogs.count();

    mock.api.controls.set("forceNextError", { method: "developer.runAction", error: "rateLimited", times: 1 });
    const limited = await rejects(mock.api.developer.runAction("flush-caches"), "rateLimited", 429);
    assert.equal(limited.retryAfterSeconds, 30);

    mock.api.controls.set("forceNextError", { method: "developer.getJournal", error: "serviceUnavailable", times: 1 });
    assert.equal((await rejects(mock.api.developer.getJournal({}), "serviceUnavailable", 503)).retryAfterSeconds, 5);

    mock.api.controls.set("forceNextError", { method: "developer.saveSettings", error: "sessionExpired", times: 1 });
    await rejects(mock.api.developer.saveSettings({ aiDailyLimit: 7 }), "sessionExpired", 401);
    assert.equal(mock.store.settings.aiDailyLimit, 300);

    mock.api.controls.set("forceNextError", { method: "developer.broadcast", error: "network", times: 1 });
    await rejects(mock.api.developer.broadcast({ title: "x", toAll: true }), "network", 0);

    mock.setOnline(false);
    await rejects(mock.api.developer.getPanel(), "network", 0);
    mock.setOnline(true);

    assert.equal(mock.store.auditLogs.count(), before);
    // One-shot: the next call works.
    assert.equal((await mock.api.developer.runAction("flush-caches")).ok, true);
  });

  it("has no rate limit except the journal export (10 per 60 s)", async () => {
    const limited = Object.values(RATE_LIMITS).flatMap((rule) => [...rule.methods]);
    assert.deepEqual(limited.filter((method) => method.startsWith("developer.")), ["developer.exportJournal"]);
    const mock = await developerMock();
    for (let index = 0; index < 130; index += 1) await mock.api.developer.getPanel();
    assert.equal(mock.store.limiterBuckets.filter((bucket) => bucket.identifier === "usr_dev" && bucket.scope.startsWith("api:")).length, 0);
  });
});

// ───────────────────────────── getPanel ─────────────────────────────

describe("developer.getPanel", () => {
  it("returns the seeded status numbers, the settings and every student by name", async () => {
    const mock = await developerMock();
    const panel = await mock.api.developer.getPanel();
    const files = mock.store.files.all();
    const bytes = files.reduce((total, file) => total + file.size, 0);
    const monthCost = mock.store.auditLogs
      .filter((row) => row.category === "AI" && row.costRub !== null && Date.parse(row.createdAt) >= T0 - 30 * DAY_MS)
      .reduce((sum, row) => sum + Number(row.costRub), 0);

    assert.deepEqual(Object.keys(panel).sort(), ["aiBudgets", "callsConfigured", "settings", "stats", "students", "teachers"]);
    assert.deepEqual(panel.stats, {
      // Полина's waiting lesson submission: the check queue is shared by homework and lesson checks.
      queueLength: 1,
      // Seeded generations in flight: the three participants of `hp_generating` and `les_ilya_tomorrow`.
      aiQueueLength: 4,
      // `les_live` and `les_live_igor` are inside their open windows.
      liveLessons: 2,
      staleChecks: 0,
      // Мария's portrait, written two hours before the seed (1.84), and yesterday evening's check of Даша's homework (1.96).
      aiCostDayRub: 3.8,
      aiCostMonthRub: Math.round(monthCost * 100) / 100,
      studentsCount: 15,
      teachersCount: 4,
      topicsCount: mock.store.topics.count(),
      numbersCount: mock.store.numbers.count(),
      filesCount: files.length,
      filesSizeBytes: bytes,
      // The seeded `developer.retention_run` row, five days before the seed.
      lastRetentionAt: "2026-11-11T08:10:00.000Z",
    });
    assert.ok(files.length > 100 && monthCost > 0);

    assert.deepEqual(panel.settings, SEEDED_SETTINGS);
    assert.equal(Object.keys(panel.settings).length, 29);

    assert.equal(panel.students.length, 15);
    assert.deepEqual(panel.students.map((student) => student.name), [...panel.students.map((student) => student.name)].sort((a, b) => a.localeCompare(b, "ru")));
    for (const student of panel.students) {
      assert.deepEqual(Object.keys(student).sort(), ["id", "login", "name"]);
      assert.equal(mock.store.users.get(student.id)?.role, "STUDENT");
    }
    assert.ok(panel.students.some((student) => student.id === "usr_orphan"));
    assert.equal(panel.students.some((student) => student.id === "usr_anna" || student.id === "usr_dev"), false);
  });

  it("names the login of every student, the teachers by name and whether calls are possible (95-sync-developer §3.1.3)", async () => {
    const mock = await developerMock();
    const panel = await mock.api.developer.getPanel();
    for (const student of panel.students) assert.equal(student.login, mock.store.users.get(student.id)!.email);
    // The two «Егор Лебедев» differ only by it.
    const namesakes = panel.students.filter((student) => student.name === "Егор Лебедев");
    assert.equal(namesakes.length, 2);
    assert.notEqual(namesakes[0]!.login, namesakes[1]!.login);
    assert.deepEqual(panel.teachers, [
      { id: "usr_anna", name: "Анна Петрова" },
      { id: "usr_igor", name: "Игорь Соколов" },
      { id: "usr_olga", name: "Ольга Новикова" },
      { id: "usr_svetlana", name: "Светлана Громова" },
    ]);
    assert.equal(panel.callsConfigured, true);
    // A server that does not answer is configured; a switched-off one is not (96 R9).
    mock.api.controls.set("videoServer", "down");
    assert.equal((await mock.api.developer.getPanel()).callsConfigured, true);
    mock.api.controls.set("videoServer", "off");
    assert.equal((await mock.api.developer.getPanel()).callsConfigured, false);
  });

  it("says when retention never ran and ignores a failed retention row", async () => {
    const mock = await developerMock();
    mock.clock.advance(HOUR_MS);
    mock.ctx.audit.write({ category: "DATA", action: "developer.retention_run", outcome: "failed", text: { key: "developer.retention_failed" } });
    assert.equal((await mock.api.developer.getPanel()).stats.lastRetentionAt, "2026-11-11T08:10:00.000Z");
    mock.store.auditLogs.deleteWhere((row) => row.action === "developer.retention_run");
    assert.equal((await mock.api.developer.getPanel()).stats.lastRetentionAt, null);
  });

  it("sums the AI cost of the trailing 24 hours and 30 days, AI rows only", async () => {
    const mock = await developerMock();
    const before = (await mock.api.developer.getPanel()).stats;
    mock.ctx.audit.write({ category: "AI", action: "solution.check", text: { key: "developer.caches_flushed" }, costRub: "2.5" });
    mock.ctx.audit.write({ category: "DATA", action: "topic.update", text: { key: "developer.caches_flushed" }, costRub: "100" });
    const after = (await mock.api.developer.getPanel()).stats;
    assert.equal(after.aiCostDayRub, Math.round((before.aiCostDayRub + 2.5) * 100) / 100);
    assert.equal(after.aiCostMonthRub, Math.round((before.aiCostMonthRub + 2.5) * 100) / 100);
    // 24 hours and a millisecond later the row leaves the day.
    mock.clock.advance(DAY_MS + 1);
    assert.equal((await mock.api.developer.getPanel()).stats.aiCostDayRub, 0);
  });

  it("counts stale checks of both kinds: in flight and older than 15 minutes", async () => {
    const mock = await developerMock();
    const store = mock.store;
    store.homeworkChecks.insert({ id: "chk_test_stale", assignmentId: "hw_ilya_later", status: "PENDING", activeSlot: 1, modelUsed: null, error: null, createdAt: new Date(T0 - 30 * MINUTE_MS).toISOString(), checkedAt: null });
    const submission = store.submissions.all()[0]!;
    store.submissions.update(submission.id, { status: "CHECKING", submittedAt: new Date(T0 - 20 * MINUTE_MS).toISOString() });
    assert.equal((await mock.api.developer.getPanel()).stats.staleChecks, 2);
    store.submissions.update(submission.id, { status: "DONE" });
    assert.equal((await mock.api.developer.getPanel()).stats.staleChecks, 1);
  });

  it("a check that waits its turn is not stuck, however old it is (875fb96)", async () => {
    const mock = await developerMock();
    const old = new Date(T0 - 30 * MINUTE_MS).toISOString();
    mock.store.homeworkChecks.insert({ id: "chk_test_waiting", assignmentId: "hw_ilya_later", status: "PENDING", activeSlot: 1, modelUsed: null, error: null, createdAt: old, checkedAt: null });
    // The deferred step is the mock's «held by the process».
    mock.ctx.jobs.schedule("test.queued", "chk_test_waiting", HOUR_MS);
    assert.equal((await mock.api.developer.getPanel()).stats.staleChecks, 0);
    assert.equal((await mock.api.developer.runAction("unfreeze-checks")).message, "Зависших проверок снято: 0.");
    assert.equal(mock.store.homeworkChecks.get("chk_test_waiting")!.status, "PENDING");
    // Its step is lost (the process was restarted): now it hangs.
    mock.ctx.jobs.cancel("chk_test_waiting");
    assert.equal((await mock.api.developer.getPanel()).stats.staleChecks, 1);
    assert.equal((await mock.api.developer.runAction("unfreeze-checks")).message, "Зависших проверок снято: 1.");
    assert.equal(mock.store.homeworkChecks.get("chk_test_waiting")!.status, "FAILED");
  });

  it("follows the store: new students, queued checks and AI jobs", async () => {
    const mock = await developerMock();
    const before = (await mock.api.developer.getPanel()).stats;

    mock.ctx.cascade.deleteStudent("usr_orphan");
    const check = mock.store.homeworkChecks.insert({
      id: "chk_test_queued", assignmentId: "hw_ilya_later", status: "PENDING", activeSlot: 1, modelUsed: null, error: null, createdAt: mock.ctx.nowIso(), checkedAt: null,
    });
    // A handler-less job kind: the row counts as queued, and nothing runs it behind the test's back.
    mock.ctx.jobs.schedule("test.queued", check.id, HOUR_MS);
    // A waiting row whose job is gone (lost in a restart) is not in the queue.
    mock.store.homeworkChecks.insert({
      id: "chk_test_lost", assignmentId: "hw_ilya_done", status: "PENDING", activeSlot: 1, modelUsed: null, error: null, createdAt: mock.ctx.nowIso(), checkedAt: null,
    });
    // One generation finishes (its job is gone).
    const generation = mock.store.jobs.find((job) => job.kind === "planGeneration")!;
    mock.ctx.jobs.cancel(generation.refId);

    const after = (await mock.api.developer.getPanel()).stats;
    assert.equal(after.studentsCount, before.studentsCount - 1);
    assert.equal(after.queueLength, before.queueLength + 1);
    assert.equal(after.aiQueueLength, before.aiQueueLength - 1);
  });

  it("exposes the four real budget buckets in a fixed order; portraits get half the plan limit, at least 10", async () => {
    const mock = await developerMock();
    const nextMidnight = new Date(Math.floor(T0 / AI_BUDGET_WINDOW_MS) * AI_BUDGET_WINDOW_MS + AI_BUDGET_WINDOW_MS).toISOString();
    assert.deepEqual((await mock.api.developer.getPanel()).aiBudgets, [
      { key: "homeworkChecks", scope: "api:homework-checks:global", limit: 300, used: 0, resetAt: nextMidnight },
      { key: "lessonChecks", scope: "api:lesson-checks:global", limit: 300, used: 0, resetAt: nextMidnight },
      { key: "plans", scope: "api:ai-plans:global", limit: 300, used: 0, resetAt: nextMidnight },
      { key: "portraits", scope: "api:ai-portraits:global", limit: 150, used: 0, resetAt: nextMidnight },
    ]);

    mock.ctx.limits.consumeBudget("api:homework-checks:global");
    mock.ctx.limits.consumeBudget("api:ai-plans:global", 7);
    mock.ctx.limits.consumeBudget("api:ai-portraits:global", 3);
    mock.api.controls.exhaust("api:lesson-checks:global", "global");
    await mock.api.developer.saveSettings({ aiPlanDailyLimit: 15 });
    const used = await mock.api.developer.getPanel();
    assert.deepEqual(used.aiBudgets.map((budget) => [budget.used, budget.limit]), [[1, 300], [300, 300], [7, 15], [3, 10]]);

    // The window is fixed: at 00:00 UTC every counter starts again.
    mock.clock.set(Date.parse(nextMidnight) - 1);
    assert.deepEqual((await mock.api.developer.getPanel()).aiBudgets.map((budget) => budget.used), [1, 300, 7, 3]);
    mock.clock.advance(1);
    const next = await mock.api.developer.getPanel();
    assert.deepEqual(next.aiBudgets.map((budget) => budget.used), [0, 0, 0, 0]);
    assert.equal(next.aiBudgets[0]!.resetAt, new Date(Date.parse(nextMidnight) + AI_BUDGET_WINDOW_MS).toISOString());
  });
});

// ───────────────────────────── saveSettings ─────────────────────────────

/** Integer settings with the site's ranges (07 §4.5). */
const INT_RANGES: [keyof SiteSettings, number, number][] = [
  ["aiDailyLimit", 1, 100_000],
  ["aiPerStudentHourlyLimit", 1, 1000],
  ["aiCheckConcurrency", 1, 16],
  ["photoRetentionDays", 0, 3650],
  ["maxPhotosPerAssignment", 1, 30],
  ["completedChecksKept", 1, 500],
  ["lessonPlanShortlistSize", 20, 150],
  ["lessonPlanMaxItems", 5, 60],
  ["lessonPlanConcurrency", 1, 10],
  ["aiPlanDailyLimit", 1, 100_000],
  ["homeworkPlanMaxItems", 3, 60],
  ["homeworkPlanShortlistSize", 20, 150],
  ["lessonCheckDailyLimit", 1, 100_000],
  ["lessonCheckPerStudentHourlyLimit", 1, 1000],
  ["lessonIdleWarnMinutes", 1, 120],
  ["lessonIdleAlertMinutes", 1, 240],
];

describe("developer.saveSettings", () => {
  it("stores a partial body, returns the stored values and writes the journal row", async () => {
    const mock = await developerMock();
    const result = await mock.api.developer.saveSettings({ aiDailyLimit: 500, aiReasoningEffort: "low", lessonIdleWarnMinutes: 12 });

    assert.deepEqual(Object.keys(result).sort(), ["message", "ok", "settings"]);
    assert.equal(result.ok, true);
    assert.equal(result.message, RU.settingsSaved);
    assert.deepEqual(result.settings, { ...SEEDED_SETTINGS, aiDailyLimit: 500, aiReasoningEffort: "low", lessonIdleWarnMinutes: 12 });
    assert.deepEqual(mock.store.settings, result.settings);
    assert.deepEqual((await mock.api.developer.getPanel()).settings, result.settings);

    // The row says what changed (93-sync-developer C2): the site's diff, in the order of the settings.
    const changes = "aiReasoningEffort: high → low; aiDailyLimit: 300 → 500; lessonIdleWarnMinutes: 8 → 12";
    const row = lastAudit(mock);
    assert.deepEqual(
      [row.category, row.action, row.outcome, row.actorId, row.actorName, row.actorRole, row.summary],
      ["DATA", "developer.settings_saved", "ok", "usr_dev", "Разработчик ШБЗ", "DEVELOPER", `Изменены настройки: ${changes}`],
    );
    assert.deepEqual(row.meta, {
      changes: [
        { key: "aiReasoningEffort", from: "high", to: "low" },
        { key: "aiDailyLimit", from: "300", to: "500" },
        { key: "lessonIdleWarnMinutes", from: "8", to: "12" },
      ],
      i18n: { key: "developer.settings_changed", params: { changes } },
    });
    assert.equal(row.createdAt, TEST_T0);

    // Nothing changed: the response is the same, the row says so.
    mock.setLocale("en");
    assert.equal((await mock.api.developer.saveSettings({ aiDailyLimit: 500 })).message, EN.settingsSaved);
    const unchanged = lastAudit(mock);
    assert.deepEqual(unchanged.meta, { changes: [], i18n: { key: "developer.settings_unchanged" } });
    // The stored text is the school's (ru); the feed renders it in the reader's language.
    assert.equal(unchanged.summary, "Настройки сохранены без изменений");
    assert.equal((await mock.api.developer.getJournal({ days: 1 })).entries[0]!.summary, "Settings saved without changes");
  });

  it("clamps every integer to its range, floors fractions and keeps the boundaries", async () => {
    const mock = await developerMock();
    for (const [key, min, max] of INT_RANGES) {
      // A shorter term of the photos asks first; here it is confirmed at once (the clamped value is what is confirmed).
      const save = async (value: number) =>
        (await mock.api.developer.saveSettings({ [key]: value } as Partial<SiteSettings>, { confirmedRetentionDays: Math.min(max, Math.max(min, Math.floor(value))) })).settings[key];
      assert.equal(await save(min), min, `${key} min`);
      assert.equal(await save(max), max, `${key} max`);
      assert.equal(await save(min - 1), min, `${key} below`);
      assert.equal(await save(max + 1), max, `${key} above`);
      assert.equal(await save(min + 0.9), min, `${key} floor`);
    }
    assert.equal(INT_RANGES.length, 16);
    assert.deepEqual([LIMITS.maxPhotosPerAssignment.min, LIMITS.maxPhotosPerAssignment.max], [1, 30]);
  });

  it("clamps the confidence threshold without flooring it", async () => {
    const mock = await developerMock();
    const save = async (value: number) => (await mock.api.developer.saveSettings({ aiMinConfidence: value })).settings.aiMinConfidence;
    assert.equal(await save(0.65), 0.65);
    assert.equal(await save(0), 0);
    assert.equal(await save(1), 1);
    assert.equal(await save(-0.2), 0);
    assert.equal(await save(1.4), 1);
  });

  it("resets a blank or non-numeric number to the default of the key, not to the previous value", async () => {
    const mock = await developerMock();
    await mock.api.developer.saveSettings({ aiDailyLimit: 500, aiMinConfidence: 0.9 });
    const loose = mock.api.developer.saveSettings as (values: Record<string, unknown>) => ReturnType<typeof mock.api.developer.saveSettings>;
    for (const blank of ["", "   ", "abc", null, Number.NaN, Number.POSITIVE_INFINITY, true, {}]) {
      await mock.api.developer.saveSettings({ aiDailyLimit: 500, aiMinConfidence: 0.9 });
      const { settings } = await loose({ aiDailyLimit: blank, aiMinConfidence: blank });
      assert.equal(settings.aiDailyLimit, 300, String(blank));
      assert.equal(settings.aiMinConfidence, 0.6, String(blank));
    }
    // A numeric string is a number, like a form field.
    assert.equal((await loose({ aiDailyLimit: " 42 " })).settings.aiDailyLimit, 42);
  });

  // 100 R25: an error of the server, as on the site (`reportAiVendorMismatch` has an empty context) — not a deed of the developer who saved the settings.
  it("a model of another vendor is saved, and the journal has the error without an author", async () => {
    const mock = await developerMock();
    assert.equal((await mock.api.developer.saveSettings({ aiModel: "claude-opus-5" })).settings.aiModel, "claude-opus-5");
    const rows = mock.store.auditLogs.filter((row) => row.targetId === "legal.ai_vendor_mismatch");
    assert.deepEqual(rows.map((row) => [row.action, row.outcome, row.actorId, row.actorName, row.actorRole]), [["server.error", "failed", null, null, null]]);
  });

  it("trims and cuts texts, validates the effort and reads the switches", async () => {
    const mock = await developerMock();
    const long = "м".repeat(260);
    const texts = await mock.api.developer.saveSettings({ aiModel: `  ${long}  `, aiShortlistModel: "   ", loginHelpContact: ` ${long}` });
    assert.equal(texts.settings.aiModel, long.slice(0, 100));
    assert.equal(texts.settings.aiShortlistModel, "");
    assert.equal(texts.settings.loginHelpContact, long.slice(0, 200));
    assert.equal((await mock.api.developer.saveSettings({ aiModel: "x".repeat(100), loginHelpContact: "y".repeat(200) })).settings.aiModel.length, 100);

    const loose = mock.api.developer.saveSettings as (values: Record<string, unknown>) => ReturnType<typeof mock.api.developer.saveSettings>;
    assert.equal((await loose({ aiReasoningEffort: "medium" })).settings.aiReasoningEffort, "medium");
    // Not one of the three values → the default of the key.
    assert.equal((await loose({ aiReasoningEffort: "extreme" })).settings.aiReasoningEffort, "high");
    assert.equal((await loose({ aiModel: 15 })).settings.aiModel, "");

    const off = await mock.api.developer.saveSettings({ aiEnabled: false, lessonPlanEnabled: false, homeworkPlanEnabled: false, lessonCheckEnabled: false });
    assert.deepEqual(
      [off.settings.aiEnabled, off.settings.lessonPlanEnabled, off.settings.homeworkPlanEnabled, off.settings.lessonCheckEnabled],
      [false, false, false, false],
    );
    const on = await loose({ aiEnabled: true, lessonPlanEnabled: "on", homeworkPlanEnabled: "true", lessonCheckEnabled: "yes" });
    assert.deepEqual([on.settings.aiEnabled, on.settings.lessonPlanEnabled, on.settings.homeworkPlanEnabled, on.settings.lessonCheckEnabled], [true, true, true, false]);
  });

  it("ignores unknown keys, and refuses a body without a single known one instead of resetting everything", async () => {
    const mock = await developerMock();
    const loose = mock.api.developer.saveSettings as (values: unknown) => ReturnType<typeof mock.api.developer.saveSettings>;
    const before = mock.store.auditLogs.count();
    for (const body of [null, undefined, "aiDailyLimit=1", [{ aiDailyLimit: 1 }], {}, { apiKey: "secret", aiDailyLimit: undefined }]) {
      const result = await loose(body);
      assert.deepEqual([result.ok, result.message, result.retention], [false, RU.settingsFailed, undefined]);
      assert.deepEqual(result.settings, SEEDED_SETTINGS);
    }
    assert.deepEqual(mock.store.settings, SEEDED_SETTINGS);
    assert.equal(mock.store.auditLogs.count(), before);

    const known = await loose({ apiKey: "secret", aiDailyLimit: 5 });
    assert.equal(known.ok, true);
    assert.equal(Object.keys(mock.store.settings).length, 29);
    assert.equal(mock.store.settings.aiDailyLimit, 5);
  });

  it("validates the model of the checks and the video calls (95-sync-developer C5)", async () => {
    const mock = await developerMock();
    const loose = mock.api.developer.saveSettings as (values: Record<string, unknown>) => ReturnType<typeof mock.api.developer.saveSettings>;
    const { settings } = await loose({ aiCheckModel: `  ${"m".repeat(120)} `, aiCheckReasoningEffort: "low", lessonCallsMode: "selected", lessonCallTeacherIds: " usr_igor, usr_anna,usr_igor,, <b>, " });
    assert.deepEqual(
      [settings.aiCheckModel, settings.aiCheckReasoningEffort, settings.lessonCallsMode, settings.lessonCallTeacherIds],
      ["m".repeat(100), "low", "selected", "usr_igor,usr_anna"],
    );
    // An unknown value falls back to the site's default — «off», not to the seeded «all» (96 R8) — and the picked
    // teachers survive another mode.
    const unknown = await loose({ aiCheckReasoningEffort: "extreme", lessonCallsMode: "everyone" });
    assert.deepEqual([unknown.settings.aiCheckReasoningEffort, unknown.settings.lessonCallsMode, unknown.settings.lessonCallTeacherIds], ["medium", "off", "usr_igor,usr_anna"]);
  });

  describe("a shorter term of the solution photos (95-sync-developer C5)", () => {
    it("asks first: nothing is saved, the answer is the question and the stored values", async () => {
      const mock = await developerMock();
      const before = mock.store.auditLogs.count();
      const asked = await mock.api.developer.saveSettings({ photoRetentionDays: 20, aiDailyLimit: 7 });
      assert.deepEqual([asked.ok, asked.message, asked.settings], [false, "", SEEDED_SETTINGS]);
      assert.deepEqual([asked.retention?.days, asked.retention?.previousDays], [20, 365]);
      assert.ok((asked.retention?.photos ?? 0) > 0);
      assert.deepEqual(mock.store.settings, SEEDED_SETTINGS);
      assert.equal(mock.store.auditLogs.count(), before);

      // A term that does not match the submitted one is no confirmation.
      const again = await mock.api.developer.saveSettings({ photoRetentionDays: 20, aiDailyLimit: 7 }, { confirmedRetentionDays: 30 });
      assert.deepEqual(again.retention, asked.retention);

      const saved = await mock.api.developer.saveSettings({ photoRetentionDays: 20, aiDailyLimit: 7 }, { confirmedRetentionDays: 20 });
      assert.deepEqual([saved.ok, saved.message, saved.retention], [true, RU.settingsSaved, undefined]);
      assert.deepEqual([mock.store.settings.photoRetentionDays, mock.store.settings.aiDailyLimit], [20, 7]);
    });

    it("asks with 0 photos too, and not at all for a longer term, «не удалять» or a body without the term", async () => {
      const mock = await developerMock();
      // 0 is «не удалять» — the longest term, so any number is shorter.
      mock.store.patchSettings({ photoRetentionDays: 0 });
      const nobody = await mock.api.developer.saveSettings({ photoRetentionDays: 3650 });
      assert.deepEqual(nobody.retention, { photos: 0, days: 3650, previousDays: 0 });
      await mock.api.developer.saveSettings({ photoRetentionDays: 100 }, { confirmedRetentionDays: 100 });
      assert.equal((await mock.api.developer.saveSettings({ photoRetentionDays: 200 })).ok, true);
      assert.equal((await mock.api.developer.saveSettings({ photoRetentionDays: 200, aiDailyLimit: 9 })).ok, true);
      assert.equal((await mock.api.developer.saveSettings({ aiDailyLimit: 10 })).ok, true);
      const shorter = await mock.api.developer.saveSettings({ photoRetentionDays: 199 });
      assert.deepEqual([shorter.retention?.days, shorter.retention?.previousDays], [199, 200]);
      assert.equal((await mock.api.developer.saveSettings({ photoRetentionDays: 0 })).ok, true);
    });
  });

  it("applySettingsPatch is pure and validates all 29 keys", () => {
    const defaults = defaultSiteSettings();
    const current = { ...defaults, aiDailyLimit: 77 };
    const next = applySettingsPatch(current, defaults, { aiDailyLimit: "", lessonPlanMaxItems: 999, loginHelpContact: "  @help  " });
    assert.deepEqual(next, { ...defaults, lessonPlanMaxItems: 60, loginHelpContact: "@help" });
    assert.equal(current.aiDailyLimit, 77);
    assert.deepEqual(Object.keys(next).sort(), Object.keys(defaults).sort());
  });

  it("takes effect at once for the other members (coverage: states reached through developer settings)", async () => {
    // 90-addendum-6 §9.2 rule 1: settings are not controls — the planner / check switches are reached here.
    const retry = MOCK_COVERAGE.find((row) => row.key === "plan.retryRefused");
    assert.ok(retry?.steps?.some((step) => step.includes("lessonPlanEnabled / homeworkPlanEnabled = false")));

    const mock = await developerMock();
    await mock.api.developer.saveSettings({
      lessonPlanEnabled: false, homeworkPlanEnabled: false, aiEnabled: false, lessonCheckEnabled: false, maxPhotosPerAssignment: 3, loginHelpContact: "  @new_contact ",
    });
    const live = mock.ctx.settings();
    assert.deepEqual(
      [live.lessonPlanEnabled, live.homeworkPlanEnabled, live.aiEnabled, live.lessonCheckEnabled, live.maxPhotosPerAssignment],
      [false, false, false, false, 3],
    );
    assert.equal((await mock.api.shell.getMeta()).loginHelpContact, "@new_contact");

    // A lowered daily limit is compared with the hits already counted in the window.
    mock.ctx.limits.consumeBudget("api:ai-plans:global", 5);
    await mock.api.developer.saveSettings({ aiPlanDailyLimit: 5 });
    assert.equal(mock.ctx.limits.consumeBudget("api:ai-plans:global").allowed, false);
  });
});

// ───────────────────────────── runAction ─────────────────────────────

describe("developer.runAction", () => {
  it("rejects an unknown action with 400 invalidData and writes nothing", async () => {
    const mock = await developerMock();
    const before = mock.store.auditLogs.count();
    for (const action of ["reset", "", "TEST-AI", undefined, null, 5]) {
      await rejects(mock.api.developer.runAction(action as PanelAction), "invalidData", 400);
    }
    assert.equal(mock.store.auditLogs.count(), before);
    assert.deepEqual([...PANEL_ACTIONS], ["test-ai", "run-retention", "reset-ai-budget", "unfreeze-checks", "flush-caches", "check-availability", "test-telegram"]);
  });

  it("answers only { ok, message } for every action", async () => {
    const mock = await developerMock();
    for (const action of PANEL_ACTIONS) {
      const result = await mock.api.developer.runAction(action);
      assert.deepEqual(Object.keys(result).sort(), ["message", "ok"], action);
      assert.equal(result.ok, true, action);
      assert.ok(result.message.length > 0);
    }
  });

  describe("test-telegram (93-sync-developer §3.3.2)", () => {
    it("answers «not configured» without a journal row", async () => {
      const mock = await developerMock();
      mock.api.controls.set("telegramConfigured", false);
      const before = mock.store.auditLogs.count();
      const result = await mock.api.developer.runAction("test-telegram");
      assert.equal(result.ok, false);
      assert.equal(mock.store.auditLogs.count(), before);
    });

    it("sends directly, through the relay, or fails — each with its row and the stored Telegram state", async () => {
      const mock = await developerMock();
      for (const route of ["direct", "relay"] as const) {
        mock.api.controls.set("telegramOutcome", route);
        const result = await mock.api.developer.runAction("test-telegram");
        assert.equal(result.ok, true, route);
        const row = lastAudit(mock);
        assert.deepEqual([row.action, row.outcome, row.meta?.route, (row.meta?.i18n as { key?: unknown }).key], ["developer.telegram_test", "ok", route, `developer.telegram_test_${route}`]);
        assert.deepEqual(mock.store.monitor.telegram.lastSuccess, { at: new Date(mock.clock.now()).toISOString(), route });
      }
      mock.api.controls.set("telegramOutcome", "fail");
      const failed = await mock.api.developer.runAction("test-telegram");
      assert.equal(failed.ok, false);
      const row = lastAudit(mock);
      assert.deepEqual([row.action, row.outcome, (row.meta?.i18n as { key?: unknown }).key], ["developer.telegram_test", "failed", "developer.telegram_test_failed"]);
      assert.deepEqual(mock.store.monitor.telegram.lastFailure, { at: new Date(mock.clock.now()).toISOString(), error: "timeout" });
    });
  });

  describe("check-availability (93-sync-developer §3.3.2)", () => {
    it("refuses without a journal row when switched off or while a check is running", async () => {
      const mock = await developerMock();
      const before = mock.store.auditLogs.count();
      mock.api.controls.set("availabilityEnabled", false);
      assert.equal((await mock.api.developer.runAction("check-availability")).ok, false);
      mock.api.controls.set("availabilityEnabled", true);
      mock.ctx.jobs.schedule("availabilityCheck", AVAILABILITY_CHECK_REF, MINUTE_MS);
      assert.equal((await mock.api.developer.runAction("check-availability")).ok, false);
      assert.equal(mock.store.auditLogs.count(), before);
    });

    it("answers with the nodes by country and writes the row: ok only when the site is UP", async () => {
      const mock = await developerMock();
      const cases = [
        ["up", true, "UP", "Сайт открылся с 35 из 35 узлов: Россия 13/13, за границей 22/22.", [35, 35, 13, 13, 22, 22], "check-host: 20 из 20 · Globalping: 15 из 15"],
        ["degraded", false, "DEGRADED", "Сайт открылся с 30 из 35 узлов: Россия 8/13, за границей 22/22.", [30, 35, 8, 13, 22, 22], "check-host: 20 из 20 · Globalping: 10 из 15"],
        ["down", false, "DOWN", "Сайт открылся с 3 из 35 узлов: Россия 1/13, за границей 2/22.", [3, 35, 1, 13, 2, 22], "check-host: 2 из 20 · Globalping: 1 из 15"],
        // One source is silent: the verdict is that of the other, and the silence is no alarm (owner 23.12.2026).
        ["oneSilent", true, "UP", "Сайт открылся с 15 из 15 узлов: Россия 8/8, за границей 7/7.", [15, 15, 8, 8, 7, 7], "check-host: нет ответа (узлы не вернули результатов) · Globalping: 15 из 15"],
      ] as const;
      for (const [outcome, ok, status, message, [okCount, total, ruOk, ruTotal, abroadOk, abroadTotal], sources] of cases) {
        mock.api.controls.set("availabilityOutcome", outcome);
        const before = mock.store.auditLogs.count();
        assert.deepEqual(await mock.api.developer.runAction("check-availability"), { ok, message }, outcome);
        assert.equal(mock.store.auditLogs.count(), before + 1);
        const row = lastAudit(mock);
        assert.deepEqual(
          [row.category, row.action, row.outcome, row.actorId, row.summary],
          ["DATA", "developer.availability_check", ok ? "ok" : "failed", "usr_dev", message],
          outcome,
        );
        assert.deepEqual(row.meta, {
          status,
          reportUrl: null,
          sources,
          i18n: { key: "developer.availability_check", params: { ok: okCount, total, ruOk, ruTotal, abroadOk, abroadTotal } },
        });
        // The manual check is the monitor's latest one.
        const latest = (await mock.api.developer.getServerMonitor()).availability.latest;
        assert.deepEqual([latest?.status, latest?.okCount, latest?.totalCount, latest?.at], [status, okCount, total, new Date(mock.clock.now()).toISOString()]);
        assert.deepEqual(latest?.sources.map((source) => source.source), ["check-host", "globalping"]);
        assert.equal(sourcesLine(latest!.sources), sources);
        assert.equal(latest?.failures.length, total - okCount);
      }
    });

    it("names why a node failed: a timeout in Russia, an answer of the proxy abroad, one expired certificate", async () => {
      const mock = await developerMock();
      mock.api.controls.set("availabilityOutcome", "degraded");
      await mock.api.developer.runAction("check-availability");
      const degraded = (await mock.api.developer.getServerMonitor()).availability.latest!;
      // Home providers alone do not open the site: check-host has none of them and sees nothing.
      assert.ok(degraded.failures.every((failure) => failure.country === "ru" && failure.error === "connect ETIMEDOUT"));
      assert.equal(degraded.failures[0]?.node, "Kostroma, Rostelecom");
      mock.api.controls.set("availabilityOutcome", "down");
      await mock.api.developer.runAction("check-availability");
      const down = (await mock.api.developer.getServerMonitor()).availability.latest!;
      assert.deepEqual([...new Set(down.failures.map((failure) => failure.error))].sort(), [
        "Connection timed out", "HTTP 502", "connect ETIMEDOUT", "сертификат: certificate has expired",
      ]);
      assert.equal(down.failures.filter((failure) => failure.error.startsWith("сертификат")).length, 1);
    });

    it("writes a failed row with the reason of each source when neither gives a verdict", async () => {
      const mock = await developerMock();
      const reason = "check-host: HTTP 502; Globalping: ответило мало узлов: 4 из 15";
      mock.api.controls.set("availabilityOutcome", "unknown");
      const result = await mock.api.developer.runAction("check-availability");
      assert.deepEqual(result, { ok: false, message: `Проверка не удалась: ${reason}` });
      const row = lastAudit(mock);
      assert.deepEqual([row.action, row.outcome, row.summary], ["developer.availability_check", "failed", result.message]);
      assert.deepEqual(row.meta, { status: "UNKNOWN", i18n: { key: "developer.availability_check_failed", params: { reason } } });
      const latest = (await mock.api.developer.getServerMonitor()).availability.latest;
      assert.deepEqual([latest?.status, latest?.totalCount, latest?.error], ["UNKNOWN", 0, reason]);
      assert.deepEqual(latest?.sources.map((source) => [source.source, source.status]), [["check-host", "UNKNOWN"], ["globalping", "UNKNOWN"]]);
    });

    it("leaves no running check behind: a second check starts at once", async () => {
      const mock = await developerMock();
      await mock.api.developer.runAction("check-availability");
      assert.deepEqual(mock.ctx.jobs.pending(AVAILABILITY_CHECK_REF, "availabilityCheck"), []);
      assert.equal((await mock.api.developer.runAction("check-availability")).ok, true);
    });
  });

  describe("test-ai", () => {
    it("pings the main model alone when the other two are blank or the same, and records an AI row", async () => {
      const mock = await developerMock();
      await mock.api.developer.saveSettings({ aiShortlistModel: "", aiCheckModel: " gpt-6.1-sol " });
      const result = await mock.api.developer.runAction("test-ai");
      assert.deepEqual(result, { ok: true, message: `Модель отвечает: gpt-6.1-sol · ${MOCK_AI_PING_MS} мс.` });

      const row = lastAudit(mock);
      assert.deepEqual([row.category, row.action, row.outcome, row.actorId], ["AI", "developer.ai_ping", "ok", "usr_dev"]);
      assert.deepEqual(row.meta, {
        model: "gpt-6.1-sol", elapsedMs: MOCK_AI_PING_MS, mode: "reasoning", i18n: { key: "developer.ai_ping", params: { model: "gpt-6.1-sol", elapsedMs: MOCK_AI_PING_MS } },
      });
      // The ping is not a priced call: no tokens, no cost.
      assert.deepEqual([row.inputTokens, row.outputTokens, row.costRub, row.error], [null, null, null, null]);

      mock.setLocale("en");
      assert.equal((await mock.api.developer.runAction("test-ai")).message, `The model responds: gpt-6.1-sol · ${MOCK_AI_PING_MS} ms.`);
      await mock.api.developer.saveSettings({ aiModel: "openai/gpt-4o", aiCheckModel: "" });
      await mock.api.developer.runAction("test-ai");
      assert.equal(lastAudit(mock).meta?.mode, "classic");
      // The same model twice is pinged once.
      mock.setLocale("ru");
      await mock.api.developer.saveSettings({ aiModel: "gpt-6.1-sol", aiShortlistModel: " gpt-6.1-sol " });
      assert.equal((await mock.api.developer.runAction("test-ai")).message, `Модель отвечает: gpt-6.1-sol · ${MOCK_AI_PING_MS} мс.`);
    });

    it("pings the models of the checks and of the shortlist too, once each (95-sync-developer C6)", async () => {
      const mock = await developerMock();
      const all = await mock.api.developer.runAction("test-ai");
      assert.deepEqual(all, {
        ok: true,
        message: `Модели отвечают, мс: gpt-6.1-sol — ${MOCK_AI_PING_MS}, gpt-6.2-sol — ${MOCK_CHECK_PING_MS}, gpt-6-luna — ${MOCK_SHORTLIST_PING_MS}.`,
      });
      const row = lastAudit(mock);
      assert.deepEqual([row.category, row.action, row.outcome, (row.meta?.i18n as { key: string }).key], ["AI", "developer.ai_ping", "ok", "developer.ai_ping_all"]);
      assert.deepEqual(row.meta?.main, { model: "gpt-6.1-sol", elapsedMs: MOCK_AI_PING_MS, mode: "reasoning" });
      assert.deepEqual((row.meta?.others as { model: string }[]).map((entry) => entry.model), ["gpt-6.2-sol", "gpt-6-luna"]);

      // One model for both jobs is asked once.
      await mock.api.developer.saveSettings({ aiShortlistModel: "gpt-6.2-sol" });
      assert.equal(
        (await mock.api.developer.runAction("test-ai")).message,
        `Модели отвечают, мс: gpt-6.1-sol — ${MOCK_AI_PING_MS}, gpt-6.2-sol — ${MOCK_CHECK_PING_MS}.`,
      );
    });

    it("a model that does not answer fails the test; the one of the checks is said first", async () => {
      const mock = await developerMock();
      const reasonOf = (model: string) => `HTTP 404 {"error":{"message":"The model \`${model}\` does not exist"}}`;
      const keyOf = () => (lastAudit(mock).meta?.i18n as { key: string }).key;

      await mock.api.developer.saveSettings({ aiShortlistModel: "luna-x" });
      const shortlist = await mock.api.developer.runAction("test-ai");
      assert.equal(shortlist.ok, false);
      assert.ok(shortlist.message.includes(reasonOf("luna-x")), shortlist.message);
      assert.deepEqual([lastAudit(mock).outcome, keyOf()], ["failed", "developer.ai_ping_shortlist_failed"]);
      assert.deepEqual((lastAudit(mock).meta?.others as unknown[])[1], { model: "luna-x", status: 404 });

      // Both fail: without the check model no check works, the selection falls back to the main one.
      await mock.api.developer.saveSettings({ aiCheckModel: "check-x" });
      const check = await mock.api.developer.runAction("test-ai");
      assert.ok(check.message.includes(reasonOf("check-x")) && !check.message.includes("luna-x"), check.message);
      assert.equal(keyOf(), "developer.ai_ping_check_failed");
    });

    it("answers ok: false without a journal row when the AI is off or no model is set", async () => {
      const mock = await developerMock();
      await mock.api.developer.saveSettings({ aiEnabled: false });
      const before = mock.store.auditLogs.count();
      assert.deepEqual(await mock.api.developer.runAction("test-ai"), { ok: false, message: RU.aiDisabled });

      await mock.api.developer.saveSettings({ aiEnabled: true, aiModel: "   " });
      mock.setLocale("en");
      assert.deepEqual(await mock.api.developer.runAction("test-ai"), { ok: false, message: EN.aiDisabled });
      assert.equal(auditRows(mock, "developer.ai_ping").length, 0);
      // Only the settings save in between was recorded.
      assert.equal(mock.store.auditLogs.count(), before + 1);
    });

    it("reports a model the provider does not serve as a failed AI row", async () => {
      const mock = await developerMock();
      await mock.api.developer.saveSettings({ aiModel: "sol-9" });
      const result = await mock.api.developer.runAction("test-ai");
      const reason = 'HTTP 404 {"error":{"message":"The model `sol-9` does not exist"}}';
      assert.deepEqual(result, { ok: false, message: `Модель недоступна: ${reason}.` });

      const row = lastAudit(mock);
      assert.deepEqual([row.category, row.action, row.outcome, row.summary], ["AI", "developer.ai_ping", "failed", `Модель недоступна: ${reason}.`]);
      assert.deepEqual(row.meta, { model: "sol-9", status: 404, i18n: { key: "developer.ai_ping_failed", params: { reason } } });

      // The failed row is what the "only errors" filter of the journal shows first.
      const failed = await mock.api.developer.getJournal({ outcome: "failed" });
      assert.deepEqual([failed.entries[0]!.action, failed.entries[0]!.outcome, failed.entries[0]!.category], ["developer.ai_ping", "failed", "AI"]);
      mock.setLocale("en");
      assert.equal((await mock.api.developer.runAction("test-ai")).message, `The model is unavailable: ${reason}.`);
    });
  });

  describe("run-retention", () => {
    it("deletes nothing while auto-delete is off, but stamps the run", async () => {
      const mock = await developerMock();
      mock.clock.advance(90 * MINUTE_MS);
      const before = { files: mock.store.files.count(), photos: mock.store.homeworkPhotos.count() };
      const result = await mock.api.developer.runAction("run-retention");
      assert.deepEqual(result, { ok: true, message: "Автоудаление выполнено: снято ссылок на фото — 0, удалено файлов — 0." });
      assert.deepEqual({ files: mock.store.files.count(), photos: mock.store.homeworkPhotos.count() }, before);

      const row = lastAudit(mock);
      assert.deepEqual([row.category, row.action, row.outcome, row.actorId], ["DATA", "developer.retention_run", "ok", "usr_dev"]);
      assert.deepEqual(row.meta, { submissionPhotos: 0, checkPhotos: 0, lessonPhotos: 0, files: 0, i18n: { key: "developer.retention_run", params: { photos: 0, files: 0 } } });

      const stats = (await mock.api.developer.getPanel()).stats;
      assert.equal(stats.lastRetentionAt, new Date(T0 + 90 * MINUTE_MS).toISOString());
    });

    it("removes expired photo links of homeworks, checks and lessons and the files nothing uses", async () => {
      const removed: string[] = [];
      const mock = await developerMock({ onFileRemoved: (fileId) => removed.push(fileId) });
      await mock.api.developer.saveSettings({ photoRetentionDays: 1 }, { confirmedRetentionDays: 1 });
      const cutoff = new Date(T0 - DAY_MS).toISOString();
      const store = mock.store;

      const expired = {
        attached: store.homeworkPhotos.filter((photo) => photo.createdAt < cutoff),
        snapshots: store.homeworkCheckPhotos.filter((photo) => store.homeworkChecks.get(photo.checkId)!.createdAt < cutoff),
        lesson: store.submissionPhotos.filter((photo) => store.submissions.get(photo.submissionId)!.submittedAt < cutoff),
      };
      const kept = {
        attached: store.homeworkPhotos.count() - expired.attached.length,
        snapshots: store.homeworkCheckPhotos.count() - expired.snapshots.length,
        lesson: store.submissionPhotos.count() - expired.lesson.length,
      };
      // The dataset has both kinds in every table, otherwise the test would prove nothing.
      for (const rows of Object.values(expired)) assert.ok(rows.length > 0);
      for (const count of Object.values(kept)) assert.ok(count > 0);
      const filesBefore = store.files.count();
      const topicFileIds = store.topics.all().flatMap((topic) => [topic.theoryFileId, topic.homeworkFileId, topic.answersFileId]).filter((id): id is string => id !== null);

      // While there is something to delete the first call only asks: nothing is gone, no row, no stamp of a run.
      const rowsBefore = store.auditLogs.count();
      const asked = await mock.api.developer.runAction("run-retention");
      assert.deepEqual([asked.ok, asked.message, asked.retention?.days, asked.retention?.previousDays], [false, "", 1, null]);
      assert.deepEqual([store.files.count(), store.auditLogs.count()], [filesBefore, rowsBefore]);
      assert.deepEqual((await mock.api.developer.runAction("run-retention", { confirmedRetentionDays: 2 })).retention, asked.retention);

      const result = await mock.api.developer.runAction("run-retention", { confirmedRetentionDays: 1 });
      const files = filesBefore - store.files.count();
      assert.ok(files > 0);
      // The question counted FILES nothing younger uses — exactly the ones that went.
      assert.equal(asked.retention?.photos, files);
      // The message counts links: homework photos, their check snapshots and lesson photos.
      const photos = expired.attached.length + expired.snapshots.length + expired.lesson.length;
      assert.deepEqual(result, { ok: true, message: `Автоудаление выполнено: снято ссылок на фото — ${photos}, удалено файлов — ${files}.` });
      assert.deepEqual(lastAudit(mock).meta, {
        submissionPhotos: expired.attached.length,
        checkPhotos: expired.snapshots.length,
        lessonPhotos: expired.lesson.length,
        files,
        i18n: { key: "developer.retention_run", params: { photos, files } },
      });

      assert.deepEqual([store.homeworkPhotos.count(), store.homeworkCheckPhotos.count(), store.submissionPhotos.count()], [kept.attached, kept.snapshots, kept.lesson]);
      assert.equal(store.homeworkPhotos.some((photo) => photo.createdAt < cutoff), false);
      // A file goes only when no remaining row points at it; topic files are never touched.
      const stillUsed = new Set([...store.homeworkPhotos.all(), ...store.homeworkCheckPhotos.all(), ...store.submissionPhotos.all()].map((photo) => photo.fileId));
      for (const photo of [...expired.attached, ...expired.snapshots, ...expired.lesson]) {
        assert.equal(store.files.has(photo.fileId), stillUsed.has(photo.fileId), photo.fileId);
      }
      for (const fileId of topicFileIds) assert.ok(store.files.has(fileId));
      assert.equal(removed.length, files);
      assert.equal((await mock.api.developer.getPanel()).stats.filesCount, filesBefore - files);

      // A second run finds nothing.
      mock.setLocale("en");
      assert.equal((await mock.api.developer.runAction("run-retention")).message, "Auto-deletion done: photo links removed — 0, files deleted — 0.");
    });

    it("keeps a photo that is exactly as old as the retention period", async () => {
      const mock = await developerMock();
      await mock.api.developer.saveSettings({ photoRetentionDays: 3650 }, { confirmedRetentionDays: 3650 });
      const cutoff = T0 - 3650 * DAY_MS;
      const sample = mock.store.files.get(mock.store.homeworkPhotos.all()[0]!.fileId)!;
      for (const [id, createdAt] of [["edge", cutoff], ["old", cutoff - 1]] as const) {
        mock.store.files.insert({ ...sample, id: `file_test_${id}` });
        mock.store.homeworkPhotos.insert({ id: `hwp_test_${id}`, assignmentId: "hw_ilya_later", fileId: `file_test_${id}`, createdAt: new Date(createdAt).toISOString() });
      }
      assert.deepEqual((await mock.api.developer.runAction("run-retention")).retention, { photos: 1, days: 3650, previousDays: null });
      const result = await mock.api.developer.runAction("run-retention", { confirmedRetentionDays: 3650 });
      assert.equal(result.message, "Автоудаление выполнено: снято ссылок на фото — 1, удалено файлов — 1.");
      assert.deepEqual([mock.store.homeworkPhotos.has("hwp_test_edge"), mock.store.files.has("file_test_edge")], [true, true]);
      assert.deepEqual([mock.store.homeworkPhotos.has("hwp_test_old"), mock.store.files.has("file_test_old")], [false, false]);
    });

    it("counts a file used twice once, and not at all while one use is young", async () => {
      const mock = await developerMock();
      await mock.api.developer.saveSettings({ photoRetentionDays: 3650 }, { confirmedRetentionDays: 3650 });
      const old = new Date(T0 - 3651 * DAY_MS).toISOString();
      const sample = mock.store.files.get(mock.store.homeworkPhotos.all()[0]!.fileId)!;
      const link = (id: string, fileId: string, createdAt: string) => mock.store.homeworkPhotos.insert({ id, assignmentId: "hw_ilya_later", fileId, createdAt });
      for (const fileId of ["file_test_twice", "file_test_young"]) mock.store.files.insert({ ...sample, id: fileId });
      link("hwp_test_1", "file_test_twice", old);
      link("hwp_test_2", "file_test_twice", old);
      link("hwp_test_3", "file_test_young", old);
      link("hwp_test_4", "file_test_young", TEST_T0);
      assert.equal((await mock.api.developer.runAction("run-retention")).retention?.photos, 1);
      const result = await mock.api.developer.runAction("run-retention", { confirmedRetentionDays: 3650 });
      // Three old links go, one file with them.
      assert.equal(result.message, "Автоудаление выполнено: снято ссылок на фото — 3, удалено файлов — 1.");
      assert.equal(mock.store.files.has("file_test_young"), true);
    });
  });

  describe("reset-ai-budget", () => {
    it("clears all four daily budgets and nothing else", async () => {
      const mock = await developerMock();
      for (const scope of ["api:homework-checks:global", "api:lesson-checks:global", "api:ai-plans:global", "api:ai-portraits:global"]) mock.api.controls.exhaust(scope, "global");
      // The per-student hourly bucket is a different scope.
      mock.api.controls.exhaust("api:homework-checks", "usr_ilya");
      const before = await mock.api.developer.getPanel();
      assert.deepEqual(before.aiBudgets.map((budget) => budget.used), [300, 300, 300, 150]);

      const result = await mock.api.developer.runAction("reset-ai-budget");
      assert.deepEqual(result, { ok: true, message: RU.budgetReset });
      const row = lastAudit(mock);
      assert.deepEqual([row.category, row.action, row.outcome, row.actorId, row.summary], ["DATA", "developer.ai_budget_reset", "ok", "usr_dev", RU.budgetReset]);

      const after = await mock.api.developer.getPanel();
      assert.deepEqual(after.aiBudgets.map((budget) => budget.used), [0, 0, 0, 0]);
      assert.equal(mock.ctx.limits.check("api:homework-checks", "usr_ilya").allowed, false);
      assert.deepEqual(mock.ctx.limits.consumeBudget("api:homework-checks:global"), { allowed: true, remaining: 299, retryAfterMs: 0, resetAt: Date.parse(after.aiBudgets[0]!.resetAt) });

      mock.setLocale("en");
      assert.equal((await mock.api.developer.runAction("reset-ai-budget")).message, EN.budgetReset);
    });

    it("clears the personal daily shares of everybody (16446ad)", async () => {
      const mock = await developerMock();
      const drain = (take: () => "ok" | "limit") => {
        for (let index = 0; index < 1000; index += 1) if (take() === "limit") return;
        assert.fail("the personal share never ended");
      };
      drain(() => mock.ctx.limits.takeStudentAiSlot("homework", "usr_ilya"));
      drain(() => mock.ctx.limits.takeStudentAiSlot("lesson", "usr_artem"));
      drain(() => mock.ctx.limits.takeTeacherPlanSlots("usr_anna", 10));
      await mock.api.developer.runAction("reset-ai-budget");
      assert.deepEqual(
        [mock.ctx.limits.takeStudentAiSlot("homework", "usr_ilya"), mock.ctx.limits.takeStudentAiSlot("lesson", "usr_artem"), mock.ctx.limits.takeTeacherPlanSlots("usr_anna", 10)],
        ["ok", "ok", "ok"],
      );
    });
  });

  describe("reset-ai-budget with the student member", () => {
    it("reopens homework checks for the students; the bucket counts attempts", async () => {
      const mock = createTestMock();
      mock.api.controls.exhaust("api:homework-checks:global", "global");
      await mock.signIn("polina@example.com");
      // `hw_polina_limit` has photos attached and no check running.
      const refused = await rejects(mock.api.studentWork.startHomeworkCheck("hw_polina_limit"), "rateLimited", 429);
      // Until 00:00 UTC — the fixed window, 15 hours after the seed moment.
      assert.equal(refused.retryAfterSeconds, 15 * 3600);

      await mock.signIn(DEVELOPER);
      const exhausted = await mock.api.developer.getPanel();
      // The refused attempt stays in the bucket.
      assert.equal(exhausted.aiBudgets[0]!.used, 301);
      assert.equal((await mock.api.developer.runAction("reset-ai-budget")).ok, true);

      await mock.signIn("polina@example.com");
      const started = await mock.api.studentWork.startHomeworkCheck("hw_polina_limit");
      assert.equal(started.check.status, "PENDING");

      await mock.signIn(DEVELOPER);
      const after = await mock.api.developer.getPanel();
      assert.equal(after.aiBudgets[0]!.used, 1);
      assert.equal(after.stats.queueLength, exhausted.stats.queueLength + 1);
    });
  });

  describe("unfreeze-checks", () => {
    it("fails PENDING and CHECKING homework checks and lesson submissions older than 15 minutes, strictly", async () => {
      const mock = await developerMock();
      const store = mock.store;
      const running = store.homeworkChecks.get("chk_artem_running_1")!;
      assert.deepEqual([running.status, running.createdAt], ["CHECKING", new Date(T0 - 20_000).toISOString()]);
      assert.ok(store.jobs.by("refId", running.id).length > 0);
      // The seeded lesson submissions in flight are made fresh for the whole test; one is aged below.
      const inFlight = store.submissions.filter((row) => row.status === "PENDING" || row.status === "CHECKING");
      assert.ok(inFlight.length >= 2);
      for (const row of inFlight) store.submissions.update(row.id, { submittedAt: new Date(T0 + 10 * MINUTE_MS).toISOString() });

      // Nothing is stale at the seed moment.
      assert.deepEqual(await mock.api.developer.runAction("unfreeze-checks"), { ok: true, message: "Зависших проверок снято: 0." });
      assert.deepEqual(lastAudit(mock).meta, { count: 0, homework: 0, lesson: 0, i18n: { key: "developer.checks_unfrozen", params: { count: 0 } } });

      // Exactly 15 minutes old is not "older than 15 minutes".
      mock.clock.set(Date.parse(running.createdAt) + STALE_CHECK_UNFREEZE_MS);
      assert.equal((await mock.api.developer.runAction("unfreeze-checks")).message, "Зависших проверок снято: 0.");
      assert.equal(store.homeworkChecks.get(running.id)!.status, "CHECKING");

      mock.clock.advance(1);
      const now = mock.ctx.nowIso();
      // Older than the term, but its next step is still to come: it waits, it does not hang (875fb96).
      assert.equal((await mock.api.developer.runAction("unfreeze-checks")).message, "Зависших проверок снято: 0.");
      // The steps of the running check and of the aged submission below are lost, as after a restart of the process.
      mock.ctx.jobs.cancel(running.id);
      store.homeworkChecks.insert({ id: "chk_test_stale", assignmentId: "hw_ilya_later", status: "PENDING", activeSlot: 1, modelUsed: null, error: null, createdAt: new Date(mock.clock.now() - 16 * MINUTE_MS).toISOString(), checkedAt: null });
      store.homeworkChecks.insert({ id: "chk_test_fresh", assignmentId: "hw_ilya_done", status: "PENDING", activeSlot: 1, modelUsed: null, error: null, createdAt: new Date(mock.clock.now() - 5 * MINUTE_MS).toISOString(), checkedAt: null });
      mock.ctx.limits.consumeBudget("api:homework-checks:global", 5);
      const finished = store.homeworkChecks.filter((check) => check.status === "DONE" || check.status === "FAILED").map((check) => ({ ...check }));
      // One lesson submission hangs for 20 minutes, the others are fresh.
      const staleSubmission = inFlight[0]!;
      store.submissions.update(staleSubmission.id, { submittedAt: new Date(mock.clock.now() - 20 * MINUTE_MS).toISOString() });
      mock.ctx.jobs.cancel(staleSubmission.id);
      const freshSubmissions = store.submissions
        .filter((row) => (row.status === "PENDING" || row.status === "CHECKING") && row.id !== staleSubmission.id)
        .map((row) => ({ ...row }));
      assert.ok(freshSubmissions.every((row) => Date.parse(row.submittedAt) >= mock.clock.now() - STALE_CHECK_UNFREEZE_MS));

      const result = await mock.api.developer.runAction("unfreeze-checks");
      assert.deepEqual(result, { ok: true, message: "Зависших проверок снято: 3." });
      const cleared = store.submissions.get(staleSubmission.id)!;
      assert.deepEqual([cleared.status, cleared.activeSlot, cleared.error, cleared.checkedAt], ["FAILED", null, UNFROZEN_CHECK_ERROR, now]);
      assert.equal(store.jobs.by("refId", staleSubmission.id).length, 0);
      for (const id of [running.id, "chk_test_stale"]) {
        const check = store.homeworkChecks.get(id)!;
        assert.deepEqual([check.status, check.activeSlot, check.error, check.checkedAt], ["FAILED", null, UNFROZEN_CHECK_ERROR, now], id);
        // The deferred transitions of a cleared check never run.
        assert.equal(store.jobs.by("refId", id).length, 0);
        assert.equal(store.rowScripts.has(id), false);
      }
      assert.equal(UNFROZEN_CHECK_ERROR, "Проверка снята разработчиком как зависшая. Запустите её заново.");
      assert.deepEqual([store.homeworkChecks.get("chk_test_fresh")!.status, store.homeworkChecks.get("chk_test_fresh")!.activeSlot], ["PENDING", 1]);
      // Finished checks and fresh lesson submissions are not touched.
      for (const check of finished) assert.deepEqual(store.homeworkChecks.get(check.id), check);
      for (const row of freshSubmissions) assert.deepEqual(store.submissions.get(row.id), row);
      // No budget slot is given back.
      assert.equal((await mock.api.developer.getPanel()).aiBudgets[0]!.used, 5);

      const row = auditRows(mock, "developer.checks_unfrozen").at(-1)!;
      assert.deepEqual([row.category, row.outcome, row.actorId, row.summary], ["DATA", "ok", "usr_dev", "Зависших проверок снято: 3."]);
      assert.deepEqual(row.meta, { count: 3, homework: 2, lesson: 1, i18n: { key: "developer.checks_unfrozen", params: { count: 3 } } });

      // The assignment is free for a new check: the active slot is released.
      assert.equal(mock.ctx.q.activeHomeworkCheck("hw_ilya_later"), undefined);
      mock.setLocale("en");
      assert.equal((await mock.api.developer.runAction("unfreeze-checks")).message, "Stuck checks cleared: 0.");
    });
  });

  describe("flush-caches", () => {
    it("only records the action", async () => {
      const mock = await developerMock();
      const snapshot = () => JSON.stringify({ ...mock.store.snapshot().tables, auditLogs: [], sessions: [] });
      const before = snapshot();
      assert.deepEqual(await mock.api.developer.runAction("flush-caches"), { ok: true, message: RU.cachesFlushed });
      assert.equal(snapshot(), before);
      const row = lastAudit(mock);
      assert.deepEqual([row.category, row.action, row.outcome, row.actorId, row.summary], ["DATA", "developer.caches_flushed", "ok", "usr_dev", RU.cachesFlushed]);
      mock.setLocale("en");
      assert.equal((await mock.api.developer.runAction("flush-caches")).message, EN.cachesFlushed);
    });
  });
});

// ───────────────────────────── broadcast ─────────────────────────────

describe("developer.broadcast", () => {
  const broadcasts = (mock: TestMock, title: string) => mock.store.notifications.filter((row) => row.type === "broadcast" && row.title === title);

  it("sends one notification to every student, as typed, without a realtime event", async () => {
    const mock = await developerMock();
    const events: RealtimeEvent[] = [];
    // A developer's stream receives every event the backend publishes.
    const unsubscribe = mock.api.shell.subscribeRealtime((event) => events.push(event));
    await settle();
    mock.clock.advance(5 * MINUTE_MS);

    const result = await mock.api.developer.broadcast({ title: "  Завтра занятия не будет  ", body: " Перенос на пятницу ", toAll: true, recipientIds: ["usr_anna"] });
    // The message names the notification (93-sync-developer C2: `broadcast_sent_titled`).
    const sent = "Уведомление «Завтра занятия не будет» отправлено ученикам: 15.";
    assert.deepEqual(result, { ok: true, message: sent, count: 15 });

    const rows = broadcasts(mock, "Завтра занятия не будет");
    assert.equal(rows.length, 15);
    assert.deepEqual(rows.map((row) => row.userId).sort(), mock.store.users.by("role", "STUDENT").map((user) => user.id).sort());
    for (const row of rows) {
      assert.deepEqual(
        { body: row.body, href: row.href, params: row.params, readAt: row.readAt, createdAt: row.createdAt },
        { body: "Перенос на пятницу", href: null, params: null, readAt: null, createdAt: new Date(T0 + 5 * MINUTE_MS).toISOString() },
      );
    }

    const audit = lastAudit(mock);
    assert.deepEqual([audit.category, audit.action, audit.outcome, audit.actorId, audit.summary], ["DATA", "developer.broadcast_sent", "ok", "usr_dev", sent]);
    assert.deepEqual(audit.meta, {
      recipients: 15,
      toAll: true,
      title: "Завтра занятия не будет",
      i18n: { key: "developer.broadcast_sent_titled", params: { count: 15, title: "Завтра занятия не будет" } },
    });
    // «Всем»: no list of names — the text already has the number.
    assert.deepEqual([audit.targetType, audit.targetLabel], [null, null]);

    await settle();
    assert.deepEqual(events, []);
    unsubscribe();

    // A student sees it in the bell at the next read — untranslated, with no target.
    await mock.signIn(ILYA);
    mock.setLocale("en");
    const bell = await mock.api.shell.listNotifications();
    const item = bell.notifications[0]!;
    assert.deepEqual(
      { type: item.type, title: item.title, body: item.body, target: item.target, href: item.href, readAt: item.readAt },
      { type: "broadcast", title: "Завтра занятия не будет", body: "Перенос на пятницу", target: null, href: null, readAt: null },
    );
  });

  it("sends to the selected students only and drops ids that are not students", async () => {
    const mock = await developerMock();
    const unreadBefore = mock.store.notifications.count((row) => row.userId === "usr_ilya" && row.readAt === null);
    const result = await mock.api.developer.broadcast({ title: "Проверьте ДЗ", toAll: false, recipientIds: ["usr_ilya", " usr_maria ", "usr_ilya", "usr_anna", "usr_dev", "nobody", ""] });
    assert.deepEqual(result, { ok: true, message: "Уведомление «Проверьте ДЗ» отправлено ученикам: 2.", count: 2 });
    const rows = broadcasts(mock, "Проверьте ДЗ");
    assert.deepEqual(rows.map((row) => row.userId).sort(), ["usr_ilya", "usr_maria"]);
    // An empty body is stored as null.
    assert.deepEqual(rows.map((row) => row.body), [null, null]);
    assert.equal(mock.store.notifications.count((row) => row.userId === "usr_ilya" && row.readAt === null), unreadBefore + 1);
    const picked = lastAudit(mock);
    assert.deepEqual(picked.meta, {
      recipients: 2,
      toAll: false,
      title: "Проверьте ДЗ",
      i18n: { key: "developer.broadcast_sent_titled", params: { count: 2, title: "Проверьте ДЗ" } },
    });
    // Who got it is the row's object, so the journal's people search finds the send by a recipient's name.
    assert.deepEqual([picked.targetType, picked.targetId, picked.targetLabel], ["User", null, "Илья Смирнов, Мария Волкова"]);
    const found = await mock.api.developer.getJournal({ q: "Волкова" });
    assert.ok(found.entries.some((entry) => entry.id === picked.id));

    // More than five names are cut: «… +N» (`auditNamesLabel`).
    const students = mock.store.users.by("role", "STUDENT").map((user) => user.id);
    await mock.api.developer.broadcast({ title: "Семерым", toAll: false, recipientIds: students.slice(0, 7) });
    assert.match(lastAudit(mock).targetLabel ?? "", /^([^,]+, ){4}[^,]+ \+2$/);

    // Only non-students selected: still a successful send to nobody, like the site.
    mock.setLocale("en");
    const nobody = await mock.api.developer.broadcast({ title: "Staff only", body: "   ", toAll: false, recipientIds: ["usr_anna", "usr_dev"] });
    assert.deepEqual(nobody, { ok: true, message: "Notification “Staff only” sent to students: 0.", count: 0 });
    assert.equal(broadcasts(mock, "Staff only").length, 0);
    assert.equal(lastAudit(mock).action, "developer.broadcast_sent");
  });

  it("refuses an empty title or an empty selection with ok: false and no journal row", async () => {
    const mock = await developerMock();
    const before = { audit: mock.store.auditLogs.count(), notifications: mock.store.notifications.count() };
    const loose = mock.api.developer.broadcast as (input: unknown) => ReturnType<typeof mock.api.developer.broadcast>;
    const invalid: unknown[] = [
      { title: "", toAll: true },
      { title: "    ", body: "текст", toAll: true },
      { title: "Заголовок", toAll: false },
      { title: "Заголовок", toAll: false, recipientIds: [] },
      { title: "Заголовок", toAll: false, recipientIds: ["", "  "] },
      // Only a real `true` means "all students".
      { title: "Заголовок", toAll: "on" },
      { title: 42, toAll: true },
      {},
      null,
    ];
    for (const input of invalid) {
      assert.deepEqual(await loose(input), { ok: false, message: RU.broadcastInvalid }, JSON.stringify(input));
    }
    mock.setLocale("en");
    assert.deepEqual(await mock.api.developer.broadcast({ title: "", toAll: true }), { ok: false, message: EN.broadcastInvalid });
    assert.deepEqual({ audit: mock.store.auditLogs.count(), notifications: mock.store.notifications.count() }, before);
  });

  it("cuts the title to 120 and the body to 300 characters", async () => {
    const mock = await developerMock();
    assert.deepEqual(LIMITS.broadcast, { titleMinLength: 1, titleMaxLength: 120, bodyMaxLength: 300 });

    await mock.api.developer.broadcast({ title: "т".repeat(120), body: "б".repeat(300), toAll: false, recipientIds: ["usr_ilya"] });
    const exact = broadcasts(mock, "т".repeat(120));
    assert.equal(exact.length, 1);
    assert.equal(exact[0]!.body, "б".repeat(300));

    await mock.api.developer.broadcast({ title: `${"з".repeat(120)}хвост`, body: `${"д".repeat(300)}хвост`, toAll: false, recipientIds: ["usr_maria"] });
    const cut = broadcasts(mock, "з".repeat(120));
    assert.equal(cut.length, 1);
    assert.equal(cut[0]!.body, "д".repeat(300));
    assert.equal(lastAudit(mock).meta?.title, "з".repeat(120));

    // One character is enough.
    assert.equal((await mock.api.developer.broadcast({ title: "!", toAll: false, recipientIds: ["usr_ilya"] })).count, 1);
  });
});

// ───────────────────────────── getJournal ─────────────────────────────

const ENTRY_KEYS = [
  "action", "actionLabel", "actorId", "actorName", "actorRole", "category", "clientIp", "costRub", "createdAt", "durationMs", "error", "id",
  "inputTokens", "meta", "model", "outcome", "outputTokens", "planner", "progressRef", "progressTarget", "summary", "targetLabel", "targetType",
];

describe("developer.getJournal", () => {
  const within = (mock: TestMock, days: number) => mock.store.auditLogs.filter((row) => days === 0 || row.createdAt >= new Date(mock.clock.now() - days * DAY_MS).toISOString());

  /** Every row of a query (the seeded journal is far below the 500 cap). */
  async function allEntries(mock: TestMock, query: Parameters<TestMock["api"]["developer"]["getJournal"]>[0]): Promise<JournalEntry[]> {
    const feed = await mock.api.developer.getJournal({ ...query, show: 500 });
    assert.equal(feed.entries.length, feed.total);
    return feed.entries;
  }

  it("lists the last week by default, newest first, the first 50", async () => {
    const mock = await developerMock();
    const journal = await mock.api.developer.getJournal({});
    const expected = within(mock, 7);

    assert.deepEqual(Object.keys(journal).sort(), ["actorName", "entries", "filters", "nextShow", "retentionDays", "show", "total"]);
    // The seeded week is a little longer than one portion.
    assert.deepEqual([journal.total, journal.show, journal.nextShow, journal.retentionDays, journal.actorName], [expected.length, 50, 100, AUDIT_RETENTION_DAYS, null]);
    assert.deepEqual(journal.filters, { query: null, sections: [], category: null, actorId: null, actionQuery: null, outcome: null, days: 7 });
    assert.equal(AUDIT_RETENTION_DAYS, 90);
    assert.ok(expected.length > 50 && expected.length < mock.store.auditLogs.count());
    assert.equal(journal.entries.length, 50);
    const all = await mock.api.developer.getJournal({ show: 100 });
    assert.deepEqual([all.nextShow, all.entries.slice(0, 50)], [null, journal.entries]);
    assert.deepEqual(all.entries.map((entry) => entry.id).sort(), expected.map((row) => row.id).sort());
    for (let index = 1; index < journal.entries.length; index += 1) {
      assert.ok(journal.entries[index - 1]!.createdAt >= journal.entries[index]!.createdAt);
    }
    // The newest row is the developer's own sign-in.
    const top = journal.entries[0]!;
    assert.deepEqual(Object.keys(top).sort(), ENTRY_KEYS);
    assert.deepEqual(top, {
      id: top.id, createdAt: TEST_T0, category: "AUTH", action: "auth.login", actionLabel: "Вход в систему", outcome: "ok",
      actorId: "usr_dev", actorName: "Разработчик ШБЗ", actorRole: "DEVELOPER", targetType: top.targetType, targetLabel: top.targetLabel,
      progressTarget: null, summary: "Вход в систему", progressRef: null, meta: { i18n: { key: "auth.login" } }, error: null,
      model: null, durationMs: null, clientIp: top.clientIp, inputTokens: null, outputTokens: null, costRub: null, planner: null,
    });
  });

  it("searches people only: name or login of the actor, the target or the summary, and rows about a matching account", async () => {
    const mock = await developerMock();
    const all = mock.store.auditLogs.all();
    const ids = async (q: string) => (await allEntries(mock, { days: 0, q })).map((entry) => entry.id).sort();

    // Every row Anna wrote is found by her name, by her surname and by her login.
    const anna = all.filter((row) => row.actorId === "usr_anna").map((row) => row.id);
    assert.ok(anna.length > 5);
    for (const query of ["Анна", "петрова", "teacher@example", "fyyf"]) {
      const found = await ids(query);
      assert.ok(anna.every((id) => found.includes(id)), query);
    }
    // A row about a student's progress is found by the student's name through `meta.studentId`.
    mock.clock.advance(MINUTE_MS);
    const written = mock.ctx.progress.write({ source: "teacher", status: "GREEN", studentId: "usr_maria", homeworkNumberId: "num_118", actor: mock.store.users.get("usr_anna")! });
    const maria = await ids("волкова");
    const progressRow = mock.store.auditLogs.find((row) => row.meta?.eventId === written.event.id)!;
    assert.ok(maria.includes(progressRow.id));
    // The action code is not searched (owner decision 08.12.2026: no search by action or error text).
    assert.deepEqual(await ids("solution.check"), []);
    assert.deepEqual(await ids("lesson_plan"), []);
    const feed = await mock.api.developer.getJournal({ q: "  Анна  " });
    assert.equal(feed.filters.query, "Анна");
    // ≤ 100 characters.
    assert.equal((await mock.api.developer.getJournal({ q: "а".repeat(150) })).filters.query!.length, 100);
  });

  it("names the actor of the «Кто:» chip: the account, else a row's snapshot, else «…»", async () => {
    const mock = await developerMock();
    assert.equal((await mock.api.developer.getJournal({ days: 0, actor: "usr_anna" })).actorName, "Анна Петрова");
    const rowOfIgor = mock.store.auditLogs.find((row) => row.actorId === "usr_igor");
    assert.ok(rowOfIgor);
    mock.store.users.delete("usr_igor");
    assert.equal((await mock.api.developer.getJournal({ days: 0, actor: "usr_igor" })).actorName, rowOfIgor.actorName);
    assert.equal((await mock.api.developer.getJournal({ days: 0, actor: "usr_nobody" })).actorName, "…");
  });

  it("filters by category, actor, action substring and outcome", async () => {
    const mock = await developerMock();
    const all = mock.store.auditLogs.all();

    for (const category of ["AI", "DATA", "AUTH"] as const) {
      const entries = await allEntries(mock, { days: 0, category });
      assert.equal(entries.length, all.filter((row) => row.category === category).length);
      assert.ok(entries.length > 0 && entries.every((entry) => entry.category === category));
    }
    // Anything else is "no filter".
    const loose = mock.api.developer.getJournal as (query: Record<string, unknown>) => ReturnType<typeof mock.api.developer.getJournal>;
    for (const category of ["ai", "ALL", "", 7, null]) assert.equal((await loose({ days: 0, category })).total, all.length);

    const anna = await allEntries(mock, { days: 0, actor: "usr_anna" });
    assert.equal(anna.length, all.filter((row) => row.actorId === "usr_anna").length);
    assert.ok(anna.length > 5 && anna.every((entry) => entry.actorName === "Анна Петрова" && entry.actorRole === "TEACHER"));
    assert.equal((await mock.api.developer.getJournal({ days: 0, actor: "usr_nobody" })).total, 0);
    assert.equal((await mock.api.developer.getJournal({ days: 0, actor: "   " })).total, all.length);

    const plans = await allEntries(mock, { days: 0, action: " lesson_plan " });
    assert.deepEqual([...new Set(plans.map((entry) => entry.action))].sort(), ["lesson_plan.generate", "lesson_plan.shortlist"]);
    // A substring of the system name, case-sensitive.
    assert.equal((await mock.api.developer.getJournal({ days: 0, action: "plan" })).total, all.filter((row) => row.action.includes("plan")).length);
    assert.equal((await mock.api.developer.getJournal({ days: 0, action: "LESSON_PLAN" })).total, 0);
    // The label is not searched: «Вход» finds nothing, "auth." finds the sign-ins.
    assert.equal((await mock.api.developer.getJournal({ days: 0, action: "Вход" })).total, 0);
    assert.equal((await mock.api.developer.getJournal({ days: 0, action: "auth." })).total, all.filter((row) => row.category === "AUTH").length);

    const failed = await allEntries(mock, { days: 0, outcome: "failed" });
    assert.equal(failed.length, all.filter((row) => row.outcome === "failed").length);
    assert.ok(failed.length >= 7 && failed.every((entry) => entry.outcome === "failed"));
    assert.equal((await loose({ days: 0, outcome: "ok" })).total, all.length);

    const combined = await mock.api.developer.getJournal({ days: 0, category: "AI", outcome: "failed", action: "solution" });
    assert.equal(combined.total, 3);
    assert.deepEqual(combined.entries.map((entry) => entry.error), ["Provider responded with статус 429: rate limit exceeded", "insufficient quota", "Request timed out"]);
    assert.ok(combined.entries.every((entry) => entry.summary === "Автопроверка не удалась" && entry.actorName === "Автопроверка" && entry.actorRole === null));
  });

  it("filters by sections: OR of the picked ones, AND with the people search and the legacy filters (93-sync-developer C3)", async () => {
    const mock = await developerMock();
    const all = mock.store.auditLogs.all();
    const ofSection = (row: AuditLog) => journalSectionOf(row);

    // Every section of the seeded journal has rows, and the feed of one section is exactly its rows.
    for (const section of JOURNAL_SECTIONS) {
      const entries = await allEntries(mock, { days: 0, section: [section] });
      assert.equal(entries.length, all.filter((row) => ofSection(row) === section).length, section);
      assert.ok(entries.every((entry) => journalSectionOf(entry) === section), section);
    }
    for (const section of ["homework", "lessons", "accounts", "bank", "ai", "panel"] as const) {
      assert.ok(all.some((row) => ofSection(row) === section), `seeded ${section}`);
    }

    // Two sections: their union, echoed in the site's order.
    const both = await mock.api.developer.getJournal({ days: 0, section: ["ai", "homework"], show: 500 });
    assert.deepEqual(both.filters.sections, ["homework", "ai"]);
    assert.equal(both.total, all.filter((row) => ofSection(row) === "homework" || ofSection(row) === "ai").length);
    // Unknown and repeated sections are dropped; nothing left is «all».
    const loose = mock.api.developer.getJournal as (query: Record<string, unknown>) => ReturnType<typeof mock.api.developer.getJournal>;
    assert.deepEqual((await loose({ days: 0, section: ["bank", "nope", "bank"] })).filters.sections, ["bank"]);
    assert.equal((await loose({ days: 0, section: ["nope"] })).total, all.length);

    // AND with the people search: Anna's rows of the lessons section only.
    const annaLessons = await allEntries(mock, { days: 0, section: ["lessons"], q: "Петрова" });
    assert.ok(annaLessons.length > 0);
    assert.ok(annaLessons.every((entry) => journalSectionOf(entry) === "lessons"));
    assert.ok(annaLessons.length < (await allEntries(mock, { days: 0, q: "Петрова" })).length);
    // AND with the legacy category of an old link: the AI section holds no DATA row.
    assert.equal((await mock.api.developer.getJournal({ days: 0, section: ["ai"], category: "DATA" })).total, 0);
    assert.equal(
      (await mock.api.developer.getJournal({ days: 0, section: ["panel"], category: "DATA" })).total,
      all.filter((row) => ofSection(row) === "panel" && row.category === "DATA").length,
    );
  });

  it("gives the rendered text as the summary and the object apart: no object in the summary (93-sync-developer C3)", async () => {
    const mock = await developerMock();
    mock.clock.advance(MINUTE_MS);
    mock.ctx.audit.write({ category: "DATA", action: "test.object", targetType: "Topic", targetLabel: "Пробная тема" });
    const [entry] = (await mock.api.developer.getJournal({ days: 1, action: "test.object" })).entries;
    assert.deepEqual([entry!.summary, entry!.targetType, entry!.targetLabel], [null, "Topic", "Пробная тема"]);
  });

  it("parses the period: 0 is all time, 0..365 floored, anything else is a week; the boundary row is included", async () => {
    const mock = await developerMock();
    const total = async (days: unknown) => (await (mock.api.developer.getJournal as (query: Record<string, unknown>) => ReturnType<typeof mock.api.developer.getJournal>)({ days })).total;
    const everything = mock.store.auditLogs.count();
    const week = within(mock, 7).length;

    assert.equal(await total(0), everything);
    assert.equal(await total(365), everything);
    assert.equal(await total(1), within(mock, 1).length);
    assert.equal(await total(1.9), within(mock, 1).length);
    assert.equal(await total(30), within(mock, 30).length);
    assert.equal(await total("30"), within(mock, 30).length);
    assert.ok(within(mock, 1).length < week && week < within(mock, 30).length);
    for (const invalid of [366, -1, Number.NaN, "", "week", null, undefined]) assert.equal(await total(invalid), week, String(invalid));
    assert.deepEqual(LIMITS.journalDays, { min: 0, max: 365, default: 7 });

    // A row written exactly `days` × 24 h ago is still inside the period.
    mock.clock.advance(HOUR_MS);
    const marker = mock.ctx.audit.write({ category: "DATA", action: "test.boundary", summary: "граница" });
    mock.clock.advance(DAY_MS);
    assert.equal((await mock.api.developer.getJournal({ days: 1, action: "test.boundary" })).total, 1);
    mock.clock.advance(1);
    assert.equal((await mock.api.developer.getJournal({ days: 1, action: "test.boundary" })).total, 0);
    const found = await mock.api.developer.getJournal({ days: 2, action: "test.boundary" });
    // No template and no label: the stored summary and the raw action name.
    assert.deepEqual([found.entries[0]!.id, found.entries[0]!.actionLabel, found.entries[0]!.summary, found.entries[0]!.actorName], [marker.id, null, "граница", null]);
  });

  it("shows 50 rows, then 50 more up to 500; `show` is clamped", async () => {
    const mock = await developerMock();
    while (mock.store.auditLogs.count() < 620) mock.ctx.audit.write({ category: "DATA", action: "test.fill" });
    const everything = mock.store.auditLogs.count();

    const first = await mock.api.developer.getJournal({ days: 0 });
    assert.deepEqual([first.total, first.show, first.nextShow, first.entries.length], [everything, 50, 100, 50]);
    const second = await mock.api.developer.getJournal({ days: 0, show: first.nextShow! });
    assert.deepEqual([second.show, second.nextShow, second.entries.length], [100, 150, 100]);
    assert.deepEqual(second.entries.slice(0, 50), first.entries);
    const capped = await mock.api.developer.getJournal({ days: 0, show: 5000 });
    assert.deepEqual([capped.show, capped.nextShow, capped.entries.length], [500, null, 500]);
    const loose = mock.api.developer.getJournal as (query: Record<string, unknown>) => ReturnType<typeof mock.api.developer.getJournal>;
    for (const show of [0, -3, "x", null, undefined, Number.NaN]) assert.equal((await loose({ days: 0, show })).show, 50, String(show));
    // Fewer rows than shown: no next portion.
    const few = await mock.api.developer.getJournal({ action: "no.such.action" });
    assert.deepEqual([few.total, few.nextShow], [0, null]);
  });

  it("orders rows written at the same instant newest first", async () => {
    const mock = await developerMock();
    await mock.api.developer.runAction("flush-caches");
    await mock.api.developer.runAction("reset-ai-budget");
    const { entries } = await mock.api.developer.getJournal({ days: 1 });
    assert.deepEqual(entries.slice(0, 3).map((entry) => entry.action), ["developer.ai_budget_reset", "developer.caches_flushed", "auth.login"]);
    assert.deepEqual(entries.slice(0, 2).map((entry) => entry.actionLabel), ["Панель: сброс бюджета ИИ", "Панель: сброс кэшей"]);
  });

  it("renders labels, summaries and system actors for the request language", async () => {
    const mock = await developerMock();
    // Lazy finalisation writes progress.status rows with the system actor «Автозавершение занятия».
    mock.ctx.lessons.finalizeDue({ lessonId: "les_g_unfinalized" });
    const russian = await allEntries(mock, { days: 0 });
    mock.setLocale("en");
    const english = await allEntries(mock, { days: 0 });
    assert.deepEqual(english.map((entry) => entry.id), russian.map((entry) => entry.id));
    const pick = (entries: JournalEntry[], id: string) => entries.find((entry) => entry.id === id)!;
    const idOf = (predicate: (row: AuditLog) => boolean) => mock.store.auditLogs.find(predicate)!.id;

    const check = idOf((row) => row.action === "solution.check" && row.outcome === "ok");
    assert.deepEqual([pick(russian, check).actionLabel, pick(russian, check).actorName], ["Автопроверка ДЗ", "Автопроверка"]);
    assert.deepEqual([pick(english, check).actionLabel, pick(english, check).actorName], ["Homework AI check", "AI check"]);
    assert.match(pick(russian, check).summary!, /^Автопроверка: верно \d+, с ошибкой \d+, не распознано \d+$/);
    assert.match(pick(english, check).summary!, /^AI check: correct \d+, incorrect \d+, unrecognised \d+$/);

    const autoFinish = idOf((row) => row.action === "lesson.auto_results");
    // As on the site, the row has no actor: the journal shows «—».
    assert.equal(pick(russian, autoFinish).actorName, null);
    assert.equal(pick(english, autoFinish).actionLabel, "Lesson results closed automatically");
    const lessonEnd = idOf((row) => row.action === "progress.status" && row.actorName === "Автозавершение занятия");
    assert.equal(pick(russian, lessonEnd).actorName, "Автозавершение занятия");
    assert.equal(pick(english, lessonEnd).actorName, "Lesson auto-finish");
    // A classwork check is rendered by its template.
    const itemCheck = idOf((row) => row.action === "lesson_item.check");
    assert.match(pick(english, itemCheck).summary!, /^Classwork: problem \d+ — (correct|incorrect|unrecognised)$/);

    // Old rows without `meta.i18n`: a parameter-less template is translated, any other text stays as stored.
    const legacySaved = idOf((row) => row.action === "developer.settings_saved" && row.meta === null);
    assert.equal(pick(russian, legacySaved).summary, RU.settingsSaved);
    assert.equal(pick(english, legacySaved).summary, EN.settingsSaved);
    assert.equal(pick(english, legacySaved).meta, null);
    const legacyStudent = idOf((row) => row.summary === "Создан ученик Тестовый Ученик");
    assert.equal(pick(english, legacyStudent).summary, "Создан ученик Тестовый Ученик");
    // Seeded rows carry the site's action names (07 §4.6), so they get their labels.
    assert.equal(pick(english, legacyStudent).action, "student.create");
    assert.equal(pick(english, legacyStudent).actionLabel, "Student created");
    assert.equal(pick(russian, legacyStudent).actionLabel, "Создание ученика");
    // Every seeded DATA row uses a name the journal has a label for (none is left with a template key).
    assert.deepEqual(
      russian.filter((entry) => entry.category === "DATA" && entry.actionLabel === null).map((entry) => entry.action),
      [],
    );
    const seededTopicDelete = idOf((row) => row.action === "topic.delete" && row.targetLabel === "Пробная тема");
    assert.equal(pick(russian, seededTopicDelete).actionLabel, "Удаление темы");

    const failedLogin = idOf((row) => row.action === "auth.login" && row.outcome === "failed");
    assert.match(pick(russian, failedLogin).summary!, /^Неудачный вход: \S+@\S+$/);
    assert.match(pick(english, failedLogin).summary!, /^Failed sign-in: \S+@\S+$/);
    assert.deepEqual([pick(english, failedLogin).actorName, pick(english, failedLogin).actorRole, pick(english, failedLogin).actionLabel], [null, null, "Signed in"]);

    // A date parameter is formatted in Moscow time for the language.
    const scheduled = idOf((row) => row.action === "lesson.schedule");
    assert.equal(pick(russian, scheduled).summary, "Время занятия: 08.11.2026, 17:00");
    assert.equal(pick(english, scheduled).summary, "Lesson time: 08/11/2026, 17:00");
  });

  it("passes tokens and cost of AI rows through and nothing for the others", async () => {
    const mock = await developerMock();
    const entries = await allEntries(mock, { days: 0 });
    const byId = new Map(mock.store.auditLogs.all().map((row) => [row.id, row]));
    let priced = 0;
    for (const entry of entries) {
      const row = byId.get(entry.id)!;
      assert.deepEqual([entry.inputTokens, entry.outputTokens, entry.costRub, entry.error], [row.inputTokens, row.outputTokens, row.costRub, row.error]);
      if (entry.category !== "AI") assert.deepEqual([entry.inputTokens, entry.outputTokens, entry.costRub], [null, null, null]);
      if (entry.costRub !== null) {
        priced += 1;
        // A decimal as a string, four places.
        assert.match(entry.costRub, /^\d+\.\d{4}$/);
        assert.equal(typeof entry.inputTokens, "number");
      }
    }
    assert.ok(priced >= 20);
  });

  it("links a progress.status row to its history: target line and reference", async () => {
    const mock = await developerMock();
    const seeded = (await mock.api.developer.getJournal({ days: 0, action: "progress.status" })).entries;
    assert.equal(seeded.length, 4);
    // The seeded row that points at a stored history event (its meta predates the ids).
    const linked = seeded.filter((entry) => entry.progressTarget !== null);
    assert.equal(linked.length, 1);
    assert.deepEqual(
      [linked[0]!.progressTarget, linked[0]!.progressRef, linked[0]!.summary, linked[0]!.actorName, linked[0]!.actionLabel],
      ["Илья Смирнов · № 118 · Линейные уравнения", { studentId: "usr_ilya", homeworkNumberId: "num_118" }, "Проверка ДЗ: Без отметки → Не решено. Статус изменён", "Автопроверка", "Решение об изменении прогресса"],
    );
    // Rows without a target event and without ids in meta open nothing.
    for (const entry of seeded.filter((row) => row.progressTarget === null)) assert.equal(entry.progressRef, null);

    // A live change: the row written by the progress rule carries the pair in meta.
    const anna = mock.store.users.get("usr_anna")!;
    mock.clock.advance(MINUTE_MS);
    const written = mock.ctx.progress.write({ source: "teacher", status: "GREEN", studentId: "usr_maria", homeworkNumberId: "num_118", actor: anna });
    const number = mock.store.numbers.get("num_118")!;
    const topic = mock.store.topics.get(number.topicId)!;
    const live = (await mock.api.developer.getJournal({ days: 1, action: "progress" })).entries[0]!;
    assert.equal(live.progressTarget, `Мария Волкова · № ${number.number} · ${topic.title}`);
    assert.deepEqual(live.progressRef, { studentId: "usr_maria", homeworkNumberId: "num_118" });
    assert.deepEqual([live.category, live.action, live.actorName, live.actorRole, live.outcome], ["DATA", "progress.status", "Анна Петрова", "TEACHER", "ok"]);
    assert.equal(live.meta?.eventId, written.event.id);
    assert.equal(live.meta?.studentId, "usr_maria");
    assert.match(live.summary!, /^Отметка учителя: .+ → Решено\. /);
    mock.setLocale("en");
    const english = (await mock.api.developer.getJournal({ days: 1, action: "progress" })).entries[0]!;
    assert.match(english.summary!, /^Teacher's mark: .+ → Solved\. /);
    assert.equal(english.actionLabel, "Progress change decision");
    // The pair is exactly what the progress-history endpoint takes.
    const history = await mock.api.teacherStudents.getProgressHistory("usr_maria", "num_118");
    assert.equal(history.entries[0]!.id, written.event.id);

    // The history event is gone with the student: no bold line, the reference from meta stays (site rule).
    mock.ctx.cascade.deleteStudent("usr_maria");
    const orphaned = (await mock.api.developer.getJournal({ days: 1, action: "progress" })).entries[0]!;
    assert.equal(orphaned.progressTarget, null);
    assert.deepEqual(orphaned.progressRef, { studentId: "usr_maria", homeworkNumberId: "num_118" });
  });

  it("returns a copy of meta and never parent-call comments or passwords", async () => {
    const mock = await developerMock();
    const stored = mock.ctx.audit.write({ category: "DATA", action: "test.meta", meta: { nested: { value: 1 } }, model: "gpt-6.1-sol", durationMs: 1200 });
    const entry = (await mock.api.developer.getJournal({ action: "test.meta" })).entries[0]!;
    assert.deepEqual(entry.meta, { nested: { value: 1 } });
    (entry.meta!.nested as { value: number }).value = 2;
    assert.deepEqual(mock.store.auditLogs.get(stored.id)!.meta, { nested: { value: 1 } });

    const entries = await allEntries(mock, { days: 0 });
    for (const row of entries) assert.deepEqual(Object.keys(row).sort(), ENTRY_KEYS);
    const wire = JSON.stringify(entries);
    // Parent-call comments are personal data: no journal row carries one.
    const comments = mock.store.parentCalls.all().flatMap((call) => (call.comment ? [call.comment] : []));
    assert.ok(comments.length > 0);
    for (const comment of comments) assert.equal(wire.includes(comment), false);
    // Passwords of the demo accounts never reach the panel either.
    assert.equal(JSON.stringify(await mock.api.developer.getPanel()).includes("student123"), false);
  });

  it("shows what the panel did: every action and the broadcast appear with their labels", async () => {
    const mock = await developerMock();
    mock.clock.advance(MINUTE_MS);
    await mock.api.developer.saveSettings({ aiDailyLimit: 310 });
    for (const action of PANEL_ACTIONS) await mock.api.developer.runAction(action);
    await mock.api.developer.broadcast({ title: "Всем привет", toAll: true });

    const { entries } = await mock.api.developer.getJournal({ days: 1, actor: "usr_dev", action: "developer." });
    assert.deepEqual(
      entries.map((entry) => [entry.action, entry.actionLabel, entry.category]).reverse(),
      [
        ["developer.settings_saved", "Панель: настройки сохранены", "DATA"],
        ["developer.ai_ping", "Панель: проверка связи с ИИ", "AI"],
        ["developer.retention_run", "Панель: очистка по сроку хранения", "DATA"],
        ["developer.ai_budget_reset", "Панель: сброс бюджета ИИ", "DATA"],
        ["developer.checks_unfrozen", "Панель: снятие зависших проверок", "DATA"],
        ["developer.caches_flushed", "Панель: сброс кэшей", "DATA"],
        ["developer.availability_check", AVAILABILITY_LABEL, "DATA"],
        ["developer.telegram_test", "Панель: тестовое сообщение в Telegram", "DATA"],
        ["developer.broadcast_sent", "Панель: рассылка уведомлений", "DATA"],
      ],
    );
    assert.ok(entries.every((entry) => entry.actorName === "Разработчик ШБЗ" && entry.actorRole === "DEVELOPER" && entry.outcome === "ok"));
    assert.equal(entries[0]!.summary, "Уведомление «Всем привет» отправлено ученикам: 15.");
    assert.deepEqual(entries[0]!.meta, {
      recipients: 15,
      toAll: true,
      title: "Всем привет",
      i18n: { key: "developer.broadcast_sent_titled", params: { count: 15, title: "Всем привет" } },
    });
  });
});

// ───────────────────────────── getServerMonitor ─────────────────────────────

describe("developer.getServerMonitor (94 R24)", () => {
  it("gives the day and the week as fixed buckets, the latest sample and the telegram state", async () => {
    const mock = await developerMock();
    const view = await mock.api.developer.getServerMonitor();
    assert.deepEqual(Object.keys(view).sort(), ["availability", "incidents", "latest", "now", "periods", "telegram", "video"]);
    assert.equal(view.now, TEST_T0);
    const { day, week } = view.periods;
    for (const [period, series, slots] of [[day, 96, 144], [week, 84, 84]] as const) {
      for (const key of ["cpu", "memory", "swap", "disk", "rss", "db", "eventLoop"] as const) assert.equal(period.series[key].length, series, key);
      assert.equal(period.availability.length, slots);
      assert.equal(period.to, TEST_T0);
    }
    assert.equal(Date.parse(day.to) - Date.parse(day.from), DAY_MS);
    assert.equal(Date.parse(week.to) - Date.parse(week.from), 7 * DAY_MS);
    // A sample every 5 minutes: the last day bucket has one, and the CPU stays a percentage.
    assert.notEqual(day.series.cpu.at(-1), null);
    assert.ok(day.series.cpu.every((value) => value === null || (value >= 0 && value <= 100)));
    assert.ok(view.latest && view.latest.hostname.length > 0 && view.latest.at <= view.now);
    assert.equal(view.latest.swapTotalMb, 0);
    assert.deepEqual([view.telegram.configured, view.availability.enabled], [true, true]);
    // A periodic check is judged by the two sources as well.
    const check = view.availability.latest;
    assert.ok(check !== null);
    assert.deepEqual([check.status, check.okCount, check.totalCount, sourcesLine(check.sources)], ["UP", 35, 35, "check-host: 20 из 20 · Globalping: 15 из 15"]);
  });

  it("lists the week's incidents newest first, at most 30, with the scripted gap and restart", async () => {
    const mock = await developerMock();
    const { incidents, now } = await mock.api.developer.getServerMonitor();
    assert.ok(incidents.length > 0 && incidents.length <= 30);
    for (let index = 1; index < incidents.length; index += 1) assert.ok(incidents[index - 1]!.from >= incidents[index]!.from);
    assert.ok(incidents.every((incident) => Date.parse(now) - Date.parse(incident.from) <= 7 * DAY_MS));
    const kinds = new Set(incidents.map((incident) => incident.kind));
    for (const kind of ["gap", "restart", "unreachable", "degraded"] as const) assert.ok(kinds.has(kind), kind);
    const gap = incidents.find((incident) => incident.kind === "gap")!;
    assert.ok(gap.to !== null && gap.to > gap.from);
  });

  it("follows the controls: the monitor off, Telegram not configured", async () => {
    const mock = await developerMock();
    mock.api.controls.set("availabilityEnabled", false);
    mock.api.controls.set("telegramConfigured", false);
    const view = await mock.api.developer.getServerMonitor();
    assert.equal(view.availability.enabled, false);
    assert.deepEqual([view.telegram.configured, view.telegram.routes], [false, []]);
  });

  it("measures the longest freeze of five minutes; the chart keeps the one scripted freeze (95-sync-developer §3.3.3)", async () => {
    const mock = await developerMock();
    const { latest, periods } = await mock.api.developer.getServerMonitor();
    assert.ok(latest && latest.eventLoopMaxMs !== null && latest.eventLoopMaxMs >= 40 && latest.eventLoopMaxMs <= 180);
    // The maximum is never below the p99 of the same five minutes.
    assert.ok(latest.eventLoopMaxMs >= latest.eventLoopP99Ms);
    const week = periods.week.series.eventLoop.filter((value): value is number => value !== null);
    assert.equal(Math.max(...week), MONITOR_FREEZE_MS);
    assert.equal(week.filter((value) => value > 180).length, 1);
  });

  it("the video server: the calls running now, no answer, not configured (96 R9)", async () => {
    const mock = await developerMock();
    const running = { calls: 2, people: 5 };
    mock.ctx.lessonCalls.running = () => running;
    const working = (await mock.api.developer.getServerMonitor()).video;
    assert.ok(working?.ok && working.latencyMs !== null && working.latencyMs >= 30 && working.latencyMs <= 60);
    assert.deepEqual([working.calls, working.people], [2, 5]);
    // The same moment gives the same answer.
    assert.deepEqual((await mock.api.developer.getServerMonitor()).video, working);

    mock.api.controls.set("videoServer", "down");
    assert.deepEqual((await mock.api.developer.getServerMonitor()).video, { ok: false, latencyMs: null, calls: 0, people: 0 });
    mock.api.controls.set("videoServer", "off");
    assert.equal((await mock.api.developer.getServerMonitor()).video, null);
  });
});

// ───────────────────────────── exportJournal ─────────────────────────────

/** The text inside the `data:` URI the mock hands out. */
function exportedText(uri: string): { mimeType: string; text: string } {
  const match = /^data:([^;,]+);charset=utf-8,(.*)$/s.exec(uri);
  assert.ok(match, uri.slice(0, 60));
  return { mimeType: match[1]!, text: decodeURIComponent(match[2]!) };
}

describe("developer.exportJournal", () => {
  it("exports CSV for Excel: BOM, «;», quoted cells, the page filters and search, a ru decimal comma", async () => {
    const mock = await developerMock();
    const file = await mock.api.developer.exportJournal({ days: 0, category: "AI" }, "csv");
    assert.equal(file.fileName, `journal-${TEST_T0.slice(0, 10)}.csv`);
    const { mimeType, text } = exportedText(file.uri);
    assert.equal(mimeType, "text/csv");
    assert.ok(text.startsWith("﻿"));
    const lines = text.trimEnd().split("\r\n");
    const aiRows = mock.store.auditLogs.filter((row) => row.category === "AI");
    // Header + one line per row (the rows have no line breaks inside the cells here).
    assert.equal(lines.length, aiRows.length + 1);
    assert.equal(lines[0]!.split(";").length, 19, lines[0]);
    assert.ok(lines.slice(1).every((line) => line.startsWith('"')));
    // A Russian cost has a decimal comma.
    assert.ok(text.includes('"1,20"'), "decimal comma");

    mock.setLocale("en");
    const english = exportedText((await mock.api.developer.exportJournal({ days: 0, category: "AI" }, "csv")).uri).text;
    assert.ok(english.includes('"1.20"'));
  });

  it("exports JSON with every field and the same rows as the page", async () => {
    const mock = await developerMock();
    const query = { days: 0, q: "Анна" };
    const file = await mock.api.developer.exportJournal(query, "json");
    assert.equal(file.fileName, `journal-${TEST_T0.slice(0, 10)}.json`);
    const { mimeType, text } = exportedText(file.uri);
    assert.equal(mimeType, "application/json");
    const rows = JSON.parse(text) as { id: string; createdAt: string; meta: unknown; clientIp: string | null }[];
    const page = await mock.api.developer.getJournal({ ...query, show: 500 });
    assert.deepEqual(rows.map((row) => row.id), page.entries.map((entry) => entry.id));
    assert.deepEqual(Object.keys(rows[0]!).sort(), [
      "actionLabel", "action", "actorName", "actorRole", "category", "clientIp", "costRub", "createdAt", "durationMs", "error", "id",
      "inputTokens", "meta", "model", "outcome", "outputTokens", "summary", "targetLabel",
    ].sort());
    // An unknown format is CSV.
    const loose = mock.api.developer.exportJournal as (query: object, format: string) => ReturnType<typeof mock.api.developer.exportJournal>;
    assert.ok((await loose({}, "xml")).fileName.endsWith(".csv"));
  });

  it("is limited to 10 exports a minute and is developer-only", async () => {
    const mock = await developerMock();
    for (let index = 0; index < 10; index += 1) await mock.api.developer.exportJournal({}, "csv");
    const refused = await rejects(mock.api.developer.exportJournal({}, "json"), "rateLimited", 429);
    assert.ok((refused.retryAfterSeconds ?? 0) > 0);
    mock.clock.advance(MINUTE_MS);
    assert.ok((await mock.api.developer.exportJournal({}, "json")).fileName.endsWith(".json"));
  });
});
