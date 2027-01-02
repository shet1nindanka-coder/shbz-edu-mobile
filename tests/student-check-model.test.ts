// The hand-in of a homework and what the check says about it (docs/qa, round 1: fixes 26 – 28): the batch a running check has
// taken, the one button of the page, how long the line over the numbers stands and the verdict on the card of its number.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { StudentCheckDto, StudentCheckResultDto } from "../src/api/types";
import type { CheckRecord } from "../src/domain/check-record";
import type { CheckedNumber, MarkedNumber } from "../src/domain/check-summary";
import { SCHOOL_ZONE } from "../src/domain/time-zone";
import {
  checkSignature,
  endedCheckId,
  handInStep,
  handedInSince,
  hasResultLine,
  isEarlierVerdict,
  isLastUnseen,
  isNothingHis,
  isReviewedByTeacher,
  isReviewSaid,
  checkComesFirst,
  isWithoutConsent,
  foundWrong,
  leftToTeacher,
  missingKind,
  isSentInTime,
  isSettling,
  hasSeenChecks,
  isOlderMark,
  keepVerdicts,
  numberVerdict,
  type KeptVerdicts,
  photoCounterShown,
  photosByDay,
  resultFocusId,
  resultStands,
  reviewLines,
  saysPreparing,
  wereLeftUnsent,
  splitBatch,
} from "../src/screens/student/work/check-model";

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

  // 100 §5.4: attached without the AI, a homework may have 25 photos when it is allowed, and a check takes ten, the oldest first.
  it("a check takes no more than the limit; what it has the server says", () => {
    const many = Array.from({ length: 25 }, (_, index) => ({ ...photo(`p${index}`, 10 + index), fileId: `f${index}` }));
    const oldest = many.slice(0, 10).map((entry) => entry.id);
    const started = splitBatch(many, check("c", "PENDING", 40), { limit: 10 });
    assert.deepEqual([ids(started.sent), started.waiting.length], [oldest, 15]);
    // Read since: the photos of the batch, whatever the limit of the settings has become.
    const files = new Set(many.slice(0, 10).map((entry) => entry.fileId));
    assert.deepEqual(ids(splitBatch(many, check("c", "CHECKING", 40), { files, limit: 20 }).sent), oldest);
    // Done and read again: the ten are gone, and the fifteen of before it can be handed in — by the time alone they were taken for its own.
    const rest = splitBatch(many.slice(10), check("c", "DONE", 40), { files, limit: 10 });
    assert.deepEqual([rest.sent.length, rest.waiting.length], [0, 15]);
  });

  it("a photo attached on this visit before the deadline is in time, before the homework has been read again", () => {
    const deadlineAt = "2026-12-26T13:36:00.000Z";
    const unread = { handedIn: false, photosReviewed: false, deadlineAt };
    const [early, , late] = photos.map((entry) => ({ ...entry, fileId: `file_${entry.id}` }));
    assert.equal(isSentInTime(unread, [early!], { file_before: {} }), true);
    assert.equal(isSentInTime(unread, [late!], { file_after: {} }), false);
    assert.equal(isSentInTime({ ...unread, deadlineAt: null }, [late!], { file_after: {} }), true);
    // Of the photos it has read the server knows better, and so it does once a teacher has looked.
    assert.equal(isSentInTime(unread, [early!], {}), false);
    assert.equal(isSentInTime({ ...unread, photosReviewed: true }, [early!], { file_before: {} }), false);
    assert.equal(isSentInTime({ ...unread, handedIn: true }, [], {}), true);
  });

  // Лев, round 9: twenty-five photos of thirty, and nothing said how many.
  it("the counter comes from six photos on, of a small limit near it", () => {
    assert.deepEqual([0, 5, 6, 10].map((count) => photoCounterShown(count, 10)), [false, false, true, true]);
    assert.deepEqual([5, 6, 26, 30].map((count) => photoCounterShown(count, 30)), [false, true, true, true]);
    assert.deepEqual([3, 4, 5].map((count) => photoCounterShown(count, 5)), [false, true, true]);
    // «25 из 10» is no fraction.
    assert.equal(photoCounterShown(25, 10), false);
    assert.equal(photoCounterShown(0, 0), false);
  });
});

// Лев, Кирилл, Софья, round 9: twenty-five photos in one grid, the oldest first, and nothing said whether the last one had come.
describe("the photos the teacher has", () => {
  const sent = (id: string, day: number, hour: number) => ({ id, createdAt: `2026-12-${day}T${hour}:00:00.000Z` });
  const photos = [sent("a", 20, 10), sent("b", 20, 11), sent("c", 24, 10), sent("d", 26, 10), sent("e", 26, 10)];

  it("by days, the newest first; of one moment the later in the list is the newer", () => {
    assert.deepEqual(photosByDay(photos, SCHOOL_ZONE).map(({ at, photos: ofDay }) => [at, ofDay.map(({ id }) => id)]), [
      ["2026-12-26T10:00:00.000Z", ["e", "d"]],
      ["2026-12-24T10:00:00.000Z", ["c"]],
      ["2026-12-20T11:00:00.000Z", ["b", "a"]],
    ]);
    assert.deepEqual(photosByDay([], SCHOOL_ZONE), []);
  });

  // Полина: «фото не сдано» in the list, and «Сдано 26 декабря» on the page as soon as she had switched the AI off.
  it("what lay there unsent before the AI was switched off was not handed in that day", () => {
    const off = "2026-12-26T09:00:00.000Z";
    assert.equal(wereLeftUnsent([sent("c", 24, 10)], off, SCHOOL_ZONE), true);
    assert.equal(wereLeftUnsent([sent("d", 27, 10)], off, SCHOOL_ZONE), false);
    assert.equal(wereLeftUnsent([sent("d", 26, 10)], "2026-12-26T12:00:00.000Z", SCHOOL_ZONE), false, "«Без нейросети» at the hand-in itself");
    assert.equal(wereLeftUnsent([sent("c", 24, 10)], null, SCHOOL_ZONE), false);
  });

  it("the question before one is taken off knows when it is the whole hand-in", () => {
    const known = { reviewed: false, reviewedTo: null };
    assert.equal(isLastUnseen([sent("a", 26, 10)], "a", known), true);
    assert.equal(isLastUnseen(photos, "e", known), false);
    // He had looked at all of them on the 24th; one has come since.
    const four = photos.slice(0, 4);
    assert.equal(isLastUnseen(four, "d", { reviewed: false, reviewedTo: "2026-12-24T10:00:00.000Z" }), true);
    assert.equal(isLastUnseen(four, "c", { reviewed: false, reviewedTo: "2026-12-24T10:00:00.000Z" }), false);
    assert.equal(isLastUnseen(four, "d", { reviewed: true, reviewedTo: "2026-12-26T10:00:00.000Z" }), false);
  });

  it("he has not looked at a photo that came after the page was read", () => {
    const reviewed = { photosReviewed: true };
    assert.equal(isReviewedByTeacher(reviewed, { attached: photos, onPhone: 0 }, "2026-12-26T12:00:00.000Z"), true);
    assert.equal(isReviewedByTeacher(reviewed, { attached: [...photos, sent("f", 26, 13)], onPhone: 0 }, "2026-12-26T12:00:00.000Z"), false);
    assert.equal(isReviewedByTeacher(reviewed, { attached: photos, onPhone: 1 }, "2026-12-26T12:00:00.000Z"), false);
    assert.equal(isReviewedByTeacher({ photosReviewed: false }, { attached: photos, onPhone: 0 }, "2026-12-26T12:00:00.000Z"), false);
  });
});

describe("the one button of a homework", () => {
  it("takes a photo, hands in what is attached, says that the check runs; a done homework has none", () => {
    assert.equal(handInStep({ running: false, attached: 0, completed: false }), "photo");
    assert.equal(handInStep({ running: false, attached: 1, completed: false }), "check");
    assert.equal(handInStep({ running: true, attached: 1, completed: false }), "checking");
    assert.equal(handInStep({ running: false, attached: 0, completed: true }), null);
    // A photo added to a homework that is done can still be handed in, and nothing calls to it (Мария, round 2).
    assert.equal(handInStep({ running: false, attached: 1, completed: true }), "optional");
    assert.equal(handInStep({ running: true, attached: 1, completed: true }), "checking");
  });

  it("without the AI an attached photo is handed in: one more is his own wish, until the teacher has looked", () => {
    const off = { running: false, completed: false, aiChecks: false };
    assert.equal(handInStep({ ...off, attached: 0, onPhone: 0 }), "photo");
    // It has not gone up yet: the same button as ever.
    assert.equal(handInStep({ ...off, attached: 2, onPhone: 2 }), "check");
    assert.equal(handInStep({ ...off, attached: 3, onPhone: 1 }), "check");
    assert.equal(handInStep({ ...off, attached: 2, onPhone: 0 }), "add");
    assert.equal(handInStep({ ...off, attached: 2, onPhone: 0, reviewed: true }), "photo");
    assert.equal(handInStep({ ...off, completed: true, attached: 2, onPhone: 0 }), null);
    assert.equal(handInStep({ ...off, completed: true, attached: 1, onPhone: 1 }), "optional");
    // A check that waited when the AI was switched off.
    assert.equal(handInStep({ ...off, running: true, attached: 2, onPhone: 0 }), "checking");
  });

  // Даша, round 9: «Сдать на проверку · 2 фото» with the AI on, «Учитель проверил решение» with it off, over the same two photos.
  it("once the teacher has looked the next step is a new photo, whoever checks", () => {
    for (const aiChecks of [true, false]) {
      const reviewed = { running: false, completed: false, aiChecks, attached: 2, onPhone: 0, reviewed: true };
      assert.equal(handInStep(reviewed), "photo");
      assert.equal(handInStep({ ...reviewed, attached: 3, onPhone: 1 }), "check");
    }
    // No room for a new one: with the AI the check takes these away; without it he takes some off himself (the grey «30 из 30»).
    const full = { running: false, completed: false, attached: 10, onPhone: 0, reviewed: true, full: true };
    assert.deepEqual([handInStep({ ...full, aiChecks: true }), handInStep({ ...full, aiChecks: false })], ["check", "photo"]);
    // Of a done one the AI may still look at them, and nothing calls to it (Мария, round 2).
    const done = { running: false, completed: true, attached: 2, onPhone: 0, reviewed: true };
    assert.deepEqual([handInStep({ ...done, aiChecks: true }), handInStep({ ...done, aiChecks: false })], ["optional", null]);
  });

  // One more photo while the check runs: neither the button nor the plus said that it was being prepared.
  it("tells who says that a photo is being prepared", () => {
    assert.deepEqual((["photo", "check", "optional", "add", "checking", null] as const).map(saysPreparing), [true, true, true, true, false, false]);
  });
});

describe("the line when a check has ended (its words: domain-check-summary)", () => {
  it("has none when the AI is not allowed any more; without the AI an earlier result is told to one who came for it", () => {
    const refused = { ...check("c", "FAILED", 36), errorCode: "noConsent" as const };
    const withAi = { aiChecks: true, cameFor: false };
    const without = { aiChecks: false, cameFor: true };
    assert.equal(isWithoutConsent(refused), true);
    assert.equal(isWithoutConsent(check("c", "FAILED", 36)), false);
    // Nothing has failed: also when it is allowed again, and he comes for it.
    assert.equal(hasResultLine(refused, { aiChecks: true, cameFor: true }), false);
    assert.equal(hasResultLine(check("c", "FAILED", 36), withAi), true);
    assert.equal(hasResultLine(check("c", "DONE", 36), withAi), true);
    assert.equal(hasResultLine(check("c", "FAILED", 36), without), false);
    assert.equal(hasResultLine(check("c", "DONE", 36), without), false);
    const found = check("c", "DONE", 36, [result("211", "INCORRECT")]);
    assert.equal(hasResultLine(found, without), true);
    assert.equal(hasResultLine(found, { ...without, cameFor: false }), false);
  });

  // Саша, round 10: photos handed in without the AI, the AI on again, and «Перерешать: 211, 215» of the check before stood over them as the answer.
  it("over photos that were handed in since, or looked at, the last check is not said — but to one who came for it", () => {
    const found = check("c", "DONE", 36, [result("211", "INCORRECT")]);
    for (const aiChecks of [true, false]) {
      assert.equal(hasResultLine(found, { aiChecks, cameFor: false, newer: true }), false);
      assert.equal(hasResultLine(found, { aiChecks, cameFor: true, newer: true }), true);
    }
    assert.equal(hasResultLine(check("c", "FAILED", 36), { aiChecks: true, cameFor: true, newer: true }), false);
  });

  it("without the AI and with nothing new on the page what it has found still stands, a failure does not", () => {
    const since = { aiChecks: false, cameFor: false, nothingSince: true };
    assert.equal(hasResultLine(check("c", "DONE", 36, [result("211", "INCORRECT")]), since), true);
    assert.equal(hasResultLine(check("c", "DONE", 36), since), false);
    assert.equal(hasResultLine(check("c", "FAILED", 36), since), false);
  });

  it("handed in since: what is with the teacher and came after the last check", () => {
    const photo = (hour: number) => ({ createdAt: new Date(Date.UTC(2026, 11, 26, hour)).toISOString() });
    const last = { createdAt: photo(12).createdAt };
    assert.equal(handedInSince([photo(13)], last, true), true);
    assert.equal(handedInSince([photo(13)], null, true), true);
    // Attached with the AI on they wait for him to start the check.
    assert.equal(handedInSince([photo(13)], last, false), false);
    // What a check has left of twenty-five, or could not read, is older than it: the check is the last word.
    assert.equal(handedInSince([photo(11)], last, true), false);
    assert.equal(handedInSince([], last, true), false);
  });

  // Артём, round 10: with the first new photo «Перерешать: 509» of the teacher was gone.
  it("the teacher's word stands over a new photo until it is handed in, a newer check has begun, or all is done", () => {
    const at = (hour: number) => new Date(Date.UTC(2026, 11, 26, hour)).toISOString();
    const page = { reviewed: false, reviewedTo: at(12), completed: false, running: false, check: null, waiting: [{ createdAt: at(11) }], forTeacher: true };
    assert.equal(isReviewSaid({ ...page, reviewed: true, reviewedTo: null }), true);
    // The new one is on the phone alone, or attached for a check he has not started.
    assert.equal(isReviewSaid(page), true);
    assert.equal(isReviewSaid({ ...page, forTeacher: false, waiting: [{ createdAt: at(11) }, { createdAt: at(13) }] }), true);
    assert.equal(isReviewSaid({ ...page, waiting: [{ createdAt: at(11) }, { createdAt: at(13) }] }), false);
    assert.equal(isReviewSaid({ ...page, check: { createdAt: at(13) } }), false);
    assert.equal(isReviewSaid({ ...page, check: { createdAt: at(10) } }), true);
    assert.equal(isReviewSaid({ ...page, running: true }), false);
    assert.equal(isReviewSaid({ ...page, reviewed: true, completed: true }), false);
    assert.equal(isReviewSaid({ ...page, reviewedTo: null }), false);
  });

  // The review of round 10: «верно» the teacher has taken back left nothing on the page but a bare red mark.
  it("one who came for a check is told it, unless the teacher has looked at a newer photo or nothing of it is left to say", () => {
    const at = (hour: number) => new Date(Date.UTC(2026, 11, 26, hour)).toISOString();
    const came = { cameFor: true, hasOutcome: true, reviewedTo: at(12), check: { createdAt: at(12) } };
    // Ten of twenty-five were checked, and the teacher has looked at the rest: which came first nobody knows.
    assert.equal(checkComesFirst(came), true);
    assert.equal(checkComesFirst({ ...came, reviewedTo: at(13) }), false);
    assert.equal(checkComesFirst({ ...came, hasOutcome: false }), false);
    assert.equal(checkComesFirst({ ...came, cameFor: false }), false);
    assert.equal(checkComesFirst({ ...came, check: null }), false);
  });

  const visit = { closedHere: false, closedBefore: false, news: false, cameFor: false, failedWaiting: false, completed: false };

  // Кирилл, Вера and five more, round 2: seen by one who waited for it, gone for one who came back.
  it("stands at every visit of a homework that is not done, until it is closed", () => {
    assert.equal(resultStands(visit), true);
    assert.equal(resultStands({ ...visit, closedBefore: true }), false);
    assert.equal(resultStands({ ...visit, closedHere: true, news: true, cameFor: true }), false);
    // The bell leads to it although it was closed; photos that were not checked wait, and nothing else says so.
    assert.equal(resultStands({ ...visit, closedBefore: true, cameFor: true }), true);
    assert.equal(resultStands({ ...visit, closedBefore: true, failedWaiting: true }), true);
  });

  // Вера, round 8: handed in one by one, the homework began with «Верно: 120» at every visit of a day, over «Все номера решены».
  it("of a homework that is done it stands on the visit it was done, or for one who came for it", () => {
    const done = { ...visit, completed: true };
    assert.equal(resultStands(done), false);
    assert.equal(resultStands({ ...done, failedWaiting: true }), true);
    assert.equal(resultStands({ ...done, news: true }), true);
    assert.equal(resultStands({ ...done, closedBefore: true, cameFor: true }), true);
  });

  // Вера handed in 121 alone, and the bell opened 112.
  it("opens the number the result is about: to be redone, not solved, the first of a done homework", () => {
    const row = (number: string, status: "GREEN" | "YELLOW" | "RED" | null) => ({ id: `id_${number}`, number, status });
    const open = [row("112", "GREEN"), row("113", null), row("121", "RED")];
    assert.equal(resultFocusId(open, [result("112", "CORRECT"), result("121", "INCORRECT")]), "id_121");
    assert.equal(resultFocusId(open, [result("112", "CORRECT")]), "id_121");
    // A verdict the teacher has overruled does not send him there.
    assert.equal(resultFocusId([row("112", "GREEN"), row("113", null)], [result("112", "INCORRECT")]), "id_113");
    assert.equal(resultFocusId([row("112", "GREEN"), row("121", "YELLOW")], [result("121", "CORRECT")]), "id_121");
    assert.equal(resultFocusId([row("112", "GREEN")], []), "id_112");
    assert.equal(resultFocusId([], [result("112", "CORRECT")]), null);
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
    // Саша, round 3: 218 was red from before, the line over the numbers said «Проверит учитель: 218», and its card said nothing.
    assert.deepEqual(verdicts("UNCERTAIN"), [null, null, "teacher", "teacher"]);
    // … and once he has marked it, his mark is the answer: «не решено» of his is said in words, for the card had nothing at all (Саша, round 7).
    const looked = (["GREEN", "YELLOW", "RED", null] as const).map((status) => numberVerdict(status, { verdict: "UNCERTAIN" }, true));
    assert.deepEqual(looked, [null, null, "teacherRedo", null]);
    assert.equal(numberVerdict("RED", { verdict: "INCORRECT" }, true), "redo");
    assert.equal(numberVerdict("RED", undefined), null);
  });

  // Даша, round 2 again: «перерешай» of yesterday under «на фото не нашли: 113» read as the answer to the new photo.
  it("a verdict of a check before the last one is known as such", () => {
    const yesterday = { result: result("113", "INCORRECT"), at: check("c1", "DONE", 10).createdAt };
    assert.equal(isEarlierVerdict(yesterday, check("c2", "DONE", 36)), true);
    assert.equal(isEarlierVerdict(yesterday, check("c1", "DONE", 10)), false);
    // Round 6: while the new photos are on their way or with the check, «перерешай» of yesterday is not said of them.
    assert.equal(isEarlierVerdict(yesterday, check("c2", "CHECKING", 36)), true);
    assert.equal(isEarlierVerdict(yesterday, check("c1", "DONE", 10), true), true);
    assert.equal(isEarlierVerdict(undefined, check("c1", "DONE", 10), true), false);
    // It has broken off: the last word is the old one.
    assert.equal(isEarlierVerdict(yesterday, check("c2", "FAILED", 36)), false);
    assert.equal(isEarlierVerdict(undefined, check("c2", "DONE", 36)), false);
    assert.equal(isEarlierVerdict(yesterday, null), false);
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

  // Артём, round 7: he solved 010209 at the second try, and what had been wrong at the first was gone with it.
  it("what was wrong stays known when the number is solved after all, until it is wrong again", () => {
    const wrong = result("209", "INCORRECT", "Пересчитай.");
    const seen = (...checks: ReturnType<typeof check>[]) => checks.reduce<KeptVerdicts | undefined>((kept, next) => keepVerdicts(kept, next), undefined)?.["id_209"];
    const first = check("c1", "DONE", 10, [wrong]);
    const right = check("c2", "DONE", 20, [result("209", "CORRECT")]);
    assert.equal(seen(first)?.wrong, undefined);
    assert.deepEqual(seen(first, right)?.wrong, { result: wrong, at: first.createdAt });
    // Once more right, or left to the teacher in between: the mistake is the same one.
    assert.deepEqual(seen(first, right, check("c3", "DONE", 30, [result("209", "CORRECT")]))?.wrong?.result, wrong);
    assert.deepEqual(seen(first, check("c2", "DONE", 20, [result("209", "UNCERTAIN")]), check("c3", "DONE", 30, [result("209", "CORRECT")]))?.wrong?.result, wrong);
    // A new mistake is the one to read.
    assert.equal(seen(first, right, check("c3", "DONE", 30, [result("209", "INCORRECT", "Знак.")]))?.wrong, undefined);
    assert.equal(seen(right)?.wrong, undefined);
  });

  // Даша, round 7: 127 stood red under «на фото не нашли», as if marked for the photo that did not hold it.
  it("a mark no check of the homework has set, nor a lesson, is known to be older than it", () => {
    const said = { ofOtherWork: true, notFound: true, kept: undefined, spoken: false, seenAll: true };
    assert.equal(isOlderMark(said), true);
    assert.equal(isOlderMark({ ...said, ofOtherWork: false }), false);
    assert.equal(isOlderMark({ ...said, notFound: false }), false);
    assert.equal(isOlderMark({ ...said, spoken: true }), false);
    assert.equal(isOlderMark({ ...said, kept: { result: result("127", "INCORRECT"), at: check("c", "DONE", 10).createdAt } }), false);
    // Handed in from another device before: the red may be of that check.
    assert.equal(isOlderMark({ ...said, seenAll: false }), false);
    const batch = (checkId: string, status: "DONE" | "FAILED" | "CHECKING") => ({ checkId, status, sentAt: "", photos: [] });
    assert.equal(hasSeenChecks({ checked: [batch("c2", "DONE"), batch("c1", "FAILED")] }, [{ id: "c2" }]), true);
    assert.equal(hasSeenChecks({ checked: [batch("c2", "DONE"), batch("c1", "DONE")] }, [{ id: "c2" }]), false);
    assert.equal(hasSeenChecks({ checked: [] }, []), true);
  });
});

describe("what is left to whom", () => {
  type Status = MarkedNumber["status"];
  const checked = (number: string, verdict: CheckedNumber["verdict"], patch: Partial<CheckedNumber> = {}): CheckedNumber => ({ homeworkNumberId: `id_${number}`, number, verdict, ...patch });
  const marked = (number: string, status: Status, patch: Partial<MarkedNumber> = {}): MarkedNumber => ({ homeworkNumberId: `id_${number}`, number, status, ...patch });
  const record = (results: CheckedNumber[], numbers: MarkedNumber[], patch: Partial<CheckRecord> = {}): CheckRecord => ({ id: "c", at: "2026-12-26T13:36:00.000Z", results, numbers, completed: false, askedId: null, ...patch });

  // Алиса, Вера, round 8: one number of three handed in, and the cards of the other two said «Автопроверка: на фото не нашли».
  it("a number that is not handed in yet is not «на фото не нашли»", () => {
    const three = record([checked("112", "CORRECT")], [marked("112", "GREEN"), marked("113", null), marked("120", "RED")]);
    assert.deepEqual(["112", "113", "120"].map((number) => missingKind(three, `id_${number}`)), [null, "left", "left"]);
    assert.equal(missingKind(null, "id_113"), null);
    // The teacher has given one more since: what the line names is not all that is left, and it says «На фото не нашли».
    const later = record([checked("112", "CORRECT")], [marked("112", "GREEN"), marked("113", null), marked("121", null, { later: true })]);
    assert.deepEqual([missingKind(later, "id_113"), missingKind(later, "id_121")], ["missing", null]);
    // Nothing of the homework on the photos: they were in vain for every number.
    assert.equal(missingKind(record([], [marked("113", null)]), "id_113"), "missing");
  });

  it("in a large homework handed in by parts the check has missed the number that was open alone", () => {
    const numbers = Array.from({ length: 50 }, (_, index) => marked(String(100 + index), index < 5 ? "GREEN" : null));
    const results = numbers.slice(0, 5).map(({ number }) => checked(number, "CORRECT"));
    const asked = record(results, numbers, { askedId: "id_120" });
    assert.deepEqual([missingKind(asked, "id_120"), missingKind(asked, "id_121")], ["missing", "left"]);
    // Артём, round 9: 120 was open because the page had opened it. Which one he looks for is not known, and none of them is «на фото не нашли».
    assert.deepEqual(["id_120", "id_121"].map((id) => missingKind(record(results, numbers), id)), ["left", "left"]);
  });

  // Вера, round 8: only 120 was left, it was with the teacher, and the page called with a deadline and «Сдать фото».
  it("everything unsolved is with the teacher, or something is still his own", () => {
    const waiting = checked("120", "UNCERTAIN", { markedAs: null });
    const records = [record([waiting], [])];
    const left = (numbers: MarkedNumber[], known = records) => {
      const { ids, all } = leftToTeacher(numbers, known);
      return [[...ids], all];
    };
    assert.deepEqual(left([marked("112", "GREEN"), marked("113", "YELLOW"), marked("120", null)]), [["id_120"], true]);
    assert.deepEqual(left([marked("112", "GREEN"), marked("113", "RED"), marked("120", null)]), [["id_120"], false]);
    // He has looked, or has counted it.
    assert.deepEqual(left([marked("112", "GREEN"), marked("120", "RED")]), [[], false]);
    assert.deepEqual(left([marked("112", "GREEN"), marked("120", "GREEN")]), [[], false]);
    // The newest record is asked, whatever the order; without one nothing is known.
    const older = record([checked("113", "UNCERTAIN", { markedAs: null })], [], { id: "b", at: "2026-12-25T13:36:00.000Z" });
    assert.deepEqual(left([marked("113", null), marked("120", null)], [older, ...records]), [["id_120"], false]);
    assert.deepEqual(left([marked("120", null)], []), [[], false]);
  });

  // 102 · 2.9: «Перерешать: 211» stood over a grey 211, had the server gone by the day of the mark alone.
  it("what a check of the homework has found wrong is known from every record of it", () => {
    const first = record([checked("211", "INCORRECT"), checked("215", "UNCERTAIN", { markedAs: "RED" })], [], { id: "a" });
    const second = record([checked("218", "INCORRECT"), checked("220", "CORRECT")], [], { id: "b" });
    assert.deepEqual([...foundWrong([first, second])], ["id_211", "id_218"]);
    assert.deepEqual([...foundWrong([])], []);
  });

  // Илья, round 9: only 220 was left, with the mistake in its statement, and the page called with a yellow deadline and a mint «Сдать фото».
  it("nothing that is left is his: it is with the teacher, or its statement is broken", () => {
    const known = { broken: new Set(["id_220"]), withTeacher: new Set(["id_120"]) };
    assert.equal(isNothingHis([marked("112", "GREEN"), marked("220", "RED")], known), true);
    assert.equal(isNothingHis([marked("120", null), marked("220", "RED")], known), true);
    assert.equal(isNothingHis([marked("113", null), marked("220", "RED")], known), false);
    assert.equal(isNothingHis([marked("112", "GREEN"), marked("113", "YELLOW")], known), false);
  });

  // Даша, Лев, round 9: «Исправишь ошибки — сдай новые фото» stood where nothing was red, and did not say which.
  it("what the teacher has left to him, in the words of a check", () => {
    const texts = { redo: "Перерешать: {numbers}", broken: "Ошибка в условии: {numbers}", left: "Ещё сдать: {numbers}", more: "ещё {n}" };
    const lines = (numbers: MarkedNumber[], broken: string[] = [], withTeacher: string[] = []) =>
      reviewLines(numbers, texts, { broken: new Set(broken), withTeacher: new Set(withTeacher) }).map(({ tone, text, opens }) => [tone, text.replaceAll("\u00a0", " "), opens]);
    assert.deepEqual(lines([marked("210", "GREEN"), marked("211", "RED"), marked("212", null), marked("213", "YELLOW"), marked("214", null)]), [
      ["RED", "Перерешать: 211", "id_211"],
      ["muted", "Ещё сдать: 212, 214", "id_212"],
    ]);
    assert.deepEqual(lines([marked("220", "RED"), marked("221", null)], ["id_220"], ["id_221"]), [["muted", "Ошибка в условии: 220", undefined]]);
    const many = Array.from({ length: 9 }, (_, index) => marked(String(100 + index), null));
    assert.deepEqual(lines(many), [["muted", "Ещё сдать: 100, 101, 102, 103, 104, 105, ещё 3", "id_100"]]);
    assert.deepEqual(lines([marked("210", "GREEN")]), []);
  });
});
