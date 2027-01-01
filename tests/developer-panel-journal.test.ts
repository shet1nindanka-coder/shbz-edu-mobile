// Pure decisions of the developer journal (src/screens/developer/panel/journal-logic.ts; 91-sync-developer
// C7–C8, 93-sync-developer C3, 97-sync-developer §2.4): the list state ⇄ query, the «что показано» groups (period,
// sections — several at once —, outcome) and chips, the end of the feed and the texts of a row and its detail. The moment of
// a row is `formatPastMoment` (tests/domain-lesson-when.test.ts).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import type { JournalEntry } from "@/api/types";
import { fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import { createTestMock } from "@/mock/testing";
import { choiceChanges, isOptionActive } from "@/components/list-toolbar/logic";
import {
  ERROR_PREVIEW_MAX,
  costText,
  durationText,
  editedNumbers,
  entryActor,
  entryRowLine,
  entrySectionLabel,
  entrySubline,
  entryTargetLabel,
  entrySummary,
  exportMimeType,
  initialJournalState,
  journalChips,
  journalCountShown,
  journalGroups,
  journalMoment,
  journalNarrowed,
  journalPeriodLabel,
  metaJson,
  momentLines,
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
  type JournalState,
} from "@/screens/developer/panel/journal-logic";

const ru = getDictionary("ru").planner.journal;
const en = getDictionary("en").planner.journal;
const mru = getMobileDictionary("ru").developer.journal;
const mdev = getMobileDictionary("ru").developer;
const DICT = getDictionary("ru");
const SIGN = DICT.common.numberSign;

test("initialJournalState: a week, everything else off; a notification's outcome and period win", () => {
  assert.deepEqual(initialJournalState(), {
    q: "",
    sections: [],
    category: null,
    actor: null,
    action: null,
    outcome: null,
    days: 7,
    show: 50,
  });
  const fromNotification = initialJournalState({ outcome: "failed", days: 1 });
  assert.equal(fromNotification.outcome, "failed");
  assert.equal(initialJournalState({ outcome: "broken", days: 1 }).outcome, "broken");
  assert.equal(fromNotification.days, 1);
});

test("initialJournalState: a link of the statistics opens sections and a person (93-sync-developer C3)", () => {
  // Unknown and repeated sections are dropped; the order is the site's, not the link's.
  const fromLink = initialJournalState({ section: "ai,homework,bogus,ai", actor: "  usr_anna " });
  assert.deepEqual(fromLink.sections, ["homework", "ai"]);
  assert.equal(fromLink.actor, "usr_anna");
  assert.equal(fromLink.days, 7);
  assert.equal(initialJournalState({ actor: "   " }).actor, null);
  assert.deepEqual(initialJournalState({ section: "" }).sections, []);
});

test("toJournalQuery: defaults are left out; the export never sends the portion", () => {
  assert.deepEqual(toJournalQuery(initialJournalState()), {});
  const state = {
    ...initialJournalState(),
    q: "  Анна ",
    sections: ["homework" as const, "ai" as const],
    category: "AI" as const,
    actor: "usr_anna",
    action: "lesson",
    outcome: "failed" as const,
    days: 0,
    show: 100,
  };
  assert.deepEqual(toJournalQuery(state), {
    q: "Анна",
    section: ["homework", "ai"],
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
  assert.equal(withJournalChoice(deep, "outcome", "failed").outcome, "failed");
  assert.equal(withJournalChoice(deep, "outcome", "broken").outcome, "broken");
  assert.equal(withJournalChoice(deep, "outcome", "nope").outcome, null);
  assert.equal(withJournalChoice(deep, "unknown", "x"), deep);
  assert.deepEqual(withJournalChoice(deep, "section", "lessons,homework").sections, ["homework", "lessons"]);
  assert.equal(withJournalChoice(deep, "section", "lessons").show, 50);
  assert.deepEqual(withJournalChoice({ ...deep, sections: ["ai"] }, "section", "").sections, []);
  assert.deepEqual(withoutJournalChip({ ...deep, sections: ["ai", "panel"] }, "section").sections, []);

  const narrowed = withJournalActor({ ...deep, category: "AI", outcome: "failed", action: "auth" }, "usr_anna");
  assert.equal(narrowed.actor, "usr_anna");
  assert.equal(withoutJournalChip(narrowed, "actor").actor, null);
  assert.equal(withoutJournalChip(narrowed, "action").action, null);
  assert.equal(withoutJournalChip(narrowed, "category").category, null);
  assert.equal(withoutJournalChip(narrowed, "outcome").outcome, null);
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
  assert.equal(journalNarrowed({ ...initialJournalState(), outcome: "failed" }), true);
  assert.equal(journalNarrowed({ ...initialJournalState(), actor: "usr" }), true);
  assert.equal(journalNarrowed({ ...initialJournalState(), sections: ["bank"] }), true);
  assert.equal(journalNarrowed({ ...initialJournalState(), category: "AUTH" }), true);
});

test("the sheet: period (no chip), sections (several, «Все» clears) and outcome; chips for the person, the legacy category and action", () => {
  const groups = journalGroups(initialJournalState(), ru);
  assert.deepEqual(
    groups.map((group) => group.key),
    ["days", "section", "outcome"],
  );
  assert.deepEqual(
    groups[0]?.options.map((option) => option.label),
    ["За сутки", "За неделю", "За месяц", "За три месяца", "За всё время"],
  );
  const sections = groups[1];
  assert.ok(sections);
  assert.equal(sections.legend, "Раздел");
  assert.equal(sections.multiple, true);
  assert.deepEqual(
    sections.options.map((option) => option.label),
    ["Все", "ДЗ", "Занятия", "Прогресс", "Ученики и звонки", "Аккаунты и входы", "Банк задач", "ИИ", "Панель и автоматика", "Ошибки сервера"],
  );
  // A tap adds a section to the list (in the site's order), a second tap takes it away, «Все» clears it.
  assert.equal(isOptionActive(sections, ""), true);
  assert.deepEqual(choiceChanges(sections, "ai"), [{ key: "section", value: "ai" }]);
  const two = journalGroups({ ...initialJournalState(), sections: ["homework", "ai"] }, ru)[1];
  assert.ok(two);
  assert.equal(two.value, "homework,ai");
  assert.equal(isOptionActive(two, "ai"), true);
  assert.equal(isOptionActive(two, ""), false);
  assert.deepEqual(choiceChanges(two, "lessons"), [{ key: "section", value: "homework,lessons,ai" }]);
  assert.deepEqual(choiceChanges(two, "ai"), [{ key: "section", value: "homework" }]);
  assert.deepEqual(choiceChanges(two, ""), [{ key: "section", value: "" }]);

  assert.deepEqual(journalChips(initialJournalState({ days: 90 }), null, ru), []);
  const chips = journalChips(
    { ...initialJournalState(), sections: ["homework", "ai"], category: "AI", outcome: "failed", actor: "usr_anna", action: "auth" },
    "Анна Петрова",
    ru,
  );
  assert.deepEqual(
    chips.map((chip) => [chip.key, chip.label, chip.remove ?? null]),
    [
      ["section:homework", "ДЗ", { key: "section", value: "ai" }],
      ["section:ai", "ИИ", { key: "section", value: "homework" }],
      ["outcome", "Только ошибки", null],
      ["actor", "Кто: Анна Петрова", null],
      ["category", "Категория: ИИ", null],
      ["action", "Действие: auth", null],
    ],
  );
  assert.equal(journalChips({ ...initialJournalState(), actor: "usr_gone" }, null, en)[0]?.label, en.actorChip.replace("{name}", "…"));
  assert.equal(journalChips({ ...initialJournalState(), category: "AUTH" }, null, en)[0]?.label, "Category: " + en.categories.AUTH);
});

test("«Итог» has three choices; the chip says the words of the picked one, its × is any outcome again (99 §7.9)", () => {
  for (const [dict, words] of [
    [ru, [ru.filters.anyOutcome, "Только ошибки", "Только сбои сайта"]],
    [en, [en.filters.anyOutcome, "Only errors", "Only site failures"]],
  ] as const) {
    const outcomeOf = (state: JournalState) => {
      const group = journalGroups(state, dict).find((entry) => entry.key === "outcome");
      assert.ok(group);
      return group;
    };
    assert.deepEqual(outcomeOf(initialJournalState()).options.map((option) => option.label), words);
    for (const [index, outcome] of ([null, "failed", "broken"] as const).entries()) {
      const state = withJournalChoice(initialJournalState(), "outcome", outcome ?? "");
      const group = outcomeOf(state);
      // One of the three is lit, and it is the picked one.
      assert.deepEqual(group.options.filter((option) => isOptionActive(group, option.value)).map((option) => option.label), [words[index]]);
      assert.deepEqual(journalChips(state, null, dict).map((chip) => [chip.key, chip.label]), outcome ? [["outcome", words[index]]] : []);
      assert.equal(journalNarrowed(state), outcome !== null);
      assert.equal(withoutJournalChip(state, "outcome").outcome, null);
    }
  }
});

test("«Только сбои сайта»: a link, the feed and the export ask for the same rows", async () => {
  const state = initialJournalState({ outcome: "broken", days: 1 });
  assert.deepEqual(toJournalQuery(state), { outcome: "broken", days: 1 });
  assert.deepEqual(toJournalExportQuery({ ...state, show: 100 }), { outcome: "broken", days: 1 });
  // An old link with `failed` keeps its meaning.
  assert.deepEqual(toJournalQuery(initialJournalState({ outcome: "failed" })), { outcome: "failed" });

  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  const week = { ...initialJournalState(), show: 500 };
  const failed = await mock.api.developer.getJournal(toJournalQuery({ ...week, outcome: "failed" }));
  const broken = await mock.api.developer.getJournal(toJournalQuery({ ...week, outcome: "broken" }));
  assert.equal(broken.filters.outcome, "broken");
  const ids = new Set(failed.entries.map((row) => row.id));
  assert.ok(broken.total > 0 && broken.total < failed.total && broken.entries.every((row) => ids.has(row.id)));
  assert.ok(broken.entries.every((row) => row.category !== "AUTH"));
  // The same action twice: the model gave no plan — a failure of the site; there was nothing to pick from — is not.
  const reasons = (rows: typeof failed.entries) => rows.filter((row) => row.action === "ai.plan_failed").map((row) => row.meta?.reason);
  assert.ok(reasons(failed.entries).includes("noCandidates") && reasons(failed.entries).includes("emptyPlan"));
  assert.deepEqual([...new Set(reasons(broken.entries))], ["emptyPlan"]);

  const file = await mock.api.developer.exportJournal(toJournalExportQuery({ ...week, outcome: "broken" }), "json");
  const rows = JSON.parse(decodeURIComponent(file.uri.slice(file.uri.indexOf(",") + 1))) as { id: string }[];
  assert.deepEqual(rows.map((row) => row.id), broken.entries.map((row) => row.id));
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

test("journalCountShown: «Показано N из M» only while something is not shown", () => {
  assert.equal(journalCountShown(50, 214), true);
  // Opened to the end the feed says nothing, a short one never does, an empty one has its own line.
  assert.equal(journalCountShown(214, 214), false);
  assert.equal(journalCountShown(9, 9), false);
  assert.equal(journalCountShown(0, 0), false);
  // The ceiling of the feed: the rest is found by the filters.
  assert.equal(journalCountShown(500, 1200), true);
});

test("row texts: the actor or «Система», the object and the start of the error", () => {
  assert.equal(entryActor(entry("a"), ru), "Система");
  assert.equal(entryActor(entry("a", { actorName: "Анна" }), ru), "Анна");
  assert.equal(entrySubline(entry("a"), mdev, SIGN), "");
  assert.equal(entrySubline(entry("a", { progressTarget: "Илья · № 010101 · Тема", summary: "Зелёный" }), mdev, SIGN), "Илья · № 010101 · Тема · Зелёный");
  assert.equal(entrySubline(entry("a", { targetLabel: "Тема 1" }), mdev, SIGN), "Тема 1");
  // The object is said once (the site's journalSubline): not when the summary or the progress target name it.
  assert.equal(entrySubline(entry("a", { targetLabel: "Тема 1", summary: "Создана тема «Тема 1»" }), mdev, SIGN), "Создана тема «Тема 1»");
  assert.equal(entrySubline(entry("a", { targetLabel: "Тема 2", summary: "Создана тема" }), mdev, SIGN), "Тема 2 · Создана тема");
  assert.equal(entrySubline(entry("a", { targetLabel: "Илья", progressTarget: "Илья · № 010101", summary: "Зелёный" }), mdev, SIGN), "Илья · № 010101 · Зелёный");
  const long = "x".repeat(ERROR_PREVIEW_MAX + 10);
  assert.equal(entrySubline(entry("a", { error: long }), mdev, SIGN), `${"x".repeat(ERROR_PREVIEW_MAX)}…`);
  assert.equal(entrySubline(entry("a", { summary: "s", error: "boom" }), mdev, SIGN), "s · boom");
  // Of the AI alone the error is said in words; the delivery of a message times out as well (test people, round 7).
  assert.equal(entrySubline(entry("a", { category: "AI", error: "insufficient quota" }), mdev, SIGN), mdev.ai.quota);
  assert.equal(entrySubline(entry("a", { category: "DATA", error: "Request timed out" }), mdev, SIGN), "Request timed out");
});

test("the object of a number is written with the sign of the interface: it is stored with «№» (site, 26.12.2026)", () => {
  const no = getDictionary("en").common.numberSign;
  assert.equal(entryTargetLabel(entry("a", { targetLabel: "№ 312 · Логарифмы" }), no), "No. 312 · Логарифмы");
  assert.equal(entryTargetLabel(entry("a", { targetLabel: "№312" }), SIGN), "№ 312");
  assert.equal(entryTargetLabel(entry("a", { targetLabel: "Тема № 3" }), no), "Тема № 3");
  assert.equal(entryTargetLabel(entry("a"), no), null);
  // … before it is compared with the summary, which has the same sign: the number is said once.
  assert.equal(entrySubline(entry("a", { targetLabel: "№ 312", summary: "Statement of No. 312 saved" }), mdev, no), "Statement of No. 312 saved");
});

test("entryRowLine: a row about a mark says whether it has changed, not the start of a cut sentence (test people, round 7)", () => {
  const m = getMobileDictionary("ru");
  const mark = (previousStatus: string | null, status: string | null, patch: Partial<JournalEntry> = {}) =>
    entry("a", {
      action: "progress.status",
      progressTarget: "Кирилл Зайцев · № 312 · Производная и исследование функций",
      summary: "Завершение занятия: не решено, отметка подтверждена",
      meta: { i18n: { key: "progress.status", params: { source: "lesson_finish", previousStatus, status, decision: "reaffirmed" } } },
      ...patch,
    });
  assert.equal(entryRowLine(mark("RED", "RED"), m, DICT), "Кирилл Зайцев · № 312 · отметка не изменилась");
  assert.equal(entryRowLine(mark("RED", "GREEN"), m, DICT), "Кирилл Зайцев · № 312 · не решено → решено");
  assert.equal(entryRowLine(mark(null, "YELLOW"), m, DICT), "Кирилл Зайцев · № 312 · не отмечено → с ошибками");
  assert.equal(entryRowLine(mark("RED", "RED"), getMobileDictionary("en"), getDictionary("en")), "Кирилл Зайцев · № 312 · mark unchanged");
  // Nothing readable, or something went wrong: the line of any other row.
  const old = mark(null, null, { meta: null });
  assert.equal(entryRowLine(old, m, DICT), entrySubline(old, m.developer, SIGN));
  assert.match(entryRowLine(mark("RED", "GREEN", { error: "boom" }), m, DICT), /boom$/);
});

test("entryRowLine: an attendance begins with who and what, an edit of the AI names its numbers (test people, round 9)", () => {
  const m = getMobileDictionary("ru");
  const attendance = (params: Record<string, string>, targetLabel: string | null = "Математика, четверг 15:00") =>
    entry("a", { action: "lesson.attendance", targetLabel, summary: "Посещаемость ученицы Мария Волкова: по уважительной", meta: { i18n: { key: "lesson.attendance", params } } });
  const maria = { name: "Мария Волкова", status: "EXCUSED" };
  assert.equal(entryRowLine(attendance(maria), m, DICT), "Мария Волкова: по уважительной · Математика");
  assert.equal(entryRowLine(attendance({ name: "Илья Смирнов", status: "LATE" }, "К зачёту"), m, DICT), "Илья Смирнов: опоздал · К зачёту");
  assert.match(entryRowLine(attendance(maria), getMobileDictionary("en"), getDictionary("en")), /^Мария Волкова: excused · /);
  // A status of a later build: the sentence as it came.
  assert.match(entryRowLine(attendance({ ...maria, status: "ELSEWHERE" }), m, DICT), /Посещаемость ученицы/);

  const edit = (meta: Record<string, string>) => entry("a", { action: "homework.ai_edit", targetLabel: "Варвара Соловьёва", summary: "ИИ изменил ДЗ ученика Варвара Соловьёва: добавлено 2, убрано 1", meta });
  assert.equal(entryRowLine(edit({ addedNumbers: "", removedNumbers: "151022" }), m, DICT), "Варвара Соловьёва: убран № 151022");
  assert.equal(entryRowLine(edit({ addedNumbers: "161004, 162012", removedNumbers: "151022" }), m, DICT), "Варвара Соловьёва: добавлены № 161004, 162012; убран № 151022");
  assert.equal(editedNumbers(edit({ addedNumbers: "161004", removedNumbers: "" }), getMobileDictionary("en").teacher.aiEditScript), "added No. 161004");
  // An old row has kept no numbers: nothing is guessed.
  assert.equal(editedNumbers(edit({}), m.teacher.aiEditScript), null);
  assert.equal(entryRowLine(edit({}), m, DICT), "ИИ изменил ДЗ ученика Варвара Соловьёва: добавлено 2, убрано 1");
});

test("journalMoment: an older day has its weekday (test people, round 9)", () => {
  const now = Date.parse("2026-12-28T17:00:00.000Z");
  const zone = fixedOffsetZone(180);
  const read = (at: string, locale: "ru" | "en" = "ru") => journalMoment(at, now, locale, getDictionary(locale).planner.common.days, zone);
  assert.equal(read("2026-12-28T13:37:00.000Z"), "16:37");
  assert.equal(read("2026-12-27T12:30:00.000Z"), "вчера, 15:30");
  assert.equal(read("2026-12-24T17:05:00.000Z"), "чт, 24 дек., 20:05");
  assert.equal(read("2026-12-24T17:05:00.000Z", "en"), "Thu, 24 Dec, 20:05");
  assert.equal(read("2025-12-24T17:05:00.000Z"), "24 дек. 2025, 20:05");
  // In a row the time stands under the day; «вчера» stays in one line with it.
  assert.equal(momentLines(read("2026-12-24T17:05:00.000Z")), "чт, 24 дек.,\n20:05");
  assert.equal(momentLines(read("2026-12-24T17:05:00.000Z", "en")), "Thu, 24 Dec,\n20:05");
  assert.equal(momentLines(read("2026-12-27T12:30:00.000Z")), "вчера, 15:30");
});

test("entrySummary: a summary that only repeats the action is left out of the row and the detail", () => {
  // The same words as the label (ru «Вход в систему» under «Вход в систему»).
  const login = { action: "auth.login", actionLabel: "Вход в систему", summary: "Вход в систему", meta: { i18n: { key: "auth.login" } } };
  assert.equal(entrySummary(entry("a", login)), null);
  // The action's own template without parameters, in other words (en «Signed in» under «Sign in»).
  assert.equal(entrySummary(entry("a", { ...login, actionLabel: "Sign in", summary: "Signed in" })), null);
  assert.equal(entrySubline(entry("a", { ...login, actionLabel: "Sign in", summary: "Signed in" }), mdev, SIGN), "");
  // The object stays when the summary goes: «whose password».
  assert.equal(
    entrySubline(entry("a", { action: "student.password_reset", actionLabel: "Сброс пароля ученика", summary: "Сброшен пароль ученика", targetLabel: "Мария Волкова", meta: { i18n: { key: "student.password_reset" } } }), mdev, SIGN),
    "Мария Волкова",
  );
  // A template with parameters, or of another key, says more than the action.
  assert.equal(entrySummary(entry("a", { action: "auth.login", actionLabel: "Вход в систему", summary: "Неудачный вход: x@y", meta: { i18n: { key: "auth.login.failed", params: { login: "x@y" } } } })), "Неудачный вход: x@y");
  assert.equal(entrySummary(entry("a", { summary: "Создана тема «Тема 1»" })), "Создана тема «Тема 1»");
  assert.equal(entrySummary(entry("a")), null);
});

test("entrySectionLabel: the section by the action's prefix, the category for an unknown action", () => {
  assert.equal(entrySectionLabel(entry("a", { action: "homework.issue", category: "DATA" }), ru), "ДЗ");
  assert.equal(entrySectionLabel(entry("a", { action: "open_lesson.signup", category: "DATA" }), ru), "Занятия");
  assert.equal(entrySectionLabel(entry("a", { action: "lesson_plan", category: "AI" }), ru), "ИИ");
  assert.equal(entrySectionLabel(entry("a", { action: "topic.create", category: "DATA" }), en), "Problem bank");
  assert.equal(entrySectionLabel(entry("a", { action: "mystery.thing", category: "DATA" }), ru), "Данные");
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

  const failed = await mock.api.developer.getJournal(toJournalQuery({ ...initialJournalState({ days: 0 }), outcome: "failed" }));
  assert.ok(failed.total < all.total);
  assert.ok(failed.entries.every((row) => row.outcome === "failed"));

  const ai = await mock.api.developer.getJournal(toJournalQuery({ ...initialJournalState({ days: 0 }), category: "AI" }));
  assert.ok(ai.entries.every((row) => row.category === "AI"));

  const picked = await mock.api.developer.getJournal(toJournalQuery(initialJournalState({ days: 0, section: "ai,bank" })));
  assert.ok(picked.total > 0);
  assert.ok(picked.total < all.total);
  assert.ok(picked.entries.every((row) => row.category === "AI" || row.action.startsWith("topic.")));

  const withActor = all.entries.find((row) => row.actorId !== null);
  assert.ok(withActor?.actorId);
  const mine = await mock.api.developer.getJournal(toJournalQuery(withJournalActor(initialJournalState({ days: 0 }), withActor.actorId)));
  assert.ok(mine.entries.every((row) => row.actorId === withActor.actorId));
  assert.equal(journalChips(withJournalActor(initialJournalState(), withActor.actorId), mine.actorName, ru)[0]?.label.startsWith("Кто: "), true);

  const file = await mock.api.developer.exportJournal(toJournalExportQuery(initialJournalState({ days: 0 })), "json");
  assert.match(file.fileName, /\.json$/);
});
