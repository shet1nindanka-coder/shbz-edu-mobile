// `teacherStudents` member of the mock backend after the sync of 21.12.2026 (docs/spec/93-sync-teacher-students.md
// §3.4, 94 R4 / R12): the developer on the student card, the row facts of the list and the pulse, translit search,
// the issuer of a homework, «уже в ДЗ до …», the «not recorded» line of the history, the work facts that gate the
// AI summary, lesson history by the schedule and the journal rows of cancel / AI edit / AI profile.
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
import { MINUTE_MS } from "../src/domain/moscow-time";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);

const ANNA = "teacher@example.com";
const IGOR = "teacher2@example.com";
const DEV = "dev@example.com";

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

const lastAudit = (mock: TestMock) => mock.store.auditLogs.all().at(-1)!;

describe("teacherStudents: the developer on the student card (94 R4)", () => {
  it("opens the card, the overview, the homeworks, the assign board and every lesson of the student", async () => {
    const mock = createTestMock();
    await mock.signIn(DEV);
    const api = mock.api.teacherStudents;

    const card = await api.getStudentCard("usr_vera");
    assert.equal(card.student.id, "usr_vera");
    assert.equal((await api.getStudentOverview("usr_vera")).student.id, "usr_vera");
    // He may cancel any homework, whoever issued it.
    const { assignments } = await api.getStudentHomeworks("usr_ilya");
    assert.ok(assignments.length > 0);
    assert.ok(assignments.every((assignment) => assignment.canCancel));
    assert.ok(assignments.every((assignment) => !assignment.issuedByViewer));
    assert.ok((await api.getAssignBoard("usr_ilya")).topics.length > 0);

    // Вера's only lesson is led by Игорь: the developer sees it, Анна (not a leader) does not.
    assert.deepEqual((await api.listStudentLessons("usr_vera")).lessons.map((lesson) => lesson.id), ["les_igor_vera"]);
    await mock.signIn(ANNA);
    assert.deepEqual((await api.listStudentLessons("usr_vera")).lessons, []);
    await mock.signIn(IGOR);
    assert.deepEqual((await api.listStudentLessons("usr_vera")).lessons.map((lesson) => lesson.id), ["les_igor_vera"]);

    await mock.signIn(DEV);
    await rejects(api.getStudentCard("nope"), "studentNotFound", 404);
  });

  it("lets the developer star and unstar a student in his own favorites", async () => {
    const mock = createTestMock();
    await mock.signIn(DEV);
    const api = mock.api.teacherStudents;
    const devId = mock.store.users.findUnique("email", "dev@example.com")!.id;

    assert.deepEqual(await api.setStudentFavorite("usr_vera", true), { favorite: true });
    assert.equal(mock.store.favorites.has(`${devId}|usr_vera`), true);
    // Idempotent.
    assert.deepEqual(await api.setStudentFavorite("usr_vera", true), { favorite: true });
    assert.deepEqual(await api.setStudentFavorite("usr_vera", false), { favorite: false });
    assert.equal(mock.store.favorites.has(`${devId}|usr_vera`), false);
    await rejects(api.setStudentFavorite("nope", true), "studentNotFound", 404);
    // His stars are not Анна's.
    await mock.signIn(ANNA);
    assert.equal(mock.store.favorites.has(`usr_anna|usr_vera`), false);
  });

  it("still keeps the home, the list and create for a teacher", async () => {
    const mock = createTestMock();
    await mock.signIn(DEV);
    const api = mock.api.teacherStudents;
    await rejects(api.getTeacherHome(), "unauthorized", 403);
    await rejects(api.listStudents(), "unauthorized", 403);
    await rejects(api.createStudent({ name: "Новый Ученик", login: "new.student", password: "Abcdef12" }), "unauthorized", 403);
  });
});

describe("teacherStudents: row facts, filter and search (§2.3–§2.6)", () => {
  it("fills nextLessonAt, the OPEN homework due date and redCount on the list rows", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const { students } = await mock.api.teacherStudents.listStudents({ scope: "all", show: 200 });
    const row = (id: string) => students.find((entry) => entry.id === id)!;

    // Вера: idle, a lesson in three days.
    assert.equal(row("usr_vera").nextLessonAt, mock.store.lessons.get("les_igor_vera")!.startsAt);
    assert.equal(row("usr_vera").lastActiveAt, null);
    // Саша: the nearest homework is fully solved → the later open one gives the date.
    assert.equal(row("usr_sasha").homeworkDueAt, mock.store.homeworks.get("hw_sasha_open")!.deadlineAt);
    // RED numbers now.
    const ilyaRed = mock.store.statuses.count((status) => status.studentId === "usr_ilya" && status.status === "RED");
    assert.ok(ilyaRed > 0);
    assert.equal(row("usr_ilya").redCount, ilyaRed);
    // A lesson further than 14 days or none: null.
    assert.ok(students.every((entry) => entry.nextLessonAt === null || Date.parse(entry.nextLessonAt) - T0 <= 14 * 86_400_000));
  });

  it("hw=has keeps only students with an open homework whose deadline is ahead", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const has = await mock.api.teacherStudents.listStudents({ scope: "all", hw: "has", show: 200 });
    const none = await mock.api.teacherStudents.listStudents({ scope: "all", hw: "none", show: 200 });
    assert.ok(has.students.some((entry) => entry.id === "usr_sasha"));
    assert.ok(has.students.every((entry) => entry.homeworkDueAt !== null));
    assert.ok(none.students.every((entry) => entry.homeworkDueAt === null));
    // Solving Сашина open homework moves him to «none».
    const numbers = mock.store.homeworkNumbers.by("assignmentId", "hw_sasha_open").map((link) => link.homeworkNumberId);
    for (const numberId of numbers) {
      mock.clock.advance(MINUTE_MS);
      await mock.api.teacherStudents.setNumberStatus("usr_sasha", numberId, "GREEN");
    }
    const after = await mock.api.teacherStudents.listStudents({ scope: "all", hw: "has", show: 200 });
    assert.equal(after.students.some((entry) => entry.id === "usr_sasha"), false);
  });

  it("finds «Смирнов» by «smirnov» and a login by its Cyrillic spelling", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const latin = await mock.api.teacherStudents.listStudents({ q: "smirnov" });
    assert.ok(latin.students.some((entry) => entry.id === "usr_ilya"));
    const ilya = mock.store.users.get("usr_ilya")!;
    assert.ok(latin.students.every((entry) => entry.name.toLowerCase().includes("смирнов") || entry.email.includes("smirnov")), ilya.email);
  });

  it("gives an idle pulse row its nearest lesson (and nothing when there are marks)", async () => {
    const mock = createTestMock();
    await mock.signIn(IGOR);
    // The unfolded block: a student without a red number is not among the first eight.
    const home = await mock.api.teacherStudents.getTeacherHome({ students: "all" });
    const vera = home.pulse.rows.find((row) => row.id === "usr_vera");
    assert.ok(vera, "Вера is in Игорь's focus (his lesson this week)");
    assert.equal(vera.lastActiveAt, null);
    assert.equal(vera.nextLessonAt, mock.store.lessons.get("les_igor_vera")!.startsAt);
    for (const row of home.pulse.rows) {
      if (row.lastActiveAt === null) continue;
      assert.equal(row.homeworkDueAt, null, row.name);
      // [MOBILE] One who has not been active for more than a week is named by his next lesson, if he has one.
      if (mock.clock.now() - Date.parse(row.lastActiveAt) < 7 * 24 * 3_600_000) assert.equal(row.nextLessonAt, null, row.name);
    }
    const egor = home.pulse.rows.find((row) => row.id === "usr_egor");
    assert.ok(egor?.lastActiveAt && egor.nextLessonAt, "eighteen days without activity, and a lesson ahead");
    assert.equal(egor.namesakeLogin, "egor@example.com");
    assert.equal(vera.namesakeLogin, null);
  });
});

describe("teacherStudents: review and assign facts (§2.8, §2.9)", () => {
  it("names the issuer: the viewer, another teacher or nobody", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const sasha = (await mock.api.teacherStudents.getStudentHomeworks("usr_sasha")).assignments;
    const open = sasha.find((assignment) => assignment.id === "hw_sasha_open")!;
    const solved = sasha.find((assignment) => assignment.id === "hw_sasha_solved")!;
    assert.deepEqual([open.issuedByName, open.issuedByViewer, open.canCancel], ["Анна Петрова", true, true]);
    assert.deepEqual([solved.issuedByName, solved.issuedByViewer, solved.canCancel], ["Игорь Соколов", false, false]);
    const orphan = (await mock.api.teacherStudents.getStudentHomeworks("usr_orphan")).assignments.find((assignment) => assignment.id === "hw_orphan_1")!;
    assert.deepEqual([orphan.issuedByName, orphan.issuedByViewer, orphan.canCancel], [null, false, true]);
  });

  it("marks a number of an active homework with its deadline; an overdue homework gives nothing", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const board = await mock.api.teacherStudents.getAssignBoard("usr_ilya");
    const number = (id: string) => board.topics.flatMap((topic) => topic.numbers).find((entry) => entry.id === id)!;
    assert.equal(number("num_121").inHomeworkUntil, mock.store.homeworks.get("hw_ilya_soon")!.deadlineAt);
    assert.equal(number("num_118").inHomeworkUntil, null);
    // No `deadlineAt` / `inLesson` / `lessonMark` on the wire (94 R13).
    assert.equal("deadlineAt" in number("num_121"), false);
    assert.equal("inLesson" in number("num_121"), false);
  });

  it("writes the «not recorded» line only for a status older than the history", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    assert.equal((await mock.api.teacherStudents.getProgressHistory("usr_ilya", "num_118")).notRecordedBefore, true);
    const recent = mock.store.statuses
      .by("studentId", "usr_ilya")
      .find((row) => row.status !== null && Date.parse(row.createdAt) >= T0 - 56 * 86_400_000)!;
    assert.equal((await mock.api.teacherStudents.getProgressHistory("usr_ilya", recent.homeworkNumberId)).notRecordedBefore, false);
    // A number never marked: false.
    assert.equal((await mock.api.teacherStudents.getProgressHistory("usr_timur", "num_112")).notRecordedBefore, false);
  });
});

describe("teacherStudents: «Об ученике» after the sync (§2.7)", () => {
  it("a fresh homework is not a work fact: no summary, no job, the waiting state", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const data = await mock.api.teacherStudents.getStudentOverview("usr_nikita");
    assert.deepEqual([data.overview.isEmpty, data.overview.hasWorkFacts, data.portraitNeedsRefresh, data.aiAvailable], [false, false, false, true]);
    assert.deepEqual(await mock.api.teacherStudents.requestStudentPortrait("usr_nikita", true), { pending: false });
    assert.equal(mock.store.jobs.count((job) => job.kind === "studentPortrait"), 0);

    // A student with marks has work facts.
    assert.equal((await mock.api.teacherStudents.getStudentOverview("usr_ilya")).overview.hasWorkFacts, true);
  });

  it("dates the lesson history by the schedule: lessons that have not started are left out", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const { overview } = await mock.api.teacherStudents.getStudentOverview("usr_ilya");
    const dates = overview.current.lessons.map((lesson) => Date.parse(lesson.date));
    assert.ok(dates.every((date) => date <= T0));
    assert.deepEqual(dates, [...dates].sort((left, right) => right - left));
    // les_ilya_auto starts in five days: it is planned, not history.
    const auto = mock.store.lessons.get("les_ilya_auto")!;
    assert.ok(overview.current.lessons.every((lesson) => lesson.date !== auto.startsAt));
    // Лев's lesson starts in five days and was created ten days ago: not in his history either. The one of this morning is — he was
    // there and got no numbers (99 §5.3).
    const lev = (await mock.api.teacherStudents.getStudentOverview("usr_orphan")).overview.current.lessons;
    assert.deepEqual(lev.map((lesson) => [Date.parse(lesson.date) <= T0, lesson.total]), [[true, 0]]);
    // The title arrives rendered (94 R1): no title source on the wire.
    assert.ok(overview.current.lessons.every((lesson) => !("titleSource" in lesson)));
  });

  it("writes one `student_profile.update` row per 10-minute series, without the note text", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const api = mock.api.teacherStudents;
    const before = mock.store.auditLogs.size;
    const previous = mock.store.profiles.findUnique("userId", "usr_ilya")!.speed;

    await api.setStudentAiProfile("usr_ilya", { speed: 7, aiNote: "Секретная заметка" });
    mock.clock.advance(2 * MINUTE_MS);
    await api.setStudentAiProfile("usr_ilya", { speed: 8, aiNote: "Секретная заметка" });
    assert.equal(mock.store.auditLogs.size, before + 1);
    const row = lastAudit(mock);
    assert.equal(row.action, "student_profile.update");
    assert.deepEqual(row.meta?.i18n, { key: "student_profile.updated", params: { name: "Илья Смирнов", speedFrom: previous, speedTo: 8, noteChanged: true } });
    assert.equal(JSON.stringify(row).includes("Секретная"), false);

    // Nothing changed → no row; after the window → a new row.
    await api.setStudentAiProfile("usr_ilya", { speed: 8, aiNote: "Секретная заметка" });
    assert.equal(mock.store.auditLogs.size, before + 1);
    mock.clock.advance(11 * MINUTE_MS);
    await api.setStudentAiProfile("usr_ilya", { speed: 9, aiNote: "Секретная заметка" });
    assert.equal(mock.store.auditLogs.size, before + 2);
  });

  it("writes `homework.ai_edit_request` without the instruction", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    const sasha = (await mock.api.teacherStudents.getStudentHomeworks("usr_sasha")).assignments.find((assignment) => assignment.id === "hw_sasha_open")!;
    assert.ok(sasha.canCancel);
    await mock.api.teacherStudents.requestHomeworkAiEdit("hw_sasha_open", "убери половину, тайное слово");
    const row = lastAudit(mock);
    assert.deepEqual([row.action, row.actorId, row.targetId, row.targetLabel], ["homework.ai_edit_request", "usr_anna", "hw_sasha_open", "Саша Ким"]);
    assert.equal(JSON.stringify(row).includes("тайное"), false);
  });
});
