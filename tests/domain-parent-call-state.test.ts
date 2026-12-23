// Ported from the site (tests/parent-call-state.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  PARENT_CALL_DUE_DAYS,
  PARENT_CALL_NOTIFICATION_TYPE,
  PARENT_CALL_OVERDUE_DAYS,
  calendarDaysBetween,
  parentCallDayBounds,
  parentCallMomentFor,
  pickParentCallPage,
  resolveParentCallDate,
  resolveParentCallReminder,
  summarizeDueParentCalls
} from "@/domain/parent-call-state";
import { mskDate } from "@/domain/moscow-time";

const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days: number, now: Date) {
  return new Date(now.getTime() - days * DAY_MS);
}

test("свежий успешный звонок — состояние ok, дни до срока считаются", () => {
  const now = new Date("2026-08-21T12:00:00+03:00");
  const reminder = resolveParentCallReminder({
    lastReachedAt: daysAgo(10, now),
    studentCreatedAt: daysAgo(300, now),
    now
  });

  assert.equal(reminder.state, "ok");
  assert.equal(reminder.daysSinceAnchor, 10);
  assert.equal(reminder.daysUntilDue, PARENT_CALL_DUE_DAYS - 10);
  assert.equal(reminder.hasReachedCall, true);
});

test("30 дней с успешного звонка — пора позвонить", () => {
  const now = new Date("2026-08-21T12:00:00+03:00");
  const reminder = resolveParentCallReminder({
    lastReachedAt: daysAgo(PARENT_CALL_DUE_DAYS, now),
    studentCreatedAt: daysAgo(400, now),
    now
  });

  assert.equal(reminder.state, "due");
  assert.equal(reminder.daysUntilDue, 0);
});

test("45+ дней — просрочено", () => {
  const now = new Date("2026-08-21T12:00:00+03:00");
  const reminder = resolveParentCallReminder({
    lastReachedAt: daysAgo(PARENT_CALL_OVERDUE_DAYS, now),
    studentCreatedAt: daysAgo(400, now),
    now
  });

  assert.equal(reminder.state, "overdue");
});

test("успешных звонков не было — якорь от даты создания ученика", () => {
  const now = new Date("2026-08-21T12:00:00+03:00");
  const fresh = resolveParentCallReminder({
    lastReachedAt: null,
    studentCreatedAt: daysAgo(5, now),
    now
  });

  assert.equal(fresh.state, "ok");
  assert.equal(fresh.hasReachedCall, false);

  const stale = resolveParentCallReminder({
    lastReachedAt: null,
    studentCreatedAt: daysAgo(60, now),
    now
  });

  assert.equal(stale.state, "overdue");
});

test("граница 29/30/44/45 дней", () => {
  const now = new Date("2026-08-21T12:00:00+03:00");
  const created = daysAgo(400, now);

  const at = (days: number) =>
    resolveParentCallReminder({ lastReachedAt: daysAgo(days, now), studentCreatedAt: created, now }).state;

  assert.equal(at(29), "ok");
  assert.equal(at(30), "due");
  assert.equal(at(44), "due");
  assert.equal(at(45), "overdue");
});

test("дни считаются календарно: вчерашний вечерний звонок — «1 день назад»", () => {
  // Звонок 20 августа 23:00, взгляд 21 августа 09:00 — прошло 10 часов,
  // но по календарю это вчера: показываем 1 день, а не «сегодня».
  const now = new Date("2026-08-21T09:00:00+03:00");
  const reminder = resolveParentCallReminder({
    lastReachedAt: new Date("2026-08-20T23:00:00+03:00"),
    studentCreatedAt: new Date("2025-09-01T10:00:00+03:00"),
    now
  });

  assert.equal(reminder.daysSinceAnchor, 1);
});

test("calendarDaysBetween игнорирует время внутри суток", () => {
  assert.equal(
    calendarDaysBetween(new Date("2026-08-20T23:59:00+03:00"), new Date("2026-08-21T00:01:00+03:00")),
    1
  );
  assert.equal(
    calendarDaysBetween(new Date("2026-08-21T00:01:00+03:00"), new Date("2026-08-21T23:59:00+03:00")),
    0
  );
});

test("сводка о звонках: считает «пора» и «просрочено», свежие и новые ученики не в счёт", () => {
  const now = new Date("2026-08-21T12:00:00+03:00");
  const student = (createdDays: number, reachedDays: number | null = null) => ({
    createdAt: daysAgo(createdDays, now),
    lastReachedAt: reachedDays === null ? null : daysAgo(reachedDays, now)
  });

  assert.deepEqual(summarizeDueParentCalls([student(5), student(300, 10)], null, now), { total: 0, overdue: 0, hasNews: false });
  // Класс завели в один день, ещё одному не дозванивались 60 дней: одно напоминание на всех.
  assert.deepEqual(summarizeDueParentCalls([student(31), student(31), student(31), student(300, 60), student(300, 2)], null, now), {
    total: 4,
    overdue: 1,
    hasNews: true
  });
});

test("сводка о звонках: новое напоминание — только когда кому-то стало «пора» или «просрочено» после прошлого", () => {
  // [MOBILE] Дни — календарные по Москве, поэтому и даты собраны по ней, а не по поясу процесса.
  const at = (month: number, day: number, hour = 9) => mskDate({ year: 2026, month, day, hour });
  const createdAt = at(7, 1);
  const hasNews = (now: Date, lastSummaryAt: Date, lastReachedAt: Date | null = null) =>
    summarizeDueParentCalls([{ createdAt, lastReachedAt }], lastSummaryAt, now).hasNews;

  // 31 июля стало «пора» — сводку прислали в тот же день, назавтра то же самое не повторяем.
  assert.equal(hasNews(at(7, 31), at(7, 30, 20)), true);
  assert.equal(hasNews(at(8, 1), at(7, 31)), false);
  // 15 августа — «просрочено»: ещё одно напоминание, и после него тишина.
  assert.equal(hasNews(at(8, 15), at(7, 31)), true);
  assert.equal(hasNews(at(9, 20), at(8, 15)), false);
  // Прошлая сводка была о других учениках, до срока этого: он — новость.
  assert.equal(hasNews(at(7, 31), at(7, 15)), true);
  // Состоявшийся звонок начинает новый период.
  assert.equal(hasNews(at(9, 10), at(8, 15), at(8, 10, 15)), true);
});

// [MOBILE] The day of a rule is a Moscow day on every device: the moment does not depend on the process zone.
test("сводка о звонках: «пора» и «просрочено» наступают в московскую полночь", () => {
  // Завели 1 июля в 23:30 по Москве (в UTC — 20:30 того же дня): «пора» — 31 июля в 00:00 по Москве.
  const createdAt = new Date("2026-07-01T23:30:00+03:00");
  const news = (lastSummaryAt: string, now: string) =>
    summarizeDueParentCalls([{ createdAt, lastReachedAt: null }], new Date(lastSummaryAt), new Date(now));

  assert.deepEqual(news("2026-07-30T23:59:00+03:00", "2026-07-30T23:59:30+03:00"), { total: 0, overdue: 0, hasNews: false });
  assert.deepEqual(news("2026-07-30T23:59:59+03:00", "2026-07-31T00:00:30+03:00"), { total: 1, overdue: 0, hasNews: true });
  assert.deepEqual(news("2026-07-31T00:00:01+03:00", "2026-07-31T00:00:30+03:00"), { total: 1, overdue: 0, hasNews: false });
  assert.deepEqual(news("2026-08-14T23:59:59+03:00", "2026-08-15T00:00:30+03:00"), { total: 1, overdue: 1, hasNews: true });
  assert.equal(PARENT_CALL_NOTIFICATION_TYPE, "parent_call_due");
});

test("parentCallDayBounds: от 60 дней назад до сегодня по часам устройства", () => {
  assert.deepEqual(parentCallDayBounds(new Date(2026, 11, 9, 15, 30)), { min: "2026-10-10", max: "2026-12-09" });
});

test("parentCallMomentFor: сегодня, вчера и другая дата", () => {
  const now = new Date(2026, 11, 9, 15, 30);

  assert.equal(parentCallMomentFor("today", "", now), now);
  assert.equal(parentCallMomentFor("yesterday", "", now)?.getTime(), new Date(2026, 11, 8, 15, 30).getTime());
  assert.equal(parentCallMomentFor("custom", "2026-12-01", now)?.getTime(), new Date(2026, 11, 1, 12, 0).getTime());
  // Сегодняшний день из поля — «сейчас», а не полдень (полдень мог бы оказаться в будущем).
  assert.equal(parentCallMomentFor("custom", "2026-12-09", now), now);
  assert.equal(parentCallMomentFor("custom", "", now), null);
  assert.equal(parentCallMomentFor("custom", "2026-12-10", now), null);
  assert.equal(parentCallMomentFor("custom", "2026-10-09", now), null);
  assert.ok(parentCallMomentFor("custom", "2026-10-10", now));
});

test("resolveParentCallDate: без даты — сейчас, будущее и слишком старое отклоняются", () => {
  const now = new Date(2026, 11, 9, 15, 30);

  assert.deepEqual(resolveParentCallDate(undefined, now), { ok: true, calledAt: now });
  assert.deepEqual(resolveParentCallDate("", now), { ok: true, calledAt: now });
  assert.deepEqual(resolveParentCallDate(42, now), { ok: false, code: "invalid" });
  assert.deepEqual(resolveParentCallDate("вчера", now), { ok: false, code: "invalid" });

  const yesterday = new Date(2026, 11, 8, 15, 30);
  assert.deepEqual(resolveParentCallDate(yesterday.toISOString(), now), { ok: true, calledAt: yesterday });

  // Часы браузера на минуту впереди — это «сейчас», а не будущее.
  const skewed = new Date(now.getTime() + 60_000);
  assert.deepEqual(resolveParentCallDate(skewed.toISOString(), now), { ok: true, calledAt: now });

  const tomorrow = new Date(2026, 11, 10, 15, 30);
  assert.deepEqual(resolveParentCallDate(tomorrow.toISOString(), now), { ok: false, code: "future" });

  const tooOld = new Date(2026, 9, 1, 12, 0);
  assert.deepEqual(resolveParentCallDate(tooOld.toISOString(), now), { ok: false, code: "too_old" });
  assert.equal(resolveParentCallDate(new Date(2026, 9, 10, 12, 0).toISOString(), now).ok, true);
});

test("порция «Звонков» — самые срочные из всей выборки, при равной срочности порядок входа", () => {
  const now = new Date("2026-12-22T12:00:00+03:00");
  const student = (id: string, days: number) => ({
    id,
    reminder: resolveParentCallReminder({ lastReachedAt: daysAgo(days, now), studentCreatedAt: daysAgo(400, now), now })
  });
  // Выборка приходит по имени: самые срочные могут стоять в ней последними.
  const students = [student("недавно", 2), student("пора-1", 33), student("пора-2", 33), student("просрочен", 50), student("давно просрочен", 90)];
  const ids = (page: { id: string }[]) => page.map((entry) => entry.id);

  assert.deepEqual(ids(pickParentCallPage(students, 3)), ["давно просрочен", "просрочен", "пора-1"]);
  assert.deepEqual(ids(pickParentCallPage(students, 10)), ["давно просрочен", "просрочен", "пора-1", "пора-2", "недавно"]);
  assert.deepEqual(ids(students), ["недавно", "пора-1", "пора-2", "просрочен", "давно просрочен"], "вход не меняется");
});

test("ученик из напоминания есть в порции всегда и ровно один раз", () => {
  const now = new Date("2026-12-22T12:00:00+03:00");
  const students = [90, 80, 70, 2].map((days, index) => ({
    id: `s${index}`,
    reminder: resolveParentCallReminder({ lastReachedAt: daysAgo(days, now), studentCreatedAt: daysAgo(400, now), now })
  }));
  const ids = (linked: string | null) => pickParentCallPage(students, 2, linked).map((entry) => entry.id);

  assert.deepEqual(ids("s3"), ["s0", "s1", "s3"]);
  assert.deepEqual(ids("s1"), ["s0", "s1"]);
  assert.deepEqual(ids("нет в выборке"), ["s0", "s1"]);
  assert.deepEqual(ids(null), ["s0", "s1"]);
});
