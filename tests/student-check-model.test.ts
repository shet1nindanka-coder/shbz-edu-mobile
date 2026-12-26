// The hand-in of a homework and what the check says about it (docs/qa, round 1: fixes 26 – 28): the batch a running check has
// taken, the one button of the page, the line over the numbers and the verdict on the card of its number.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { StudentCheckDto, StudentCheckResultDto } from "../src/api/types";
import { studentWork } from "../src/i18n/mobile/student-work";
import {
  checkSignature,
  checkSummary,
  endedCheckId,
  handInStep,
  isSettling,
  keepVerdicts,
  numberVerdict,
  photoCounterShown,
  splitBatch,
} from "../src/screens/student/work/check-model";

const words = studentWork.ru.check;
const plain = (text: string) => text.replaceAll("\u00a0", " ");

function result(number: string, verdict: StudentCheckResultDto["verdict"], comment: string | null = null): StudentCheckResultDto {
  return { number, homeworkNumberId: `id_${number}`, verdict, recognizedAnswer: null, comment };
}

function check(id: string, status: StudentCheckDto["status"], minute: number, results: StudentCheckResultDto[] = []): StudentCheckDto {
  return { id, status, errorCode: status === "FAILED" ? "timeout" : null, createdAt: `2026-12-26T13:${String(minute).padStart(2, "0")}:00.000Z`, checkedAt: null, results };
}

describe("photos a running check has taken", () => {
  const photo = (id: string, minute: number) => ({ id, createdAt: `2026-12-26T13:${minute}:00.000Z` });
  const photos = [photo("before", 30), photo("with", 36), photo("after", 37)];
  const ids = (list: { id: string }[]) => list.map((entry) => entry.id);

  it("what was there when it began cannot be taken back; what came later waits for the next hand-in", () => {
    for (const status of ["PENDING", "CHECKING"] as const) {
      const { sent, waiting } = splitBatch(photos, check("c", status, 36));
      assert.deepEqual([ids(sent), ids(waiting)], [["before", "with"], ["after"]], status);
    }
  });

  it("nothing is taken without a check: after a failed one the photos are the student's again", () => {
    for (const none of [null, check("c", "FAILED", 36)]) {
      const { sent, waiting } = splitBatch(photos, none);
      assert.deepEqual([ids(sent), ids(waiting)], [[], ["before", "with", "after"]]);
    }
  });

  // Саша, 26.12.2026: for a second «Верно: 211» stood over a red 211, with «Сдать на проверку» under it again.
  it("a check that is done has used its photos up, and the page waits for the homework to be read again", () => {
    const done = check("c", "DONE", 36);
    const { sent, waiting } = splitBatch(photos, done);
    assert.deepEqual([ids(sent), ids(waiting)], [["before", "with"], ["after"]]);
    assert.equal(isSettling(done, sent.length, true), true);
    // Read, or the read has failed: the result is shown.
    assert.equal(isSettling(done, 0, true), false);
    assert.equal(isSettling(done, sent.length, false), false);
    assert.equal(isSettling(check("c", "FAILED", 36), 0, true), false);
    assert.equal(isSettling(null, 0, true), false);
  });

  it("the counter comes near the limit", () => {
    assert.deepEqual([0, 7, 8, 10].map((count) => photoCounterShown(count, 10)), [false, false, true, true]);
    assert.equal(photoCounterShown(0, 0), false);
  });
});

describe("the one button of a homework", () => {
  it("takes a photo, hands in what is attached, says that the check runs; a done homework has none", () => {
    assert.equal(handInStep({ running: false, attached: 0, completed: false }), "photo");
    assert.equal(handInStep({ running: false, attached: 1, completed: false }), "check");
    assert.equal(handInStep({ running: true, attached: 1, completed: false }), "checking");
    assert.equal(handInStep({ running: false, attached: 0, completed: true }), null);
    // A photo added to a homework that is done can still be handed in.
    assert.equal(handInStep({ running: false, attached: 1, completed: true }), "check");
  });
});

describe("the line when a check has ended", () => {
  const line = (results: StudentCheckResultDto[], asked: string | null = null) => {
    const summary = checkSummary(results, asked, words);
    return summary && [summary.tone, plain(summary.text)];
  };

  it("names the numbers by what has come of them, without empty parts", () => {
    assert.deepEqual(line([result("204", "CORRECT"), result("207", "INCORRECT"), result("211", "UNCERTAIN")]), [
      "warning",
      "Верно: 204 · Перерешать: 207 · Проверит учитель: 211",
    ]);
    assert.deepEqual(line([result("204", "CORRECT"), result("207", "CORRECT")], "207"), ["success", "Верно: 204, 207"]);
  });

  // Кирилл stood on 211, the photos had 204: nothing was said about 211.
  it("says that the number he stood on is not in the photos", () => {
    assert.deepEqual(line([result("204", "CORRECT")], "211"), ["warning", "Верно: 204 · № 211 на фото не нашли"]);
  });

  it("nothing found has the site's own sentence; a long list is cut with its count", () => {
    assert.equal(line([], "211"), null);
    const many = Array.from({ length: 9 }, (_, index) => result(String(100 + index), "CORRECT"));
    assert.deepEqual(line(many), ["success", "Верно: 100, 101, 102, 103, 104, 105, ещё 3"]);
    // One number is not worth «ещё 1».
    assert.deepEqual(line(many.slice(0, 7)), ["success", "Верно: 100, 101, 102, 103, 104, 105, 106"]);
  });

  it("is news only on a page that was open before the end", () => {
    const done = check("c", "DONE", 36);
    assert.equal(endedCheckId(null, done), null);
    assert.equal(endedCheckId(checkSignature(check("c", "CHECKING", 36)), done), "c");
    assert.equal(endedCheckId(checkSignature(null), done), "c");
    assert.equal(endedCheckId(checkSignature(done), done), null);
    assert.equal(endedCheckId(checkSignature(done), check("d", "PENDING", 40)), null);
    // The queue and the model are one state for the reader.
    assert.equal(checkSignature(check("c", "PENDING", 36)), checkSignature(check("c", "CHECKING", 36)));
  });
});

describe("the verdict on the card of its number", () => {
  it("agrees with the mark, or is not said", () => {
    const verdicts = (verdict: StudentCheckResultDto["verdict"]) => (["GREEN", "YELLOW", "RED", null] as const).map((status) => numberVerdict(status, { verdict }));
    assert.deepEqual(verdicts("CORRECT"), ["correct", "correctLater", null, null]);
    assert.deepEqual(verdicts("INCORRECT"), [null, null, "redo", "redo"]);
    assert.deepEqual(verdicts("UNCERTAIN"), [null, null, null, "teacher"]);
    assert.equal(numberVerdict("RED", undefined), null);
  });

  // Саша handed in 211 and lost what had been said about 215.
  it("the remark about another number stays: the newest check per number wins", () => {
    const first = check("c1", "DONE", 10, [result("211", "INCORRECT", "старое"), result("215", "INCORRECT", "Знак перед x².")]);
    const second = check("c2", "DONE", 36, [result("211", "CORRECT")]);
    const kept = keepVerdicts(keepVerdicts(undefined, first), second);
    assert.equal(kept["id_215"]?.result.comment, "Знак перед x².");
    assert.equal(kept["id_211"]?.result.verdict, "CORRECT");
    // An answer that comes late does not bring the old verdict back, and nothing new is the same object.
    assert.equal(keepVerdicts(kept, first), kept);
    assert.equal(keepVerdicts(kept, second), kept);
    assert.equal(keepVerdicts(kept, check("c3", "CHECKING", 40)), kept);
    assert.equal(keepVerdicts(kept, null), kept);
  });
});
