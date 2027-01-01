// Plan state of a participant on the lesson / homework-draft boards (05 §4.2, §5.2, §5.3).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/query-core";
import { mergeQueryData } from "@/services/query/merge-query-data";
import { serverClockOffset } from "@/domain/server-clock";
import {
  countReady,
  planAnchorMs,
  planProgressMoved,
  planRetryHelps,
  planRetryOffered,
  planSignature,
  planStateOf,
  statusRowsOnBoard,
  statusSignatureRows,
  answerKeyOf,
  standingPlanError,
  withoutClosedAnswers,
  exampleNumbers,
  quotedWish,
  withClosedAnswer,
} from "@/screens/planner/shared/plan-state";

const NOW = Date.parse("2026-11-16T12:00:00.000Z");
const MINUTE = 60_000;
const iso = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();

const participant = (patch: Partial<Parameters<typeof planStateOf>[0]> = {}) => ({
  id: "p1",
  planGeneratedAt: null,
  planError: null,
  createdAt: iso(-5_000),
  ...patch,
});

test("planStateOf: no plan and no error is pending until 15 minutes pass", () => {
  assert.deepEqual(planStateOf(participant(), NOW), { pending: true, stale: false, failed: false });
  assert.deepEqual(planStateOf(participant({ createdAt: iso(-15 * MINUTE) }), NOW), { pending: true, stale: false, failed: false });
  assert.deepEqual(planStateOf(participant({ createdAt: iso(-15 * MINUTE - 1) }), NOW), { pending: false, stale: true, failed: false });
});

test("planStateOf: a ready or failed participant is never pending or stale", () => {
  assert.deepEqual(planStateOf(participant({ planGeneratedAt: iso(-MINUTE), createdAt: iso(-60 * MINUTE) }), NOW), {
    pending: false,
    stale: false,
    failed: false,
  });
  assert.deepEqual(planStateOf(participant({ planError: "plan-error:failed", createdAt: iso(-60 * MINUTE) }), NOW), {
    pending: false,
    stale: false,
    failed: true,
  });
  // A stored error next to an older plan (manual edits never clear it) is still "failed".
  assert.equal(planStateOf(participant({ planGeneratedAt: iso(-MINUTE), planError: "plan-error:emptyPlan" }), NOW).failed, true);
});

test("planStateOf: an issued draft participant is frozen", () => {
  assert.deepEqual(planStateOf(participant({ issuedAssignmentId: "hw_1", createdAt: iso(-60 * MINUTE) }), NOW), {
    pending: false,
    stale: false,
    failed: false,
  });
});

test("planStateOf: an accepted retry restarts the 15-minute timer of an old participant", () => {
  const old = participant({ createdAt: iso(-3 * 24 * 60 * MINUTE) });
  assert.equal(planStateOf(old, NOW).stale, true);
  assert.deepEqual(planStateOf(old, NOW, iso(-2 * MINUTE)), { pending: true, stale: false, failed: false });
  assert.equal(planStateOf(old, NOW, iso(-16 * MINUTE)).stale, true);
});

test("planAnchorMs: the later of createdAt and the retry time; a broken retry time is ignored", () => {
  assert.equal(planAnchorMs({ createdAt: iso(-10) }, iso(-5)), NOW - 5);
  assert.equal(planAnchorMs({ createdAt: iso(-5) }, iso(-10)), NOW - 5);
  assert.equal(planAnchorMs({ createdAt: iso(-5) }, "nonsense"), NOW - 5);
  assert.equal(planAnchorMs({ createdAt: iso(-5) }, null), NOW - 5);
});

test("planRetryHelps: only where the same request can end in another answer", () => {
  for (const code of ["failed", "emptyPlan", "queueFull", "budgetExhausted", "unavailable"]) assert.equal(planRetryHelps(`plan-error:${code}`), true, code);
  for (const code of ["noCandidates", "homeworkNoCandidates", "editNoChanges", "setFull", "studentMissing", "homeworkParams"]) assert.equal(planRetryHelps(`plan-error:${code}`), false, code);
  // A sentence written before the codes is read as its code; one nobody knows may pass.
  assert.equal(planRetryHelps("Нет доступных номеров: всё уже решено, выдано на уроках или в активных ДЗ. Добавьте номера вручную."), false);
  assert.equal(planRetryHelps("Что-то новое"), true);
});

test("countReady counts participants with a plan, failed ones included only when they have one", () => {
  assert.equal(
    countReady([
      { planGeneratedAt: iso(0) },
      { planGeneratedAt: null },
      { planGeneratedAt: iso(-1) },
    ]),
    2,
  );
});

test("planSignature: order-independent, changes when a plan arrives, an error lands or a draft is issued", () => {
  const a = { id: "a", planGeneratedAt: null, planError: null, issuedAssignmentId: null };
  const b = { id: "b", planGeneratedAt: iso(0), planError: null, issuedAssignmentId: null };
  assert.equal(planSignature([a, b]), planSignature([b, a]));
  assert.notEqual(planSignature([a, b]), planSignature([{ ...a, planGeneratedAt: iso(1) }, b]));
  assert.notEqual(planSignature([a, b]), planSignature([{ ...a, planError: "plan-error:failed" }, b]));
  // The lesson board ignores the issue stamp, the draft board does not.
  assert.equal(planSignature([a, b]), planSignature([{ ...a, issuedAssignmentId: "hw" }, b]));
  assert.notEqual(planSignature([a, b], true), planSignature([{ ...a, issuedAssignmentId: "hw" }, b], true));
});

test("statusSignatureRows: a status payload gives the same signature as the board it describes", () => {
  const board = [
    { id: "p1", planGeneratedAt: null, planError: null },
    { id: "p2", planGeneratedAt: iso(0), planError: null },
  ];
  const status = [
    { participantId: "p2", studentId: "s2", name: "B", planGeneratedAt: iso(0), planError: null, itemsCount: 3 },
    { participantId: "p1", studentId: "s1", name: "A", planGeneratedAt: null, planError: null, itemsCount: 0 },
  ];
  assert.equal(planSignature(statusSignatureRows(status)), planSignature(board));
});

test("statusRowsOnBoard: a participant the lesson board hides does not take part in the comparison", () => {
  const board = [
    { id: "a", planGeneratedAt: null, planError: null },
    { id: "b", planGeneratedAt: iso(-MINUTE), planError: null },
  ];
  const status = [
    { participantId: "a", planGeneratedAt: null, planError: null },
    { participantId: "b", planGeneratedAt: iso(-MINUTE), planError: null },
    // The student moved to another teacher: listed by the status endpoint, hidden by the board.
    { participantId: "moved", planGeneratedAt: null, planError: "plan-error:failed" },
  ];
  const ids = board.map((row) => row.id);
  assert.notEqual(planSignature(statusSignatureRows(status)), planSignature(board));
  assert.equal(planSignature(statusRowsOnBoard(status, ids)), planSignature(board));
  // A real change of a shown participant is still seen.
  const ready = status.map((row) => (row.participantId === "a" ? { ...row, planGeneratedAt: iso(0) } : row));
  assert.notEqual(planSignature(statusRowsOnBoard(ready, ids)), planSignature(board));
});

test("serverClockOffset: serverNow minus the moment the response arrived; unusable input is 0", () => {
  assert.equal(serverClockOffset(iso(90_000), NOW), 90_000);
  assert.equal(serverClockOffset(iso(-5_000), NOW), -5_000);
  assert.equal(serverClockOffset(undefined, NOW), 0);
  assert.equal(serverClockOffset("not a date", NOW), 0);
  assert.equal(serverClockOffset(iso(0), 0), 0);
});

test("mergeQueryData: a local patch of the board does not move its fetch time", () => {
  const queryClient = new QueryClient();
  const key = ["planner", "getLessonBoard", "les_1"];
  type Board = { serverNow: string; marks: number };

  // Nothing cached yet: nothing to patch.
  mergeQueryData<Board>(queryClient, key, (current) => ({ ...current, marks: 1 }));
  assert.equal(queryClient.getQueryData(key), undefined);

  // The board was read 12 minutes ago; the server clock is 3 s ahead of the device.
  const fetchedAt = Date.now() - 12 * MINUTE;
  const serverNow = new Date(fetchedAt + 3_000).toISOString();
  queryClient.setQueryData<Board>(key, { serverNow, marks: 0 }, { updatedAt: fetchedAt });

  mergeQueryData<Board>(queryClient, key, (current) => ({ ...current, marks: current.marks + 1 }));
  const state = queryClient.getQueryState<Board>(key);
  assert.deepEqual(state?.data, { serverNow, marks: 1 });
  assert.equal(state?.dataUpdatedAt, fetchedAt);
  // The board clock therefore stays right: 3 s ahead, not 12 minutes behind.
  assert.equal(serverClockOffset(state?.data?.serverNow, state?.dataUpdatedAt ?? 0), 3_000);

  // The default `setQueryData` is what the helper replaces: it would stamp the patch with "now".
  queryClient.setQueryData<Board>(key, (current) => (current ? { ...current, marks: 9 } : current));
  const moved = queryClient.getQueryState<Board>(key);
  assert.ok(serverClockOffset(moved?.data?.serverNow, moved?.dataUpdatedAt ?? 0) < -11 * MINUTE);
  queryClient.clear();
});

test("planProgressMoved: the first signature initialises, a later different one tells the observers", () => {
  const pending = planSignature([{ id: "p1", planGeneratedAt: null, planError: null }]);
  const ready = planSignature([{ id: "p1", planGeneratedAt: "2026-11-17T10:00:00.000Z", planError: null }]);
  assert.equal(planProgressMoved(null, pending), false);
  assert.equal(planProgressMoved(pending, pending), false);
  assert.equal(planProgressMoved(pending, ready), true);
  assert.equal(planProgressMoved(pending, null), false);
});

test("the answer of the AI to an edit: which one was closed, the wish quoted back, the numbers a better one could name", () => {
  const answer = { id: "lp_1", planError: "plan-error:editNoChanges" };
  const closed = withClosedAnswer([], answerKeyOf(answer));
  assert.equal(closed.includes(answerKeyOf(answer)), true);
  assert.equal(withClosedAnswer(closed, answerKeyOf(answer)), closed);
  // The server moves `planRequestedAt` with a mark of attendance too: the closed answer stays closed (Анна, round 10).
  assert.equal(closed.includes(answerKeyOf({ ...answer, ...{ planRequestedAt: "2026-12-26T13:44:00.000Z" } })), true);
  // The next request has an answer of its own, even in the same words: an accepted one takes this student's keys off the list.
  const both = withClosedAnswer(closed, answerKeyOf({ id: "lp_12", planError: null }));
  assert.deepEqual(withoutClosedAnswers(both, "lp_1"), ["lp_12|lost"]);
  assert.equal(withoutClosedAnswers(both, "lp_3"), both);
  // What an older version has written, with a time in it, closes nothing and goes with the next request.
  assert.equal([`${answerKeyOf(answer)}|2026-12-26T13:41:00.000Z`].includes(answerKeyOf(answer)), false);
  assert.equal(closed.includes(answerKeyOf({ ...answer, id: "lp_2" })), false);

  assert.equal(quotedWish("  оставь 519\nи 520 "), "оставь 519 и 520");
  const long = quotedWish("Оставь только 519 и 520, а остальные номера убери, пожалуйста, совсем");
  assert.equal(long, "Оставь только 519 и 520, а остальные номера…");
  assert.equal(quotedWish("9".repeat(80)), `${"9".repeat(48)}…`);
  assert.equal(exampleNumbers([{ number: "207" }, { number: "112" }, { number: "113" }]), "112, 113");
  assert.equal(exampleNumbers([{ number: "207" }]), "207");
});

test("standingPlanError: «уже максимум номеров» is false as soon as the set has room, every other reason stays", () => {
  assert.equal(standingPlanError("plan-error:setFull", 4), null);
  assert.equal(standingPlanError("plan-error:setFull", 39), null);
  assert.equal(standingPlanError("plan-error:setFull", 40), "plan-error:setFull");
  assert.equal(standingPlanError("plan-error:editNoChanges", 4), "plan-error:editNoChanges");
  assert.equal(standingPlanError(null, 4), null);
});

test("planRetryOffered: a lost pick always, a failed one while the same request can pass and the AI is on", () => {
  assert.equal(planRetryOffered({ stale: true }, null, false), true);
  assert.equal(planRetryOffered({ stale: false }, "plan-error:failed", true), true);
  assert.equal(planRetryOffered({ stale: false }, "plan-error:failed", false), false);
  assert.equal(planRetryOffered({ stale: false }, "plan-error:noCandidates", true), false);
  assert.equal(planRetryOffered({ stale: false }, null, true), false);
});
