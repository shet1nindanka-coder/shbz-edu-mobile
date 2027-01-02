// `teacherStudents` member of the mock backend, part 3: the «Об ученике» tab (facts, the AI summary and its
// refresh rules), the AI edit of an issued homework, the homework PDF and the photo gallery of the review
// card (docs/spec/91-sync-teacher-students.md; 92-sync-contract.md).
//
// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import { resolveAuditText } from "../src/domain/audit-text";
import { DAY_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { getDictionary } from "../src/i18n/get-dictionary";
import { createTestMock } from "../src/mock/testing";

const ru = getDictionary("ru");

const ANNA = "teacher@example.com";
const IGOR = "teacher2@example.com";
const DEV = "dev@example.com";
/** `planGenerationMs(0)` of the mock timings: the scripted model answers 5 s after the request. */
const MODEL_MS = 5000;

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

describe("teacherStudents.getStudentOverview", () => {
  it("returns the four blocks of facts, the AI profile and the summary state — never the error notes", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const data = await mock.api.teacherStudents.getStudentOverview("usr_ilya");
    assert.deepEqual(data.student, { id: "usr_ilya", name: "Илья Смирнов" });
    assert.deepEqual([data.speed, data.aiNote, data.aiAvailable], [6, "Сильный, но торопится: ошибки в знаках.", true]);
    const { overview } = data;
    assert.equal(overview.isEmpty, false);
    assert.ok(overview.current.topics.length > 0 && overview.current.topics.length <= 4);
    // No «next numbers» anywhere: the teacher decides what comes next (01.12.2026).
    assert.equal(JSON.stringify(overview).includes("nextNumber"), false);
    // The raw error notes are material for the summary only.
    assert.equal("notes" in overview.weak, false);
    // Problems of the photo are not mistakes of the student.
    assert.ok(overview.weak.mistakes.every((entry) => !["UNREADABLE", "NOT_FOUND", "CROPPED"].includes(entry.kind)));
    // The seeded summary predates nothing and is shown as it is.
    assert.equal(typeof data.portrait.portrait, "string");
  });

  it("says nothing about a student without any data and never asks for a summary then", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const data = await mock.api.teacherStudents.getStudentOverview("usr_timur");
    assert.deepEqual([data.overview.isEmpty, data.portraitNeedsRefresh, data.portrait.portrait], [true, false, null]);
    assert.deepEqual(await mock.api.teacherStudents.requestStudentPortrait("usr_timur"), { pending: false });
    assert.equal(mock.store.jobs.count((job) => job.kind === "studentPortrait"), 0);
  });

  it("lists a lesson the student was at without a number; one he missed or that is long ago is not (99 §5.3)", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const lessonsOf = async (id: string) => (await mock.api.teacherStudents.getStudentOverview(id)).overview.current.lessons;
    const without = (await lessonsOf("usr_egor")).map((lesson) => [mock.store.lessons.filter((row) => row.startsAt === lesson.date)[0]?.id, lesson.total, lesson.unmarked]);
    assert.deepEqual(without, [["les_prev_open", 0, 0], ["les_prev_igor", 0, 0]], "newest first, and not «Занятий пока не было»");
    assert.ok((await lessonsOf("usr_egor")).every((lesson) => lesson.nameNearTime && lesson.topics.length === 0));

    const seat = mock.store.participants.by("lessonId", "les_prev_open").find((row) => row.studentId === "usr_egor")!;
    mock.store.participants.update(seat.id, { attendance: "ABSENT" });
    assert.equal((await lessonsOf("usr_egor")).length, 1);
    // (The session ends in thirty days without a visit.)
    mock.clock.advance(71 * DAY_MS);
    await mock.signIn(ANNA);
    assert.deepEqual((await lessonsOf("usr_egor")).filter((lesson) => lesson.total === 0), []);

    // Beside lessons with numbers: one list, newest first.
    const ilya = await lessonsOf("usr_ilya");
    assert.deepEqual(ilya.map((lesson) => lesson.date), [...ilya.map((lesson) => lesson.date)].sort().reverse());
  });

  it("opens any student and 404 for an unknown one; a developer opens the card too (94 R4)", async () => {
    const mock = createTestMock();
    await mock.signIn(IGOR);
    assert.equal((await mock.api.teacherStudents.getStudentOverview("usr_ilya")).student.id, "usr_ilya");
    await rejects(mock.api.teacherStudents.getStudentOverview("nope"), "studentNotFound", 404);
    await mock.signIn(DEV);
    assert.equal((await mock.api.teacherStudents.getStudentOverview("usr_ilya")).student.id, "usr_ilya");
    await rejects(mock.api.teacherStudents.getStudentOverview("nope"), "studentNotFound", 404);
  });
});

describe("teacherStudents: the AI summary of a student", () => {
  it("writes the summary in the background: pending, then three paragraphs; a repeated request is the same one", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    assert.deepEqual(await api.requestStudentPortrait("usr_ilya", true), { pending: true });
    assert.deepEqual(await api.requestStudentPortrait("usr_ilya", true), { pending: true });
    assert.equal(mock.store.jobs.count((job) => job.kind === "studentPortrait"), 1);
    assert.equal((await api.getStudentPortrait("usr_ilya")).pending, true);
    assert.equal((await api.getStudentOverview("usr_ilya")).portraitNeedsRefresh, false);

    mock.clock.advance(MODEL_MS);
    const status = await api.getStudentPortrait("usr_ilya");
    assert.deepEqual([status.pending, status.failed, status.updatedAt], [false, false, mock.ctx.nowIso()]);
    const paragraphs = status.portrait!.split("\n");
    assert.equal(paragraphs.length, 3);
    assert.ok(paragraphs[0]!.startsWith("Илья"));
    // No number codes in the summary.
    assert.equal(/\b\d{3,6}\b/.test(status.portrait!), false);
  });

  it("says nothing the page would argue with: no percent, no habit out of one mistake, no «сейчас» of a month ago (test people, round 7)", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    const summaryOf = async (studentId: string) => {
      await api.requestStudentPortrait(studentId, true);
      mock.clock.advance(MODEL_MS);
      return (await api.getStudentPortrait(studentId)).portrait!;
    };
    for (const studentId of ["usr_ilya", "usr_maria", "usr_kirill", "usr_polina"]) {
      const [text, { overview }] = [await summaryOf(studentId), await api.getStudentOverview(studentId)];
      assert.doesNotMatch(text, /%/, studentId);
      if (!overview.weak.mistakes.some((entry) => entry.count > 1)) assert.doesNotMatch(text, /Чаще всего/, studentId);
    }
    // Nothing has happened for a month: neither «сейчас» nor a word of praise for homework nobody has sent.
    mock.clock.advance(40 * DAY_MS);
    await mock.signIn(ANNA);
    const old = await summaryOf("usr_maria");
    assert.match(old, /последняя тема — /);
    assert.match(old, /ни одного ДЗ не сдано/);
  });

  it("counts no month to a student who is at the school for less (test people, round 8)", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    const { student } = await api.createStudent({ name: "Глеб Орлов", login: "gleb.orlov", password: "Orlov-beku4725" });
    const number = (await api.getAssignBoard(student.id)).topics[0]!.numbers[0]!;
    await api.setNumberStatus(student.id, number.id, "GREEN");
    mock.ctx.consent.record({ studentId: student.id, givenBy: "student", signerName: student.name, aiAllowed: true });
    const summaryOf = async (locale: "ru" | "en") => {
      mock.setLocale(locale);
      await api.requestStudentPortrait(student.id, true);
      mock.clock.advance(MODEL_MS);
      return (await api.getStudentPortrait(student.id)).portrait!;
    };
    const text = await summaryOf("ru");
    assert.doesNotMatch(text, /30|месяц/);
    assert.match(text, /В школе с \d+ \S+, дней с активностью: 1\.$/);
    assert.match(text, /Ни одного ДЗ пока не сдано\./);
    assert.match(await summaryOf("en"), /At the school since .+, days with work: 1\.$/);
    // A month later he is one of the others.
    mock.clock.advance(31 * DAY_MS);
    await mock.signIn(ANNA);
    assert.match(await summaryOf("ru"), /последних 30/);
  });

  it("refreshes only a summary older than a day with new data since, unless forced", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    await api.requestStudentPortrait("usr_ilya", true);
    mock.clock.advance(MODEL_MS);
    // Fresh: the tab does not ask again.
    assert.equal((await api.getStudentOverview("usr_ilya")).portraitNeedsRefresh, false);
    assert.deepEqual(await api.requestStudentPortrait("usr_ilya"), { pending: false });
    // A day later with nothing new: still no refresh.
    mock.clock.advance(DAY_MS);
    assert.equal((await api.getStudentOverview("usr_ilya")).portraitNeedsRefresh, false);
    // A new mark makes the day-old summary stale.
    await api.setNumberStatus("usr_ilya", "num_120", "GREEN");
    mock.clock.advance(MINUTE_MS);
    assert.equal((await api.getStudentOverview("usr_ilya")).portraitNeedsRefresh, true);
    assert.deepEqual(await api.requestStudentPortrait("usr_ilya"), { pending: true });
  });

  it("remembers a failed generation until the next request; refuses when AI is off", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    mock.api.controls.set("nextPlanOutcome", "failed");
    await api.requestStudentPortrait("usr_ilya", true);
    mock.clock.advance(MODEL_MS);
    assert.deepEqual([(await api.getStudentPortrait("usr_ilya")).failed, (await api.getStudentPortrait("usr_ilya")).pending], [true, false]);
    await api.requestStudentPortrait("usr_ilya", true);
    assert.equal((await api.getStudentPortrait("usr_ilya")).failed, false);

    mock.store.patchSettings({ aiEnabled: false });
    mock.clock.advance(MODEL_MS);
    await rejects(api.requestStudentPortrait("usr_maria", true), "plannerUnavailable", 503);
    assert.equal((await api.getStudentOverview("usr_maria")).aiAvailable, false);
  });

  it("spends its own daily budget, not the planner's", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    mock.api.controls.exhaust("api:ai-portraits:global", "global");
    const error = await rejects(mock.api.teacherStudents.requestStudentPortrait("usr_ilya", true), "budgetExhausted", 429);
    assert.ok(error.message.length > 0);
    assert.equal(mock.store.jobs.count((job) => job.kind === "studentPortrait"), 0);
  });
});

describe("teacherStudents.setStudentAiProfile", () => {
  it("overwrites speed and note; any teacher and the developer may", async () => {
    const mock = createTestMock();
    await mock.signIn(IGOR);
    const api = mock.api.teacherStudents;
    assert.deepEqual(await api.setStudentAiProfile("usr_ilya", { speed: 8, aiNote: "  Любит задачи с параметром  " }), { studentId: "usr_ilya", speed: 8, aiNote: "Любит задачи с параметром" });
    assert.deepEqual(await api.setStudentAiProfile("usr_ilya", { speed: null, aiNote: null }), { studentId: "usr_ilya", speed: null, aiNote: null });
    await mock.signIn(DEV);
    assert.equal((await api.setStudentAiProfile("usr_ilya", { speed: 3, aiNote: null })).speed, 3);
  });
});

describe("teacherStudents: AI edit of an issued homework", () => {
  it("applies the request without confirmation: pending, then done with what was removed and added", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    const before = mock.store.homeworkNumbers.by("assignmentId", "hw_ilya_far").length;
    const notifications = mock.store.notifications.size;

    const started = await api.requestHomeworkAiEdit("hw_ilya_far", "  убери 512 и добавь 2 номера ");
    assert.deepEqual([started.alreadyRunning, started.edit.status, started.edit.instruction], [false, "pending", "убери 512 и добавь 2 номера"]);
    assert.equal((await api.getHomeworkAiEdit("hw_ilya_far")).edit!.status, "pending");
    // The same request while one is running is not queued twice.
    assert.equal((await api.requestHomeworkAiEdit("hw_ilya_far", "ещё")).alreadyRunning, true);

    mock.clock.advance(MODEL_MS);
    const done = (await api.getHomeworkAiEdit("hw_ilya_far")).edit!;
    assert.deepEqual([done.status, done.removed, done.added, done.summary], ["done", 1, 2, "Убран № 512, добавлены № 513, 514"]);
    const labels = mock.ctx.q.homeworkNumbers("hw_ilya_far").map((number) => number.number);
    assert.equal(labels.length, before + 1);
    assert.equal(labels.includes("512"), false);
    // The student hears about it.
    assert.equal(mock.store.notifications.size, notifications + 1);
    const notice = mock.store.notifications.all().at(-1)!;
    assert.deepEqual([notice.userId, notice.type, (notice.params as { variant: string }).variant], ["usr_ilya", "homework-assigned", "edited"]);
    // The card shows the result for an hour.
    const card = (await api.getStudentHomeworks("usr_ilya")).assignments.find((assignment) => assignment.id === "hw_ilya_far")!;
    assert.equal(card.aiEdit!.status, "done");
    mock.clock.advance(61 * MINUTE_MS);
    assert.equal((await api.getStudentHomeworks("usr_ilya")).assignments.find((assignment) => assignment.id === "hw_ilya_far")!.aiEdit, null);
  });

  // The journal had the request alone: which number the AI took away nobody could find out (разработчик, round 9).
  it("writes what came of it into the journal, for both ends", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    const results = () => mock.store.auditLogs
        .all()
        .map((row) => ({ ...row, text: resolveAuditText(row.meta) }))
        .filter((row) => row.text?.key === "homework.ai_edit_applied" || row.text?.key === "homework.ai_edit_failed");
    await api.requestHomeworkAiEdit("hw_ilya_far", "убери 512 и добавь 2 номера");
    assert.equal(results().length, 0);
    mock.clock.advance(MODEL_MS);
    await api.getHomeworkAiEdit("hw_ilya_far");
    const [applied] = results();
    assert.deepEqual([applied!.outcome, applied!.actorId, applied!.targetId], ["ok", "usr_anna", "hw_ilya_far"]);
    assert.deepEqual(applied!.text?.params, { name: "Илья Смирнов", added: 2, removed: 1 });
    assert.deepEqual([applied!.meta?.studentId, applied!.meta?.removedNumbers, applied!.meta?.addedNumbers], ["usr_ilya", "512", "513, 514"]);

    mock.api.controls.set("nextPlanOutcome", "failed");
    await api.requestHomeworkAiEdit("hw_ilya_far", "добавь 1 номер");
    mock.clock.advance(MODEL_MS);
    await api.getHomeworkAiEdit("hw_ilya_far");
    const failed = results().at(-1)!;
    assert.deepEqual([results().length, failed.outcome, failed.text?.key, failed.meta?.reason], [2, "failed", "homework.ai_edit_failed", "failed"]);
  });

  it("is the issuer's or the developer's; validates the request; refuses while the homework is checked", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    const notIssuer = await rejects(api.requestHomeworkAiEdit("hw_ilya_open", "добавь 1 номер"), "editNotIssuer", 403);
    assert.ok(notIssuer.message.length > 0);
    await rejects(api.requestHomeworkAiEdit("hw_ilya_far", "   "), "editInstructionRequired", 400);
    await rejects(api.requestHomeworkAiEdit("nope", "добавь 1 номер"), "homeworkNotFound", 404);
    await rejects(api.requestHomeworkAiEdit("hw_artem_running", "добавь 1 номер"), "editWhileChecking", 409);
    // The card offers neither the edit nor the cancel of another teacher's homework.
    const open = (await api.getStudentHomeworks("usr_ilya")).assignments.find((assignment) => assignment.id === "hw_ilya_open")!;
    assert.equal(open.canCancel, false);

    await mock.signIn(DEV);
    assert.equal((await api.requestHomeworkAiEdit("hw_ilya_open", "добавь 1 номер")).edit.status, "pending");
  });

  it("fails with a reason the card can show, and refuses when the planner is off", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    mock.api.controls.set("nextPlanOutcome", "failed");
    await api.requestHomeworkAiEdit("hw_ilya_far", "добавь 1 номер");
    mock.clock.advance(MODEL_MS);
    const failed = (await api.getHomeworkAiEdit("hw_ilya_far")).edit!;
    assert.deepEqual([failed.status, failed.error], ["failed", "failed"]);

    // Nothing to change: a request that names nothing the model can act on.
    await api.requestHomeworkAiEdit("hw_ilya_far", "сделай красиво");
    mock.clock.advance(MODEL_MS);
    assert.equal((await api.getHomeworkAiEdit("hw_ilya_far")).edit!.error, "editNoChanges");

    mock.store.patchSettings({ homeworkPlanEnabled: false });
    await rejects(api.requestHomeworkAiEdit("hw_ilya_far", "добавь 1 номер"), "plannerUnavailable", 503);
    assert.equal((await api.getStudentHomeworks("usr_ilya")).aiEditAvailable, false);
  });
});

describe("teacherStudents.downloadHomeworkPdf", () => {
  // The site's teacher route names the file as the student's one does (`lib/homework-pdf-name.ts`): the label
  // with its topics and the deadline day; the answers add «Ответы — » in front.
  it("downloads the tasks and the answers as two files named by the label and the deadline", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    const tasks = (await api.downloadHomeworkPdf("hw_ilya_far", "tasks")).fileName;
    // The first homework of its topic: no number in the name of its file either (102 · 1.10).
    assert.match(tasks, /^ДЗ · .+ — до \d{1,2} [а-я]+\.pdf$/);
    assert.match((await api.downloadHomeworkPdf("hw_ilya_today", "tasks")).fileName, /^ДЗ 2 · .+ — до \d{1,2} [а-я]+\.pdf$/);
    assert.equal((await api.downloadHomeworkPdf("hw_ilya_far", "answers")).fileName, `Ответы — ${tasks}`);
    // Any teacher may download any homework; an unknown id is a 404.
    await mock.signIn(IGOR);
    await api.downloadHomeworkPdf("hw_ilya_far", "answers");
    const error = await rejects(api.downloadHomeworkPdf("nope", "tasks"), "homeworkNotFound", 404);
    assert.equal(error.message, ru.apiCommon.homeworkNotFound);
  });
});

describe("teacherStudents: the photo gallery of a homework", () => {
  it("shows the photos attached now and the photos of every check", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const { assignments } = await mock.api.teacherStudents.getStudentHomeworks("usr_ilya");
    const byId = new Map(assignments.map((assignment) => [assignment.id, assignment] as const));
    const open = byId.get("hw_ilya_open")!.photoGallery;
    assert.deepEqual([open.pending.length, open.checked.length, open.total], [3, 0, 3]);
    // After a DONE check nothing is attached any more, but the photos are still in the gallery.
    const done = byId.get("hw_ilya_done")!;
    assert.equal(done.photos.length, 0);
    assert.equal(done.photoGallery.total, 6);
    assert.ok(done.photoGallery.checked.every((check) => check.photos.length > 0));
  });
});
