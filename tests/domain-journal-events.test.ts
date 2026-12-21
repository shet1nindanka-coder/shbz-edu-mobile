// Ported from the site (tests/journal-events.test.ts): the same cases against the ported modules. [MOBILE]
// differences: section conditions are predicates over a row (no Prisma `where` shapes to compare), so the
// «условие выборки» cases check rows instead; the action scan reads the mock (`src/mock`), the code that
// writes the app's journal; the list-toolbar helpers are tested with their component
// (tests/list-toolbar-logic.test.ts) and the server-error sanitizer is not ported (94 R29).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
/// <reference path="../node_modules/@types/node/fs.d.ts" />
/// <reference path="../node_modules/@types/node/path.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { mergeAiProfileParams, profileChangesText, renderAuditText, studentNounInGender } from "@/domain/audit-text";
import { createAuditThrottle, takeAuditSlot } from "@/domain/audit-throttle";
import { AuditCategory } from "@/domain/enums";
import {
  JOURNAL_SECTIONS,
  journalQueryString,
  journalSectionOf,
  journalSectionWhere,
  journalWhere,
  parseJournalFilters,
  type JournalRow
} from "@/domain/journal-query";
import { planErrorCodeOf, planErrorValue } from "@/domain/plan-error";
import { diffSiteSettings, formatSettingChanges } from "@/domain/site-settings-diff";
import { en } from "@/lib/i18n/dictionaries/en";
import { ru } from "@/lib/i18n/dictionaries/ru";

declare const __dirname: string;

/*
 * Новые записи журнала действий (решение владельца 09.12.2026): сдерживание повторов, разделы
 * журнала, «было → стало» в настройках, безопасная выжимка ошибок сервера и тексты записей.
 */

function row(overrides: Partial<JournalRow> = {}): JournalRow {
  return {
    actorId: "user-1",
    actorName: "Иван Петров",
    targetType: null,
    targetId: null,
    targetLabel: null,
    summary: null,
    category: AuditCategory.DATA,
    action: "homework.assign",
    outcome: "succeeded",
    createdAt: new Date(Date.UTC(2026, 11, 8, 12)),
    meta: null,
    ...overrides
  };
}

test("сдерживание: одна запись в окно, пропущенные — числом в следующей", () => {
  const state = createAuditThrottle();

  assert.deepEqual(takeAuditSlot(state, "login:a", 0, 1000), { write: true, suppressed: 0 });
  assert.deepEqual(takeAuditSlot(state, "login:a", 100, 1000), { write: false });
  assert.deepEqual(takeAuditSlot(state, "login:a", 999, 1000), { write: false });
  // Другой ключ живёт своим окном.
  assert.deepEqual(takeAuditSlot(state, "login:b", 500, 1000), { write: true, suppressed: 0 });
  assert.deepEqual(takeAuditSlot(state, "login:a", 1000, 1000), { write: true, suppressed: 2 });
  assert.deepEqual(takeAuditSlot(state, "login:a", 2500, 1000), { write: true, suppressed: 0 });
});

test("разделы: ИИ — вся категория AI, остальные — по префиксу действия", () => {
  const of = (action: string, category: AuditCategory = AuditCategory.DATA) => journalSectionOf({ action, category });

  assert.equal(of("homework_plan.edit", AuditCategory.AI), "ai");
  assert.equal(of("ai.refused", AuditCategory.AI), "ai");
  assert.equal(of("homework.assign"), "homework");
  assert.equal(of("homework.ai_edit"), "homework");
  assert.equal(of("lesson.create"), "lessons");
  assert.equal(of("open_lesson.signup"), "lessons");
  assert.equal(of("progress.status"), "progress");
  assert.equal(of("parent_call.record"), "students");
  assert.equal(of("student_profile.update"), "students");
  assert.equal(of("auth.login", AuditCategory.AUTH), "accounts");
  assert.equal(of("auth.login_blocked", AuditCategory.AUTH), "accounts");
  assert.equal(of("student.create"), "accounts");
  assert.equal(of("profile.password_change", AuditCategory.AUTH), "accounts");
  assert.equal(of("topic.import"), "bank");
  assert.equal(of("developer.settings_saved"), "panel");
  assert.equal(of("system.retention"), "panel");
  assert.equal(of("server.error"), "errors");
  // «lesson.» не цепляет «lesson_plan.» и «lesson_item.», «homework.» — «homework_plan.».
  assert.equal(of("lesson_plan.whatever"), null);
  assert.equal(of("homework_plan.whatever"), null);
  assert.equal(of("unknown.action"), null);
});

test("разделы: условие выборки и разбор адреса", () => {
  // [MOBILE] The site compares Prisma shapes; here the same conditions are checked on rows.
  assert.equal(journalSectionWhere("ai")(row({ category: AuditCategory.AI, action: "homework.ai_edit" })), true);
  assert.equal(journalSectionWhere("ai")(row()), false);
  assert.equal(journalSectionWhere("lessons")(row({ action: "lesson.create" })), true);
  assert.equal(journalSectionWhere("lessons")(row({ action: "open_lesson.signup" })), true);
  assert.equal(journalSectionWhere("lessons")(row({ action: "lesson_plan.create" })), false);
  // An AI row never belongs to another section, even with its prefix.
  assert.equal(journalSectionWhere("lessons")(row({ action: "lesson.create", category: AuditCategory.AI })), false);

  assert.deepEqual(parseJournalFilters({ section: "homework" }).sections, ["homework"]);
  assert.deepEqual(parseJournalFilters({ section: "EVIL" }).sections, []);
  // Несколько разделов: порядок — как в панели, неизвестные и повторы отброшены.
  assert.deepEqual(parseJournalFilters({ section: "errors,EVIL,homework,errors" }).sections, ["homework", "errors"]);
  // Старые ссылки с ?category= продолжают работать.
  assert.equal(parseJournalFilters({ category: "AI" }).category, AuditCategory.AI);

  const filters = parseJournalFilters({ section: "errors", q: "Иван" });
  assert.match(journalQueryString(filters), /section=errors/);

  // Раздел и поиск по людям — оба должны выполниться.
  const where = journalWhere(filters, Date.UTC(2026, 11, 9), ["user-1"]);
  assert.equal(where(row({ action: "server.error" })), true);
  assert.equal(where(row({ action: "homework.assign" })), false);
  assert.equal(where(row({ action: "server.error", actorId: "user-2", actorName: "Анна" })), false);

  // Несколько разделов — любой из них, вместе с остальными условиями.
  const several = journalWhere(parseJournalFilters({ section: "homework,ai" }), Date.UTC(2026, 11, 9));
  assert.equal(several(row()), true);
  assert.equal(several(row({ action: "lesson.create", category: AuditCategory.AI })), true);
  assert.equal(several(row({ action: "lesson.create" })), false);
  assert.match(journalQueryString(parseJournalFilters({ section: "ai,homework" })), /section=homework%2Cai/);

  // Без раздела и поиска строки не отсекаются.
  assert.equal(journalWhere(parseJournalFilters({}), Date.UTC(2026, 11, 9))(row({ action: "unknown.action" })), true);
});

test("у каждого раздела есть подпись на обоих языках", () => {
  for (const section of JOURNAL_SECTIONS) {
    assert.ok(ru.planner.journal.sections[section], section);
    assert.ok(en.planner.journal.sections[section], section);
  }
});

// Все коды действий, которые мок пишет в журнал строкой: у каждого должна быть подпись в ленте,
// иначе строка журнала покажет голый код вида «homework.assign».
function collectAuditActions(): string[] {
  const actions = new Set<string>();
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);

      if (statSync(full).isDirectory()) {
        walk(full);
      } else if (/\.tsx?$/.test(name)) {
        const source = readFileSync(full, "utf8");

        for (const match of source.matchAll(/\baction: "([a-z_]+\.[a-z_.]+)"/g)) {
          actions.add(match[1]!);
        }
      }
    }
  };

  walk(path.join(__dirname, "..", "src", "mock"));

  return [...actions].sort();
}

test("каждое действие, которое пишется в журнал, подписано в ленте (ru и en)", () => {
  const actions = collectAuditActions();
  const ruActions: Record<string, string | undefined> = ru.planner.journal.actions;
  const enActions: Record<string, string | undefined> = en.planner.journal.actions;

  assert.ok(actions.length > 0, "в моке не нашлось ни одной записи журнала");

  const missing = actions.filter((action) => !ruActions[action] || !enActions[action]);
  assert.deepEqual(missing, []);
});

test("настройки: было → стало только по изменённым ключам", () => {
  const before = { aiModel: "gpt-6.1-sol", aiDailyLimit: 200, aiEnabled: true, loginHelpContact: "" };
  const after = { aiModel: "gpt-6-luna", aiDailyLimit: 200, aiEnabled: false, loginHelpContact: "x".repeat(80) };
  const changes = diffSiteSettings(before, after);

  assert.deepEqual(
    changes.map((change) => change.key),
    ["aiModel", "aiEnabled", "loginHelpContact"]
  );
  assert.deepEqual(changes[0], { key: "aiModel", from: "gpt-6.1-sol", to: "gpt-6-luna" });
  assert.equal(changes[2]!.from, "—");
  assert.ok(changes[2]!.to.length <= 60 && changes[2]!.to.endsWith("…"));
  assert.equal(formatSettingChanges(changes.slice(0, 2)), "aiModel: gpt-6.1-sol → gpt-6-luna; aiEnabled: true → false");
  assert.deepEqual(diffSiteSettings(before, { ...before }), []);
});

test("подсказки ИИ: серия автосохранений сливается, текст заметки не попадает", () => {
  const texts = ru.audit.profileChanges;

  assert.equal(profileChangesText({ speedFrom: 4, speedTo: 6, noteChanged: false }, texts), "скорость 4 → 6");
  assert.equal(profileChangesText({ speedFrom: null, speedTo: 6, noteChanged: true }, texts), "скорость — → 6, заметка изменена");
  assert.equal(profileChangesText({ speedFrom: 5, speedTo: 5, noteChanged: false }, texts), "без изменений");

  // Первое сохранение 4 → 5, второе 5 → 7 с правкой заметки: в журнале 4 → 7 и «заметка изменена».
  const merged = mergeAiProfileParams(
    { name: "Иван", speedFrom: 4, speedTo: 5, noteChanged: false },
    { name: "Иван", speedFrom: 5, speedTo: 7, noteChanged: true }
  );
  assert.deepEqual(merged, { name: "Иван", speedFrom: 4, speedTo: 7, noteChanged: true });
  // Заметку правили в первом сохранении — во втором её не трогали, флаг остаётся.
  assert.equal(
    mergeAiProfileParams({ speedFrom: 4, speedTo: 4, noteChanged: true }, { speedFrom: 4, speedTo: 6, noteChanged: false }).noteChanged,
    true
  );
});

test("тексты новых записей: коды подписываются по словарю на языке читателя", () => {
  assert.equal(
    renderAuditText({ key: "lesson.attendance", params: { name: "Иван", status: "LATE" } }, "ru"),
    "Посещаемость ученика Иван: опоздал"
  );
  assert.equal(
    renderAuditText({ key: "lesson.attendance", params: { name: "Ivan", status: "LATE" } }, "en"),
    "Attendance of Ivan: late"
  );
  assert.equal(
    renderAuditText({ key: "ai.refused", params: { kind: "homeworkChecks", reason: "budgetExhausted" } }, "ru"),
    "ИИ не запущен (проверка ДЗ): дневной бюджет исчерпан"
  );
  assert.equal(
    renderAuditText({ key: "topic.file_deleted", params: { title: "Дроби", kind: "answers" } }, "ru"),
    "Из темы «Дроби» удалён файл: ответы"
  );
  assert.equal(
    renderAuditText({ key: "ai.plan_failed", params: { name: "Иван", reason: "noCandidates" } }, "ru"),
    `Подбор для ученика Иван без результата: ${ru.planner.planErrors.noCandidates}`
  );
  assert.equal(
    renderAuditText({ key: "homework.ai_edit_failed", params: { name: "Ivan", reason: "editWhileChecking" } }, "en"),
    `AI edit of the homework of Ivan not applied: ${en.planner.planErrors.editWhileChecking}`
  );
  assert.equal(
    renderAuditText({ key: "student_profile.updated", params: { name: "Иван", speedFrom: 3, speedTo: 8, noteChanged: false } }, "ru"),
    "Подсказки ИИ об ученике Иван: скорость 3 → 8"
  );
  assert.equal(
    renderAuditText({ key: "parent_call.no_answer", params: { name: "Иван" } }, "ru"),
    "Звонок родителям ученика Иван: не ответили"
  );
});

test("код ошибки подбора из planError — и новый вид, и старая строка", () => {
  assert.equal(planErrorCodeOf(planErrorValue("emptyPlan")), "emptyPlan");
  assert.equal(planErrorCodeOf("Ученик не найден или удалён."), "studentMissing");
  assert.equal(planErrorCodeOf("что-то своё"), null);
});

test("отметка посещаемости в роде ученика: «была» у Марии, без рода — если род не угадан", () => {
  assert.equal(
    renderAuditText({ key: "lesson.attendance", params: { name: "Мария Волкова", status: "PRESENT" } }, "ru"),
    "Посещаемость ученицы Мария Волкова: была"
  );
  assert.equal(
    renderAuditText({ key: "lesson.attendance", params: { name: "Саша", status: "ABSENT" } }, "ru"),
    "Посещаемость ученика Саша: пропуск"
  );
});

test("журнал: «ученик» в роде ученицы, записи о просьбе пустить — без рода", () => {
  assert.equal(
    renderAuditText({ key: "parent_call.reached", params: { name: "Алина Котова" } }, "ru"),
    "Звонок родителям ученицы Алина Котова: дозвонились"
  );
  assert.equal(
    renderAuditText({ key: "homework.assigned", params: { name: "Мария Волкова", count: 2, deadlineAt: null } }, "ru").startsWith(
      "Выдано ДЗ ученице Мария Волкова"
    ),
    true
  );
  assert.equal(
    renderAuditText({ key: "parent_call.reached", params: { name: "Илья Смирнов" } }, "ru"),
    "Звонок родителям ученика Илья Смирнов: дозвонились"
  );
  assert.equal(studentNounInGender("Резюме об ученике {name}", "Алина Котова"), "Резюме об ученице {name}");
  // Род не угадан — как в шаблоне.
  assert.equal(studentNounInGender("ДЗ ученика {name}", "Саша"), "ДЗ ученика {name}");
  assert.equal(
    renderAuditText({ key: "open_lesson.join_approved", params: { name: "Мария Волкова", title: "Алгебра" } }, "ru"),
    "Пустили на занятие «Алгебра»: Мария Волкова"
  );
  assert.equal(
    renderAuditText({ key: "open_lesson.join_declined", params: { name: "Мария Волкова", title: "Алгебра" } }, "ru"),
    "Отказали в занятии «Алгебра»: Мария Волкова"
  );
});
