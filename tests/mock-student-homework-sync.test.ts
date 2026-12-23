// `studentWork` on the mock store — the December sync (docs/spec/93-sync-student.md §3.4 M1 – M5, M8, M10;
// 94 R1, R10): mistakes counts, the topic files of a number, the homework PDF name, the cancelled homework, and
// the lesson tab's new fields (leaders, topics, the join request's start, the open board).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import { homeworkPdfFileNames } from "../src/domain/homework-pdf-name";
import { HOUR_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { DEVICE_ZONE } from "../src/domain/time-zone";
import { USER } from "../src/mock/fixtures/ids";
import type { RealtimeEventInput } from "../src/mock/rules/realtime";
import { createTestMock, type TestMock } from "../src/mock/testing";

async function signedIn(login: string): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn(login);
  return mock;
}

async function rejectsWith(promise: Promise<unknown>, code: string, status: number): Promise<void> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, `expected ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    return;
  }
  throw new assert.AssertionError({ message: `expected a rejection with "${code}"` });
}

describe("homework: mistakes (M4)", () => {
  it("counts the YELLOW numbers as mistakes, inside the solved count", async () => {
    const mock = await signedIn("ilya@example.com");
    const list = await mock.api.studentWork.listHomeworks();
    for (const homework of list.assignments) {
      const statuses = homework.numbers.map((number) => number.status);
      assert.equal(homework.mistakesCount, statuses.filter((status) => status === "YELLOW").length, homework.id);
      assert.equal(homework.solvedCount, statuses.filter((status) => status === "GREEN" || status === "YELLOW").length, homework.id);
      assert.ok(homework.mistakesCount <= homework.solvedCount, homework.id);
    }
    // F2: an active homework with two numbers closed with mistakes.
    const soon = list.assignments.find((homework) => homework.id === "hw_ilya_soon");
    assert.equal(soon?.mistakesCount, 2);
    const detail = await mock.api.studentWork.getHomework("hw_ilya_soon");
    assert.equal(detail.assignment.mistakesCount, 2);
  });
});

describe("homework: topic files of a number (M5)", () => {
  it("carries the tasks file and the theory file of each number's topic", async () => {
    const mock = await signedIn("ilya@example.com");
    const multi = await mock.api.studentWork.getHomework("hw_ilya_multi");
    const byNumber = new Map(multi.assignment.numbers.map((number) => [number.number, number] as const));
    // F4: both topics of the two-topic homework have a theory file.
    for (const number of multi.assignment.numbers) assert.notEqual(number.topicTheoryFile, null, number.number);
    // F3: 310 has no statement and its topic (derivative) no tasks PDF → no «Условие — в PDF» line.
    assert.equal(byNumber.get("310")?.conditionLatex, null);
    assert.equal(byNumber.get("310")?.topicTasksFile, null);
    assert.notEqual(byNumber.get("220")?.topicTasksFile, null);

    // F3: 124 has no statement, its topic (linear) has a tasks PDF.
    const overdue = await mock.api.studentWork.getHomework("hw_ilya_overdue");
    const blank = overdue.assignment.numbers.find((number) => number.number === "124");
    assert.equal(blank?.conditionLatex, null);
    const file = blank?.topicTasksFile;
    assert.ok(file && file.id.length > 0 && file.originalName.length > 0);
    // A file reference, never a URL.
    assert.equal(JSON.stringify(overdue).includes("http"), false);
  });
});

describe("homework: PDF file name (M8, §2.10)", () => {
  it("is the site's utf8 name: the label with its topics and the deadline day of the downloader", async () => {
    const mock = await signedIn("ilya@example.com");
    const pdf = await mock.api.studentWork.downloadHomeworkPdf("hw_ilya_soon");
    const row = mock.store.homeworks.get("hw_ilya_soon");
    assert.ok(row?.deadlineAt);
    const expected = homeworkPdfFileNames(
      { title: "ДЗ 3 · Линейные уравнения", deadlineAt: new Date(row.deadlineAt), createdAt: new Date(row.createdAt), timeZone: DEVICE_ZONE },
      false,
    ).utf8;
    assert.equal(pdf.fileName, expected);
    assert.match(pdf.fileName, /^ДЗ 3 · Линейные уравнения — до \d{1,2} ноября\.pdf$/);
  });

  it("names the topics of a two-topic homework and keeps a teacher's own title without forbidden characters", async () => {
    const mock = await signedIn("ilya@example.com");
    const multi = await mock.api.studentWork.downloadHomeworkPdf("hw_ilya_multi");
    assert.match(multi.fileName, /^ДЗ \d+ · Квадратные функции, Производная и исследование функций — до \d{1,2} ноября\.pdf$/);
    // «Парабола: вершина и нули» — the colon is not allowed in a file name.
    const own = await mock.api.studentWork.downloadHomeworkPdf("hw_ilya_uncertain");
    assert.match(own.fileName, /^Парабола вершина и нули · Квадратные функции — до \d{1,2} ноября\.pdf$/);
  });

  it("is Russian in an English session too, and the print version ends in .html", async () => {
    const mock = await signedIn("ilya@example.com");
    mock.setLocale("en");
    const html = await mock.api.studentWork.downloadHomeworkPdf("hw_ilya_soon", { format: "html" });
    assert.match(html.fileName, /^ДЗ 3 · Линейные уравнения — до \d{1,2} ноября\.html$/);
  });
});

describe("homework: cancelled (M10)", () => {
  it("answers 404 homeworkNotFound for a homework that no longer exists", async () => {
    const mock = await signedIn("ilya@example.com");
    assert.equal(mock.store.homeworks.has("hw_ilya_cancelled"), false);
    await rejectsWith(mock.api.studentWork.getHomework("hw_ilya_cancelled"), "homeworkNotFound", 404);
    await rejectsWith(mock.api.studentWork.downloadHomeworkPdf("hw_ilya_cancelled"), "homeworkNotFound", 404);
    // The notification that points to it exists (F9): the app lands on the list with the «gone» notice.
    const notifications = await mock.api.shell.listNotifications();
    assert.ok(notifications.notifications.some((item) => item.href === "/student/homeworks/hw_ilya_cancelled"));
  });

  it("answers 404 for another student's homework", async () => {
    const mock = await signedIn("polina@example.com");
    await rejectsWith(mock.api.studentWork.getHomework("hw_ilya_soon"), "homeworkNotFound", 404);
  });
});

describe("lesson tab: leaders, topics, join request (M1 – M3)", () => {
  it("lists the leaders of the active lesson: the primary teacher, then the co-leaders", async () => {
    const mock = await signedIn("polina@example.com");
    const live = await mock.api.studentWork.getLiveLesson();
    assert.equal(live.active?.lessonId, "les_live");
    assert.deepEqual(live.active?.teacherNames, ["Анна Петрова", "Игорь Соколов"]);
  });

  it("never names a developer who is the primary leader", async () => {
    const mock = await signedIn("polina@example.com");
    mock.store.lessons.update("les_live", { teacherId: USER.dev });
    const live = await mock.api.studentWork.getLiveLesson();
    assert.deepEqual(live.active?.teacherNames, ["Игорь Соколов"]);
  });

  it("sends the topic titles of the upcoming lesson, never its numbers", async () => {
    const mock = await signedIn("polina@example.com");
    const live = await mock.api.studentWork.getLiveLesson();
    assert.equal(live.upcoming?.lessonId, "les_tomorrow_group");
    assert.deepEqual(live.upcoming?.topicTitles, ["Системы уравнений", "Линейные уравнения"]);
    assert.deepEqual(live.upcoming?.teacherNames, ["Анна Петрова"]);
    assert.deepEqual(Object.keys(live.upcoming ?? {}).sort(), ["autoTitle", "durationMinutes", "lessonId", "nameNearTime", "startsAt", "teacherNames", "title", "topicTitles"]);
  });

  it("gives the start of the lesson a join request waits for", async () => {
    const mock = await signedIn("maria@example.com");
    const live = await mock.api.studentWork.getLiveLesson();
    const lesson = mock.store.lessons.get("les_live");
    assert.ok(lesson?.startsAt);
    assert.deepEqual(live.pendingJoinRequest, { lessonId: "les_live", title: live.pendingJoinRequest?.title, startsAt: lesson.startsAt });
    assert.ok((live.pendingJoinRequest?.title ?? "").length > 0);
    assert.equal(live.active, null);
  });
});

describe("lesson tab: the open board (R10)", () => {
  it("is the lesson under way whose board is open", async () => {
    const mock = await signedIn("polina@example.com");
    const live = await mock.api.studentWork.getLiveLesson();
    assert.equal(live.openBoardLessonId, "les_live");
  });

  it("opens 30 minutes before the start, with no lesson active yet", async () => {
    const mock = await signedIn("dasha@example.com");
    const live = await mock.api.studentWork.getLiveLesson();
    assert.equal(live.active, null);
    assert.equal(live.upcoming?.lessonId, "les_dasha_soon");
    assert.equal(live.openBoardLessonId, "les_dasha_soon");
  });

  it("stays open an hour after the end, then closes", async () => {
    const mock = await signedIn("dasha@example.com");
    // `les_dasha_soon` starts 10 minutes after the seed and lasts 30 minutes.
    mock.clock.advance(10 * MINUTE_MS + 30 * MINUTE_MS + 50 * MINUTE_MS);
    const late = await mock.api.studentWork.getLiveLesson();
    assert.equal(late.active, null);
    assert.equal(late.openBoardLessonId, "les_dasha_soon");
    mock.clock.advance(20 * MINUTE_MS);
    const closed = await mock.api.studentWork.getLiveLesson();
    assert.notEqual(closed.openBoardLessonId, "les_dasha_soon");
  });

  it("is null without a lesson near", async () => {
    const mock = await signedIn("ilya@example.com");
    const live = await mock.api.studentWork.getLiveLesson();
    assert.equal(live.openBoardLessonId, null);
    // Ilya's lesson tomorrow: its board opens half an hour before the start.
    const tomorrow = mock.store.lessons.get("les_ilya_tomorrow");
    assert.ok(tomorrow?.startsAt);
    mock.clock.advance(Date.parse(tomorrow.startsAt) - Date.parse(live.serverNow) - 29 * MINUTE_MS);
    const before = await mock.api.studentWork.getLiveLesson();
    assert.equal(before.openBoardLessonId, "les_ilya_tomorrow");
    assert.ok(Date.parse(before.serverNow) < Date.parse(tomorrow.startsAt) - HOUR_MS / 4);
  });
});

describe("lesson: the end reaches every participant (R-RT2)", () => {
  it("the lazy finalisation publishes `lesson-activity` with each participant's id", async () => {
    const mock = await signedIn("polina@example.com");
    const lesson = mock.store.lessons.get("les_live");
    assert.ok(lesson?.startsAt);
    // `les_live` closes 20 minutes after its scheduled end; the next read of the tab finalises it.
    const closesAt = Date.parse(lesson.startsAt) + lesson.durationMinutes * MINUTE_MS + 20 * MINUTE_MS;
    const first = await mock.api.studentWork.getLiveLesson();
    const events: RealtimeEventInput[] = [];
    const realtime = mock.ctx.realtime as { publish(event: RealtimeEventInput): void };
    const publish = realtime.publish.bind(realtime);
    realtime.publish = (event) => {
      events.push(event);
      publish(event);
    };
    mock.clock.advance(closesAt - Date.parse(first.serverNow) + MINUTE_MS);
    const after = await mock.api.studentWork.getLiveLesson();
    assert.equal(after.active, null);

    const participants = mock.store.participants.by("lessonId", "les_live").map((participant) => participant.studentId).sort();
    const activity = events.filter((event) => event.kind === "lesson-activity" && event.lessonId === "les_live");
    // The finalisation: one event for the leader's screens (no student), then one per participant. (A check
    // that finished while the clock ran publishes its own event before it.)
    const leaderIndex = activity.findIndex((event) => event.kind === "lesson-activity" && event.studentId === undefined);
    assert.ok(leaderIndex >= 0);
    const students = activity
      .slice(leaderIndex + 1)
      .flatMap((event) => (event.kind === "lesson-activity" && event.studentId ? [event.studentId] : []))
      .sort();
    assert.deepEqual(students, participants);
  });
});
