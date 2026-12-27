// Ported from the site (tests/record-text.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { auditActorNameFor, auditSummaryFor, renderAuditText, resolveAuditText, withAuditText } from "@/domain/audit-text";
import { homeworkNumbersLabel, legacyNotificationTitle, notificationTextFor, renderNotificationText } from "@/domain/notification-text";
import { SCHOOL_ZONE } from "@/domain/time-zone";

test("renderAuditText substitutes params in both languages", () => {
  const text = { key: "student.created" as const, params: { name: "Илья" } };

  assert.equal(renderAuditText(text, "ru"), "Создан ученик Илья");
  assert.equal(renderAuditText(text, "en"), "Student Илья created");
});

test("renderAuditText maps verdict and progress codes through the dictionary", () => {
  assert.equal(
    renderAuditText({ key: "lesson_item.check", params: { number: "12", verdict: "incorrect" } }, "en"),
    "Classwork: problem 12 — incorrect"
  );
  assert.equal(
    renderAuditText(
      { key: "progress.status", params: { source: "teacher", previousStatus: null, status: "GREEN", decision: "changed" } },
      "ru"
    ),
    "Отметка учителя: Без отметки → Решено. Статус изменён"
  );
  assert.equal(
    renderAuditText(
      { key: "progress.status", params: { source: "homework_check", previousStatus: "RED", status: "RED", decision: "unchanged" } },
      "en"
    ),
    "Homework check: Not solved → Not solved. Status already matches"
  );
});

test("renderAuditText formats *At params as dates of the locale", () => {
  const rendered = renderAuditText({ key: "lesson.scheduled", params: { startsAt: "2026-04-08T09:05:00.000Z" } }, "en");

  assert.match(rendered, /^Lesson time: \d{2}\/\d{2}\/2026, \d{2}:\d{2}$/);
});

test("withAuditText keeps existing meta and resolveAuditText reads it back", () => {
  const meta = withAuditText({ login: "ilya" }, { key: "auth.login.failed", params: { login: "ilya" } });

  assert.deepEqual(meta, { login: "ilya", i18n: { key: "auth.login.failed", params: { login: "ilya" } } });
  assert.deepEqual(resolveAuditText(meta), { key: "auth.login.failed", params: { login: "ilya" } });
  assert.equal(resolveAuditText({ i18n: { key: "unknown.key" } }), null);
  assert.equal(resolveAuditText(null), null);
});

test("auditSummaryFor translates legacy constant summaries and keeps unknown text", () => {
  assert.equal(auditSummaryFor({ summary: "Вход в систему", meta: null }, "en"), "Signed in");
  assert.equal(auditSummaryFor({ summary: "Вход в систему", meta: null }, "ru"), "Вход в систему");
  assert.equal(auditSummaryFor({ summary: "Неудачный вход: x", meta: null }, "en"), "Неудачный вход: x");
  assert.equal(auditSummaryFor({ summary: null, meta: { i18n: { key: "auth.logout" } } }, "en"), "Signed out");
  assert.equal(auditActorNameFor("Автопроверка", "en"), "AI check");
  assert.equal(auditActorNameFor("Иван", "en"), "Иван");
});

test("renderNotificationText builds homework notifications with plural forms and dates", () => {
  const params = { variant: "assigned", topic: "Логарифмы", numbers: "12, 13", count: 2, deadlineAt: "2026-04-08T15:00:00.000Z" };
  const ru = renderNotificationText("homework-assigned", params, "ru");
  const en = renderNotificationText("homework-assigned", params, "en");

  assert.equal(ru?.title, "Учитель выдал ДЗ по теме «Логарифмы»");
  assert.match(ru?.body ?? "", /^Номера 12, 13 · срок 8 апреля/);
  assert.equal(en?.title, "Your teacher assigned homework on “Логарифмы”");
  assert.match(en?.body ?? "", /^Problems 12, 13 · due 8 April/);

  const single = renderNotificationText("homework-assigned", { ...params, variant: "deadline", count: 1, numbers: "7" }, "ru");
  assert.equal(single?.title, "Назначен срок по теме «Логарифмы»");
  assert.match(single?.body ?? "", /^Номер 7 · срок/);
});

test("renderNotificationText composes the auto-check body", () => {
  assert.equal(
    renderNotificationText("homework-checked", { correct: 3, incorrect: 1, uncertain: 0, applied: 4 }, "ru")?.body,
    "Автопроверка: верно — 3, перерешать — 1. Обновлено статусов: 4."
  );
  assert.equal(
    renderNotificationText("homework-checked", { correct: 3, incorrect: 1, uncertain: 2, applied: 0 }, "en")?.body,
    "AI check: correct — 3, to redo — 1, needs manual review — 2. Statuses unchanged."
  );
});

test("«Учитель проверил ДЗ»: ДЗ названо как на сайте, нулей нет", () => {
  const params = { title: null, order: 2, topics: "Логарифмы, Дроби", solved: 1, mistakes: 0, unsolved: 2 };

  assert.deepEqual(renderNotificationText("homework-reviewed", params, "ru"), {
    title: "Учитель проверил ДЗ",
    body: "ДЗ 2 · Логарифмы, Дроби: решено — 1, не решено — 2"
  });
  assert.equal(renderNotificationText("homework-reviewed", { ...params, title: "К контрольной", unsolved: 0 }, "ru")?.body, "К контрольной · Логарифмы, Дроби: решено — 1");
  assert.equal(renderNotificationText("homework-reviewed", params, "en")?.body, "Homework 2 · Логарифмы, Дроби: solved — 1, not solved — 2");
});

test("notificationTextFor falls back to stored text and translates known legacy titles", () => {
  const legacy = { type: "parent_call_due", title: "Пора позвонить родителям", body: "Иван: успешных звонков ещё не было.", params: null };

  assert.deepEqual(notificationTextFor(legacy, "ru"), { title: "Пора позвонить родителям", body: "Иван: успешных звонков ещё не было." });
  assert.equal(notificationTextFor(legacy, "en").title, "Time to call the parents");
  assert.equal(legacyNotificationTitle("Рассылка от разработчика", "en"), "Рассылка от разработчика");
  assert.equal(
    notificationTextFor({ type: "broadcast", title: "Важное", body: "Текст", params: { any: 1 } }, "en").title,
    "Важное"
  );
});

test("renderNotificationText names the numbers of a homework edit and skips empty parts", () => {
  const base = { variant: "edited", topic: "Логарифмы", topicCount: 1, deadlineAt: "2026-04-08T15:00:00.000Z" };
  const ru = renderNotificationText("homework-assigned", { ...base, added: 1, removed: 0, addedNumbers: "204" }, "ru");

  assert.equal(ru?.title, "Учитель изменил ДЗ по теме «Логарифмы»");
  assert.match(ru?.body ?? "", /^Добавлен № 204 · срок 8 апреля/);
  assert.doesNotMatch(ru?.body ?? "", /убран/);

  const both = renderNotificationText(
    "homework-assigned",
    { ...base, deadlineAt: null, added: 2, removed: 1, addedNumbers: "204, 205", removedNumbers: "112" },
    "en"
  );
  assert.equal(both?.body, "Added Nos. 204, 205 · removed No. 112");

  // Старое уведомление без кодов — числами, но тоже без нулей.
  const legacy = renderNotificationText("homework-assigned", { ...base, deadlineAt: null, added: 0, removed: 2 }, "ru");
  assert.equal(legacy?.body, "Убрано номеров: 2");
});

test("homeworkNumbersLabel lists codes by id in numeric order", () => {
  const numbers = [
    { id: "a", number: "205" },
    { id: "b", number: "112" },
    { id: "c", number: "0204" }
  ];

  assert.equal(homeworkNumbersLabel(["a", "c", "b"], numbers), "112, 0204, 205");
  assert.equal(homeworkNumbersLabel(["x"], numbers), null);
});

test("напоминание о звонке: «31 день назад» с формой по числу, а не «дн.» (QA 09.12.2026)", () => {
  const params = { name: "Иван", state: "due", hasReachedCall: true, days: 31 };

  assert.equal(renderNotificationText("parent_call_due", params, "ru")?.body, "Иван: последний звонок был 31 день назад.");
  assert.equal(renderNotificationText("parent_call_due", { ...params, days: 45 }, "en")?.body, "Иван: the last call was 45 days ago.");
});

test("сводка о звонках родителям: число учеников с формой, просроченные — отдельно", () => {
  assert.deepEqual(renderNotificationText("parent_call_due", { count: 27, overdue: 5 }, "ru"), {
    title: "Пора позвонить: 27 учеников",
    body: "Просрочено, 45 дней и дольше без разговора: 5. Они первые в списке."
  });
  assert.equal(renderNotificationText("parent_call_due", { count: 1, overdue: 0 }, "ru")?.title, "Пора позвонить: 1 ученик");
  assert.equal(renderNotificationText("parent_call_due", { count: 22, overdue: 0 }, "ru")?.title, "Пора позвонить: 22 ученика");
  assert.deepEqual(renderNotificationText("parent_call_due", { count: 1, overdue: 0 }, "en"), {
    title: "Time to call the parents: 1 student",
    body: "No one has spoken to their parents for 30 days or more."
  });
});

test("renderNotificationText tells the student whether they were let into a lesson", () => {
  const base = { title: "Разбор производных", startsAt: "2026-12-10T01:35:00.000Z" };
  const approved = renderNotificationText("lesson-join-decided", { ...base, decision: "approve" }, "ru");
  const declined = renderNotificationText("lesson-join-decided", { ...base, decision: "decline" }, "en");

  assert.equal(approved?.title, "Тебя пустили на занятие «Разбор производных»");
  assert.equal(approved?.body, "Задания — на вкладке «Занятие».");
  assert.equal(declined?.title, "You couldn't be let into the lesson “Разбор производных”");
  assert.equal(declined?.body, "Pick another lesson in the schedule.");

  // [MOBILE] Europe/Moscow is SCHOOL_ZONE (a DisplayZone, not an IANA name).
  const auto = renderNotificationText(
    "lesson-join-decided",
    { ...base, title: "Математика, четверг 04:35", autoTitle: true, subject: "MATH", decision: "approve" },
    "en",
    SCHOOL_ZONE
  );
  assert.match(auto?.title ?? "", /^You were let into the lesson “Maths, Thursday 04:35”$/);
});

test("отмена занятия: на другое зовём только того, кто записывался сам", () => {
  const params = { title: "Производная", startsAt: "2026-12-22T12:00:00.000Z" };

  assert.deepEqual(renderNotificationText("lesson-cancelled", params, "ru", SCHOOL_ZONE), {
    title: "Занятие «Производная» отменено",
    body: "Оно было назначено на 22 декабря в 15:00. Запись снята — выбери другое занятие в расписании."
  });
  // Занятие назначил учитель: записи у ученика не было.
  assert.equal(
    renderNotificationText("lesson-cancelled", { ...params, variant: "assigned" }, "ru", SCHOOL_ZONE)?.body,
    "Оно было назначено на 22 декабря в 15:00."
  );
  assert.equal(
    renderNotificationText("lesson-cancelled", { ...params, variant: "assigned" }, "en", SCHOOL_ZONE)?.body,
    "It was scheduled for 22 December at 15:00."
  );
});

// [MOBILE] The site has no case for the board's PDF.
test("PDF доски: когда закончится хранение, и заголовок занятия на языке читателя", () => {
  const params = { title: "Производная", startsAt: "2026-12-22T12:00:00.000Z", until: "2026-12-29T14:30:00.000Z" };

  assert.deepEqual(renderNotificationText("whiteboard-pdf", params, "ru", SCHOOL_ZONE), {
    title: "Доска занятия «Производная» сохранена",
    body: "PDF доски можно скачать до 29 декабря в 17:30: нажми на уведомление или открой занятие в расписании."
  });
  assert.equal(
    renderNotificationText("whiteboard-pdf", params, "en", SCHOOL_ZONE)?.body,
    "You can download the whiteboard PDF until 29 December at 17:30: tap this notification or open the lesson in the schedule."
  );

  const auto = { ...params, title: "Математика, вторник 15:00", autoTitle: true, subject: "MATH" };
  assert.equal(renderNotificationText("whiteboard-pdf", auto, "en", SCHOOL_ZONE)?.title, "The whiteboard of “Maths, Tuesday 15:00” has been saved");
});
