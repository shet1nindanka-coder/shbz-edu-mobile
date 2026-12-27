// «Ученик прислал решение ДЗ» on the mock store (docs/spec/98-sync-contract.md R22–R24, 99 §5.2): the scenarios of the site's
// `tests/homework-submission-notify.integration.ts`, except its race of two writes — the mock writes in one thread — and
// the facts of the seeded rows. The pure rules are in tests/domain-homework-submission-notice.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PhotoUpload, SolutionVerdict } from "../src/api/types";
import { DAY_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { HOMEWORK_SUBMITTED_TYPE, homeworkNoticeId } from "../src/mock/rules/homework-notice";
import type { RealtimeEventInput } from "../src/mock/rules/realtime";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const TOPIC = "top_quadratic";

/** A mock whose bells are empty: each scenario counts only its own rows. */
function quiet(): TestMock {
  const mock = createTestMock();
  for (const row of mock.store.notifications.all()) mock.store.notifications.delete(row.id);
  return mock;
}

/** Issues three unmarked numbers of one topic; the news of the homework itself goes to the student and is not counted. */
function issue(mock: TestMock, studentId: string, issuedBy: string | null = "usr_anna", title: string | null = null): string {
  const homeworkNumberIds = mock.store.numbers.by("topicId", TOPIC).slice(0, 3).map((row) => row.id);
  for (const homeworkNumberId of homeworkNumberIds) {
    const status = mock.ctx.q.status(studentId, homeworkNumberId);
    if (status) mock.store.statuses.delete(status.id);
  }
  // The same homework twice within minutes is a repeat of the same button.
  mock.clock.advance(20 * MINUTE_MS);
  const issuer = issuedBy === null ? undefined : mock.store.users.get(issuedBy)!;
  const result = mock.ctx.homework.issue({ studentId, issuedBy: issuer, topicId: TOPIC, homeworkNumberIds, deadlineAt: new Date(T0 + 6 * DAY_MS), title });
  assert.ok(result.ok);
  return result.assignmentId;
}

let photoCount = 0;
function attach(mock: TestMock, assignmentId: string, count = 1): string[] {
  return Array.from({ length: count }, () => {
    photoCount += 1;
    const id = `hwp_test_${photoCount}`;
    mock.store.homeworkPhotos.insert({ id, assignmentId, fileId: `file_test_${photoCount}`, createdAt: mock.ctx.nowIso() });
    return id;
  });
}

/** An AI check has finished: the photos went into its history, the numbers have verdicts; null — a number was not on these photos. */
function check(mock: TestMock, assignmentId: string, verdicts: (SolutionVerdict | null)[]): void {
  mock.clock.advance(MINUTE_MS);
  for (const photo of mock.store.homeworkPhotos.by("assignmentId", assignmentId)) mock.store.homeworkPhotos.delete(photo.id);
  const at = mock.ctx.nowIso();
  const { id } = mock.store.homeworkChecks.insert({ id: mock.store.nextId("chk"), assignmentId, status: "DONE", activeSlot: null, modelUsed: "mock", error: null, createdAt: at, checkedAt: at });
  mock.store.numbers
    .by("topicId", TOPIC)
    .slice(0, 3)
    .forEach((number, index) => {
      const verdict = verdicts[index];
      if (!verdict) return;
      mock.store.homeworkCheckResults.insert({
        id: mock.store.nextId("chr"),
        checkId: id,
        homeworkNumberId: number.id,
        verdict,
        recognizedAnswer: null,
        comment: null,
        confidence: null,
        copySuspected: false,
        copyReason: null,
        errorKind: null,
        errorNote: null,
        injectionSuspected: false,
        injectionNote: null,
      });
    });
}

const bell = (mock: TestMock, userId: string) => mock.ctx.notify.list(userId, mock.store.users.get(userId)!.role);
const rowOf = (mock: TestMock, assignmentId: string, userId = "usr_anna") => bell(mock, userId).notifications.find((row) => row.href?.endsWith(assignmentId));

/** Whose bell was told to read itself again. */
function bellsRungBy(mock: TestMock, action: () => void): string[] {
  const realtime = mock.ctx.realtime as { publish(event: RealtimeEventInput): void };
  const publish = realtime.publish;
  const users: string[] = [];
  realtime.publish = (event) => {
    if (event.kind === "notifications-changed") users.push(event.userId);
    publish.call(realtime, event);
  };
  try {
    action();
  } finally {
    realtime.publish = publish;
  }
  return users.sort();
}

const sent = (mock: TestMock, id: string) => bellsRungBy(mock, () => mock.ctx.notify.homeworkSubmitted(id, "sent"));
const checked = (mock: TestMock, id: string) => bellsRungBy(mock, () => mock.ctx.notify.homeworkSubmitted(id, "checked"));
const removed = (mock: TestMock, id: string) => bellsRungBy(mock, () => mock.ctx.notify.homeworkSubmitted(id, "removed"));
const prune = (mock: TestMock) => bellsRungBy(mock, () => mock.ctx.notify.pruneHomeworkSubmitted());

describe("homework-submitted: who is told and what the row says", () => {
  it("goes to the teacher who issued it, with a link to the card of the homework; nobody else", () => {
    const mock = quiet();
    issue(mock, "usr_orphan");
    const id = issue(mock, "usr_orphan");
    attach(mock, id, 3);

    assert.deepEqual(sent(mock, id), ["usr_anna"]);

    const { notifications, unreadCount } = bell(mock, "usr_anna");
    assert.equal(unreadCount, 1);
    assert.equal(notifications[0]!.title, "Лев Без-Учителя прислал решение");
    // The third homework of the topic (one is of the fixtures): the same number as on its card.
    assert.equal(notifications[0]!.body, `ДЗ 3 · ${mock.store.topics.get(TOPIC)!.title} · 3 фото ждут проверки`);
    assert.equal(notifications[0]!.href, `/teacher/students/usr_orphan/review#homework-${id}`);
    assert.deepEqual(notifications[0]!.target, { screen: "teacher.student.review", studentId: "usr_orphan", assignmentId: id });
    assert.deepEqual([bell(mock, "usr_igor").notifications.length, bell(mock, "usr_dev").notifications.length], [0, 0]);
    // The text follows the reader's language; the stored snapshot is Russian.
    mock.setLocale("en");
    assert.match(rowOf(mock, id)!.body ?? "", /3 photos/);
    assert.match(mock.store.notifications.get(homeworkNoticeId(id, "usr_anna"))!.body ?? "", /3 фото/);
  });

  it("a new photo raises the same row: one, unread again and on top", () => {
    const mock = quiet();
    const id = issue(mock, "usr_maria");
    attach(mock, id);
    sent(mock, id);
    mock.ctx.notify.markRead("usr_anna", rowOf(mock, id)!.id);
    const later = issue(mock, "usr_egor");
    attach(mock, later);
    sent(mock, later);
    assert.equal(bell(mock, "usr_anna").notifications[0]!.id, homeworkNoticeId(later, "usr_anna"));

    mock.clock.advance(MINUTE_MS);
    attach(mock, id);
    sent(mock, id);
    const { notifications } = bell(mock, "usr_anna");
    assert.deepEqual([notifications[0]!.id, notifications[0]!.readAt], [homeworkNoticeId(id, "usr_anna"), null]);
    assert.match(notifications[0]!.body ?? "", /2 фото ждут проверки$/);
    assert.equal(notifications.length, 2);
  });

  it("the AI check adds its summary; a row already read is raised only when the teacher has to decide", () => {
    const mock = quiet();
    const id = issue(mock, "usr_orphan");
    attach(mock, id);
    sent(mock, id);
    mock.ctx.notify.markRead("usr_anna", rowOf(mock, id)!.id);
    const read = rowOf(mock, id)!;

    check(mock, id, ["CORRECT", "CORRECT", "INCORRECT"]);
    checked(mock, id);
    const calm = rowOf(mock, id)!;
    assert.match(calm.body ?? "", /автопроверка: верно — 2, неверно — 1$/);
    assert.deepEqual([calm.readAt, calm.createdAt], [read.readAt, read.createdAt]);

    attach(mock, id);
    sent(mock, id);
    mock.ctx.notify.markRead("usr_anna", calm.id);
    check(mock, id, ["CORRECT", "UNCERTAIN"]);
    checked(mock, id);
    const raised = rowOf(mock, id)!;
    // The third number was not on these photos: its previous verdict counts.
    assert.match(raised.body ?? "", /автопроверка: верно — 1, неверно — 1, вам на проверку — 1$/);
    assert.equal(raised.readAt, null);
  });

  it("a solution sent in parts keeps «вам на проверку» of the first one until the number is marked", () => {
    const mock = quiet();
    const id = issue(mock, "usr_orphan");
    const body = () => rowOf(mock, id)?.body ?? "";

    check(mock, id, ["CORRECT", "UNCERTAIN", null]);
    checked(mock, id);
    check(mock, id, [null, null, "CORRECT"]);
    checked(mock, id);
    assert.match(body(), /автопроверка: верно — 2, вам на проверку — 1$/);

    mock.clock.advance(MINUTE_MS);
    const second = mock.store.numbers.by("topicId", TOPIC)[1]!.id;
    mock.ctx.progress.write({ source: "teacher", status: "GREEN", studentId: "usr_orphan", homeworkNumberId: second, actor: mock.store.users.get("usr_anna")! });
    removed(mock, id);
    assert.match(body(), /автопроверка: верно — 2$/);

    // The photos of the next part had no number of this homework.
    check(mock, id, []);
    checked(mock, id);
    assert.match(body(), /автопроверка не нашла на фото номеров из этого ДЗ$/);
  });

  it("the student takes photos away: the figure follows, without a single photo there is no row", () => {
    const mock = quiet();
    const id = issue(mock, "usr_orphan");
    const [first, second] = attach(mock, id, 2);
    sent(mock, id);
    mock.store.homeworkPhotos.delete(first!);
    removed(mock, id);
    assert.match(rowOf(mock, id)!.body ?? "", /1 фото ждёт проверки$/);

    mock.store.homeworkPhotos.delete(second!);
    assert.deepEqual(removed(mock, id), ["usr_anna"]);
    assert.equal(rowOf(mock, id), undefined);
    // Nothing to remove any more: the bell is left alone.
    assert.deepEqual(removed(mock, id), []);
  });

  it("without an author those who starred the student learn it; the developer's own homework opens in his section", () => {
    const mock = quiet();
    const orphan = issue(mock, "usr_orphan", null);
    attach(mock, orphan);
    assert.equal(mock.store.homeworks.get(orphan)!.issuedById, null);
    assert.deepEqual(sent(mock, orphan), []);

    for (const teacherId of ["usr_anna", "usr_igor"]) mock.store.favorites.insert({ id: `fav_${teacherId}`, teacherId, studentId: "usr_orphan", createdAt: mock.ctx.nowIso() });
    assert.deepEqual(sent(mock, orphan), ["usr_anna", "usr_igor"]);

    const own = issue(mock, "usr_orphan", "usr_dev");
    attach(mock, own);
    assert.deepEqual(sent(mock, own), ["usr_dev"]);
    assert.equal(rowOf(mock, own, "usr_dev")!.href, `/developer/students/usr_orphan/review#homework-${own}`);
    assert.deepEqual(rowOf(mock, own, "usr_dev")!.target, { screen: "teacher.student.review", studentId: "usr_orphan", assignmentId: own });
  });

  it("a teacher marked a number himself: the row no longer calls to check it and does not go up", () => {
    const mock = quiet();
    const anna = mock.store.users.get("usr_anna")!;
    // No author: the row is at both who starred her, one of them marks. The second homework has the same numbers and a photo of its own.
    for (const teacherId of ["usr_anna", "usr_igor"]) mock.store.favorites.insert({ id: `fav_${teacherId}`, teacherId, studentId: "usr_orphan", createdAt: mock.ctx.nowIso() });
    const homework = issue(mock, "usr_orphan", null);
    const second = issue(mock, "usr_orphan", null);
    const [first, next] = mock.store.numbers.by("topicId", TOPIC).map((row) => row.id);
    const row = (userId: string, id = homework) => rowOf(mock, id, userId)!;
    /** Up to which photo a page opened now shows the solution. */
    const openPage = () => mock.ctx.q.homeworkPhotos(homework).at(-1)!.createdAt;
    const mark = (status: "GREEN" | null, homeworkNumberId: string, photosSeenAt: string) =>
      bellsRungBy(mock, () => {
        mock.clock.advance(MINUTE_MS);
        mock.ctx.progress.write({ source: "teacher", status, studentId: "usr_orphan", homeworkNumberId, actor: anna, references: { assignmentId: homework, photosSeenAt } });
        mock.ctx.notify.teacherMarked("usr_orphan", homeworkNumberId, anna.id);
      });

    attach(mock, homework, 3);
    attach(mock, second);
    sent(mock, homework);
    sent(mock, second);
    const sentAt = row("usr_igor").createdAt;
    const page = openPage();

    assert.deepEqual(mark("GREEN", first!, page), ["usr_anna", "usr_igor"]);
    assert.match(row("usr_anna").body ?? "", /проверено учителем$/);
    assert.match(row("usr_igor").body ?? "", /проверено учителем$/);
    // Who marked has seen the solution; the other teacher does not know of it yet.
    assert.notEqual(row("usr_anna").readAt, null);
    assert.deepEqual([row("usr_igor").readAt, row("usr_igor").createdAt], [null, sentAt]);
    // Nobody opened the card of the second homework.
    assert.match(row("usr_anna", second).body ?? "", /1 фото ждёт проверки$/);
    assert.equal(row("usr_anna", second).readAt, null);
    // The next mark in a row changes nothing: the bells are quiet.
    assert.deepEqual(mark("GREEN", next!, page), []);

    // The marks were taken off: there is something to check again, but no reason to call anew.
    mark(null, first!, page);
    mark(null, next!, page);
    assert.match(row("usr_anna").body ?? "", /3 фото ждут проверки$/);
    assert.notEqual(row("usr_anna").readAt, null);

    // The student sent one more photo while the teacher's page is the old one: his mark does not close it.
    mock.clock.advance(MINUTE_MS);
    attach(mock, homework);
    sent(mock, homework);
    mark("GREEN", first!, page);
    assert.match(row("usr_anna").body ?? "", /4 фото ждут проверки$/);
    assert.equal(row("usr_anna").readAt, null);
    mark("GREEN", next!, openPage());
    assert.match(row("usr_anna").body ?? "", /проверено учителем$/);
    assert.notEqual(row("usr_anna").readAt, null);
  });

  it("the check left two numbers to the teacher: the row is read when both are marked", () => {
    const mock = quiet();
    const anna = mock.store.users.get("usr_anna")!;
    const id = issue(mock, "usr_orphan");
    const numberIds = mock.store.numbers.by("topicId", TOPIC).map((row) => row.id);
    const mark = (homeworkNumberId: string) => {
      mock.clock.advance(MINUTE_MS);
      mock.ctx.progress.write({ source: "teacher", status: "GREEN", studentId: "usr_orphan", homeworkNumberId, actor: anna, references: { assignmentId: id } });
      mock.ctx.notify.teacherMarked("usr_orphan", homeworkNumberId, anna.id);
    };

    check(mock, id, ["UNCERTAIN", "UNCERTAIN", "CORRECT"]);
    checked(mock, id);
    mark(numberIds[0]!);
    assert.match(rowOf(mock, id)!.body ?? "", /автопроверка: верно — 1, вам на проверку — 1$/);
    assert.equal(rowOf(mock, id)!.readAt, null);
    mark(numberIds[1]!);
    assert.match(rowOf(mock, id)!.body ?? "", /автопроверка: верно — 1$/);
    assert.notEqual(rowOf(mock, id)!.readAt, null);
  });

  it("a mark makes no row: without photos and checks, without a row, of a number that is in no homework", () => {
    const mock = quiet();
    const id = issue(mock, "usr_orphan");
    const [number] = mock.store.numbers.by("topicId", TOPIC);
    const marked = () => bellsRungBy(mock, () => mock.ctx.notify.teacherMarked("usr_orphan", number!.id, "usr_anna"));
    assert.deepEqual(marked(), []);
    attach(mock, id);
    assert.deepEqual(marked(), []);
    assert.equal(rowOf(mock, id), undefined);
  });

  it("the teacher's own title stands in the row instead of «ДЗ N»", () => {
    const mock = quiet();
    const id = issue(mock, "usr_orphan", "usr_anna", "Подготовка к пробнику");
    attach(mock, id);
    sent(mock, id);
    assert.match(rowOf(mock, id)!.body ?? "", /^Подготовка к пробнику · /);
  });

  it("a homework that is gone takes its row along: cancelled, its photos expired, the student deleted", async () => {
    const mock = quiet();
    await mock.signIn("dev@example.com");
    const [cancelled, expired, kept] = [issue(mock, "usr_orphan"), issue(mock, "usr_orphan"), issue(mock, "usr_orphan")];
    for (const id of [cancelled!, expired!, kept!]) {
      attach(mock, id);
      sent(mock, id);
    }
    await mock.api.teacherStudents.cancelHomework(cancelled!);
    assert.equal(rowOf(mock, cancelled!), undefined);
    // A hand-in that came together with the cancelling does not bring the row back.
    assert.deepEqual(sent(mock, cancelled!), []);
    assert.deepEqual([rowOf(mock, cancelled!), rowOf(mock, expired!) !== undefined, rowOf(mock, kept!) !== undefined], [undefined, true, true]);
    // The rows of the others are left alone.
    assert.deepEqual(prune(mock), []);

    for (const photo of mock.store.homeworkPhotos.by("assignmentId", expired!)) mock.store.homeworkPhotos.delete(photo.id);
    assert.deepEqual(prune(mock), ["usr_anna"]);
    assert.deepEqual([rowOf(mock, expired!), rowOf(mock, kept!) !== undefined], [undefined, true]);

    await mock.api.teacherStudents.deleteStudent("usr_orphan");
    assert.equal(rowOf(mock, kept!), undefined);
  });
});

describe("homework-submitted: through the API", () => {
  const photo = (name: string): PhotoUpload => ({ uri: `file:///cache/${name}`, name, mimeType: "image/jpeg", size: 200_000 });

  it("photos raise the row, the finished check writes its result into it, a failed one says nothing", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    await mock.api.studentWork.uploadHomeworkPhotos("hw_ilya_overdue", [photo("1.jpg"), photo("2.jpg")]);
    const row = () => mock.store.notifications.get(homeworkNoticeId("hw_ilya_overdue", "usr_anna"));
    assert.deepEqual([row()!.params!.photos, row()!.readAt], [2, null]);

    mock.api.controls.set("nextCheckOutcome", { kind: "failed", errorClass: "timeout" });
    await mock.api.studentWork.startHomeworkCheck("hw_ilya_overdue");
    const before = row();
    mock.clock.advance(9000);
    assert.equal((await mock.api.studentWork.getLatestHomeworkCheck("hw_ilya_overdue")).check?.status, "FAILED");
    assert.deepEqual(row(), before);

    await mock.api.studentWork.startHomeworkCheck("hw_ilya_overdue");
    mock.clock.advance(9000);
    assert.equal((await mock.api.studentWork.getLatestHomeworkCheck("hw_ilya_overdue")).check?.status, "DONE");
    assert.equal(row()!.params!.photos, 0);
    assert.match(row()!.body ?? "", /автопроверка/);
  });

  it("a mark on the card closes the photos shown there; one sent meanwhile keeps waiting (99 O10)", async () => {
    // One backend, two people: Игорь issued hw_ilya_open, its three photos wait.
    const mock = createTestMock();
    await mock.signIn("teacher2@example.com");
    const card = async () => (await mock.api.teacherStudents.getStudentHomeworks("usr_ilya")).assignments.find((row) => row.id === "hw_ilya_open")!.photoGallery;
    const row = () => mock.store.notifications.get(homeworkNoticeId("hw_ilya_open", "usr_igor"))!;
    const opened = await card();
    assert.deepEqual([opened.pending.length, opened.newestAt, opened.reviewedAt], [3, mock.ctx.q.homeworkPhotos("hw_ilya_open").at(-1)!.createdAt, null]);
    assert.match(row().body ?? "", /3 фото ждут проверки$/);

    mock.clock.advance(MINUTE_MS);
    const seen = { assignmentId: "hw_ilya_open", photosSeenAt: opened.newestAt };
    const { statusChangedAt } = await mock.api.teacherStudents.setNumberStatus("usr_ilya", "num_302", "GREEN", seen);
    assert.deepEqual([(await card()).pending.length, (await card()).reviewedAt], [3, statusChangedAt]);
    assert.match(row().body ?? "", /проверено учителем$/);
    assert.notEqual(row().readAt, null);
    // The mark remembers what he saw; the history links the homework.
    assert.deepEqual(mock.store.progressEvents.all().at(-1)!.context, seen);

    // Илья sends one more photo; Игорь still looks at the old page.
    mock.clock.advance(MINUTE_MS);
    await mock.signIn("ilya@example.com");
    await mock.api.studentWork.uploadHomeworkPhotos("hw_ilya_open", [photo("late.jpg")]);
    // A student sees neither when the photos came nor who has looked at them.
    const own = (await mock.api.studentWork.getHomework("hw_ilya_open")).assignment.photoGallery;
    assert.equal("newestAt" in own || "reviewedAt" in own, false);
    await mock.signIn("teacher2@example.com");
    await mock.api.teacherStudents.setNumberStatus("usr_ilya", "num_305", "YELLOW", seen);
    assert.deepEqual([(await card()).pending.length, (await card()).reviewedAt], [4, null]);
    assert.match(row().body ?? "", /4 фото ждут проверки$/);
    assert.equal(row().readAt, null);
  });

  it("a homework that is somebody else's, or without the number, is left out of the mark, never refused", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher2@example.com");
    const contextAfter = async (seen: Parameters<typeof mock.api.teacherStudents.setNumberStatus>[3]) => {
      await mock.api.teacherStudents.setNumberStatus("usr_ilya", "num_302", "GREEN", seen);
      return mock.store.progressEvents.all().at(-1)!.context;
    };
    const at = "2026-11-12T10:00:00.000Z";
    assert.deepEqual(await contextAfter(undefined), {});
    assert.deepEqual(await contextAfter({ assignmentId: "hw_ilya_open", photosSeenAt: null }), { assignmentId: "hw_ilya_open" });
    assert.deepEqual(await contextAfter({ assignmentId: "hw_ilya_open", photosSeenAt: "+275760-09-13" }), { assignmentId: "hw_ilya_open" });
    // Кирилл's homework, one of Илья's without the number, one that is gone.
    for (const assignmentId of ["hw_kirill_overdue2", "hw_ilya_done", "hw_none"]) assert.deepEqual(await contextAfter({ assignmentId, photosSeenAt: at }), {});
  });

  it("the bell is the first read of a check that was running before the app started: its result comes into the row", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    const read = async () => {
      const { notifications, unreadCount } = await mock.api.shell.listNotifications();
      return { row: notifications.find((row) => row.id === homeworkNoticeId("hw_artem_running", "usr_anna"))!, unreadCount };
    };
    const before = await read();
    assert.match(before.row.body ?? "", /2 фото ждут проверки$/);
    mock.clock.advance(9000);
    // Whatever is asked next ends the check, and the row is rewritten; still one unread row of the four.
    await mock.api.shell.getMeta();
    assert.match(mock.store.notifications.get(before.row.id)!.body ?? "", /автопроверка: верно — 1, неверно — 1$/);
    const after = await read();
    assert.match(after.row.body ?? "", /автопроверка: верно — 1, неверно — 1$/);
    assert.deepEqual([after.row.readAt, after.unreadCount], [null, before.unreadCount]);
  });

  it("cancelling the homework, deleting its topic and deleting the student take the row away", async () => {
    const rows = (mock: TestMock) => mock.store.notifications.filter((row) => row.type === HOMEWORK_SUBMITTED_TYPE).map((row) => String(row.params!.assignmentId));
    for (const act of [
      (mock: TestMock, assignmentId: string) => mock.api.teacherStudents.cancelHomework(assignmentId),
      async (mock: TestMock, assignmentId: string) => {
        const { topicId } = mock.store.homeworks.get(assignmentId)!;
        // The homework goes with its topic only when every number of it is from there.
        for (const link of mock.store.homeworkNumbers.by("assignmentId", assignmentId)) {
          if (mock.store.numbers.get(link.homeworkNumberId)!.topicId !== topicId) mock.store.homeworkNumbers.delete(link.id);
        }
        await mock.api.content.deleteTopic(topicId, (await mock.api.content.getTopicImpact(topicId)).summary.numbersWithWork);
      },
      (mock: TestMock, assignmentId: string) => mock.api.teacherStudents.deleteStudent(mock.store.homeworks.get(assignmentId)!.studentId),
    ]) {
      const mock = createTestMock();
      await mock.signIn("dev@example.com");
      const assignmentId = rows(mock)[0]!;
      await act(mock, assignmentId);
      assert.equal(mock.store.homeworks.has(assignmentId), false);
      const left = rows(mock);
      assert.equal(left.includes(assignmentId), false);
      // Every row that is left names a homework that exists.
      assert.ok(left.every((id) => mock.store.homeworks.has(id)));
    }
  });

  it("shows every unread row, even when there are more of them than of the newest", () => {
    const mock = quiet();
    for (let index = 0; index < 30; index += 1) {
      const at = new Date(T0 - (30 - index) * MINUTE_MS).toISOString();
      // Read are the oldest ones: they stand behind the newest twenty and are not in the list.
      mock.store.notifications.insert({ id: `ntf_busy_${index}`, userId: "usr_olga", type: "broadcast", title: `№ ${index}`, body: null, href: null, params: null, createdAt: at, readAt: index < 5 ? at : null });
    }
    const { notifications, unreadCount } = bell(mock, "usr_olga");
    assert.equal(unreadCount, 25);
    assert.deepEqual(notifications.map((row) => row.title), Array.from({ length: 25 }, (_, index) => `№ ${29 - index}`));
  });
});

describe("homework-submitted: the seeded rows", () => {
  it("say what the rule would write about their homework now", () => {
    const mock = createTestMock();
    const seeded = mock.store.notifications.filter((row) => row.type === HOMEWORK_SUBMITTED_TYPE);
    assert.ok(seeded.length > 1);
    for (const row of seeded) {
      const assignmentId = String(row.params!.assignmentId);
      assert.equal(row.id, homeworkNoticeId(assignmentId, row.userId));
      mock.ctx.notify.homeworkSubmitted(assignmentId, "removed");
      const rewritten = mock.store.notifications.get(row.id);
      assert.deepEqual([rewritten?.title, rewritten?.body, rewritten?.href, rewritten?.params], [row.title, row.body, row.href, row.params], row.id);
    }
  });
});
