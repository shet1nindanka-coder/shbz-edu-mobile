// Ported from the site (tests/homework-attention.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { HomeworkNumberStatus } from "@/domain/enums";
import {
  homeworkAttentionRank,
  isAttentionHomeworkCompleted,
  sortHomeworksByAttention,
  sortHomeworksForStudent
} from "@/domain/homework-attention";

const NOW = Date.parse("2026-08-20T12:00:00+03:00");
const HOUR = 60 * 60 * 1000;

function hw(overrides: {
  createdAt?: string;
  deadlineAt?: string | null;
  statuses?: (HomeworkNumberStatus | null)[];
  latestCheck?: { status: string; results: { verdict: string }[] } | null;
}) {
  return {
    createdAt: overrides.createdAt ?? "2026-08-01T10:00:00+03:00",
    deadlineAt: overrides.deadlineAt ?? null,
    numbers: (overrides.statuses ?? [null]).map((status) => ({ status })),
    latestCheck: overrides.latestCheck ?? null
  };
}

test("isAttentionHomeworkCompleted: выполнено = все номера зелёные или жёлтые", () => {
  assert.equal(
    isAttentionHomeworkCompleted(hw({ statuses: [HomeworkNumberStatus.GREEN, HomeworkNumberStatus.YELLOW] })),
    true
  );
  assert.equal(isAttentionHomeworkCompleted(hw({ statuses: [HomeworkNumberStatus.GREEN, null] })), false);
  assert.equal(
    isAttentionHomeworkCompleted(hw({ statuses: [HomeworkNumberStatus.GREEN, HomeworkNumberStatus.RED] })),
    false
  );
  assert.equal(isAttentionHomeworkCompleted(hw({ statuses: [] })), false);
});

test("homeworkAttentionRank: просроченное выше всего, выполненное — в самом низу", () => {
  const overdue = hw({ deadlineAt: new Date(NOW - HOUR).toISOString() });
  const completed = hw({
    deadlineAt: new Date(NOW - HOUR).toISOString(),
    statuses: [HomeworkNumberStatus.GREEN]
  });

  assert.equal(homeworkAttentionRank(overdue, NOW), 0);
  assert.equal(homeworkAttentionRank(completed, NOW), 5);
});

test("homeworkAttentionRank: вердикты UNCERTAIN выше неотмеченных, срок скоро выше остального", () => {
  const uncertain = hw({
    statuses: [HomeworkNumberStatus.GREEN, null],
    latestCheck: { status: "DONE", results: [{ verdict: "CORRECT" }, { verdict: "UNCERTAIN" }] }
  });
  const unmarked = hw({ statuses: [HomeworkNumberStatus.GREEN, null] });
  const soon = hw({
    statuses: [HomeworkNumberStatus.RED],
    deadlineAt: new Date(NOW + 24 * HOUR).toISOString()
  });
  const rest = hw({
    statuses: [HomeworkNumberStatus.RED],
    deadlineAt: new Date(NOW + 240 * HOUR).toISOString()
  });

  assert.equal(homeworkAttentionRank(uncertain, NOW), 1);
  assert.equal(homeworkAttentionRank(unmarked, NOW), 2);
  assert.equal(homeworkAttentionRank(soon, NOW), 3);
  assert.equal(homeworkAttentionRank(rest, NOW), 4);
});

test("sortHomeworksByAttention: просроченное поднимается выше выполненного и свежесозданного", () => {
  const completedFresh = hw({
    createdAt: "2026-08-19T10:00:00+03:00",
    deadlineAt: new Date(NOW + HOUR).toISOString(),
    statuses: [HomeworkNumberStatus.GREEN]
  });
  const overdueOld = hw({
    createdAt: "2026-08-01T10:00:00+03:00",
    deadlineAt: new Date(NOW - 2 * HOUR).toISOString(),
    statuses: [null, HomeworkNumberStatus.RED]
  });
  const plain = hw({ createdAt: "2026-08-10T10:00:00+03:00", statuses: [null] });

  const sorted = sortHomeworksByAttention([completedFresh, plain, overdueOld], NOW);

  assert.deepEqual(sorted, [overdueOld, plain, completedFresh]);
});

test("sortHomeworksByAttention: внутри ранга — ближайший дедлайн первым, без дедлайна — последним", () => {
  const far = hw({ statuses: [null], deadlineAt: new Date(NOW + 200 * HOUR).toISOString() });
  const near = hw({ statuses: [null], deadlineAt: new Date(NOW + 100 * HOUR).toISOString() });
  const none = hw({ statuses: [null], deadlineAt: null });

  const sorted = sortHomeworksByAttention([none, far, near], NOW);

  assert.deepEqual(sorted, [near, far, none]);
});

test("sortHomeworksByAttention: не мутирует входной массив", () => {
  const list = [hw({ statuses: [null] }), hw({ statuses: [HomeworkNumberStatus.GREEN] })];
  const copy = [...list];

  sortHomeworksByAttention(list, NOW);

  assert.deepEqual(list, copy);
});

test("sortHomeworksForStudent: сначала ближайший срок впереди, потом без срока, просроченные — свежие раньше старых", () => {
  const at = (hours: number | null) => ({ deadlineAt: hours === null ? null : new Date(NOW + hours * HOUR).toISOString() });
  const [soon, later, none, missedNew, missedOld] = [48, 200, null, -24, -2000].map(at);
  const input = [missedOld, none, later, missedNew, soon];

  assert.deepEqual(sortHomeworksForStudent(input, NOW), [soon, later, none, missedNew, missedOld]);
  // Исходный список общий с кэшем: его порядок не меняется.
  assert.deepEqual(input, [missedOld, none, later, missedNew, soon]);
});

test("sortHomeworksForStudent: четыре старых просроченных не вытесняют с главной ДЗ, которое сдавать послезавтра", () => {
  const overdue = [-90, -80, -60, -50, -2].map((days) => ({ id: `overdue${days}`, deadlineAt: new Date(NOW + days * 24 * HOUR) }));
  const current = { id: "current", deadlineAt: new Date(NOW + 48 * HOUR) };
  const onHome = sortHomeworksForStudent([...overdue, current], NOW).slice(0, 4);

  assert.deepEqual(onHome.map((homework) => homework.id), ["current", "overdue-2", "overdue-50", "overdue-60"]);
});

test("sortHomeworksForStudent: срок ровно сейчас ещё не прошёл", () => {
  const now = { deadlineAt: new Date(NOW) };
  const later = { deadlineAt: new Date(NOW + HOUR) };

  assert.deepEqual(sortHomeworksForStudent([later, now], NOW), [now, later]);
});
