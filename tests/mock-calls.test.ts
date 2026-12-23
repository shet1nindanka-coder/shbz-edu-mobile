// Mock member `calls` after the 21.12.2026 sync (docs/spec/93-sync-teacher-students.md §2.12, §3.4 rules 9–11;
// 94 R4, R12) and that of 23.12.2026 (95-sync-teacher-students §2.1, §3.5 rules 1–2): portions, the student of a link, the
// fresh row of a saved call; the day of a call (`calledAt`) with its three refusals, the order of a backdated call, the journal
// row without the comment, the author line for every reader and the developer's own «★» scope.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import { DAY_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { getDictionary } from "../src/i18n/get-dictionary";
import { USER } from "../src/mock/fixtures/ids";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const iso = (ms: number) => new Date(ms).toISOString();
const ru = getDictionary("ru");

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

async function asTeacher(): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn("teacher@example.com");
  return mock;
}

async function rowOf(mock: TestMock, studentId: string) {
  const overview = await mock.api.calls.getParentCallsOverview({ scope: "all" });
  const row = overview.students.find((student) => student.studentId === studentId);
  assert.ok(row, `row of ${studentId}`);
  return row;
}

describe("recordParentCall — the day of the call (94 R12)", () => {
  it("«Сегодня» (no calledAt) is the server's now", async () => {
    const mock = await asTeacher();
    const { call } = await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED" });
    assert.equal(call.calledAt, iso(T0));
    // An empty string is «now» too, like the site.
    const second = await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "NO_ANSWER", calledAt: "" });
    assert.equal(second.call.calledAt, iso(T0));
  });

  it("yesterday and 30 days back are accepted, stored as sent and ordered by calledAt", async () => {
    const mock = await asTeacher();
    const yesterday = iso(T0 - DAY_MS);
    const monthAgo = iso(T0 - 30 * DAY_MS);
    const first = await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "NO_ANSWER", calledAt: yesterday });
    assert.equal(first.call.calledAt, yesterday);
    // Written later, called earlier: it lands below the call of yesterday.
    const second = await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED", calledAt: monthAgo, comment: "Обсудили оценки." });
    assert.equal(second.call.calledAt, monthAgo);
    const stored = mock.store.parentCalls.get(second.call.id);
    assert.equal(stored?.createdAt, iso(T0), "createdAt is the moment of the write");

    const row = await rowOf(mock, USER.timur);
    assert.deepEqual(
      row.history.map((entry) => entry.id),
      [first.call.id, second.call.id],
    );
    // The reminder is anchored on the REACHED call by its calledAt; the newer unanswered attempt is shown.
    assert.equal(row.lastReachedAt, monthAgo);
    assert.equal(row.reminder.daysSinceAnchor, 30);
    assert.equal(row.reminder.state, "due");
    assert.equal(row.attemptAfterLastReached, true);
    assert.equal(row.attemptDaysAgo, 1);

    const history = await mock.api.calls.getParentCallHistory(USER.timur);
    assert.deepEqual(
      history.calls.map((entry) => entry.id),
      [first.call.id, second.call.id],
    );
  });

  it("a backdated REACHED older than the newest one does not move the anchor", async () => {
    const mock = await asTeacher();
    // Кирилл: last REACHED 50 days ago (overdue), an unanswered attempt 3 days ago.
    const before = await rowOf(mock, USER.kirill);
    assert.equal(before.reminder.state, "overdue");
    // 55 days back: older than the anchor — nothing changes but the journal.
    await mock.api.calls.recordParentCall({ studentId: USER.kirill, outcome: "REACHED", calledAt: iso(T0 - 55 * DAY_MS) });
    const unchanged = await rowOf(mock, USER.kirill);
    assert.equal(unchanged.lastReachedAt, before.lastReachedAt);
    assert.equal(unchanged.reminder.state, "overdue");
    assert.equal(unchanged.totalCalls, before.totalCalls + 1);
    // 40 days back: the newest REACHED now — «пора позвонить», no longer overdue.
    const reached = await mock.api.calls.recordParentCall({ studentId: USER.kirill, outcome: "REACHED", calledAt: iso(T0 - 40 * DAY_MS) });
    assert.equal(reached.student?.reminder.daysSinceAnchor, 40);
    const moved = await rowOf(mock, USER.kirill);
    assert.equal(moved.lastReachedAt, iso(T0 - 40 * DAY_MS));
    assert.equal(moved.reminder.state, "due");
    // The attempt of 3 days ago is still the newest entry.
    assert.equal(moved.history[0]?.outcome, "NO_ANSWER");
  });

  it("two calls of the same moment: the later write first", async () => {
    const mock = await asTeacher();
    const moment = iso(T0 - 2 * DAY_MS);
    const a = await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "NO_ANSWER", calledAt: moment });
    mock.clock.advance(MINUTE_MS);
    const b = await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "NO_ANSWER", calledAt: moment });
    const row = await rowOf(mock, USER.timur);
    assert.deepEqual(
      row.history.map((entry) => entry.id),
      [b.call.id, a.call.id],
    );
  });

  it("a moment in the future → 400 callDateFuture; up to 5 minutes ahead is clamped to now", async () => {
    const mock = await asTeacher();
    const error = await rejects(
      mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED", calledAt: iso(T0 + 10 * MINUTE_MS) }),
      "callDateFuture",
      400,
    );
    assert.equal(error.message, ru.apiPlanner.parentCalls.dateFuture);
    await rejects(mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED", calledAt: iso(T0 + 2 * DAY_MS) }), "callDateFuture", 400);
    const clamped = await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED", calledAt: iso(T0 + 2 * MINUTE_MS) });
    assert.equal(clamped.call.calledAt, iso(T0));
  });

  it("62 days back → 400 callDateTooOld; 61 days (a day of slack for the device's zone) is accepted", async () => {
    const mock = await asTeacher();
    const error = await rejects(
      mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED", calledAt: iso(T0 - 62 * DAY_MS) }),
      "callDateTooOld",
      400,
    );
    assert.equal(error.message, ru.apiPlanner.parentCalls.dateTooOld);
    const accepted = await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED", calledAt: iso(T0 - 61 * DAY_MS) });
    assert.equal(accepted.call.calledAt, iso(T0 - 61 * DAY_MS));
  });

  it("garbage → 400 callDateInvalid, in the request language", async () => {
    const mock = await asTeacher();
    const error = await rejects(mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED", calledAt: "вчера" }), "callDateInvalid", 400);
    assert.equal(error.message, ru.apiPlanner.parentCalls.dateInvalid);
    // A value that is not a string at all (an untyped client).
    const untyped = { studentId: USER.timur, outcome: "REACHED", calledAt: 1_700_000_000_000 } as unknown as Parameters<typeof mock.api.calls.recordParentCall>[0];
    await rejects(mock.api.calls.recordParentCall(untyped), "callDateInvalid", 400);
    mock.setLocale("en");
    const en = await rejects(mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED", calledAt: "2026-13-45" }), "callDateInvalid", 400);
    assert.equal(en.message, getDictionary("en").apiPlanner.parentCalls.dateInvalid);
    // Nothing was written.
    assert.equal(mock.store.parentCalls.by("studentId", USER.timur).length, 0);
  });

  it("the site's order of checks: student, outcome, then the day, then whether the student exists", async () => {
    const mock = await asTeacher();
    await rejects(mock.api.calls.recordParentCall({ studentId: " ", outcome: "REACHED", calledAt: "garbage" }), "studentRequired", 400);
    const noOutcome = { studentId: USER.timur, outcome: "MAYBE", calledAt: "garbage" } as unknown as Parameters<typeof mock.api.calls.recordParentCall>[0];
    await rejects(mock.api.calls.recordParentCall(noOutcome), "outcomeRequired", 400);
    await rejects(mock.api.calls.recordParentCall({ studentId: "usr_nobody", outcome: "REACHED", calledAt: "garbage" }), "callDateInvalid", 400);
    await rejects(mock.api.calls.recordParentCall({ studentId: "usr_nobody", outcome: "REACHED" }), "studentNotFound", 404);
  });
});

describe("recordParentCall — the journal row (§3.4 rule 11)", () => {
  it("writes parent_call.record with the student and the outcome, never the comment", async () => {
    const mock = await asTeacher();
    const secret = "Мама просит не звонить по средам, папа в больнице.";
    const calledAt = iso(T0 - DAY_MS);
    const { call } = await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "NO_ANSWER", comment: secret, calledAt });
    const rows = mock.store.auditLogs.all().filter((row) => row.action === "parent_call.record" && row.targetId === USER.timur);
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.ok(row);
    assert.equal(row.category, "DATA");
    assert.equal(row.outcome, "ok");
    assert.equal(row.actorId, USER.anna);
    assert.equal(row.targetType, "User");
    assert.equal(row.targetLabel, "Тимур Новиков");
    assert.equal(row.summary, "Звонок родителям ученика Тимур Новиков: не ответили");
    assert.deepEqual(
      { studentId: row.meta?.studentId, callId: row.meta?.callId, outcome: row.meta?.outcome, calledAt: row.meta?.calledAt },
      { studentId: USER.timur, callId: call.id, outcome: "NO_ANSWER", calledAt },
    );
    assert.ok(!JSON.stringify(row).includes("средам"), "the comment never reaches the journal");

    await mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED" });
    const reached = mock.store.auditLogs.all().filter((entry) => entry.action === "parent_call.record" && entry.targetId === USER.timur);
    assert.equal(reached.length, 2, "every call is its own row (no merge)");
    assert.ok(reached.some((entry) => entry.summary === "Звонок родителям ученика Тимур Новиков: дозвонились"));
  });

  it("a refused call writes nothing", async () => {
    const mock = await asTeacher();
    const before = mock.store.auditLogs.all().length;
    await rejects(mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED", calledAt: iso(T0 + DAY_MS) }), "callDateFuture", 400);
    assert.equal(mock.store.auditLogs.all().length, before);
  });

  it("a REACHED call marks the student's reminders read for every recipient; NO_ANSWER does not", async () => {
    const mock = await asTeacher();
    const unread = () =>
      mock.store.notifications
        .all()
        .filter((row) => row.type === "parent_call_due" && row.readAt === null && row.href?.includes(USER.kirill) === true).length;
    assert.ok(unread() > 0, "the fixture has an unread reminder about Кирилл");
    await mock.api.calls.recordParentCall({ studentId: USER.kirill, outcome: "NO_ANSWER" });
    assert.ok(unread() > 0);
    // Even a call recorded for yesterday closes them.
    await mock.api.calls.recordParentCall({ studentId: USER.kirill, outcome: "REACHED", calledAt: iso(T0 - DAY_MS) });
    assert.equal(unread(), 0);
  });
});

describe("getParentCallsOverview — scope and author for both staff roles (94 R4)", () => {
  it("the author of every entry is named for every reader (the journal is shared)", async () => {
    const mock = await asTeacher();
    // Саша: a call yesterday by Анна (the reader) and one 20 days back by Игорь.
    const row = await rowOf(mock, USER.sasha);
    assert.deepEqual(
      row.history.map((entry) => entry.teacherName),
      ["Анна Петрова", "Игорь Соколов"],
    );
    assert.equal(row.reminder.daysSinceAnchor, 1);
    // A call of a teacher who is gone keeps no name (Полина's oldest call, beyond the 20 of the overview).
    const polina = await mock.api.calls.getParentCallHistory(USER.polina);
    assert.equal(polina.calls.length, 23);
    assert.equal(polina.calls[22]?.teacherName, null);
  });

  it("a developer opens on his own «★»: his favorites ∪ students of the lessons he leads this week", async () => {
    const mock = createTestMock();
    const dev = await mock.signIn("dev@example.com");
    const focus = mock.ctx.q.callsFocusIds(mock.ctx.q.user(dev.id)!);
    assert.ok(focus.has(USER.nikita) && focus.has(USER.kirill), "his two starred students");

    const overview = await mock.api.calls.getParentCallsOverview();
    assert.equal(overview.scope, "favorites");
    assert.equal(overview.canRecord, false);
    assert.equal(overview.scopeCounts.favorites, focus.size);
    assert.equal(overview.scopeCounts.all, mock.ctx.q.allStudents().length);
    assert.deepEqual(new Set(overview.students.map((row) => row.studentId)), focus);

    const all = await mock.api.calls.getParentCallsOverview({ scope: "all" });
    assert.equal(all.scope, "all");
    assert.equal(all.students.length, mock.ctx.q.allStudents().length);
    // A search looks through everybody.
    const found = await mock.api.calls.getParentCallsOverview({ scope: "favorites", q: "Захар" });
    assert.equal(found.scope, "all");
    assert.deepEqual(
      found.students.map((row) => row.studentId),
      [USER.zakhar],
    );
  });

  it("a developer still cannot record a call: 403 unauthorized", async () => {
    const mock = createTestMock();
    await mock.signIn("dev@example.com");
    await rejects(mock.api.calls.recordParentCall({ studentId: USER.timur, outcome: "REACHED" }), "unauthorized", 403);
    assert.equal(mock.store.parentCalls.by("studentId", USER.timur).length, 0);
  });

  it("a developer without favorites and lessons opens on «Все ученики»", async () => {
    const mock = createTestMock();
    const dev = await mock.signIn("dev@example.com");
    for (const row of mock.store.favorites.by("teacherId", dev.id)) mock.store.favorites.delete(row.id);
    // Two of his lessons have no time or are over; without the open one of the day after tomorrow nothing is «this week».
    mock.ctx.cascade.deleteLesson("les_dev_lead");
    const overview = await mock.api.calls.getParentCallsOverview();
    assert.equal(overview.scopeCounts.favorites, 0);
    assert.equal(overview.scope, "all");
    assert.equal(overview.students.length, mock.ctx.q.allStudents().length);
  });

  it("a teacher's «★» is his own focus; a teacher with none opens on «Все ученики»", async () => {
    const mock = createTestMock();
    const anna = await mock.signIn("teacher@example.com");
    const annaFocus = mock.ctx.q.callsFocusIds(mock.ctx.q.user(anna.id)!);
    const own = await mock.api.calls.getParentCallsOverview();
    assert.equal(own.scope, "favorites");
    assert.equal(own.canRecord, true);
    assert.equal(own.scopeCounts.favorites, annaFocus.size);
    assert.deepEqual(new Set(own.students.map((row) => row.studentId)), annaFocus);

    mock.signOut();
    await mock.signIn("teacher3@example.com");
    const olga = await mock.api.calls.getParentCallsOverview();
    assert.equal(olga.scope, "all");
    assert.equal(olga.scopeCounts.favorites, 0);
  });
});

describe("getParentCallsOverview — portions (95 §2.1)", () => {
  /** 35 students nobody has ever called, added 70 … 36 days ago: all more urgent than most of the fixtures. */
  async function crowded(): Promise<TestMock> {
    const mock = await asTeacher();
    const sample = mock.store.users.get(USER.timur)!;
    for (let index = 0; index < 35; index += 1) {
      const at = iso(T0 - (70 - index) * DAY_MS);
      mock.store.users.insert({ ...sample, id: `usr_x${index}`, name: `Новичок ${String(index).padStart(2, "0")}`, email: `x${index}`, createdAt: at, updatedAt: at });
    }
    return mock;
  }

  it("answers the most urgent 30 of the whole selection, the counts over all of it and the next portion", async () => {
    const mock = await crowded();
    const total = mock.ctx.q.allStudents().length;
    const first = await mock.api.calls.getParentCallsOverview({ scope: "all" });
    assert.equal(first.students.length, 30);
    assert.equal(first.counts.total, total);
    assert.equal(first.nextShow, 60);
    const all = await mock.api.calls.getParentCallsOverview({ scope: "all", show: first.nextShow! });
    assert.equal(all.students.length, total);
    assert.equal(all.nextShow, null);
    // The portion is the head of the full order, and the counts do not depend on it.
    assert.deepEqual(first.students.map((row) => row.studentId), all.students.slice(0, 30).map((row) => row.studentId));
    assert.deepEqual(first.counts, all.counts);
    assert.equal(all.counts.overdue, all.students.filter((row) => row.reminder.state === "overdue").length);
    assert.equal(all.counts.due, all.students.filter((row) => row.reminder.state === "due").length);
    // overdue → due → ok, the longest without a call first.
    const order = { overdue: 0, due: 1, ok: 2 } as const;
    for (const [index, row] of all.students.entries()) {
      const next = all.students[index + 1];
      if (!next) break;
      const byState = order[row.reminder.state] - order[next.reminder.state];
      assert.ok(byState < 0 || (byState === 0 && row.reminder.daysSinceAnchor >= next.reminder.daysSinceAnchor), `${row.studentName} → ${next.studentName}`);
    }
  });

  it("reads rubbish in `show` as the default and stops at 300", async () => {
    const mock = await crowded();
    for (const show of [0, -5, Number.NaN]) assert.equal((await mock.api.calls.getParentCallsOverview({ scope: "all", show })).students.length, 30, String(show));
    assert.equal((await mock.api.calls.getParentCallsOverview({ scope: "all", show: 10_000 })).nextShow, null);
  });

  it("adds the student of a link once, last, when he is not urgent enough", async () => {
    const mock = await crowded();
    // Тимур was created today: the last of everybody.
    const linked = await mock.api.calls.getParentCallsOverview({ studentId: USER.timur });
    assert.equal(linked.scope, "all", "a link without a chosen tab opens «Все ученики»");
    assert.equal(linked.students.length, 31);
    assert.equal(linked.students.at(-1)?.studentId, USER.timur);
    // One of the urgent ones is where he stands anyway.
    const urgent = await mock.api.calls.getParentCallsOverview({ studentId: "usr_x0" });
    assert.equal(urgent.students.length, 30);
    assert.equal(urgent.students[0]?.studentId, "usr_x0");
    // An id of nobody changes nothing.
    assert.equal((await mock.api.calls.getParentCallsOverview({ studentId: "usr_nobody" })).students.length, 30);
    // A chosen tab wins over the link.
    const chosen = await mock.api.calls.getParentCallsOverview({ scope: "favorites", studentId: "usr_x0" });
    assert.equal(chosen.scope, "favorites");
    assert.equal(chosen.students.some((row) => row.studentId === "usr_x0"), false);
  });

  it("answers a saved call with the fresh row, although the portion no longer holds the student", async () => {
    const mock = await crowded();
    const { call, student } = await mock.api.calls.recordParentCall({ studentId: "usr_x0", outcome: "REACHED", comment: "Поговорили." });
    assert.equal(student?.studentId, "usr_x0");
    assert.equal(student?.studentLogin, "x0");
    assert.equal(student?.reminder.state, "ok");
    assert.equal(student?.totalCalls, 1);
    assert.deepEqual(student?.history, [call]);
    const after = await mock.api.calls.getParentCallsOverview({ scope: "all" });
    assert.equal(after.students.some((row) => row.studentId === "usr_x0"), false);
  });

  it("sends the login with every row: full namesakes are told apart by it", async () => {
    const mock = await asTeacher();
    const { students } = await mock.api.calls.getParentCallsOverview({ q: "лебедев" });
    assert.deepEqual(
      students.map((row) => [row.studentName, row.studentLogin]).sort(),
      [
        ["Егор Лебедев", "egor@example.com"],
        ["Егор Лебедев", "lebedev.egor2@example.com"],
      ],
    );
  });
});
