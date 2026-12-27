// «Учитель проверил ДЗ» (docs/spec/100-sync-staff.md §3.5, 100-sync-contract.md §7.4; `ctx.notify.homeworkReviewed`): one row a homework, only of
// marks a teacher has made in it after what was sent. And «сдано, ждёт проверки» as one figure for everybody who counts it (100 R22, O8).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PhotoUpload, RealtimeEvent } from "../src/api/types";
import { homeworkWait } from "../src/domain/homework-wait";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { CONSENT_VERSION } from "../src/lib/legal/documents/consent";
import { TOPIC, USER, numberId } from "../src/mock/fixtures/ids";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";
import { homeworkRowState } from "../src/screens/student/work/logic";
import { homeworkWaits, isAssignmentCompleted } from "../src/screens/teacher/card/review-logic";

const T0 = Date.parse(TEST_T0);
const ANNA = "teacher@example.com";
const IGOR = "teacher2@example.com";
const DEV = "dev@example.com";
const LEV = "lev@example.com";
const ARTEM = "artem@example.com";
const SENT = "hw_orphan_sent";
const rowId = (assignmentId: string) => `homework-reviewed:${assignmentId}`;
const photo = (name: string): PhotoUpload => ({ uri: `file:///${name}`, name, mimeType: "image/jpeg", size: 200_000 });

const fixtures = () => createTestMock({ consents: "fixtures" });
const row = (mock: TestMock, assignmentId: string) => mock.store.notifications.get(rowId(assignmentId));

async function settle(turns = 20): Promise<void> {
  for (let index = 0; index < turns; index += 1) await Promise.resolve();
}

describe("«Учитель проверил ДЗ»", () => {
  it("one row a homework: every new mark renews it, unread; the same mark again rings no bell; it opens the homework", async () => {
    const mock = fixtures();
    await mock.signIn(IGOR);
    const events: RealtimeEvent[] = [];
    mock.api.shell.subscribeRealtime((event) => events.push(event));
    await settle();
    const mark = (label: string, status: "GREEN" | "YELLOW" | "RED" | null) => mock.api.teacherStudents.setNumberStatus(USER.orphan, numberId(label), status, { assignmentId: SENT, photosSeenAt: TEST_T0 } as never);

    await mark("204", "GREEN");
    const first = row(mock, SENT)!;
    assert.deepEqual([first.userId, first.href, first.readAt, first.createdAt], [USER.orphan, `/student/homeworks/${SENT}`, null, TEST_T0]);
    assert.deepEqual([first.params?.solved, first.params?.mistakes, first.params?.unsolved], [1, 0, 0]);
    assert.match(first.body!, /решено/);

    mock.store.notifications.update(rowId(SENT), { readAt: TEST_T0 });
    mock.clock.advance(HOUR_MS);
    await settle();
    events.length = 0;
    await mark("204", "GREEN");
    await settle();
    assert.equal(row(mock, SENT)!.readAt, TEST_T0, "the same mark: nothing new to say");

    await mark("207", "RED");
    const second = row(mock, SENT)!;
    assert.deepEqual([second.readAt, second.createdAt, second.params?.solved, second.params?.unsolved], [null, new Date(T0 + HOUR_MS).toISOString(), 1, 1]);
    assert.equal(mock.store.notifications.filter((entry) => entry.id === rowId(SENT)).length, 1);

    // Every mark taken off again: there is nothing to say.
    await mark("204", null);
    await mark("207", null);
    assert.equal(row(mock, SENT), undefined);
  });

  it("says it in the reader's language and leads him to the homework; a pupil only", async () => {
    const mock = createTestMock({ consents: "fixtures", locale: "en" });
    await mock.signIn(LEV);
    const { notifications } = await mock.api.shell.listNotifications();
    const said = notifications.find((entry) => entry.type === "homework-reviewed")!;
    assert.equal(/[а-яё]/i.test(said.title), false);
    assert.deepEqual(said.target, { screen: "student.homework", assignmentId: "hw_orphan_checked" });
    assert.equal(said.readAt, null);
  });

  it("a mark made before anything was sent makes no row; one made without a homework finds every homework with the number that was sent", async () => {
    const mock = fixtures();
    await mock.signIn(IGOR);
    // Nothing is attached to «hw_orphan_1».
    await mock.api.teacherStudents.setNumberStatus(USER.orphan, numberId("112"), "GREEN");
    assert.equal(row(mock, "hw_orphan_1"), undefined);
    await mock.api.teacherStudents.setNumberStatus(USER.orphan, numberId("301"), "YELLOW");
    assert.deepEqual([row(mock, "hw_orphan_late")?.params?.mistakes, row(mock, SENT)], [1, undefined]);
  });

  it("goes with the homework when it is cancelled, and with the pupil", async () => {
    const mock = fixtures();
    await mock.signIn(DEV);
    assert.ok(row(mock, "hw_orphan_checked"));
    await mock.api.teacherStudents.cancelHomework("hw_orphan_checked");
    assert.equal(row(mock, "hw_orphan_checked"), undefined);
  });
});

describe("«сдано, ждёт проверки»: sent in time is overdue nowhere", () => {
  it("the pupil: his homework waits until a teacher marks it, and waits again after a new photo", async () => {
    const mock = fixtures();
    await mock.signIn(LEV);
    const state = async (id: string) => {
      const entry = (await mock.api.studentWork.listHomeworks()).assignments.find((homework) => homework.id === id)!;
      const deadlines = (await mock.api.studentStudy.getHomeworkDeadlines()).items.find((homework) => homework.id === id)!;
      assert.equal(deadlines.handedIn, entry.handedIn, "both lists say one thing");
      return [entry.handedIn, entry.photosReviewed, entry.photosCount];
    };
    assert.deepEqual(await state(SENT), [true, false, 25]);
    assert.deepEqual(await state("hw_orphan_late"), [false, false, 1]);
    assert.deepEqual(await state("hw_orphan_checked"), [false, true, 2]);
    assert.deepEqual(await state("hw_orphan_1"), [false, false, 0]);

    mock.clock.advance(MINUTE_MS);
    await mock.api.studentWork.uploadHomeworkPhotos("hw_orphan_checked", [photo("again.jpg")]);
    assert.deepEqual(await state("hw_orphan_checked"), [true, false, 3]);

    // 30 photos of a homework, whatever the limit of one check in the panel is.
    await mock.api.studentWork.uploadHomeworkPhotos(SENT, ["1", "2", "3", "4", "5"].map((name) => photo(`${name}.jpg`)));
    assert.deepEqual(await state(SENT), [true, false, 30]);
    await assert.rejects(mock.api.studentWork.uploadHomeworkPhotos(SENT, [photo("31.jpg")]), (error: { message?: string }) => /не больше 30 фото/.test(error.message ?? ""));
  });

  it("the teacher: one N on the overview, on the card and in «Об ученике» — and it is not in the risk list of the statistics", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    const { attention } = await api.getTeacherHome({ students: "all" });
    const item = attention.find((entry) => entry.kind === "student" && entry.id === USER.artem);
    assert.ok(item?.kind === "student");
    const { assignments } = await api.getStudentHomeworks(USER.artem);
    const sent = assignments.find((entry) => entry.id === "hw_artem_sent")!;
    assert.deepEqual([sent.handedIn, isAssignmentCompleted(sent), sent.totalNumbers - sent.solvedCount], [true, false, 3]);
    assert.equal(homeworkWaits(sent, undefined, T0).numbers, 3);
    assert.deepEqual([item.review, item.overdue], [3, null]);
    const { overview } = await api.getStudentOverview(USER.artem);
    assert.equal(JSON.stringify(overview).includes('"overdue":1'), false);

    await mock.signIn(DEV);
    const risk = (await mock.api.stats.getPlatformStatistics()).progress.attention.rows;
    assert.equal(risk.some((entry) => entry.id === USER.artem), false);
    // Лев sent it after the deadline: that is overdue for everybody.
    assert.equal(risk.find((entry) => entry.id === USER.orphan)?.attention[0]?.kind, "overdue");

    // One number is marked: the homework goes to the usual rules.
    await mock.signIn(ANNA);
    await api.setNumberStatus(USER.artem, numberId("507"), "GREEN", { assignmentId: "hw_artem_sent", photosSeenAt: TEST_T0 } as never);
    const after = (await api.getStudentHomeworks(USER.artem)).assignments.find((entry) => entry.id === "hw_artem_sent")!;
    assert.equal(after.handedIn, false);
    await mock.signIn(ARTEM);
    assert.equal((await mock.api.shell.listNotifications()).notifications[0]?.type, "homework-reviewed");
  });

  // The review of the sync 100: «Обзор» and «дз» of a pupil with the AI on said «фото не сдано» right after the bell «Учитель проверил ДЗ».
  it("with the AI on the photos a teacher has marked are reviewed in his list as well", async () => {
    const mock = fixtures();
    const row = async () => {
      await mock.signIn(ARTEM);
      const { aiMode, assignments } = await mock.api.studentWork.listHomeworks();
      const entry = assignments.find((homework) => homework.id === "hw_artem_sent")!;
      const isSent = homeworkWait({ ...entry, completed: false }, { aiChecks: aiMode !== "off", allLeftToTeacher: false, onPhone: false, running: false }, mock.ctx.now()) !== null;
      return [aiMode, homeworkRowState(entry, undefined, { aiChecks: aiMode !== "off", isSent, isOverdue: true })];
    };
    assert.deepEqual(await row(), ["on", "waits"]);
    await mock.signIn(ANNA);
    for (const [label, status] of [["507", "GREEN"], ["508", "RED"]] as const) {
      await mock.api.teacherStudents.setNumberStatus(USER.artem, numberId(label), status, { assignmentId: "hw_artem_sent", photosSeenAt: TEST_T0 } as never);
    }
    assert.deepEqual(await row(), ["on", "redo"]);
  });

  it("what was sent while somebody was against the AI stays sent when it is allowed; a photo added since is not", async () => {
    const mock = fixtures();
    const id = "hw_sasha_open";
    const sent = async () => (await mock.api.studentWork.listHomeworks()).assignments.find((homework) => homework.id === id)!.sentWithoutAi;
    await mock.signIn("sasha@example.com");
    assert.equal(await sent(), false, "nothing is attached");
    await mock.api.studentWork.uploadHomeworkPhotos(id, [photo("page.jpg")]);
    assert.equal(await sent(), true);
    mock.clock.advance(MINUTE_MS);
    await mock.api.consent.setAiConsent({ allow: true, version: CONSENT_VERSION });
    assert.deepEqual([(await mock.api.consent.getAiConsent()).mode, await sent()], ["on", true]);
    assert.equal((await mock.api.studentWork.getHomework(id)).assignment.sentWithoutAi, true, "the page says what the list says");
    mock.clock.advance(MINUTE_MS);
    await mock.api.studentWork.uploadHomeworkPhotos(id, [photo("more.jpg")]);
    assert.equal(await sent(), false);

    // With the AI on — his parent was against it once, long before the photo — and before anybody has answered, attached photos are his to hand in.
    await mock.signIn("ilya@example.com");
    const open = (await mock.api.studentWork.listHomeworks()).assignments.find((homework) => homework.solvedCount < homework.totalNumbers)!;
    await mock.api.studentWork.uploadHomeworkPhotos(open.id, [photo("ilya.jpg")]);
    assert.equal((await mock.api.studentWork.getHomework(open.id)).assignment.sentWithoutAi, false);
    await mock.signIn("kirill@example.com");
    await mock.api.studentWork.uploadHomeworkPhotos("hw_kirill_overdue1", [photo("kirill.jpg")]);
    assert.equal((await mock.api.studentWork.getHomework("hw_kirill_overdue1")).assignment.sentWithoutAi, false);
  });

  it("a homework without a deadline waits, too; a new deadline changes nothing about when it was sent", async () => {
    const mock = createTestMock();
    mock.store.homeworks.update("hw_artem_sent", { deadlineAt: null });
    assert.equal(mock.ctx.q.isHandedIn("hw_artem_sent"), true);
    mock.store.homeworks.update("hw_artem_sent", { deadlineAt: new Date(T0 - 3 * DAY_MS).toISOString() });
    assert.equal(mock.ctx.q.isHandedIn("hw_artem_sent"), false);
    assert.equal(mock.store.homeworks.get("hw_artem_sent")!.topicId, TOPIC.word);
  });
});
