// The student's schedule on the mock store: open lessons, sign-up / cancel, join requests and their withdrawal
// (91-sync-student §3.2 – §3.3, 92 §2.1 / §3), the «Урок» tab's pending request, the tasks PDF of a homework and
// the `editInProgress` refusal of a homework check. Everything runs on the manual clock.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import type { ScheduleLessonDto } from "../src/api/types";
import { HOUR_MS, MINUTE_MS } from "../src/domain/moscow-time";
import type { RealtimeEventInput } from "../src/mock/rules/realtime";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);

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

async function signedIn(login: string): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn(login);
  return mock;
}

async function row(mock: TestMock, lessonId: string): Promise<ScheduleLessonDto | undefined> {
  return (await mock.api.studentStudy.getSchedule()).lessons.find((lesson) => lesson.id === lessonId);
}

describe("studentStudy.getSchedule", () => {
  it("lists open lessons and the student's own lessons, oldest first, with the sign-up state of each open one", async () => {
    const mock = await signedIn("ilya@example.com");
    const response = await mock.api.studentStudy.getSchedule();
    assert.equal(response.serverNow, TEST_T0);

    const starts = response.lessons.map((lesson) => Date.parse(lesson.startsAt));
    assert.deepEqual(starts, [...starts].sort((left, right) => left - right));
    // A teacher's individual lesson of another student is not in the student's schedule; drafts never are.
    assert.equal(response.lessons.some((lesson) => lesson.id === "les_anna_sofia"), false);
    assert.equal(response.lessons.some((lesson) => mock.store.lessons.get(lesson.id)?.kind !== "LESSON"), false);

    const byId = new Map(response.lessons.map((lesson) => [lesson.id, lesson]));
    const facts = (id: string) => {
      const lesson = byId.get(id);
      assert.ok(lesson, id);
      return [lesson.status, lesson.isOpen, lesson.signup, lesson.enrolled, lesson.capacity, lesson.taken];
    };
    assert.deepEqual(facts("les_open_avail"), ["PLANNED", true, "available", false, 10, 3]);
    assert.deepEqual(facts("les_open_full"), ["PLANNED", true, "full", false, 2, 2]);
    // Илья signed up for the open lesson co-led by Анна and Игорь (93-sync-student F8).
    assert.deepEqual(facts("les_open_few"), ["PLANNED", true, "enrolled", true, 6, 5]);
    assert.deepEqual(facts("les_open_mine"), ["PLANNED", true, "enrolled", true, 10, 1]);
    assert.deepEqual(facts("les_open_free"), ["PLANNED", true, "available", false, null, 2]);
    assert.deepEqual(facts("les_open_past"), ["FINISHED", true, "locked", true, 10, 2]);
    assert.deepEqual(facts("les_open_closed"), ["FINISHED", true, "closed", false, 10, 1]);
    // Started: only a request is possible.
    assert.deepEqual(facts("les_live"), ["ACTIVE", true, "request", false, 8, 3]);
    // The student's individual lesson: no sign-up state.
    assert.deepEqual(facts("les_ilya_tomorrow"), ["PLANNED", false, null, true, null, 1]);

    // Leaders: primary first, then co-leaders; «Ведущий пока не назначен» when there is none.
    assert.deepEqual(byId.get("les_open_few")?.teacherNames, ["Анна Петрова", "Игорь Соколов"]);
    assert.deepEqual([byId.get("les_open_free")?.hasTeacher, byId.get("les_open_free")?.teacherNames], [false, []]);
    // `openForWork` is the 5-before / 20-after window, `status` the strict schedule.
    assert.deepEqual([byId.get("les_live")?.openForWork, byId.get("les_open_mine")?.openForWork], [true, false]);

    // The name beside the day (98 R13): the subject for an auto-title, the teacher's own title as it is; the server renders
    // it in the reader's language.
    assert.deepEqual([byId.get("les_open_mine")?.autoTitle, byId.get("les_open_mine")?.nameNearTime], [true, "Математика"]);
    assert.deepEqual([byId.get("les_live")?.autoTitle, byId.get("les_live")?.nameNearTime], [false, byId.get("les_live")?.title]);
    mock.setLocale("en");
    assert.equal((await mock.api.studentStudy.getSchedule()).lessons.find((lesson) => lesson.id === "les_open_mine")?.nameNearTime, "Maths");

    for (const lesson of response.lessons) {
      // Staff-only fields are neutral for a student (92 R9).
      assert.deepEqual([lesson.lead, lesson.canOpenBoard], [null, false]);
      assert.deepEqual(Object.keys(lesson).sort(), [
        "autoTitle", "boardPdfUntil", "callSeatsShort", "canOpenBoard", "capacity", "durationMinutes", "enrolled", "hasTeacher", "id", "isOpen", "lead", "manage", "nameNearTime", "openForWork", "otherTeacherNames", "signup", "startsAt",
        "status", "studentNames", "taken", "teacherNames", "title", "topicTitles",
      ]);
      // A student viewer: every leader is «other», no student names (93-sync-lessons §3.5 rule 10).
      assert.deepEqual([lesson.otherTeacherNames, lesson.studentNames], [lesson.teacherNames, []]);
      if (!lesson.enrolled) assert.deepEqual(lesson.topicTitles, []);
    }
  });

  it("offers the PDF of the board of a finished lesson of one's own, while it is kept", async () => {
    const mock = await signedIn("ilya@example.com");
    const past = await row(mock, "les_open_past");
    assert.equal(past?.status, "FINISHED");
    const until = past?.boardPdfUntil;
    assert.ok(until, "the fixture keeps a PDF of this lesson");
    const { lessons } = await mock.api.studentStudy.getSchedule();
    for (const entry of lessons) {
      if (entry.boardPdfUntil !== null) assert.deepEqual([entry.enrolled, entry.status], [true, "FINISHED"], entry.id);
    }
    // Its term is over.
    mock.clock.advance(Date.parse(until) - mock.ctx.now() + 1000);
    await mock.signIn("ilya@example.com");
    assert.equal((await row(mock, "les_open_past"))?.boardPdfUntil, null);

    // Someone who was not at the lesson sees the row without the document.
    const other = await signedIn("timur@example.com");
    assert.equal((await row(other, "les_open_past"))?.boardPdfUntil ?? null, null);
  });

  it("shows the student's own request: requested while pending, declined after a refusal", async () => {
    const maria = await signedIn("maria@example.com");
    assert.equal((await row(maria, "les_live"))?.signup, "requested");
    const egor = await signedIn("egor@example.com");
    assert.equal((await row(egor, "les_live"))?.signup, "declined");
  });

  it("does not name a developer who leads a lesson, and keeps 45 days of the past", async () => {
    const mock = await signedIn("ilya@example.com");
    mock.store.lessons.update("les_open_avail", { teacherId: "usr_dev" });
    assert.deepEqual([(await row(mock, "les_open_avail"))?.hasTeacher, (await row(mock, "les_open_avail"))?.teacherNames], [true, []]);

    mock.store.lessons.update("les_open_closed", { startsAt: new Date(T0 - 46 * 24 * HOUR_MS).toISOString() });
    assert.equal(await row(mock, "les_open_closed"), undefined);
  });

  it("is refused for staff and without a session", async () => {
    const mock = createTestMock();
    await rejects(mock.api.studentStudy.getSchedule(), "sessionExpired", 401);
    await mock.signIn("teacher@example.com");
    await rejects(mock.api.studentStudy.getSchedule(), "unauthorized", 403);
    await rejects(mock.api.studentStudy.signUpForLesson("les_open_avail"), "unauthorized", 403);
  });
});

describe("studentStudy.signUpForLesson / cancelLessonSignup", () => {
  it("signs up before the start: a ready participant without items, announced to the schedule and the leader", async () => {
    const mock = await signedIn("ilya@example.com");
    const events = recordEvents(mock);

    await mock.api.studentStudy.signUpForLesson("les_open_avail");
    const participant = mock.ctx.q.participantOf("les_open_avail", "usr_ilya");
    assert.ok(participant);
    assert.deepEqual([participant.attendance, participant.planGeneratedAt, participant.planError, mock.ctx.q.items(participant.id).length], ["UNKNOWN", TEST_T0, null, 0]);
    assert.deepEqual([(await row(mock, "les_open_avail"))?.signup, (await row(mock, "les_open_avail"))?.taken], ["enrolled", 4]);
    assert.deepEqual(events, [
      { kind: "schedule-changed", lessonId: "les_open_avail" },
      { kind: "lesson-activity", lessonId: "les_open_avail", teacherId: "usr_anna", studentId: "usr_ilya" },
    ]);

    // Already signed up: success, nothing changes and nothing is announced.
    await mock.api.studentStudy.signUpForLesson("les_open_avail");
    assert.equal(mock.store.participants.by("lessonId", "les_open_avail").length, 4);
    assert.equal(events.length, 2);
  });

  it("refuses a full lesson, a started one, a lesson that is not open, a missing one and an empty id", async () => {
    const mock = await signedIn("ilya@example.com");
    const full = await rejects(mock.api.studentStudy.signUpForLesson("les_open_full"), "lessonFull", 409);
    assert.equal(full.message, "Свободных мест не осталось.");
    const started = await rejects(mock.api.studentStudy.signUpForLesson("les_live"), "signupClosed", 409);
    assert.equal(started.message, "Записаться можно только до начала занятия. На идущее — попросись, и учитель решит.");
    await rejects(mock.api.studentStudy.signUpForLesson("les_open_closed"), "signupClosed", 409);
    for (const id of ["les_anna_sofia", "les_missing", "hp_issued"]) {
      assert.equal((await rejects(mock.api.studentStudy.signUpForLesson(id), "lessonNotFound", 404)).message, "Занятие не найдено.", id);
    }
    await rejects(mock.api.studentStudy.signUpForLesson("  "), "invalidData", 400);
    mock.setLocale("en");
    assert.equal((await rejects(mock.api.studentStudy.signUpForLesson("les_open_full"), "lessonFull", 409)).message, "No places left.");
    assert.equal(mock.ctx.q.participantOf("les_open_full", "usr_ilya"), undefined);
  });

  it("closes the sign-up at the scheduled start, not 5 minutes earlier", async () => {
    const mock = await signedIn("ilya@example.com");
    const startsAt = Date.parse(mock.store.lessons.get("les_open_avail")?.startsAt ?? "");
    mock.clock.advance(startsAt - T0 - 1);
    await mock.api.studentStudy.signUpForLesson("les_open_avail");
    await mock.api.studentStudy.cancelLessonSignup("les_open_avail");
    mock.clock.advance(1);
    await rejects(mock.api.studentStudy.signUpForLesson("les_open_avail"), "signupClosed", 409);
  });

  it("cancels before the start with the set the leader composed, and refuses after it", async () => {
    const mock = await signedIn("ilya@example.com");
    const participant = mock.ctx.q.participantOf("les_open_mine", "usr_ilya");
    assert.ok(participant);
    const events = recordEvents(mock);

    await mock.api.studentStudy.cancelLessonSignup("les_open_mine");
    assert.equal(mock.ctx.q.participantOf("les_open_mine", "usr_ilya"), undefined);
    assert.deepEqual((await row(mock, "les_open_mine"))?.signup, "available");
    assert.equal(events.filter((event) => event.kind === "schedule-changed").length, 1);

    // Not a participant any more → 404; a past lesson → 409; an individual lesson → 404.
    await rejects(mock.api.studentStudy.cancelLessonSignup("les_open_mine"), "lessonNotFound", 404);
    const closed = await rejects(mock.api.studentStudy.cancelLessonSignup("les_open_past"), "cancelClosed", 409);
    assert.equal(closed.message, "Занятие уже началось — отменить запись нельзя.");
    await rejects(mock.api.studentStudy.cancelLessonSignup("les_ilya_tomorrow"), "lessonNotFound", 404);
  });

  it("does not cancel a sign-up with work in it: a result or a hand-in would go with it (23.12.2026)", async () => {
    const mock = await signedIn("ilya@example.com");
    const participant = mock.ctx.q.participantOf("les_open_mine", "usr_ilya");
    assert.ok(participant);
    const number = mock.ctx.q.numbersOfTopic("top_linear")[0];
    assert.ok(number);
    const item = mock.store.lessonItems.insert({
      ...mock.store.lessonItems.all()[0]!,
      id: "li_worked",
      participantId: participant.id,
      homeworkNumberId: number.id,
      result: "PARTIAL",
    });
    const events = recordEvents(mock);
    const marked = await rejects(mock.api.studentStudy.cancelLessonSignup("les_open_mine"), "cancelHasWork", 409);
    assert.equal(marked.message, "На этом занятии уже есть твои решения — отменить запись нельзя.");

    // No result, but a solution was handed in: the lesson opens 5 minutes before its start.
    mock.store.lessonItems.update(item.id, { result: null });
    const [template] = mock.store.submissions.all();
    assert.ok(template);
    mock.store.submissions.insert({ ...template, id: "sub_worked", itemId: item.id, status: "DONE", activeSlot: null });
    await rejects(mock.api.studentStudy.cancelLessonSignup("les_open_mine"), "cancelHasWork", 409);
    assert.ok(mock.ctx.q.participantOf("les_open_mine", "usr_ilya"), "nothing was deleted");
    assert.deepEqual(events, []);

    // A set without work goes with the sign-up, as before.
    mock.store.submissions.delete("sub_worked");
    await mock.api.studentStudy.cancelLessonSignup("les_open_mine");
    assert.equal(mock.ctx.q.participantOf("les_open_mine", "usr_ilya"), undefined);
  });

  it("shares one bucket of 30 calls a minute between the sign-up and its cancel", async () => {
    const mock = await signedIn("ilya@example.com");
    for (let call = 0; call < 15; call += 1) {
      await mock.api.studentStudy.signUpForLesson("les_open_avail");
      await mock.api.studentStudy.cancelLessonSignup("les_open_avail");
    }
    await rejects(mock.api.studentStudy.signUpForLesson("les_open_avail"), "rateLimited", 429);
  });
});

describe("studentStudy.requestToJoinLesson / withdrawJoinRequest", () => {
  it("asks to join a running lesson: a PENDING request the «Урок» tab shows, then withdraws it", async () => {
    const mock = await signedIn("ilya@example.com");
    const events = recordEvents(mock);

    await mock.api.studentStudy.requestToJoinLesson("les_live");
    const request = mock.ctx.q.joinRequestOf("les_live", "usr_ilya");
    assert.deepEqual([request?.status, request?.createdAt, request?.decidedAt], ["PENDING", TEST_T0, null]);
    assert.equal((await row(mock, "les_live"))?.signup, "requested");
    assert.deepEqual((await mock.api.studentWork.getLiveLesson()).pendingJoinRequest, {
      lessonId: "les_live",
      title: "Открытое занятие · Логарифмические уравнения",
      startsAt: mock.store.lessons.get("les_live")!.startsAt,
    });
    assert.deepEqual(events.map((event) => event.kind), ["schedule-changed", "lesson-activity"]);

    // Asking again while it waits changes nothing.
    await mock.api.studentStudy.requestToJoinLesson("les_live");
    assert.equal(mock.ctx.q.joinRequests("les_live").filter((entry) => entry.studentId === "usr_ilya").length, 1);
    assert.equal(events.length, 2);

    await mock.api.studentStudy.withdrawJoinRequest("les_live");
    assert.equal(mock.ctx.q.joinRequestOf("les_live", "usr_ilya"), undefined);
    assert.equal((await row(mock, "les_live"))?.signup, "request");
    assert.equal((await mock.api.studentWork.getLiveLesson()).pendingJoinRequest, null);

    const gone = await rejects(mock.api.studentStudy.withdrawJoinRequest("les_live"), "withdrawNotFound", 409);
    assert.equal(gone.message, "Просьбу уже рассмотрели или отозвали.");
    // A missing or not open lesson is the same answer.
    await rejects(mock.api.studentStudy.withdrawJoinRequest("les_missing"), "withdrawNotFound", 409);
    await rejects(mock.api.studentStudy.withdrawJoinRequest("les_ilya_tomorrow"), "withdrawNotFound", 409);
  });

  it("refuses after a decline, before the start, after the end and when no seats are left", async () => {
    const egor = await signedIn("egor@example.com");
    const declined = await rejects(egor.api.studentStudy.requestToJoinLesson("les_live"), "joinDeclined", 409);
    assert.equal(declined.message, "Учитель уже отказал тебе на этом занятии.");
    // A declined request cannot be withdrawn either.
    await rejects(egor.api.studentStudy.withdrawJoinRequest("les_live"), "withdrawNotFound", 409);

    const ilya = await signedIn("ilya@example.com");
    // Before the start the student signs up instead.
    await rejects(ilya.api.studentStudy.requestToJoinLesson("les_open_avail"), "joinClosed", 409);
    assert.equal((await rejects(ilya.api.studentStudy.requestToJoinLesson("les_open_closed"), "joinClosed", 409)).message, "Попроситься уже нельзя: занятие завершилось.");
    await rejects(ilya.api.studentStudy.requestToJoinLesson("les_ilya_tomorrow"), "lessonNotFound", 404);

    ilya.store.lessons.update("les_live", { capacity: 3 });
    assert.equal((await rejects(ilya.api.studentStudy.requestToJoinLesson("les_live"), "lessonFull", 409)).message, "Свободных мест не осталось.");
  });

  it("lets a student removed after an approval ask again, and a participant gets success without a request", async () => {
    const ilya = await signedIn("ilya@example.com");
    ilya.store.joinRequests.insert({ id: "ljr_test", lessonId: "les_live", studentId: "usr_ilya", status: "APPROVED", createdAt: TEST_T0, decidedAt: TEST_T0 });
    await ilya.api.studentStudy.requestToJoinLesson("les_live");
    assert.equal(ilya.store.joinRequests.get("ljr_test")?.status, "PENDING");

    const polina = await signedIn("polina@example.com");
    await polina.api.studentStudy.requestToJoinLesson("les_live");
    assert.equal(polina.ctx.q.joinRequestOf("les_live", "usr_polina"), undefined);
  });

  it("drops the pending state of the «Урок» tab when the lesson closes or is finished early", async () => {
    const maria = await signedIn("maria@example.com");
    assert.deepEqual((await maria.api.studentWork.getLiveLesson()).pendingJoinRequest?.lessonId, "les_live");

    maria.store.lessons.update("les_live", { finishedAt: TEST_T0 });
    assert.equal((await maria.api.studentWork.getLiveLesson()).pendingJoinRequest, null);

    const later = await signedIn("maria@example.com");
    // `les_live` closes 20 minutes after its end (start −25 min, 90 min long).
    later.clock.advance(85 * MINUTE_MS - 1);
    assert.equal((await later.api.studentWork.getLiveLesson()).pendingJoinRequest?.lessonId, "les_live");
    later.clock.advance(1);
    assert.equal((await later.api.studentWork.getLiveLesson()).pendingJoinRequest, null);
  });
});

describe("studentWork.downloadHomeworkPdf", () => {
  it("downloads the tasks of an own homework as a PDF or its print version", async () => {
    const mock = await signedIn("ilya@example.com");
    const pdf = await mock.api.studentWork.downloadHomeworkPdf("hw_ilya_multi");
    // «ДЗ 2 · Квадратные функции, … — до 20 ноября.pdf» (93-sync-student §2.10, M8).
    assert.match(pdf.fileName, /^ДЗ \d+ · .+ — до .+\.pdf$/);
    assert.ok(pdf.uri.length > 0);
    const html = await mock.api.studentWork.downloadHomeworkPdf("hw_ilya_multi", { format: "html" });
    assert.match(html.fileName, /\.html$/);
  });

  it("answers 404 for a foreign or missing homework and for one without numbers; staff is refused", async () => {
    const mock = await signedIn("ilya@example.com");
    for (const id of ["hw_maria_done1", "hw_missing"]) await rejects(mock.api.studentWork.downloadHomeworkPdf(id), "homeworkNotFound", 404);
    for (const link of mock.store.homeworkNumbers.by("assignmentId", "hw_ilya_today")) mock.store.homeworkNumbers.delete(link.id);
    await rejects(mock.api.studentWork.downloadHomeworkPdf("hw_ilya_today"), "homeworkNotFound", 404);

    const teacher = await signedIn("teacher@example.com");
    await rejects(teacher.api.studentWork.downloadHomeworkPdf("hw_ilya_multi"), "unauthorized", 403);
  });
});

describe("studentWork.startHomeworkCheck during a teacher's AI edit", () => {
  it("answers 409 editInProgress for 3 minutes after the edit was requested", async () => {
    const mock = await signedIn("ilya@example.com");
    // `hw_ilya_today` has one attached photo.
    mock.store.homeworks.update("hw_ilya_today", { aiEdit: { status: "pending", requestedAt: TEST_T0, instruction: "добавь номер", topicIds: [] } });
    const error = await rejects(mock.api.studentWork.startHomeworkCheck("hw_ilya_today"), "editInProgress", 409);
    assert.equal(error.message, "Учитель прямо сейчас меняет это ДЗ. Обнови страницу через минуту и запусти проверку снова.");
    assert.equal(mock.ctx.q.homeworkChecks("hw_ilya_today").filter((check) => check.createdAt === TEST_T0).length, 0);

    mock.clock.advance(3 * MINUTE_MS);
    assert.equal((await mock.api.studentWork.startHomeworkCheck("hw_ilya_today")).check.status, "PENDING");
  });
});
