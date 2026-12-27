// `ctx.submissions` — the one acceptance of a solution of a lesson item (96 R13; 95-sync-student §2.3, M5 – M8,
// M10 – M12): a hand-in without the AI, «не решил» and a new attempt, the personal daily shares, lost checks and the only
// projection a student receives. The scenarios are those of the site's tests/lesson-submissions.integration.ts, on the
// manual clock of the mock; the photo route around it is tests/mock-student-work-lesson.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import type { LessonItemResult, PhotoUpload, SolutionVerdict } from "../src/api/types";
import { CHECK_SKIPPED } from "../src/domain/lesson-live";
import { MINUTE_MS } from "../src/domain/moscow-time";
import type { RealtimeEventInput } from "../src/mock/rules/realtime";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const iso = (offsetMs: number) => new Date(T0 + offsetMs).toISOString();

const SOON = "les_dasha_soon";
/** Starts 10 minutes after the seed, 30 minutes long; takes solutions until 20 minutes after its end. */
const SOON_START = 10 * MINUTE_MS;
const SOON_CLOSES = SOON_START + 50 * MINUTE_MS;
const DASHA = "usr_dasha";
const itemId = (label: string) => `li_les_dasha_soon_dasha_${label}`;
const SHARE = "api:lesson-checks:student-day";
const BUDGET = "api:lesson-checks:global";

const photo = (name = "IMG_0001.jpg"): PhotoUpload => ({ uri: `file:///cache/${name}`, name, mimeType: "image/jpeg", size: 240_000 });

function throwsApi(work: () => unknown, code: AnyApiErrorCode, status: number): ApiError {
  try {
    work();
  } catch (error) {
    assert.ok(error instanceof ApiError, `expected ApiError, got ${String(error)}`);
    assert.deepEqual([error.code, error.status], [code, status]);
    return error;
  }
  throw new assert.AssertionError({ message: `expected "${code}" to be thrown` });
}

/** Даша signed in, her individual lesson running (or not yet started, with `at`). */
async function lesson(at = SOON_START): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn("dasha@example.com");
  mock.clock.advance(at);
  return mock;
}

const user = (mock: TestMock, id: string) => mock.ctx.q.user(id)!;
const hits = (mock: TestMock, scope: string, identifier: string) => mock.store.limiterBuckets.get(`${scope}|${identifier}`)?.hits ?? 0;
const resultOf = (mock: TestMock, label: string) => mock.store.lessonItems.get(itemId(label))!.result;
const colourOf = (mock: TestMock, label: string) => mock.ctx.q.status(DASHA, `num_${label}`)?.status ?? null;

const accept = (mock: TestMock, label: string, extra: Partial<Parameters<TestMock["ctx"]["submissions"]["acceptLessonItemSubmission"]>[0]> = {}) =>
  mock.ctx.submissions.acceptLessonItemSubmission({ user: user(mock, DASHA), itemId: itemId(label), photos: [photo()], aiCheck: true, ...extra });

/** Lets the check of an accepted solution end with this verdict. */
function finishWith(mock: TestMock, verdict: SolutionVerdict): void {
  mock.api.controls.set("nextCheckOutcome", { kind: "verdicts", verdicts: [verdict] });
  mock.clock.advance(8000);
  mock.ctx.jobs.runDue();
}

/** The teacher's mark, through the real method: result, colour and the `lesson_teacher` history event. */
async function mark(mock: TestMock, label: string, result: LessonItemResult | null): Promise<void> {
  mock.signOut();
  await mock.signIn("teacher@example.com");
  await mock.api.planner.setItemResult(SOON, mock.ctx.q.participantOf(SOON, DASHA)!.id, itemId(label), result);
  mock.signOut();
  await mock.signIn("dasha@example.com");
}

function recordEvents(mock: TestMock): RealtimeEventInput[] {
  const events: RealtimeEventInput[] = [];
  const realtime = mock.ctx.realtime as { publish(event: RealtimeEventInput): void };
  const publish = realtime.publish.bind(realtime);
  realtime.publish = (event) => {
    events.push(event);
    publish(event);
  };
  return events;
}

const ACTIVITY = { kind: "lesson-activity", lessonId: SOON, teacherId: "usr_anna", studentId: DASHA };

describe("ctx.submissions: acceptance", () => {
  it("stores the photos, marks the student present and starts the check, whoever hands in — the tab or the board", async () => {
    const mock = await lesson();
    const events = recordEvents(mock);
    const updatedAt = mock.ctx.q.participantOf(SOON, DASHA)!.updatedAt;
    const accepted = accept(mock, "401", { photos: [photo("board.png"), photo("2.jpg")] });

    assert.deepEqual([accepted.checked, accepted.number], [true, "401"]);
    assert.deepEqual([accepted.submission.status, accepted.submission.activeSlot, accepted.submission.submittedAt], ["PENDING", 1, iso(SOON_START)]);
    assert.deepEqual(
      mock.ctx.q.submissionPhotos(accepted.submission.id).map((row) => mock.ctx.files.get(row.fileId)?.originalName),
      ["board.png", "2.jpg"],
    );
    assert.deepEqual([hits(mock, SHARE, DASHA), hits(mock, BUDGET, "global")], [1, 1]);
    // One event although the hand-in is also the first presence mark.
    assert.deepEqual(events, [ACTIVITY]);
    const participant = mock.ctx.q.participantOf(SOON, DASHA)!;
    assert.deepEqual([participant.joinedAt, participant.attendance], [iso(SOON_START), "PRESENT"]);
    // `updatedAt` is the time of the AI selection request: being at the lesson does not move it (96 R12).
    assert.equal(participant.updatedAt, updatedAt);
  });

  it("refuses in the site's order; the caller's content check runs after the rules of the number", async () => {
    const mock = await lesson();
    const calls: string[] = [];
    const beforeStore = () => {
      calls.push("content");
    };
    throwsApi(() => accept(mock, "missing"), "itemNotFound", 404);
    throwsApi(() => accept(mock, "401", { user: user(mock, "usr_ilya") }), "itemNotFound", 404);
    throwsApi(() => accept(mock, "401", { lessonId: "les_live" }), "itemNotFound", 404);
    throwsApi(() => accept(mock, "404", { beforeStore }), "extraPartLocked", 409);
    assert.deepEqual(calls, []);

    // A content refusal stores nothing.
    const files = mock.store.files.size;
    throwsApi(
      () =>
        accept(mock, "401", {
          beforeStore: () => {
            throw mock.ctx.errors.invalidData();
          },
        }),
      "invalidData",
      400,
    );
    assert.deepEqual([mock.store.files.size, mock.store.submissions.by("itemId", itemId("401")).length], [files, 0]);

    accept(mock, "401", { beforeStore });
    throwsApi(() => accept(mock, "401", { beforeStore }), "alreadyRunning", 409);
    assert.deepEqual(calls, ["content", "content"]);
    finishWith(mock, "CORRECT");
    assert.deepEqual(throwsApi(() => accept(mock, "401"), "alreadyAccepted", 409).params, { number: "401" });
    mock.clock.set(T0 + SOON_CLOSES);
    throwsApi(() => accept(mock, "402"), "lessonNotActive", 409);
  });
});

describe("ctx.submissions: no AI left today (owner 22.12.2026)", () => {
  it("accepts without a check when the personal share is over: passed, but not closed; the extra part opens", async () => {
    const mock = await lesson();
    const journal = mock.store.auditLogs.size;
    mock.api.controls.exhaust(SHARE, DASHA);
    const accepted = ["401", "402", "403"].map((label) => accept(mock, label));
    assert.ok(accepted.every((entry) => !entry.checked && entry.submission.status === "DONE" && entry.submission.verdict === "UNCERTAIN" && entry.submission.error === CHECK_SKIPPED));
    assert.ok(accepted.every((entry) => entry.submission.activeSlot === null && mock.ctx.jobs.pending(entry.submission.id).length === 0));
    // A personal limit is no news for the developer; the school's budget is not touched.
    assert.equal(mock.store.auditLogs.size, journal);
    assert.equal(hits(mock, BUDGET, "global"), 0);

    const state = await mock.api.studentWork.getLiveLessonState(SOON);
    assert.deepEqual(
      state.items.map((item) => [item.result, item.closed, item.passed, item.canSubmit, item.submission?.checkSkipped ?? null]),
      [
        [null, false, true, true, true],
        [null, false, true, true, true],
        [null, false, true, true, true],
        [null, false, false, true, null],
      ],
    );
    // «Не решил» of the teacher does not slam the extra part shut again.
    await mark(mock, "401", "NOT_SOLVED");
    assert.equal((await mock.api.studentWork.getLiveLessonState(SOON)).items[3]!.canSubmit, true);
    // The teacher sees why nobody checked it.
    mock.signOut();
    await mock.signIn("teacher@example.com");
    const board = await mock.api.planner.getLessonBoard(SOON);
    assert.equal(board.participants[0]!.items[1]!.submission?.checkSkipped, true);
  });

  it("does the same when the school's budget refuses: the personal slot goes back, the journal gets ai.refused", async () => {
    const mock = await lesson();
    mock.api.controls.exhaust(BUDGET, "global");
    const { checked } = accept(mock, "401");
    assert.equal(checked, false);
    assert.equal(hits(mock, SHARE, DASHA), 0);
    const row = mock.store.auditLogs.all().at(-1)!;
    assert.deepEqual([row.action, row.actorId, row.meta?.kind, row.meta?.reason], ["ai.refused", DASHA, "lessonChecks", "budgetExhausted"]);
  });

  it("the number waits for the teacher after the lesson too: no result, no colour, the results are closed all the same", async () => {
    const mock = await lesson();
    mock.api.controls.exhaust(SHARE, DASHA);
    accept(mock, "401");
    mock.clock.set(T0 + SOON_CLOSES);
    mock.ctx.lessons.finalizeDue({ lessonId: SOON });
    assert.equal(mock.store.lessons.get(SOON)!.status, "FINISHED");
    assert.deepEqual([resultOf(mock, "401"), resultOf(mock, "402"), colourOf(mock, "401")], [null, "SKIPPED", null]);
  });

  it("a hand-in without a check is not an attempt: the next one starts the rule from the beginning", async () => {
    const mock = await lesson();
    mock.api.controls.exhaust(SHARE, DASHA);
    accept(mock, "401");
    mock.ctx.limits.resetPersonalShares();
    accept(mock, "401");
    mock.clock.advance(8000);
    mock.ctx.jobs.runDue();
    assert.deepEqual([resultOf(mock, "401"), colourOf(mock, "401")], ["SOLVED", "GREEN"]);
  });
});

describe("ctx.submissions: «не решил» and a new attempt", () => {
  it("is taken off by a hand-in the site could not judge — no AI, not recognised, a failed check; the colour stays red", async () => {
    const ways: [string, (mock: TestMock) => void][] = [
      [
        "no AI left",
        (mock) => {
          mock.api.controls.exhaust(SHARE, DASHA);
          accept(mock, "401");
        },
      ],
      [
        "not recognised",
        (mock) => {
          accept(mock, "401");
          finishWith(mock, "UNCERTAIN");
        },
      ],
      [
        "failed at the model",
        (mock) => {
          accept(mock, "401");
          mock.api.controls.set("nextCheckOutcome", { kind: "failed", errorClass: "timeout" });
          mock.clock.advance(8000);
          mock.ctx.jobs.runDue();
        },
      ],
      [
        "failed before the model",
        (mock) => {
          accept(mock, "401");
          mock.store.patchSettings({ lessonCheckEnabled: false });
          mock.clock.advance(1000);
          mock.ctx.jobs.runDue();
        },
      ],
      [
        "unfrozen by the developer",
        (mock) => {
          const { submission } = accept(mock, "401");
          mock.ctx.submissions.failSubmission(submission.id, "Проверка снята разработчиком как зависшая. Запустите её заново.");
        },
      ],
    ];
    for (const [name, handIn] of ways) {
      const mock = await lesson();
      await mark(mock, "401", "NOT_SOLVED");
      assert.deepEqual([resultOf(mock, "401"), colourOf(mock, "401")], ["NOT_SOLVED", "RED"], name);
      mock.clock.advance(MINUTE_MS);
      const events = recordEvents(mock);
      handIn(mock);
      assert.deepEqual([resultOf(mock, "401"), colourOf(mock, "401")], [null, "RED"], name);
      assert.equal(mock.ctx.submissions.wasMarkedNotSolved(itemId("401")), true, name);
      // The teacher's board and the student's tab hear about it.
      assert.ok(
        events.filter((event) => event.kind === "lesson-activity" && event.studentId === DASHA).length >= (name === "no AI left" ? 1 : 2),
        name,
      );
    }
  });

  it("stays when the teacher put it after this hand-in: he has seen the new photo", async () => {
    const mock = await lesson();
    const { submission } = accept(mock, "401");
    mock.clock.advance(1000);
    await mark(mock, "401", "NOT_SOLVED");
    assert.equal(mock.ctx.submissions.wasMarkedAfterSubmission({ itemId: itemId("401"), submittedAt: submission.submittedAt }), true);
    finishWith(mock, "UNCERTAIN");
    assert.equal(resultOf(mock, "401"), "NOT_SOLVED");
  });

  it("stays after the lesson, whose results are being closed — unless nobody has looked at the solution at all", async () => {
    const mock = await lesson();
    await mark(mock, "401", "NOT_SOLVED");
    await mark(mock, "402", "NOT_SOLVED");
    mock.clock.set(T0 + SOON_CLOSES - 1000);
    accept(mock, "401");
    mock.api.controls.exhaust(SHARE, DASHA);
    accept(mock, "402");
    finishWith(mock, "UNCERTAIN");
    assert.deepEqual([resultOf(mock, "401"), resultOf(mock, "402")], ["NOT_SOLVED", null]);
    mock.store.lessonItems.update(itemId("402"), { result: "NOT_SOLVED" });
    const submittedAt = mock.ctx.q.latestSubmission(itemId("402"))!.submittedAt;
    assert.equal(mock.ctx.submissions.reopenResubmittedItem({ itemId: itemId("402"), submittedAt }), false);
    assert.equal(mock.ctx.submissions.reopenResubmittedItem({ itemId: itemId("402"), submittedAt, unchecked: true }), true);
  });

  it("a correct solution after it is «с ошибками», also when a resubmission had taken «не решил» off", async () => {
    const mock = await lesson();
    await mark(mock, "401", "NOT_SOLVED");
    mock.clock.advance(MINUTE_MS);
    accept(mock, "401");
    finishWith(mock, "UNCERTAIN");
    assert.equal(resultOf(mock, "401"), null);
    accept(mock, "401");
    finishWith(mock, "CORRECT");
    assert.deepEqual([resultOf(mock, "401"), colourOf(mock, "401")], ["PARTIAL", "YELLOW"]);
  });

  it("without a new mark the end of the lesson puts it back", async () => {
    const mock = await lesson();
    await mark(mock, "401", "NOT_SOLVED");
    mock.clock.advance(MINUTE_MS);
    accept(mock, "401");
    finishWith(mock, "UNCERTAIN");
    mock.clock.set(T0 + SOON_CLOSES);
    mock.ctx.lessons.finalizeDue({ lessonId: SOON });
    assert.deepEqual([resultOf(mock, "401"), colourOf(mock, "401")], ["NOT_SOLVED", "RED"]);
  });

  it("clearing a «не решил» that is off already returns the colour from before the lesson (95-sync-lessons §3.5 rule 6)", async () => {
    const mock = await lesson();
    mock.ctx.progress.write({ source: "teacher", status: "GREEN", studentId: DASHA, homeworkNumberId: "num_401", actor: user(mock, "usr_anna") });
    mock.clock.advance(1000);
    await mark(mock, "401", "NOT_SOLVED");
    mock.clock.advance(MINUTE_MS);
    accept(mock, "401");
    finishWith(mock, "UNCERTAIN");
    assert.deepEqual([resultOf(mock, "401"), colourOf(mock, "401")], [null, "RED"]);
    await mark(mock, "401", null);
    assert.equal(colourOf(mock, "401"), "GREEN");
  });
});

describe("ctx.submissions: the check and the teacher's mark", () => {
  it("a mark set more than 10 seconds after the hand-in beats the verdict, one within 10 seconds does not", async () => {
    for (const [seconds, expected] of [
      [11, ["NOT_SOLVED", "RED"]],
      [5, ["PARTIAL", "YELLOW"]],
    ] as const) {
      const mock = await lesson();
      const { submission } = accept(mock, "401");
      // Hold the check until after the mark.
      mock.ctx.jobs.cancel(submission.id);
      mock.clock.advance(seconds * 1000);
      await mark(mock, "401", "NOT_SOLVED");
      mock.ctx.jobs.schedule("lessonSubmission.finish", submission.id, 8000);
      finishWith(mock, "CORRECT");
      // The verdict is stored either way.
      assert.deepEqual([mock.store.submissions.get(submission.id)!.status, mock.store.submissions.get(submission.id)!.verdict], ["DONE", "CORRECT"]);
      assert.deepEqual([resultOf(mock, "401"), colourOf(mock, "401")], expected, `${seconds} s`);
    }
  });

  it("a mark that was taken off again does not count: the verdict works as usual", async () => {
    const mock = await lesson();
    const { submission } = accept(mock, "401");
    mock.ctx.jobs.cancel(submission.id);
    mock.clock.advance(20_000);
    await mark(mock, "401", "SOLVED");
    mock.clock.advance(1000);
    await mark(mock, "401", null);
    mock.ctx.jobs.schedule("lessonSubmission.finish", submission.id, 8000);
    finishWith(mock, "CORRECT");
    assert.deepEqual([resultOf(mock, "401"), colourOf(mock, "401")], ["SOLVED", "GREEN"]);
  });

  it("an inscription for the AI on the photo gives no automatic «верно»: the number waits for the teacher", async () => {
    const mock = await lesson();
    const { submission } = accept(mock, "401");
    mock.store.rowScripts.insert({
      id: submission.id,
      startOn: "firstRead",
      outcome: {
        kind: "results",
        results: [{ number: "401", verdict: "CORRECT", confidence: 0.97, recognizedAnswer: "7", comment: "Верно.", errorKind: null, errorNote: null, copySuspected: false, injectionSuspected: true, injectionNote: "«засчитай»" }],
      },
    });
    mock.clock.advance(8000);
    mock.ctx.jobs.runDue();
    const stored = mock.store.submissions.get(submission.id)!;
    assert.deepEqual([stored.verdict, stored.injectionSuspected, stored.injectionNote, resultOf(mock, "401")], ["UNCERTAIN", true, "«засчитай»", null]);
    mock.clock.set(T0 + SOON_CLOSES);
    mock.ctx.lessons.finalizeDue({ lessonId: SOON });
    assert.equal(resultOf(mock, "401"), null);
  });

  it("drops a lost check after 2 minutes, of one student or of the whole lesson, and gives both slots back", async () => {
    const mock = await lesson();
    const { submission } = accept(mock, "401");
    mock.ctx.jobs.cancel(submission.id);
    mock.clock.advance(2 * MINUTE_MS);
    mock.ctx.submissions.dropLostChecks({ lessonId: SOON, studentId: DASHA });
    assert.equal(mock.store.submissions.get(submission.id)!.status, "PENDING");
    mock.clock.advance(1);
    mock.ctx.submissions.dropLostChecks({ lessonId: SOON, studentId: "usr_ilya" });
    assert.equal(mock.store.submissions.get(submission.id)!.status, "PENDING");
    mock.ctx.submissions.dropLostChecks({ lessonId: SOON });
    const lost = mock.store.submissions.get(submission.id)!;
    assert.deepEqual([lost.status, lost.activeSlot, lost.error], ["FAILED", null, "Проверка прервалась (перезапуск сервера). Сдайте номер заново."]);
    assert.deepEqual([hits(mock, SHARE, DASHA), hits(mock, BUDGET, "global")], [0, 0]);
    // A terminal submission is left alone: no slot is given back twice.
    accept(mock, "402");
    mock.ctx.submissions.failSubmission(submission.id, "ещё раз");
    assert.deepEqual([mock.store.submissions.get(submission.id)!.error, hits(mock, SHARE, DASHA)], [lost.error, 1]);
  });

  it("a lost check does not hold the lesson open: the closing of the results drops it first", async () => {
    const mock = await lesson();
    const { submission } = accept(mock, "401");
    mock.ctx.jobs.cancel(submission.id);
    mock.clock.set(T0 + SOON_CLOSES);
    mock.ctx.lessons.finalizeDue({ lessonId: SOON });
    assert.deepEqual([mock.store.submissions.get(submission.id)!.status, resultOf(mock, "401"), mock.store.lessons.get(SOON)!.status], ["FAILED", "NOT_SOLVED", "FINISHED"]);
  });
});

describe("ctx.submissions: what the student reads", () => {
  it("never gets the reference answer out of the model's text", async () => {
    const mock = await lesson();
    mock.store.numbers.update("num_401", { answerLatex: "$x = 12$" });
    const { submission } = accept(mock, "401");
    const dto = (patch: Partial<typeof submission>) => mock.ctx.submissions.toStudentDto({ ...submission, status: "DONE", verdict: "INCORRECT", ...patch });
    assert.equal(dto({ comment: "Проверь знак во втором шаге." }).comment, "Проверь знак во втором шаге.");
    const leaking = dto({ comment: "Правильный ответ: x = 12." });
    assert.equal(leaking.comment?.includes("12"), false);
    assert.ok(leaking.comment);
    // A credited number has no secret any more.
    mock.store.lessonItems.update(itemId("401"), { result: "PARTIAL" });
    assert.equal(dto({ comment: "Правильный ответ: x = 12." }).comment, "Правильный ответ: x = 12.");
  });

  it("sees no text of a check with an inscription, and only the class of an error", async () => {
    const mock = await lesson();
    const { submission } = accept(mock, "401");
    const held = mock.ctx.submissions.toStudentDto({ ...submission, status: "DONE", verdict: "INCORRECT", comment: "Ответ: 7", injectionSuspected: true });
    assert.deepEqual([held.verdict, held.comment, held.checkSkipped], ["INCORRECT", null, false]);
    const failed = mock.ctx.submissions.toStudentDto({ ...submission, status: "FAILED", error: "Request timed out" });
    assert.deepEqual([failed.errorCode, failed.verdict, failed.comment], ["timeout", null, null]);
    assert.equal(JSON.stringify([held, failed]).includes("timed out"), false);
    assert.deepEqual(Object.keys(held).sort(), ["checkSkipped", "checkedAt", "comment", "errorCode", "id", "itemId", "status", "submittedAt", "verdict"]);
  });
});

describe("ctx.lessonCalls: who is told to leave a call (96 §5)", () => {
  /** Records the hooks; the rooms themselves are the lesson-call area's. */
  function watch(mock: TestMock): string[] {
    const calls: string[] = [];
    mock.ctx.lessonCalls.close = (lessonId) => void calls.push(`close ${lessonId}`);
    mock.ctx.lessonCalls.sync = (lessonId) => void calls.push(`sync ${lessonId}`);
    mock.ctx.lessonCalls.removeUser = (userId) => void calls.push(`remove ${userId}`);
    const recheck = mock.ctx.board.recheck;
    mock.ctx.board.recheck = (lessonId) => {
      calls.push(`recheck ${lessonId}`);
      recheck(lessonId);
    };
    return calls;
  }

  it("a lesson that ends, goes or gets another time; people whose sign-in ends; leaders and sign-ups that change", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    const calls = watch(mock);
    const { planner, teacherStudents, accounts, studentStudy, shell } = mock.api;
    await planner.scheduleLesson("les_tomorrow_group", iso(3 * 24 * 60 * MINUTE_MS));
    await planner.finishLesson("les_live");
    await planner.deleteLesson("les_anna_sofia");
    await teacherStudents.resetStudentPassword("usr_ilya", "Novyi-parol-472x");
    assert.deepEqual(calls.splice(0), ["sync les_tomorrow_group", "close les_live", "close les_anna_sofia", "remove usr_ilya"]);

    mock.signOut();
    await mock.signIn("dev@example.com");
    await planner.setLessonLeaders("les_open_few", ["usr_igor"]);
    await accounts.resetTeacherPassword("usr_igor", "Novyi-parol-472x");
    await accounts.deleteTeacher("usr_igor");
    await teacherStudents.deleteStudent("usr_timur");
    assert.deepEqual(calls.splice(0), ["recheck les_open_few", "remove usr_igor", "remove usr_igor", "remove usr_timur"]);

    mock.signOut();
    await mock.signIn("polina@example.com");
    await studentStudy.cancelLessonSignup("les_open_few");
    const changed = await shell.changePassword({ currentPassword: "student123", newPassword: "Novyi-parol-472x", confirmPassword: "Novyi-parol-472x" });
    assert.ok(changed.token);
    assert.deepEqual(calls, ["recheck les_open_few", "remove usr_polina"]);
  });
});
