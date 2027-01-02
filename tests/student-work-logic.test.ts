// Pure decisions of the student's homework and live-lesson screens (src/screens/student/work/logic.ts).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type {
  GetHomeworkResponse,
  GetLessonResponse,
  HomeworkSummaryDto,
  LessonItemDto,
  LessonSubmissionDto,
  StudentCheckDto
} from "@/api/types";
import { POLLING } from "@/api/types";
import {
  applyCheckToList,
  applyDeletedPhoto,
  applyLatestCheck,
  applyLessonState,
  applyStartedCheck,
  applySubmission,
  applyPhotosCountToList,
  coveredByWindow,
  delayUntilLessonEdge,
  figuresBesideTime,
  freePhotoSlots,
  hasRunningSubmission,
  isCheckRunning,
  isAllHandedIn,
  lockHolds,
  isHomeworkCompleted,
  isOlderSubmission,
  isPollBroken,
  latestHandIn,
  homeworkRowState,
  lessonFailure,
  lessonOutcome,
  liveItemOf,
  lessonGridColumns,
  lessonParts,
  lessonProgress,
  nextPollDelay,
  overdueHomeworks,
  pickLessonItemId,
  planGroups,
  portionWith,
  recognizedAnswerOf,
  secondsUntil,
  solvedInHomeworks,
  splitHomeworks,
  stripRest,
  trackLessonOutcomes,
  waitsForTeacher,
} from "@/screens/student/work/logic";
import { lessonCheckErrorText } from "@/screens/student/work/lesson-check-error";
import { shownMarks } from "@/screens/student/work/sync-model";
import { serverClockOffset } from "@/domain/server-clock";
import { getMobileDictionary } from "@/i18n/mobile";
import { en } from "@/lib/i18n/dictionaries/en";
import { ru } from "@/lib/i18n/dictionaries/ru";

function hw(id: string, solvedCount: number, totalNumbers: number, extra: Partial<HomeworkSummaryDto> = {}): HomeworkSummaryDto {
  return {
    id,
    title: null,
    orderInTopic: 1,
    mainTopicTitle: "Линейные уравнения",
    topicTitle: "Линейные уравнения",
    topicId: "topic",
    deadlineAt: null,
    createdAt: "2026-11-01T10:00:00.000Z",
    totalNumbers,
    solvedCount,
    mistakesCount: 0,
    solvedPercent: totalNumbers ? Math.round((solvedCount / totalNumbers) * 100) : 0,
    photosCount: 0,
    handedIn: false,
    photosReviewed: false,
    sentWithoutAi: false,
    attentionRank: 2,
    latestCheckStatus: null,
    numbers: [],
    ...extra
  };
}

describe("homework list", () => {
  it("a homework is completed only when it has numbers and all are solved", () => {
    assert.equal(isHomeworkCompleted({ totalNumbers: 2, solvedCount: 2 }), true);
    assert.equal(isHomeworkCompleted({ totalNumbers: 2, solvedCount: 1 }), false);
    assert.equal(isHomeworkCompleted({ totalNumbers: 0, solvedCount: 0 }), false);
  });

  const NOW = Date.parse("2026-11-16T10:00:00.000Z");

  // Илья, round 2: the homework he had just finished was somewhere in the middle of «Выполненные».
  // Round 9: after a year his list went by the day they were given, and the one due last week stood under one of October.
  it("splits active and archived; the closed ones by their day, the newest first, whatever the server's order", () => {
    const list = [hw("a", 0, 3), hw("b", 2, 2), hw("c", 1, 3), hw("d", 1, 1), hw("new", 3, 3, { createdAt: "2026-11-10T10:00:00.000Z" })];
    const { active, archived } = splitHomeworks(list, NOW);
    assert.deepEqual(active.map((item) => item.id), ["a", "c"]);
    assert.deepEqual(archived.map((item) => item.id), ["new", "b", "d"]);
    const done = [
      hw("no-deadline", 1, 1, { createdAt: "2026-11-09T10:00:00.000Z" }),
      hw("given-last", 1, 1, { createdAt: "2026-11-12T10:00:00.000Z", deadlineAt: "2026-11-13T17:00:00.000Z" }),
      hw("due-last", 1, 1, { createdAt: "2026-11-01T10:00:00.000Z", deadlineAt: "2026-11-15T17:00:00.000Z" }),
    ];
    assert.deepEqual(splitHomeworks(done, NOW).archived.map((item) => item.id), ["due-last", "given-last", "no-deadline"]);
  });

  // Кирилл, round 9: what he had just handed in stood on top of the list, over what he had not begun.
  it("what is with the teacher stands after everything that is his to do, the overdue ones too", () => {
    const list = [
      hw("sent", 0, 3, { deadlineAt: "2026-11-17T17:00:00.000Z" }),
      hw("friday", 0, 3, { deadlineAt: "2026-11-20T17:00:00.000Z" }),
      hw("missed", 0, 3, { deadlineAt: "2026-11-15T17:00:00.000Z" }),
      hw("sent-late", 0, 3, { deadlineAt: "2026-11-14T17:00:00.000Z" }),
    ];
    assert.deepEqual(splitHomeworks(list, NOW, new Set(["sent", "sent-late"])).active.map((item) => item.id), ["missed", "friday", "sent", "sent-late"]);
  });

  it("the done ones come by thirty, and the one that is open beside the list is always among them", () => {
    const rows = Array.from({ length: 46 }, (_, index) => ({ id: `h${index}` }));
    assert.equal(portionWith(rows, 30, null), 30);
    assert.equal(portionWith(rows, 30, "h29"), 30);
    assert.equal(portionWith(rows, 30, "h30"), 60);
    assert.equal(portionWith(rows, 60, "h2"), 60);
    assert.equal(portionWith(rows, 30, "elsewhere"), 30);
  });

  // 102 · 1.8 (owner 02.01.2027): they stood last, and a red line over the list led down to them.
  it("active: the overdue ones first, the freshest on top, then the nearest deadline ahead, then without one", () => {
    const list = [
      hw("oldest", 0, 3, { deadlineAt: "2026-11-01T17:00:00.000Z" }),
      hw("missed", 0, 3, { deadlineAt: "2026-11-15T17:00:00.000Z" }),
      hw("none", 0, 3),
      hw("friday", 0, 3, { deadlineAt: "2026-11-20T17:00:00.000Z" }),
      hw("done", 3, 3, { deadlineAt: "2026-11-02T17:00:00.000Z" }),
      hw("today", 0, 3, { deadlineAt: "2026-11-16T17:00:00.000Z" })
    ];
    assert.deepEqual(splitHomeworks(list, NOW).active.map((item) => item.id), ["missed", "oldest", "today", "friday", "none"]);
    // Due exactly now it is still ahead; a second later it moves up to the overdue ones by itself, while the list is open.
    assert.deepEqual(
      splitHomeworks(list, Date.parse("2026-11-16T17:00:00.000Z")).active.map((item) => item.id),
      ["missed", "oldest", "today", "friday", "none"]
    );
    assert.deepEqual(
      splitHomeworks(list, Date.parse("2026-11-16T17:00:01.000Z")).active.map((item) => item.id),
      ["today", "missed", "oldest", "friday", "none"]
    );
  });
});

describe("homework list: what a row and the line over it say", () => {
  const NOW = Date.parse("2026-11-16T10:00:00.000Z");
  const due = (id: string, day: string, extra: Partial<HomeworkSummaryDto> = {}) => hw(id, 0, 3, { deadlineAt: `2026-11-${day}T17:00:00.000Z`, ...extra });

  it("of two with one deadline the newer stands first, then by id", () => {
    const list = [
      due("old", "20", { createdAt: "2026-11-01T10:00:00.000Z" }),
      due("new", "20", { createdAt: "2026-11-10T10:00:00.000Z" }),
      due("b", "21"),
      due("a", "21"),
    ];
    assert.deepEqual(splitHomeworks(list, NOW).active.map((item) => item.id), ["new", "old", "a", "b"]);
    assert.deepEqual(splitHomeworks([...list].reverse(), NOW).active.map((item) => item.id), ["new", "old", "a", "b"]);
  });

  it("overdue are those he has something to come for, in the order of the list", () => {
    const list = [due("ahead", "20"), due("late", "15"), due("sent", "14"), due("later", "10")];
    const waiting = new Set(["sent"]);
    const { active } = splitHomeworks(list, NOW, waiting);
    assert.deepEqual(overdueHomeworks(active, NOW, waiting).map((item) => item.id), ["late", "later"]);
    assert.deepEqual(overdueHomeworks(active, NOW, new Set(["late", "sent", "later"])), []);
  });

  const marks = (...statuses: ("GREEN" | "YELLOW" | "RED" | null)[]) => statuses.map((status, index) => ({ homeworkNumberId: `n${index}`, status }));
  const isNew = { isNew: true, isChanged: false };
  const isChanged = { isNew: false, isChanged: true };

  it("one state before the deadline: the check that runs, photos not handed in, new, changed", () => {
    const open = { totalNumbers: 3, solvedCount: 1, numbers: marks("GREEN", null, null) };
    assert.equal(homeworkRowState({ ...open, photosCount: 2, latestCheckStatus: "CHECKING" }, isNew), "running");
    assert.equal(homeworkRowState({ ...open, photosCount: 1, latestCheckStatus: null }, isNew), "unsent");
    assert.equal(homeworkRowState({ ...open, photosCount: 1, latestCheckStatus: "DONE" }), "unsent");
    assert.equal(homeworkRowState({ ...open, photosCount: 0, latestCheckStatus: null }, isNew), "new");
    assert.equal(homeworkRowState({ ...open, photosCount: 0, latestCheckStatus: "DONE" }, isChanged), "changed");
    assert.equal(homeworkRowState({ ...open, photosCount: 0, latestCheckStatus: null }, { isNew: true, isChanged: true }), "new");
    assert.equal(homeworkRowState({ ...open, photosCount: 0, latestCheckStatus: "DONE" }), null);
  });

  // Илья and Вера, round 5: a photo that was still on the phone, and a check that had just ended, left no trace in the row.
  it("knows of a photo that is on the phone alone, and of a result nobody has seen", () => {
    const open = { totalNumbers: 3, solvedCount: 1, photosCount: 0, latestCheckStatus: "DONE" as const, numbers: marks("GREEN", null, null) };
    const isChecked = { isNew: false, isChanged: true, isChecked: true };
    // … and what the teacher has changed since is said first: that is still to be done.
    assert.equal(homeworkRowState(open, { ...isChecked, isChanged: false }), "checked");
    assert.equal(homeworkRowState(open, isChecked), "changed");
    assert.equal(homeworkRowState(open, isChecked, { onPhone: true }), "unsent");
    assert.equal(homeworkRowState({ ...open, latestCheckStatus: "CHECKING" }, isChecked, { onPhone: true }), "running");
    // A check that broke off has checked nothing, whatever the bell has.
    assert.equal(homeworkRowState({ ...open, latestCheckStatus: "FAILED" }, { ...isChecked, isChanged: false }), null);
    // Done: a photo waits for nothing, the result is still news.
    assert.equal(homeworkRowState({ ...open, solvedCount: 3 }, { ...isChecked, isChanged: false }, { onPhone: true }), "checked");
  });

  // Даша, round 7: «0/2 · до вторника» was the homework to be redone and the one she had not begun; Артём took «проверено» for «all is well».
  it("a homework that was checked and has a red number is «перерешать» until it has none", () => {
    const red = { totalNumbers: 3, solvedCount: 1, photosCount: 0, latestCheckStatus: "DONE" as const, numbers: marks("GREEN", "RED", null) };
    const isChecked = { isNew: false, isChanged: false, isChecked: true };
    assert.equal(homeworkRowState(red), "redo");
    assert.equal(homeworkRowState(red, isChecked), "redo");
    assert.equal(homeworkRowState(red, isChanged), "changed");
    assert.equal(homeworkRowState({ ...red, photosCount: 1 }), "unsent");
    assert.equal(homeworkRowState({ ...red, numbers: marks("GREEN", "GREEN", null) }), null);
    // Red from other work, and nothing of it checked: it is not begun, that is all.
    assert.equal(homeworkRowState({ ...red, latestCheckStatus: null }, isNew), "new");
    assert.equal(homeworkRowState({ ...red, latestCheckStatus: null }), null);
    assert.equal(homeworkRowState({ ...red, latestCheckStatus: "FAILED" }), null);
  });

  // Даша after the check of round 7: 121 was counted, 127 was red from other work and not on the photo, and the list said «перерешать».
  it("a red number that came red and was not handed in calls for nothing again", () => {
    const red = { totalNumbers: 2, solvedCount: 1, photosCount: 0, latestCheckStatus: "DONE" as const, numbers: marks("GREEN", "RED") };
    const isChecked = { isNew: false, isChanged: false, isChecked: true };
    assert.equal(homeworkRowState(red, undefined, { notRedo: (id) => id === "n1" }), null);
    assert.equal(homeworkRowState(red, isChecked, { notRedo: (id) => id === "n1" }), "checked");
    assert.equal(homeworkRowState({ ...red, numbers: marks("RED", "RED") }, undefined, { notRedo: (id) => id === "n1" }), "redo");
  });

  // Вера, round 8: 120 waited for the teacher, and the list said «проверено · до среды» although nobody had checked it.
  it("a homework with nothing of his own left is with the teacher", () => {
    const left = { totalNumbers: 3, solvedCount: 2, photosCount: 0, latestCheckStatus: "DONE" as const, numbers: marks("GREEN", "GREEN", null) };
    const isChecked = { isNew: false, isChanged: false, isChecked: true };
    assert.equal(homeworkRowState(left, isChecked, { allLeftToTeacher: true }), "waits");
    assert.equal(homeworkRowState(left, undefined, { allLeftToTeacher: true, isOverdue: true }), "waits");
    assert.equal(homeworkRowState({ ...left, photosCount: 1 }, undefined, { allLeftToTeacher: true }), "unsent");
    assert.equal(homeworkRowState(left, isChanged, { allLeftToTeacher: true }), "changed");
  });

  // Илья, round 9: the page said that there is nothing to hand in, and the list called to it in yellow.
  it("a homework with nothing left but a broken statement says that", () => {
    const left = { totalNumbers: 2, solvedCount: 1, photosCount: 0, latestCheckStatus: "DONE" as const, numbers: marks("GREEN", "RED") };
    assert.equal(homeworkRowState(left, undefined, { nothingHis: true }), "broken");
    assert.equal(homeworkRowState(left, undefined, { nothingHis: true, isOverdue: true }), "broken");
    assert.equal(homeworkRowState(left, isChanged, { nothingHis: true }), "changed");
    assert.equal(homeworkRowState({ ...left, photosCount: 1 }, undefined, { nothingHis: true }), "unsent");
    assert.equal(homeworkRowState({ ...left, solvedCount: 2, numbers: marks("GREEN", "GREEN") }, undefined, { nothingHis: true }), null);
  });

  // 100 §3: sent in time, or without the AI. It stands before the news of the homework, but for a photo that is on the phone alone.
  it("a homework that was sent and waits says so, whatever the bell has of it", () => {
    const sent = { totalNumbers: 3, solvedCount: 0, photosCount: 2, latestCheckStatus: null, numbers: marks(null, null, null) };
    assert.equal(homeworkRowState(sent, isNew, { aiChecks: false, isSent: true }), "waits");
    assert.equal(homeworkRowState(sent, isChanged, { aiChecks: false, isSent: true, isOverdue: true }), "waits");
    assert.equal(homeworkRowState(sent, undefined, { aiChecks: true, isSent: true, isOverdue: true }), "waits");
    // With the AI on and the deadline ahead he still has to start the check.
    assert.equal(homeworkRowState(sent, undefined, { aiChecks: true }), "unsent");
  });

  // 102 · 9.13: one sheet of forty numbers was «сдано, ждёт проверки», and the other thirty had no deadline any more.
  it("a large homework of which one sheet is with the teacher says that, before its news", () => {
    const part = { totalNumbers: 40, solvedCount: 0, photosCount: 1, latestCheckStatus: null, numbers: marks(...Array.from({ length: 40 }, () => null)) };
    assert.equal(homeworkRowState(part, isNew, { aiChecks: false, isPart: true }), "part");
    assert.equal(homeworkRowState(part, isChanged, { aiChecks: false, isPart: true, isOverdue: true }), "part");
    // Sent while the AI was off, and it is on again: not «фото не сдано», the teacher has it.
    assert.equal(homeworkRowState({ ...part, sentWithoutAi: true }, undefined, { aiChecks: true, isPart: true }), "part");
    // One more on the phone is said first, and so is a check that runs.
    assert.equal(homeworkRowState(part, undefined, { aiChecks: false, onPhone: true, isPart: false }), "unsentMore");
    assert.equal(homeworkRowState({ ...part, latestCheckStatus: "CHECKING" }, undefined, { aiChecks: true }), "running");
    assert.equal(homeworkRowState({ ...part, solvedCount: 40 }, undefined, { aiChecks: false, isPart: true }), null);
  });

  // 102 · 2.9: the homework does not show a red of before it, so its row does not ask to solve that «again».
  it("a red mark that is older than the homework is not «перерешать»", () => {
    const old = [{ homeworkNumberId: "n0", status: "GREEN" as const }, { homeworkNumberId: "n1", status: "RED" as const, markedBefore: true }];
    const of = (numbers: readonly { homeworkNumberId: string; status: "GREEN" | "RED"; markedBefore?: boolean }[], wrong: string[] = []) => ({
      totalNumbers: 3, solvedCount: 1, photosCount: 0, latestCheckStatus: "DONE" as const, numbers: shownMarks(numbers, new Set(wrong)),
    });
    assert.equal(homeworkRowState(of(old)), null);
    assert.equal(homeworkRowState({ ...of([]), numbers: old }), null);
    assert.equal(homeworkRowState(of(old), undefined, { isOverdue: true }), "stillOpenPart");
    assert.equal(homeworkRowState(of([...old, { homeworkNumberId: "n2", status: "RED" }])), "redo");
    // A check of this homework has found it wrong.
    assert.equal(homeworkRowState(of(old, ["n1"])), "redo");
  });

  // Тимур, round 10: one photo is with the teacher, the second on the phone, and the row said that nothing was handed in.
  it("one more photo on the phone of a homework the teacher has: not all of them are submitted", () => {
    const sent = { totalNumbers: 3, solvedCount: 0, photosCount: 1, latestCheckStatus: null, numbers: marks(null, null, null) };
    const more = { onPhone: true };
    assert.equal(homeworkRowState(sent, undefined, { ...more, aiChecks: false, isSent: true }), "unsentMore");
    // Handed in without the AI, which is on again since.
    assert.equal(homeworkRowState({ ...sent, sentWithoutAi: true }, undefined, { ...more, aiChecks: true }), "unsentMore");
    // The first photo, one he has looked at, one that waits for a check: nothing of what lies there is handed in.
    assert.equal(homeworkRowState({ ...sent, photosCount: 0 }, undefined, { ...more, aiChecks: false }), "unsent");
    assert.equal(homeworkRowState({ ...sent, photosReviewed: true }, undefined, { ...more, aiChecks: false }), "unsent");
    assert.equal(homeworkRowState(sent, undefined, { ...more, aiChecks: true }), "unsent");
  });

  // Илья, round 10: «перерешать» in the list, and inside «ошибка в условии, не у тебя».
  it("a red number whose statement has the mistake is not to be solved again, whoever has marked it", () => {
    const isBroken = (id: string) => id === "n0";
    const red = { totalNumbers: 2, solvedCount: 1, photosCount: 0, latestCheckStatus: "DONE" as const, numbers: marks("RED", "GREEN") };
    assert.equal(homeworkRowState(red), "redo");
    assert.equal(homeworkRowState(red, undefined, { isBroken }), null);
    assert.equal(homeworkRowState({ ...red, photosCount: 1, photosReviewed: true }, undefined, { isBroken, aiChecks: false }), null);
    assert.equal(homeworkRowState({ ...red, solvedCount: 0, numbers: marks("RED", "RED") }, undefined, { isBroken }), "redo");
  });

  it("what the teacher has checked by hand is to be done again while a number is red", () => {
    const checked = { totalNumbers: 2, solvedCount: 1, photosCount: 2, photosReviewed: true, latestCheckStatus: null, numbers: marks("GREEN", "RED") };
    const isChecked = { isNew: false, isChanged: false, isChecked: true };
    assert.equal(homeworkRowState(checked, isChecked, { aiChecks: false }), "redo");
    // The notice «new» of the day it was set says nothing any more; no red number is left — his answer is news.
    assert.equal(homeworkRowState(checked, isNew, { aiChecks: false }), "redo");
    assert.equal(homeworkRowState({ ...checked, numbers: marks("GREEN", null) }, isChecked, { aiChecks: false }), "checked");
  });

  // The review of the sync 100: right after «Учитель проверил ДЗ» the list of a pupil WITH the AI said «фото не сдано» of the photos she had just marked.
  it("photos the teacher has marked are never «фото не сдано», with the AI on as without it", () => {
    const checked = { totalNumbers: 2, solvedCount: 1, photosCount: 2, photosReviewed: true, latestCheckStatus: null, numbers: marks("GREEN", "RED") };
    const isChecked = { isNew: false, isChanged: false, isChecked: true };
    for (const aiChecks of [true, false, undefined]) {
      assert.equal(homeworkRowState(checked, isChecked, { aiChecks, isOverdue: true }), "redo");
      assert.equal(homeworkRowState({ ...checked, numbers: marks("GREEN", null) }, isChecked, { aiChecks, isOverdue: true }), "checked");
      assert.equal(homeworkRowState({ ...checked, numbers: marks("GREEN", null) }, undefined, { aiChecks, isOverdue: true }), "stillOpenPart");
    }
    // A new photo is one nobody has looked at.
    assert.equal(homeworkRowState({ ...checked, photosCount: 3, photosReviewed: false }, isChecked, { aiChecks: true }), "unsent");
  });

  // Кирилл, round 8: «просрочено 9 дней» in red alone, and that it is still taken was said only inside.
  it("an overdue homework without another word can still be handed in", () => {
    const open = { totalNumbers: 2, solvedCount: 0, photosCount: 0, latestCheckStatus: null, numbers: marks(null, null) };
    assert.equal(homeworkRowState(open, undefined, { isOverdue: true }), "stillOpen");
    assert.equal(homeworkRowState({ ...open, latestCheckStatus: "FAILED" }, undefined, { isOverdue: true }), "stillOpen");
    // Round 9: a homework half done and one he had never touched had the same word.
    assert.equal(homeworkRowState({ ...open, solvedCount: 1, latestCheckStatus: "DONE", numbers: marks("YELLOW", null) }, undefined, { isOverdue: true }), "stillOpenPart");
    assert.equal(homeworkRowState({ ...open, photosCount: 1 }, undefined, { isOverdue: true }), "unsent");
    assert.equal(homeworkRowState(open, isNew, { isOverdue: true }), "new");
    assert.equal(homeworkRowState({ ...open, latestCheckStatus: "DONE", numbers: marks("RED", null) }, undefined, { isOverdue: true }), "redo");
    assert.equal(homeworkRowState({ ...open, solvedCount: 2, numbers: marks("GREEN", "GREEN") }, undefined, { isOverdue: true }), null);
  });

  it("a photo taken off is out of the row at once, also without a connection", () => {
    const list = { serverNow: "", available: true, limits: { maxPhotosPerAssignment: 10 }, aiMode: "on" as const, assignments: [hw("a", 0, 3, { photosCount: 1 }), hw("b", 0, 3)] };
    const next = applyPhotosCountToList(list, "a", 0);
    assert.deepEqual(next.assignments.map((item) => homeworkRowState(item)), [null, null]);
    assert.equal(applyPhotosCountToList(next, "a", 0), next);
    assert.equal(applyPhotosCountToList(list, "gone", 0), list);
  });

  // Without the AI a photo is the hand-in: the last one taken off, there is nothing with the teacher any more.
  it("with its last photo «сдано, ждёт проверки» goes, with one of two it stays", () => {
    const list = { serverNow: "", available: true, limits: { maxPhotosPerAssignment: 30 }, aiMode: "off" as const, assignments: [hw("a", 0, 3, { photosCount: 2, handedIn: true })] };
    assert.deepEqual([1, 0].map((left) => applyPhotosCountToList(list, "a", left).assignments[0]?.handedIn), [true, false]);
    const page = detail();
    const handedIn = { ...page, assignment: { ...page.assignment, handedIn: true } };
    assert.equal(applyDeletedPhoto(handedIn, "p1", 0).assignment.handedIn, false);
  });

  // Мария and Саша, round 2: «фото не отправлено» at a homework under «Выполненные»; «новое» at one that had been checked.
  it("a homework that is done calls to nothing, and one that has been checked is not new", () => {
    const done = { totalNumbers: 2, solvedCount: 2, numbers: marks("GREEN", "YELLOW") };
    const part = { totalNumbers: 4, solvedCount: 1, numbers: marks("GREEN", null, null, null) };
    assert.equal(homeworkRowState({ ...done, photosCount: 1, latestCheckStatus: "DONE" }), null);
    assert.equal(homeworkRowState({ ...done, photosCount: 0, latestCheckStatus: null }, isNew), "new");
    assert.equal(homeworkRowState({ ...part, photosCount: 0, latestCheckStatus: "DONE" }, isNew), null);
    assert.equal(homeworkRowState({ ...part, photosCount: 1, latestCheckStatus: "FAILED" }, isNew), "unsent");
  });

  // Саша, round 2: the list beside the homework went on saying «фото не отправлено» after the hand-in.
  it("an accepted hand-in is in the list at once", () => {
    const list = { serverNow: "", available: true, limits: { maxPhotosPerAssignment: 10 }, aiMode: "on" as const, assignments: [hw("a", 0, 3, { photosCount: 1 }), hw("b", 0, 3)] };
    const next = applyCheckToList(list, "a", "PENDING");
    assert.deepEqual(next.assignments.map((item) => homeworkRowState(item)), ["running", null]);
    assert.equal(next.assignments[1], list.assignments[1]);
    assert.equal(applyCheckToList(next, "a", "PENDING"), next);
    assert.equal(applyCheckToList(list, "gone", "PENDING"), list);
  });
});

describe("check results", () => {
  it("running = PENDING or CHECKING", () => {
    assert.equal(isCheckRunning("PENDING"), true);
    assert.equal(isCheckRunning("CHECKING"), true);
    assert.equal(isCheckRunning("DONE"), false);
    assert.equal(isCheckRunning("FAILED"), false);
    assert.equal(isCheckRunning(null), false);
  });

  it("answer line: hidden for UNCERTAIN and for an empty answer", () => {
    assert.equal(recognizedAnswerOf({ verdict: "CORRECT", recognizedAnswer: " x = 3 " }), "x = 3");
    assert.equal(recognizedAnswerOf({ verdict: "UNCERTAIN", recognizedAnswer: "x = 3" }), null);
    assert.equal(recognizedAnswerOf({ verdict: "INCORRECT", recognizedAnswer: "  " }), null);
    assert.equal(recognizedAnswerOf({ verdict: "INCORRECT", recognizedAnswer: null }), null);
  });
});

describe("polling back-off (03 §5.2)", () => {
  const rule = POLLING.studentCheck;

  it("4 s after a success, then 8, 16, 32, 32", () => {
    assert.deepEqual([0, 1, 2, 3, 4].map((failures) => nextPollDelay(failures, rule)), [4000, 8000, 16000, 32000, 32000]);
  });

  it("gives up after five consecutive failures", () => {
    assert.equal(isPollBroken(4, rule), false);
    assert.equal(isPollBroken(5, rule), true);
  });
});

function detail(): GetHomeworkResponse {
  return {
    serverNow: "2026-11-16T10:00:00.000Z",
    limits: { maxPhotosPerAssignment: 10, noteMaxLength: 240 },
    notesEnabled: true,
    aiMode: "on",
    aiOff: null,
    assignment: {
      ...hw("hw", 1, 3, { photosCount: 1, latestCheckStatus: null }),
      photos: [{ id: "p1", fileId: "f1", originalName: "IMG_1.jpg", mimeType: "image/jpeg", createdAt: "2026-11-16T09:00:00.000Z" }],
      latestCheck: null,
      photoGallery: { checked: [], total: 0 },
      numbers: [
        { homeworkNumberId: "n1", number: "118", topicId: "topic", topicTitle: "Линейные уравнения", conditionLatex: null, status: "RED", note: "", topicTasksFile: null, topicTheoryFile: null },
        { homeworkNumberId: "n2", number: "120", topicId: "topic", topicTitle: "Линейные уравнения", conditionLatex: null, status: null, note: "спросить", topicTasksFile: null, topicTheoryFile: null },
        { homeworkNumberId: "n3", number: "124", topicId: "topic", topicTitle: "Линейные уравнения", conditionLatex: null, status: "GREEN", note: "", topicTasksFile: null, topicTheoryFile: null }
      ]
    }
  };
}

const pendingCheck: StudentCheckDto = {
  id: "chk",
  status: "PENDING",
  errorCode: null,
  createdAt: "2026-11-16T10:00:01.000Z",
  checkedAt: null,
  results: []
};

describe("homework detail cache", () => {
  it("a deleted photo leaves the batch", () => {
    const next = applyDeletedPhoto(detail(), "p1", 0);
    assert.deepEqual(next.assignment.photos, []);
    assert.equal(next.assignment.photosCount, 0);
  });

  it("a started check becomes the latest one", () => {
    const next = applyStartedCheck(detail(), pendingCheck);
    assert.equal(next.assignment.latestCheck?.id, "chk");
    assert.equal(next.assignment.latestCheckStatus, "PENDING");
  });

  it("a finished poll replaces only the check: the batch, the statuses and the counters stay (#341)", () => {
    const done: StudentCheckDto = {
      ...pendingCheck,
      status: "DONE",
      checkedAt: "2026-11-16T10:00:09.000Z",
      results: [{ number: "118", homeworkNumberId: "n1", verdict: "CORRECT", recognizedAnswer: "x = 3", comment: "Верно." }]
    };
    // A photo was uploaded on this screen after the server read this answer: the answer's empty batch
    // and its statuses must not undo it — the detail is re-read when the check ends.
    const started = applyStartedCheck(detail(), pendingCheck);
    const added = { id: "p2", fileId: "f2", originalName: "IMG_2.jpg", mimeType: "image/jpeg", createdAt: "2026-11-16T10:00:05.000Z" };
    const uploaded = { ...started, assignment: { ...started.assignment, photosCount: 2, photos: [...started.assignment.photos, added] } };
    const next = applyLatestCheck(uploaded, {
      check: done,
      photos: [],
      numbers: [
        { homeworkNumberId: "n1", status: "YELLOW" },
        { homeworkNumberId: "n2", status: null },
        { homeworkNumberId: "n3", status: "GREEN" }
      ],
      solvedCount: 2
    });
    assert.equal(next.assignment.latestCheck?.status, "DONE");
    assert.equal(next.assignment.latestCheckStatus, "DONE");
    assert.deepEqual(next.assignment.photos.map((photo) => photo.id), ["p1", "p2"]);
    assert.equal(next.assignment.photosCount, 2);
    assert.deepEqual(next.assignment.numbers.map((number) => number.status), ["RED", null, "GREEN"]);
    assert.equal(next.assignment.numbers[1].note, "спросить");
    assert.equal(next.assignment.solvedCount, 1);
  });

  it("a deleted photo is not brought back by a poll answer read before the deletion (#341)", () => {
    const deleted = applyDeletedPhoto(applyStartedCheck(detail(), pendingCheck), "p1", 0);
    const next = applyLatestCheck(deleted, { check: { ...pendingCheck, status: "CHECKING" }, photos: detail().assignment.photos, numbers: [], solvedCount: 1 });
    assert.deepEqual(next.assignment.photos, []);
    assert.equal(next.assignment.latestCheckStatus, "CHECKING");
  });

  it("an answer about an older check, or one that takes a finished check back to running, is ignored", () => {
    const done: StudentCheckDto = { ...pendingCheck, status: "DONE", checkedAt: "2026-11-16T10:00:09.000Z" };
    const finished = applyStartedCheck(detail(), done);
    const regress = applyLatestCheck(finished, { check: { ...pendingCheck, status: "CHECKING" }, photos: [], numbers: [], solvedCount: 0 });
    assert.equal(regress, finished);
    const older: StudentCheckDto = { ...done, id: "old", createdAt: "2026-11-15T10:00:00.000Z" };
    assert.equal(applyLatestCheck(finished, { check: older, photos: [], numbers: [], solvedCount: 0 }), finished);
    // The same answer twice changes nothing (same object: no re-render).
    assert.equal(applyLatestCheck(finished, { check: done, photos: [], numbers: [], solvedCount: 0 }), finished);
  });

  it("a poll that knows no check clears the latest one", () => {
    const next = applyLatestCheck(applyStartedCheck(detail(), pendingCheck), {
      check: null,
      photos: detail().assignment.photos,
      numbers: [],
      solvedCount: 1
    });
    assert.equal(next.assignment.latestCheck, null);
    assert.equal(next.assignment.latestCheckStatus, null);
    assert.equal(next.assignment.photos.length, 1);
  });
});

function submission(itemId: string, extra: Partial<LessonSubmissionDto> = {}): LessonSubmissionDto {
  return {
    id: `sub-${itemId}`,
    itemId,
    status: "PENDING",
    verdict: null,
    comment: null,
    errorCode: null,
    submittedAt: "2026-11-16T10:05:00.000Z",
    checkedAt: null,
    checkSkipped: false,
    ...extra
  };
}

function item(id: string, order: number, extra: Partial<LessonItemDto> = {}): LessonItemDto {
  return {
    id,
    order,
    isExtra: false,
    number: `40${order + 1}`,
    homeworkNumberId: `n-${id}`,
    topicId: "topic",
    topicTitle: "Системы уравнений",
    conditionLatex: null,
    result: null,
    submission: null,
    closed: false,
    canSubmit: true,
    passed: false,
    ...extra
  };
}

function lesson(items: LessonItemDto[]): GetLessonResponse {
  return {
    serverNow: "2026-11-16T10:00:00.000Z",
    limits: { maxPhotosPerSubmission: 3 },
    aiMode: "on",
    active: {
      lessonId: "les",
      title: "Индивидуальное · Системы уравнений",
      autoTitle: false,
      nameNearTime: "Индивидуальное · Системы уравнений",
      startsAt: "2026-11-16T10:00:00.000Z",
      durationMinutes: 30,
      endsAt: "2026-11-16T10:30:00.000Z",
      closesAt: "2026-11-16T10:50:00.000Z",
      joinedAt: null,
      items,
      teacherNames: [],
      call: null
    },
    upcoming: null,
    pendingJoinRequest: null,
    openBoardLessonId: null
  };
}

describe("live lesson", () => {
  it("parts: main and extra by order, counter, lock of the extra part", () => {
    const parts = lessonParts([
      item("e1", 3, { isExtra: true }),
      item("b", 1),
      item("a", 0, { closed: true, passed: true, canSubmit: false, result: "SOLVED" }),
      item("c", 2)
    ]);
    assert.deepEqual(parts.main.map((entry) => entry.id), ["a", "b", "c"]);
    assert.deepEqual(parts.extra.map((entry) => entry.id), ["e1"]);
    assert.deepEqual(lessonProgress(parts), { done: 1, total: 3, said: null });
    assert.equal(parts.remainingMain, 2);
    assert.equal(parts.extraUnlocked, false);
  });

  it("the extra part is unlocked when every main item is passed — also with no main items", () => {
    assert.equal(lessonParts([item("a", 0, { closed: true, passed: true }), item("e", 1, { isExtra: true })]).extraUnlocked, true);
    assert.equal(lessonParts([item("e", 0, { isExtra: true })]).extraUnlocked, true);
  });

  it("a number handed in without an AI check is passed, not closed: it opens the extra part and is not counted as closed", () => {
    const unchecked = submission("a", { status: "DONE", verdict: "UNCERTAIN", checkSkipped: true });
    const parts = lessonParts([item("a", 0, { submission: unchecked, passed: true }), item("b", 1, { closed: true, passed: true }), item("e", 2, { isExtra: true })]);
    assert.deepEqual([lessonProgress(parts).done, parts.remainingMain, parts.extraUnlocked], [1, 0, true]);
    // «Ещё N номеров — и…» counts what is not passed.
    assert.equal(lessonParts([item("a", 0, { submission: unchecked, passed: true }), item("b", 1), item("e", 2, { isExtra: true })]).remainingMain, 1);
  });

  // Кирилл, Полина, round 8: «Все номера закрыты: 2 из 2» was read as «заперты».
  it("what is counted is said in the words of a homework; a number he had no time for leaves the figures alone", () => {
    const solved = { closed: true, passed: true, result: "SOLVED" as const };
    const main = [item("a", 0, solved), item("b", 1, solved)];
    const said = (...items: LessonItemDto[]) => lessonProgress(lessonParts(items));
    assert.deepEqual(said(...main), { done: 2, total: 2, said: "solved" });
    assert.equal(said(...main, item("e", 2, { ...solved, isExtra: true })).said, "solved");
    assert.equal(said(main[0], item("b", 1, { ...solved, result: "PARTIAL" })).said, "done");
    assert.deepEqual(said(...main, item("e", 2, { isExtra: true })), { done: 2, total: 2, said: "mainDone" });
    assert.deepEqual(said(main[0], item("b", 1, { ...solved, result: "SKIPPED" })), { done: 1, total: 2, said: null });
    assert.deepEqual(said(), { done: 0, total: 0, said: null });
  });

  // The review of round 8: a check had found it right, the teacher marked it «не решил», and the site still has it closed.
  it("a number the teacher has marked «не решено» counts as nothing, closed or not", () => {
    const solved = item("a", 0, { closed: true, passed: true, result: "SOLVED" });
    const redo = item("b", 1, { closed: true, passed: true, result: "NOT_SOLVED", submission: submission("b", { status: "DONE", verdict: "CORRECT" }) });
    assert.deepEqual(lessonProgress(lessonParts([solved, redo])), { done: 1, total: 2, said: null });
    // … and takes no photo any more: «сдать номера ещё можно» would call to a button that is not there (round 10).
    assert.equal(isAllHandedIn([solved, redo], 0), true);
    // Found right by the check and not marked yet, it counts.
    assert.equal(lessonProgress(lessonParts([solved, { ...redo, result: null }])).said, "solved");
  });

  // Полина, round 8: «2/7» on the right, and the lock said «когда решишь ещё 4».
  it("the lock of the extra part says how many of the open numbers hold it, and names the last two", () => {
    const solved = { closed: true, passed: true, result: "SOLVED" as const };
    const unchecked = { passed: true, submission: submission("u", { status: "DONE", verdict: "UNCERTAIN", checkSkipped: true }) };
    const holds = (...items: Partial<LessonItemDto>[]) => lockHolds(lessonParts([...items.map((patch, order) => item(`m${order}`, order, patch)), item("e", 9, { isExtra: true })]));
    assert.deepEqual(holds({}, {}, {}), { left: 3, of: null });
    assert.deepEqual(holds(solved, {}, {}, {}), { left: 3, of: null });
    assert.deepEqual(holds(solved, solved, unchecked, {}, {}, {}, {}), { left: 4, of: 5 });
    assert.deepEqual(holds({ ...solved, result: "SKIPPED" }, {}, {}, {}), { left: 3, of: 4 });
    assert.deepEqual(holds(solved, unchecked, { result: "NOT_SOLVED" }), { names: ["403"] });
    assert.deepEqual(holds({}, solved, {}), { names: ["401", "403"] });
    assert.equal(holds(solved, unchecked), null);
  });

  // Тимур, round 8: both numbers were handed in and counted, and after the bell the page called in yellow to finish and hand in.
  it("nothing is left for him when every number is closed or with the teacher, and nothing is on the phone", () => {
    const waiting = item("b", 1, { submission: submission("b", { status: "DONE", verdict: "UNCERTAIN" }) });
    const closed = item("a", 0, { closed: true, result: "SOLVED" });
    assert.equal(isAllHandedIn([closed, waiting], 0), true);
    assert.equal(isAllHandedIn([closed, waiting], 1), false);
    assert.equal(isAllHandedIn([closed, item("c", 2)], 0), false);
    assert.equal(isAllHandedIn([closed, item("c", 2, { submission: submission("c", { status: "CHECKING" }) })], 0), false);
    assert.equal(isAllHandedIn([closed, item("c", 2, { result: "NOT_SOLVED" })], 0), false);
  });

  // Round 8: in English the first number that waited for the teacher took a second line and moved the tiles.
  it("the figures stand beside the time where the longest of them fit, else on a line of their own from the start", () => {
    const russian = { time: "Идёт до 18:20 · ещё 88 мин", waits: "3 у учителя", figure: "3/3" };
    const english = { time: "In progress until 18:20 · 88 min left", waits: "3 with the teacher", figure: "3/3" };
    assert.deepEqual([360, 375, 402].map((width) => figuresBesideTime(russian, width - 32, 1)), [true, true, true]);
    assert.deepEqual([figuresBesideTime(russian, 320 - 32, 1), figuresBesideTime(russian, 375 - 32, 1.3)], [false, false]);
    assert.deepEqual([375, 402, 430].map((width) => figuresBesideTime(english, width - 32, 1)), [false, false, false]);
  });

  it("the numbers stand all at once where two rows hold them, the lock included; more are the strip (Кирилл, Полина, round 3)", () => {
    assert.equal(lessonGridColumns(8, 402), 4);
    assert.equal(lessonGridColumns(9, 402), null);
    assert.equal(lessonGridColumns(6, 375), 3);
    assert.equal(lessonGridColumns(7, 375), null);
    assert.equal(lessonGridColumns(1, 390), 4);
  });

  it("at rest the strip shows a piece of the next tile", () => {
    const strip = { width: 375, edge: 16, gap: 8, tiles: [80, 80, 80, 80, 80, 80] };
    // Of the fifth tile (368 … 448) seven points are in sight: it moves on to twelve.
    assert.equal(stripRest(0, strip), 5);
    // The edge falls between the fourth and the fifth.
    assert.equal(stripRest(0, { ...strip, width: 362 }), 18);
    // A tile is cut already, or everything is in sight.
    assert.equal(stripRest(0, { ...strip, width: 400 }), 0);
    assert.equal(stripRest(0, { ...strip, tiles: [80, 80] }), 0);
    assert.equal(stripRest(40, strip), 40);
  });

  it("the card opens on a number that waits for the student, not on one that waits for the teacher", () => {
    const unchecked = item("a", 0, { submission: submission("a", { status: "DONE", verdict: "UNCERTAIN", checkSkipped: true }), passed: true });
    const running = item("b", 1, { submission: submission("b", { status: "CHECKING" }), canSubmit: false });
    const redo = item("c", 2, { result: "NOT_SOLVED", submission: submission("c", { status: "DONE", verdict: "INCORRECT" }) });
    const fresh = item("d", 3);
    assert.equal(pickLessonItemId([unchecked, running, redo, fresh], null), "c");
    assert.equal(pickLessonItemId([unchecked, running, fresh], null), "d");
    // Nothing waits for the student: the first that may be handed in again.
    assert.equal(pickLessonItemId([running, unchecked], null), "a");
    assert.equal(pickLessonItemId([item("x", 0, { closed: true, passed: true, canSubmit: false }), running], null), "b");
    // A check that failed is the student's move again.
    const failed = item("f", 0, { submission: submission("f", { status: "FAILED", errorCode: "timeout" }) });
    assert.equal(pickLessonItemId([unchecked, failed], null), "f");
    // The student's own choice stays while the number is on the screen.
    assert.equal(pickLessonItemId([unchecked, fresh], "a"), "a");
    assert.equal(pickLessonItemId([unchecked, fresh], "gone"), "d");
    assert.equal(pickLessonItemId([], null), null);
  });

  it("the hand-in made last is told by its time, whatever its place and its state", () => {
    assert.equal(latestHandIn([item("a", 0), item("b", 1)]), null);
    const first = item("a", 0, { submission: submission("a", { status: "DONE", verdict: "CORRECT", submittedAt: "2026-11-16T10:05:00.000Z" }) });
    const last = item("b", 1, { submission: submission("b", { submittedAt: "2026-11-16T10:07:00.000Z" }) });
    assert.deepEqual(latestHandIn([first, last, item("c", 2)]), { itemId: "b", atMs: Date.parse("2026-11-16T10:07:00.000Z") });
    assert.equal(latestHandIn([last, first])?.itemId, "b");
  });

  it("the plan names a topic once; the extra part starts a group of its own", () => {
    const of = (id: string, order: number, topicId: string, isExtra = false) => item(id, order, { topicId, topicTitle: `тема ${topicId}`, isExtra });
    const groups = planGroups([of("a", 0, "1"), of("b", 1, "1"), of("c", 2, "2"), of("d", 3, "2", true), of("e", 4, "1", true)]);
    assert.deepEqual(
      groups.map((group) => [group.topicTitle, group.items.map((entry) => entry.id)]),
      [["тема 1", ["a", "b"]], ["тема 2", ["c"]], [null, ["d"]], ["тема 1", ["e"]]]
    );
    // Софья, round 6: of 204, 312, 207 the topic of the first stood twice.
    const apart = planGroups([of("204", 0, "1"), of("312", 1, "2"), of("207", 2, "1"), of("x", 3, "2", true), of("y", 4, "1", true), of("z", 5, "2", true)]);
    assert.deepEqual(
      apart.map((group) => [group.topicTitle, group.items.map((entry) => entry.id)]),
      [["тема 1", ["204", "207"]], ["тема 2", ["312"]], [null, ["x", "z"]], ["тема 1", ["y"]]]
    );
    assert.deepEqual(planGroups([]), []);
  });

  const words = { accepted: "принято", partial: "засчитано", redo: "перерешай", returned: "не засчитал", skipped: "не успел", correct: "верно", teacher: "проверит", unclear: "не разобрали, проверит учитель" };
  const of = (verdict: "CORRECT" | "INCORRECT" | "UNCERTAIN", comment: string | null, extra = {}) => submission("a", { status: "DONE", verdict, comment, ...extra });
  const outcome = (result: LessonItemDto["result"], hand: LessonItemDto["submission"]) => {
    const found = lessonOutcome({ result, submission: hand }, words);
    return found && [found.tone, found.text, found.remark];
  };

  it("the outcome of a number is the result in the colour of its tile, whatever the hand-in was", () => {
    for (const hand of [null, submission("a"), submission("a", { status: "FAILED", errorCode: "timeout" }), of("CORRECT", "Верно."), of("UNCERTAIN", "Покажи его учителю.")]) {
      assert.deepEqual(outcome("SOLVED", hand), ["GREEN", "принято", null]);
      assert.deepEqual(outcome("PARTIAL", hand), ["YELLOW", "засчитано", null]);
      assert.deepEqual(outcome("NOT_SOLVED", hand), ["RED", "перерешай", null]);
      assert.deepEqual(outcome("SKIPPED", hand), ["muted", "не успел", null]);
    }
  });

  // Полина, round 10: the check had counted it, the teacher marked it «не решила», and «Перерешай» stood there without a button.
  it("a number that is closed cannot be handed in again: «не решено» of it says whom to ask", () => {
    const green = { result: "NOT_SOLVED" as const, submission: of("CORRECT", "Верно, но проверь запись.") };
    assert.deepEqual(lessonOutcome({ ...green, closed: true }, words), { tone: "RED", text: "не засчитал", remark: null });
    assert.equal(lessonOutcome({ ...green, closed: false }, words)?.text, "перерешай");
  });

  it("a remark that argues with the result is not said: «Верно.» under «Перерешай», «Ошибка…» under «Принято»", () => {
    const wrong = of("INCORRECT", "Ошибка в знаке.");
    const praised = of("CORRECT", "Верно, но проверь запись.");
    assert.deepEqual(outcome("NOT_SOLVED", wrong)?.[2], "Ошибка в знаке.");
    assert.deepEqual(outcome("NOT_SOLVED", praised)?.[2], null);
    assert.deepEqual(outcome("SOLVED", wrong)?.[2], null);
    assert.deepEqual(outcome("SOLVED", praised)?.[2], "Верно, но проверь запись.");
    assert.deepEqual(outcome("PARTIAL", wrong)?.[2], "Ошибка в знаке.");
  });

  it("without a result the verdict speaks; what nobody could read is with the teacher, not the student's to do", () => {
    assert.equal(outcome(null, null), null);
    assert.equal(outcome(null, submission("a")), null);
    assert.deepEqual(outcome(null, of("CORRECT", "Верно.")), ["muted", "верно", null]);
    assert.deepEqual(outcome(null, of("INCORRECT", "Ошибка в знаке.")), ["RED", "перерешай", "Ошибка в знаке."]);
    // One line, not «Проверит учитель» over the statement and the same once more under it (Софья, round 2).
    assert.deepEqual(outcome(null, of("UNCERTAIN", "Покажи его учителю.")), ["waiting", "не разобрали, проверит учитель", null]);
    // Accepted without a check: who will look, and nothing of why — the limit of the day, the AI is off, he does without it (100 §3.1).
    assert.deepEqual(outcome(null, of("UNCERTAIN", "Решение отправлено без автопроверки, его посмотрит учитель.", { checkSkipped: true })), ["waiting", "проверит", null]);
  });

  // Артём, round 2: 010213 was counted in his homework a minute ago, and the lesson asked for it without a word.
  it("the numbers his homeworks have solved are known by id", () => {
    const status = (homeworkNumberId: string, mark: "GREEN" | "YELLOW" | "RED" | null) => ({ homeworkNumberId, status: mark });
    const solved = solvedInHomeworks([{ numbers: [status("a", "GREEN"), status("b", "RED")] }, { numbers: [status("c", "YELLOW"), status("d", null)] }]);
    assert.deepEqual([...solved], ["a", "c"]);
  });

  // Софья, round 7: her homework knew nothing of the number she had handed in on the lesson an hour before.
  it("a number of the lesson that is on is known to its homework, but not one of the extra part before it opens", () => {
    const main = { ...item("m", 0), homeworkNumberId: "hn_m" };
    const extra = { ...item("x", 1), homeworkNumberId: "hn_x", isExtra: true };
    const lesson = { items: [main, extra], closesAt: "2026-11-16T09:00:00.000Z" };
    const at = Date.parse("2026-11-16T08:00:00.000Z");
    assert.equal(liveItemOf(lesson, "hn_m", at)?.id, "m");
    assert.equal(liveItemOf(lesson, "hn_x", at), null);
    assert.equal(liveItemOf({ ...lesson, items: [{ ...main, closed: true, passed: true }, extra] }, "hn_x", at)?.id, "x");
    assert.equal(liveItemOf(lesson, "hn_other", at), null);
    assert.equal(liveItemOf(lesson, "hn_m", Date.parse(lesson.closesAt)), null);
    assert.equal(liveItemOf(null, "hn_m", at), null);
    assert.equal(liveItemOf(lesson, undefined, at), null);
  });

  // Полина, round 7: «запусти её ещё раз» of a homework stood on the lesson, where there is nothing to start.
  it("a check that broke off on the lesson says what can be done there", () => {
    for (const [locale, dict] of [["ru", ru], ["en", en]] as const) {
      const m = getMobileDictionary(locale);
      const t = m.studentWork.lesson;
      for (const code of ["timeout", "queue", "interrupted"] as const) assert.equal(lessonCheckErrorText(code, dict, m), t.checkBroke);
      assert.equal(lessonCheckErrorText("unavailable", dict, m), t.checkUnavailable);
      assert.equal(lessonCheckErrorText("image", dict, m), dict.student.checkErrors.image);
      assert.equal(lessonCheckErrorText(null, dict, m), dict.student.checkErrors.fallback);
    }
  });

  // Полина, 26.12.2026: «запусти её ещё раз» stood under a number the teacher had marked already, and there is no such button.
  it("a check that broke off is told only until somebody has judged the number", () => {
    const failed = submission("a", { status: "FAILED", errorCode: "timeout" });
    assert.equal(lessonFailure({ result: null, submission: failed }), failed);
    for (const result of ["SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED"] as const) assert.equal(lessonFailure({ result, submission: failed }), null, result);
    assert.equal(lessonFailure({ result: null, submission: of("CORRECT", null) }), null);
    assert.equal(outcome(null, failed), null);
  });

  it("a hand-in that waits for the teacher outlines its tile until he has answered", () => {
    assert.equal(waitsForTeacher({ result: null, submission: of("UNCERTAIN", null) }), true);
    assert.equal(waitsForTeacher({ result: null, submission: of("UNCERTAIN", null, { checkSkipped: true }) }), true);
    assert.equal(waitsForTeacher({ result: "PARTIAL", submission: of("UNCERTAIN", null) }), false);
    assert.equal(waitsForTeacher({ result: null, submission: submission("a") }), false);
    assert.equal(waitsForTeacher({ result: null, submission: null }), false);
  });

  it("something is running while any latest submission is PENDING or CHECKING", () => {
    assert.equal(hasRunningSubmission([item("a", 0), item("b", 1, { submission: submission("b", { status: "CHECKING" }) })]), true);
    assert.equal(hasRunningSubmission([item("a", 0, { submission: submission("a", { status: "DONE", verdict: "CORRECT" }) })]), false);
  });

  it("an accepted submission makes the item 'checking' and not submittable", () => {
    const next = applySubmission(lesson([item("a", 0), item("b", 1)]), submission("b"));
    assert.equal(next.active?.items[1].submission?.status, "PENDING");
    assert.equal(next.active?.items[1].canSubmit, false);
    assert.equal(next.active?.items[0].canSubmit, true);
  });

  // Софья, round 10: «Перерешай» stood in red for three seconds over the photo she had just sent.
  it("a new solution no check will answer takes «не решил» off at once; one that is being checked leaves it to the check", () => {
    const before = lesson([item("a", 0, { result: "NOT_SOLVED" }), item("b", 1, { result: "NOT_SOLVED" })]);
    const sent = applySubmission(before, submission("a", { status: "DONE", verdict: "UNCERTAIN", checkSkipped: true })).active?.items ?? [];
    assert.deepEqual([sent[0].result, waitsForTeacher(sent[0]), sent[1].result], [null, true, "NOT_SOLVED"]);
    assert.equal(applySubmission(before, submission("a")).active?.items[0].result, "NOT_SOLVED");
    // A mark it has for another reason is the teacher's.
    const partial = applySubmission(lesson([item("a", 0, { result: "PARTIAL" })]), submission("a", { status: "DONE", checkSkipped: true }));
    assert.equal(partial.active?.items[0].result, "PARTIAL");
  });

  it("a poll merges result, submission and flags; reports a changed result", () => {
    const before = applySubmission(lesson([item("a", 0), item("b", 1)]), submission("a"));
    const done = submission("a", { status: "DONE", verdict: "CORRECT", comment: "Верно.", checkedAt: "2026-11-16T10:05:08.000Z" });
    const merged = applyLessonState(before, {
      serverNow: "2026-11-16T10:05:09.000Z",
      status: "ACTIVE",
      items: [
        { id: "a", result: "SOLVED", submission: done, closed: true, canSubmit: false, passed: true },
        { id: "b", result: null, submission: null, closed: false, canSubmit: true, passed: false }
      ]
    });
    assert.equal(merged.changed, true);
    assert.equal(merged.resultChanged, true);
    assert.equal(merged.next.active?.items[0].result, "SOLVED");
    assert.equal(merged.next.active?.items[0].closed, true);
    assert.equal(merged.next.active?.items[0].submission?.comment, "Верно.");
    // Untouched items keep their identity, so their cards do not re-render.
    assert.equal(merged.next.active?.items[1], before.active?.items[1]);
  });

  it("a poll carries `passed` and `checkSkipped`: a hand-in without a check opens the extra part at once", () => {
    const skipped = submission("a", { status: "DONE", verdict: "UNCERTAIN", checkSkipped: true });
    const before = applySubmission(lesson([item("a", 0), item("e", 1, { isExtra: true, canSubmit: false })]), skipped);
    assert.equal(before.active?.items[0].canSubmit, false);
    const merged = applyLessonState(before, {
      serverNow: "2026-11-16T10:05:02.000Z",
      status: "ACTIVE",
      items: [
        { id: "a", result: null, submission: skipped, closed: false, canSubmit: true, passed: true },
        { id: "e", result: null, submission: null, closed: false, canSubmit: true, passed: false }
      ]
    });
    assert.equal(merged.changed, true);
    assert.deepEqual(merged.next.active?.items.map((entry) => [entry.passed, entry.canSubmit]), [[true, true], [false, true]]);
    // The same submission, now known to be unchecked, is a change too.
    const known = submission("a", { status: "DONE", verdict: "UNCERTAIN" });
    const again = applyLessonState(applySubmission(lesson([item("a", 0)]), known), {
      serverNow: "",
      status: "ACTIVE",
      items: [{ id: "a", result: null, submission: skipped, closed: false, canSubmit: false, passed: false }]
    });
    assert.equal(again.next.active?.items[0].submission?.checkSkipped, true);
  });

  it("a poll without differences returns the same object", () => {
    const before = applySubmission(lesson([item("a", 0)]), submission("a"));
    const merged = applyLessonState(before, {
      serverNow: "2026-11-16T10:05:02.000Z",
      status: "ACTIVE",
      items: [{ id: "a", result: null, submission: submission("a"), closed: false, canSubmit: false, passed: false }]
    });
    assert.equal(merged.changed, false);
    assert.equal(merged.next, before);
  });

  it("a verdict without a result change (UNCERTAIN) is a change, but not a result change", () => {
    const before = applySubmission(lesson([item("a", 0)]), submission("a"));
    const merged = applyLessonState(before, {
      serverNow: "2026-11-16T10:05:09.000Z",
      status: "ACTIVE",
      items: [{ id: "a", result: null, submission: submission("a", { status: "DONE", verdict: "UNCERTAIN" }), closed: false, canSubmit: true, passed: false }]
    });
    assert.equal(merged.changed, true);
    assert.equal(merged.resultChanged, false);
    assert.equal(merged.next.active?.items[0].canSubmit, true);
  });

  it("a /state answer read before a new submission keeps the new one, its flags and the 'checking' state (#342)", () => {
    const old = submission("a", { id: "old", status: "DONE", verdict: "UNCERTAIN", submittedAt: "2026-11-16T10:01:00.000Z", checkedAt: "2026-11-16T10:01:09.000Z" });
    const before = applySubmission(lesson([item("a", 0, { submission: old }), item("b", 1)]), submission("a", { id: "new", submittedAt: "2026-11-16T10:06:00.000Z" }));
    const merged = applyLessonState(before, {
      serverNow: "2026-11-16T10:06:01.000Z",
      status: "ACTIVE",
      items: [
        { id: "a", result: null, submission: old, closed: false, canSubmit: true, passed: false },
        { id: "b", result: null, submission: null, closed: false, canSubmit: true, passed: false }
      ]
    });
    assert.equal(merged.changed, false);
    assert.equal(merged.next.active?.items[0].submission?.id, "new");
    assert.equal(merged.next.active?.items[0].canSubmit, false);
    assert.equal(hasRunningSubmission(merged.next.active?.items ?? []), true);
    // An answer with no submission at all is older too.
    assert.equal(applyLessonState(before, { serverNow: "", status: "ACTIVE", items: [{ id: "a", result: null, submission: null, closed: false, canSubmit: true, passed: false }] }).changed, false);
  });

  it("a stale answer still brings a result the teacher set, which closes the item", () => {
    const before = applySubmission(lesson([item("a", 0)]), submission("a", { id: "new", submittedAt: "2026-11-16T10:06:00.000Z" }));
    const merged = applyLessonState(before, {
      serverNow: "2026-11-16T10:06:01.000Z",
      status: "ACTIVE",
      items: [{ id: "a", result: "SOLVED", submission: null, closed: true, canSubmit: false, passed: true }]
    });
    assert.equal(merged.resultChanged, true);
    assert.equal(merged.next.active?.items[0].result, "SOLVED");
    assert.equal(merged.next.active?.items[0].closed, true);
    assert.equal(merged.next.active?.items[0].passed, true);
    assert.equal(merged.next.active?.items[0].submission?.id, "new");
  });

  it("a finished submission is not taken back to running by an older read of it", () => {
    const done = submission("a", { status: "DONE", verdict: "CORRECT", checkedAt: "2026-11-16T10:05:08.000Z" });
    const before = applySubmission(lesson([item("a", 0)]), done);
    const merged = applyLessonState(before, {
      serverNow: "",
      status: "ACTIVE",
      items: [{ id: "a", result: null, submission: submission("a", { status: "CHECKING" }), closed: false, canSubmit: false, passed: false }]
    });
    assert.equal(merged.changed, false);
    assert.equal(isOlderSubmission(submission("a", { id: "x", submittedAt: "2026-11-16T10:07:00.000Z" }), done), false);
  });

  it("outcomes: a check seen running is reported once when it ends; the opening state is not (#330)", () => {
    const opened = trackLessonOutcomes(new Map(), [
      item("a", 0, { submission: submission("a", { status: "DONE", verdict: "CORRECT" }) }),
      item("b", 1, { submission: submission("b", { status: "CHECKING" }) }),
      item("c", 2)
    ]);
    assert.deepEqual(opened.finished, []);
    assert.deepEqual([...opened.running.keys()], ["b"]);
    const ended = trackLessonOutcomes(opened.running, [
      item("a", 0, { submission: submission("a", { status: "DONE", verdict: "CORRECT" }) }),
      item("b", 1, { submission: submission("b", { status: "FAILED", errorCode: "timeout" }) }),
      item("c", 2, { submission: submission("c") })
    ]);
    assert.deepEqual(ended.finished, ["b"]);
    assert.deepEqual([...ended.running.keys()], ["c"]);
    assert.deepEqual(trackLessonOutcomes(ended.running, [item("b", 1, { submission: submission("b", { status: "FAILED" }) })]).finished, []);
  });

  it("nothing is merged when no lesson is active", () => {
    const idle: GetLessonResponse = { ...lesson([]), active: null };
    assert.equal(applyLessonState(idle, { serverNow: "", status: "FINISHED", items: [] }).next, idle);
    assert.equal(applySubmission(idle, submission("a")), idle);
  });
});

describe("server clock and schedule edges (03 §5.3)", () => {
  const startsAt = "2026-11-16T10:00:00.000Z";
  const start = Date.parse(startsAt);

  it("offset = server time minus the device time at which the response arrived", () => {
    assert.equal(serverClockOffset("2026-11-16T10:00:00.000Z", Date.parse("2026-11-16T09:59:30.000Z")), 30_000);
    assert.equal(serverClockOffset("2026-11-16T10:00:00.000Z", Date.parse("2026-11-16T10:02:00.000Z")), -120_000);
    assert.equal(serverClockOffset("broken", 1000), 0);
    assert.equal(serverClockOffset("2026-11-16T10:00:00.000Z", 0), 0);
  });

  it("the re-read is due one second after the moment", () => {
    assert.equal(delayUntilLessonEdge(startsAt, start - 60_000), 61_000);
    assert.equal(delayUntilLessonEdge(startsAt, start), 1000);
    assert.equal(delayUntilLessonEdge(startsAt, start + 5000), 0);
  });

  it("no timer for a broken date or a moment beyond the timer limit", () => {
    assert.equal(delayUntilLessonEdge("broken", start), null);
    assert.equal(delayUntilLessonEdge(startsAt, start - 40 * 24 * 60 * 60 * 1000), null);
    assert.equal(delayUntilLessonEdge(startsAt, Number.NaN), null);
  });

  it("seconds until a moment never go negative", () => {
    assert.equal(secondsUntil(startsAt, start - 90_500), 91);
    assert.equal(secondsUntil(startsAt, start + 1), 0);
    assert.equal(secondsUntil("broken", start), 0);
  });
});

describe("photo slots", () => {
  it("free slots = max − attached − on their way or not sent, never negative", () => {
    assert.equal(freePhotoSlots(10, 3), 7);
    assert.equal(freePhotoSlots(10, 9, 1), 0);
    assert.equal(freePhotoSlots(10, 12), 0);
    assert.equal(freePhotoSlots(3, 0), 3);
  });
});

describe("the window of a call over the main button (round 5)", () => {
  it("covers the page from its upper edge on when it lies on the button; elsewhere there is the dock alone", () => {
    const button = { top: 541, bottom: 594 };
    // An iPhone: 874 high, 102 of it the dock.
    assert.equal(coveredByWindow(102, null)(button, 874), 102);
    assert.equal(coveredByWindow(102, { top: 510, bottom: 760 })(button, 874), 364);
    // Dragged up over the title, folded at the bottom: the button is free.
    assert.equal(coveredByWindow(102, { top: 70, bottom: 320 })(button, 874), 102);
    assert.equal(coveredByWindow(102, { top: 700, bottom: 760 })(button, 874), 102);
  });
});
