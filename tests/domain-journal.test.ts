// Ported from the site (tests/journal-export.test.ts). [MOBILE] `journalWhere` / `journalPeopleWhere` return
// predicates here, so the cases that inspected the Prisma `where` object check the same conditions on rows.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildJournalCsv,
  buildJournalJson,
  csvCell,
  journalExportFileName,
  plannerMetaOf,
  type JournalCsvHeaders,
  type JournalExportRow
} from "@/domain/journal-export";
import {
  JOURNAL_MAX,
  JOURNAL_STEP,
  journalQueryString,
  journalPeopleWhere,
  journalWhere,
  type JournalRow,
  nextJournalShow,
  parseJournalFilters,
  parseJournalShow
} from "@/domain/journal-query";

const headers: JournalCsvHeaders = {
  when: "Когда",
  who: "Кто",
  role: "Роль",
  category: "Категория",
  action: "Действие",
  actionCode: "Код",
  outcome: "Итог",
  target: "Над кем",
  summary: "Описание",
  teacherNote: "Промпт учителя",
  resultItems: "Подобрано",
  resultSummary: "Пояснение",
  model: "Модель",
  inputTokens: "Вход",
  outputTokens: "Выход",
  cost: "₽",
  duration: "мс",
  error: "Ошибка",
  details: "Детали"
};

function row(overrides: Partial<JournalExportRow> = {}): JournalExportRow {
  return {
    id: "a1",
    createdAt: new Date("2026-11-28T07:00:00Z"),
    when: "28.11.2026, 10:00",
    actorName: "Анна",
    actorRole: "учитель",
    category: "ИИ",
    actionLabel: "ИИ-план урока",
    action: "lesson_plan.generate",
    outcome: "успешно",
    targetLabel: "Юля",
    summary: "План урока для Юля",
    model: "gpt",
    inputTokens: 1200,
    outputTokens: 300,
    costRub: "1.50",
    durationMs: 4000,
    error: null,
    clientIp: null,
    meta: {
      planKind: "LESSON",
      teacherNote: "только 3 уровень; без параметров",
      resultItems: ["Многочлены · № 1.3.4"],
      resultExtraItems: ["Многочлены · № 1.3.9"],
      resultSummary: "Разогрев и пробелы"
    },
    ...overrides
  };
}

function auditRow(overrides: Partial<JournalRow> = {}): JournalRow {
  return {
    actorId: "u0",
    actorName: "Анна",
    targetType: "Lesson",
    targetId: "l1",
    targetLabel: "Юля",
    summary: "План урока для Юля",
    category: "AI",
    action: "lesson_plan.generate",
    outcome: "failed",
    createdAt: new Date("2026-11-28T07:00:00Z"),
    meta: null,
    ...overrides
  };
}

test("plannerMetaOf reads the teacher prompt and the selection, ignores other entries", () => {
  assert.deepEqual(plannerMetaOf(row().meta), {
    teacherNote: "только 3 уровень; без параметров",
    resultItems: ["Многочлены · № 1.3.4"],
    resultExtraItems: ["Многочлены · № 1.3.9"],
    resultSummary: "Разогрев и пробелы"
  });
  assert.equal(plannerMetaOf({ attempt: 1 }), null);
  assert.equal(plannerMetaOf(null), null);
  assert.equal(plannerMetaOf(["x"]), null);
  assert.equal(plannerMetaOf({ planKind: "HOMEWORK", teacherNote: "  " })?.teacherNote, null);
});

test("csvCell quotes everything and defuses spreadsheet formulas", () => {
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(12), '"12"');
  assert.equal(csvCell('он сказал "да"; ок'), '"он сказал ""да""; ок"');
  assert.equal(csvCell("=HYPERLINK(1)"), `"'=HYPERLINK(1)"`);
  assert.equal(csvCell("-5ab"), `"'-5ab"`);
  // Excel с разделителем-запятой режет строку по запятым: логин со страницы входа стал бы формулой в новой ячейке.
  assert.equal(csvCell("x,=webservice(1)"), `"x,'=webservice(1)"`);
  assert.equal(csvCell('x, "=1+1'), `"x, ""'=1+1"`);
  assert.equal(csvCell("a;@b\n+c\t-d"), `"a;'@b\n'+c\t'-d"`);
  assert.equal(csvCell("a-b, c = d, e@f.ru"), '"a-b, c = d, e@f.ru"');
});

test("buildJournalCsv: BOM, semicolons, teacher prompt and picked problems in their own columns", () => {
  const csv = buildJournalCsv([row(), row({ id: "a2", meta: null, action: "auth.login" })], headers);

  assert.ok(csv.startsWith("﻿"));
  const lines = csv.slice(1).trimEnd().split("\r\n");
  assert.equal(lines[0].split(";").length, 19);
  assert.ok(lines[1].includes('"только 3 уровень; без параметров"'));
  assert.ok(lines[1].includes('"Многочлены · № 1.3.4\n+ Многочлены · № 1.3.9"'));
  assert.ok(lines[1].includes('"Разогрев и пробелы"'));
  // Запись без meta — пустые ячейки подбора, а не падение.
  assert.ok(csv.includes('"auth.login"'));
});

test("buildJournalJson keeps the full meta and ISO dates", () => {
  const parsed = JSON.parse(buildJournalJson([row()])) as { createdAt: string; meta: { teacherNote: string } }[];

  assert.equal(parsed[0].createdAt, "2026-11-28T07:00:00.000Z");
  assert.equal(parsed[0].meta.teacherNote, "только 3 уровень; без параметров");
});

test("journalExportFileName", () => {
  assert.equal(journalExportFileName("csv", new Date("2026-11-28T10:00:00Z")), "journal-2026-11-28.csv");
  assert.equal(journalExportFileName("json", new Date("2026-11-28T10:00:00Z")), "journal-2026-11-28.json");
});

test("journal filters: same parsing for the page and the export", () => {
  const filters = parseJournalFilters({ category: "AI", action: " lesson_plan ", outcome: "failed", days: "30" });

  assert.deepEqual(filters, {
    query: null,
    sections: [],
    category: "AI",
    actorId: null,
    actionQuery: "lesson_plan",
    outcome: "failed",
    days: 30
  });
  assert.equal(parseJournalFilters({}).days, 7);
  assert.equal(parseJournalFilters({ days: "0" }).days, 0);
  assert.equal(parseJournalFilters({ category: "EVIL" }).category, null);

  const now = Date.UTC(2026, 10, 28);
  const where = journalWhere(filters, now);
  const match = auditRow({ createdAt: new Date(now - 30 * 86_400_000) });
  assert.equal(where(match), true);
  assert.equal(where({ ...match, category: "DATA" }), false);
  assert.equal(where({ ...match, action: "auth.login" }), false);
  assert.equal(where({ ...match, outcome: "succeeded" }), false);
  assert.equal(where({ ...match, createdAt: new Date(now - 30 * 86_400_000 - 1) }), false);
  assert.equal(journalWhere({ ...filters, days: 0 }, now)({ ...match, createdAt: new Date(0) }), true);
  assert.equal(journalWhere({ ...filters, actorId: "u9" }, now)(match), false);
  assert.equal(journalWhere({ ...filters, actorId: "u9" }, now)({ ...match, actorId: "u9" }), true);

  assert.equal(
    journalQueryString(filters, { format: "csv" }),
    "category=AI&action=lesson_plan&outcome=failed&days=30&format=csv"
  );
});

// [MOBILE] The site compares the Prisma condition; here the same rule is a predicate over a row.
test("«Только сбои сайта»: чужие пароли, отказы подбора и запрет камеры сбоями не считаются", () => {
  const now = Date.UTC(2026, 11, 23);
  const filters = parseJournalFilters({ outcome: "broken", days: "1" });
  const failed = auditRow({ outcome: "failed", category: "DATA", action: "server.error", createdAt: new Date(now - 60_000) });
  const broken = (overrides: Partial<typeof failed>) => journalWhere(filters, now)({ ...failed, ...overrides });

  assert.equal(broken({}), true);
  assert.equal(broken({ outcome: "ok" }), false);
  assert.equal(broken({ category: "AUTH", action: "auth.login" }), false);
  assert.equal(broken({ createdAt: new Date(now - 2 * 86_400_000) }), false);
  // Эти действия не выходят и у исправного сайта — поломку отличает только причина.
  for (const action of ["ai.refused", "ai.plan_failed", "homework.ai_edit", "lesson.call_failed"]) {
    assert.equal(broken({ category: "AI", action }), false, action);
    for (const reason of ["noCandidates", "queueFull", "camera_denied", "failed", 5]) assert.equal(broken({ action, meta: { reason } }), false, `${action} ${reason}`);
    // «Модель не вернула план» — сбой, хотя записан тем же действием, что «подбору нечего предложить».
    for (const reason of ["unavailable", "emptyPlan", "network", "server", "lost", "other"]) assert.equal(broken({ action, meta: { reason } }), true, `${action} ${reason}`);
  }
  assert.equal(journalQueryString(filters), "outcome=broken&days=1");
  // Вместе с категорией из старой ссылки: условия складываются, а не затирают друг друга.
  assert.equal(journalWhere(parseJournalFilters({ outcome: "broken", category: "AI" }), now)(failed), false);
  assert.equal(parseJournalFilters({ outcome: "ok" }).outcome, null);
});

test("journal search: только люди — имя в записи или аккаунт с таким именем", () => {
  assert.equal(journalPeopleWhere(null, []), null);
  assert.equal(journalPeopleWhere("   ", ["u1"]), null);
  // Без поиска запись не отсекается по людям.
  assert.equal(journalWhere(parseJournalFilters({ days: "0" }), 0)(auditRow({ actorName: null, summary: null })), true);

  const where = journalPeopleWhere("Гриша  Гукасян", ["u1", "u2"]);
  assert.ok(where);
  const stranger = auditRow({ actorId: "x", actorName: "Анна", targetLabel: null, summary: "Вход", meta: null });
  // Каждое слово — в имени, объекте или описании (регистр не важен).
  assert.equal(where(stranger), false);
  assert.equal(where({ ...stranger, actorName: "ГРИША", summary: "Урок для Гукасян" }), true);
  assert.equal(where({ ...stranger, actorName: "Гриша" }), false);
  // И в варианте с другой раскладкой: «uhbif» — это «гриша» на английской.
  assert.equal(where({ ...stranger, targetLabel: "uhbif uerfczy" }), true);
  // Аккаунт подошёл по имени: кто действовал, над кем.
  assert.equal(where({ ...stranger, actorId: "u1" }), true);
  assert.equal(where({ ...stranger, targetType: "User", targetId: "u2" }), true);
  assert.equal(where({ ...stranger, targetType: "Lesson", targetId: "u2" }), false);
  // Отметки прогресса: имени в тексте нет — ученик в meta.studentId.
  assert.equal(where({ ...stranger, meta: { studentId: "u1" } }), true);
  assert.equal(where({ ...stranger, meta: { studentId: "u3" } }), false);

  // Ни один аккаунт не подошёл — остаётся поиск по снимку имени в записи (удалённые люди).
  const byName = journalPeopleWhere("Андрей", []);
  assert.equal(byName?.({ ...stranger, actorId: "u1", actorName: "Андрей (удалён)" }), true);
  assert.equal(byName?.({ ...stranger, actorId: "u1" }), false);

  const filtered = journalWhere(parseJournalFilters({ q: "Гриша", category: "AI", days: "0" }), 0, ["u1"]);
  assert.equal(filtered({ ...stranger, actorId: "u1" }), true);
  assert.equal(filtered({ ...stranger, actorId: "u1", category: "DATA" }), false);
});

test("journal: порции «Показать ещё» и адрес без умолчаний", () => {
  assert.equal(parseJournalShow(undefined), JOURNAL_STEP);
  assert.equal(parseJournalShow("10"), JOURNAL_STEP);
  assert.equal(parseJournalShow("100000"), JOURNAL_MAX);
  assert.equal(nextJournalShow(50, 51), 100);
  assert.equal(nextJournalShow(50, 50), null);
  assert.equal(nextJournalShow(JOURNAL_MAX, JOURNAL_MAX + 1), null);
  // Период по умолчанию в адрес не пишется.
  assert.equal(journalQueryString(parseJournalFilters({ category: "AUTH", days: "7" })), "category=AUTH");
  assert.equal(journalQueryString(parseJournalFilters({ q: " анна ", days: "30" })), "q=%D0%B0%D0%BD%D0%BD%D0%B0&days=30");
  assert.equal(parseJournalFilters({ days: "" }).days, 7);
});
