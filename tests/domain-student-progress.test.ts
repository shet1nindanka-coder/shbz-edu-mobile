// Ported from the site (tests/student-progress.test.ts, 93-sync-student §6): «Мой прогресс» — only topics with a
// coloured mark, in bank order; the bar shares with the 2 % minimum.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import { buildStudentProgressTopics, progressBarShares } from "../src/domain/student-progress";

const bank = [
  { id: "t1", title: "Дроби", homeworkNumbers: [{ id: "n1", number: "010101" }, { id: "n2", number: "010102" }, { id: "n3", number: "010201" }] },
  { id: "t2", title: "Степени", homeworkNumbers: [{ id: "n4", number: "020101" }] },
  { id: "t3", title: "Логарифмы", homeworkNumbers: [{ id: "n5", number: "030101" }, { id: "n6", number: "030102" }] },
];

test("buildStudentProgressTopics keeps only topics with at least one coloured mark, in bank order", () => {
  const topics = buildStudentProgressTopics(bank, [
    { homeworkNumberId: "n6", status: "RED" },
    { homeworkNumberId: "n1", status: "GREEN" },
    { homeworkNumberId: "n2", status: "YELLOW" },
    // A cleared colour (null) is a manual reset: «Степени» is not shown.
    { homeworkNumberId: "n4", status: null },
  ]);

  assert.deepEqual(
    topics.map((topic) => topic.id),
    ["t1", "t3"],
  );
  assert.deepEqual(topics[0]!.counts, { green: 1, yellow: 1, red: 0, none: 1, total: 3 });
  assert.deepEqual(
    topics[0]!.numbers.map((item) => [item.number, item.status]),
    [
      ["010101", "GREEN"],
      ["010102", "YELLOW"],
      ["010201", null],
    ],
  );
  assert.deepEqual(topics[1]!.counts, { green: 0, yellow: 0, red: 1, none: 1, total: 2 });
});

test("buildStudentProgressTopics returns nothing without marks", () => {
  assert.deepEqual(buildStudentProgressTopics(bank, []), []);
  assert.deepEqual(buildStudentProgressTopics(bank, [{ homeworkNumberId: "n1", status: null }]), []);
  // A mark of a number no longer in the bank creates no topic.
  assert.deepEqual(buildStudentProgressTopics(bank, [{ homeworkNumberId: "gone", status: "GREEN" }]), []);
});

test("progressBarShares gives visible minimum to small non-zero parts and never exceeds 100%", () => {
  assert.deepEqual(progressBarShares({ green: 0, yellow: 0, red: 0, none: 0, total: 0 }), { green: 0, yellow: 0, red: 0 });
  assert.deepEqual(progressBarShares({ green: 1, yellow: 1, red: 2, none: 0, total: 4 }), { green: 25, yellow: 25, red: 50 });

  const tiny = progressBarShares({ green: 0, yellow: 0, red: 1, none: 199, total: 200 });
  assert.equal(tiny.red, 2);

  const crowded = progressBarShares({ green: 98, yellow: 1, red: 1, none: 0, total: 100 });
  assert.ok(Math.abs(crowded.green + crowded.yellow + crowded.red - 100) < 1e-9);
  assert.ok(crowded.red > 1.9);
});
