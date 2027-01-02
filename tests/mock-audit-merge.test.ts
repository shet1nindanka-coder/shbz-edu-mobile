// The shared audit helpers of the mock (94 R17, §7 WP-4; 93-sync-developer §3.3.5): `ctx.audit.write({ merge })`
// (the site's `writeOrMergeAuditLog`), `ctx.audit.throttled` (`takeAuditSlot`), the two `lib/audit-events.ts` rows
// (`ai.refused`, `ai.plan_failed`) and the throttled `server.error` row of the method wrapper. Plus the other
// shared-layer rules of WP-4: an implausible file id, the board rows in the cascade, the row facts of a student.
// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MINUTE_MS } from "../src/domain/moscow-time";
import { resolveAuditText } from "../src/domain/audit-text";
import { AI_REFUSAL_COOLDOWN_MS } from "../src/mock/rules/audit";
import type { MockBoardItem } from "../src/mock/store/schema";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);

const ANNA = { id: "usr_anna", name: "Анна Петрова", role: "TEACHER" as const };
const IGOR = { id: "usr_igor", name: "Игорь Соколов", role: "TEACHER" as const };

/** One attendance-like row: same actor, action and target merge within the window. */
function attendance(mock: TestMock, input: { actor?: typeof ANNA | null; targetId?: string | null; status: string; windowMs?: number }) {
  return mock.ctx.audit.write({
    category: "DATA",
    action: "lesson.attendance",
    actor: input.actor === undefined ? ANNA : input.actor,
    targetType: "LessonParticipant",
    targetId: input.targetId === undefined ? "lp_1" : input.targetId,
    text: { key: "lesson.attendance", params: { name: "Илья Смирнов", status: input.status } },
    meta: { attendance: input.status },
    merge: { windowMs: input.windowMs ?? 2 * MINUTE_MS },
  });
}

/** Rows the test wrote: the seeded journal holds a row of every section (93-sync-developer §3.4), all older than the seed. */
const rowsOf = (mock: TestMock, action: string) => mock.store.auditLogs.filter((row) => row.action === action && Date.parse(row.createdAt) >= T0);

describe("ctx.audit.write with merge (writeOrMergeAuditLog)", () => {
  it("updates the newest row of the same actor, action and target inside the window", () => {
    const mock = createTestMock();
    const first = attendance(mock, { status: "PRESENT" });
    mock.clock.advance(MINUTE_MS);
    const merged = attendance(mock, { status: "ABSENT" });
    assert.equal(merged.id, first.id);
    assert.equal(rowsOf(mock, "lesson.attendance").length, 1);
    // Time, text, summary and meta follow the latest write.
    assert.equal(merged.createdAt, new Date(T0 + MINUTE_MS).toISOString());
    assert.deepEqual(resolveAuditText(merged.meta)?.params, { name: "Илья Смирнов", status: "ABSENT" });
    assert.equal((merged.meta as { attendance?: unknown }).attendance, "ABSENT");
    assert.notEqual(merged.summary, first.summary);
  });

  it("counts the window from the last merge and writes a new row once it has passed", () => {
    const mock = createTestMock();
    attendance(mock, { status: "PRESENT" });
    mock.clock.advance(90_000);
    attendance(mock, { status: "ABSENT" });
    // 90 s after the merged write: still inside its 2-minute window.
    mock.clock.advance(90_000);
    attendance(mock, { status: "LATE" });
    assert.equal(rowsOf(mock, "lesson.attendance").length, 1);
    mock.clock.advance(2 * MINUTE_MS + 1);
    attendance(mock, { status: "PRESENT" });
    assert.equal(rowsOf(mock, "lesson.attendance").length, 2);
  });

  it("never merges across actors or targets, nor without an actor id or a target id", () => {
    const mock = createTestMock();
    attendance(mock, { status: "PRESENT" });
    attendance(mock, { status: "PRESENT", actor: IGOR });
    attendance(mock, { status: "PRESENT", targetId: "lp_2" });
    attendance(mock, { status: "PRESENT", actor: null });
    attendance(mock, { status: "PRESENT", actor: null });
    attendance(mock, { status: "PRESENT", targetId: null });
    attendance(mock, { status: "PRESENT", targetId: null });
    // Anna + lp_1, Igor + lp_1, Anna + lp_2, two system rows, two rows without a target.
    assert.equal(rowsOf(mock, "lesson.attendance").length, 7);
  });

  it("lets mergeParams keep a value from the first save of the series", () => {
    const mock = createTestMock();
    const save = (speedFrom: number, speedTo: number) =>
      mock.ctx.audit.write({
        category: "DATA",
        action: "student_profile.update",
        actor: ANNA,
        targetType: "User",
        targetId: "usr_ilya",
        text: { key: "student_profile.updated", params: { name: "Илья Смирнов", speedFrom, speedTo, noteChanged: false } },
        merge: { windowMs: 10 * MINUTE_MS, mergeParams: (previous, next) => ({ ...next, speedFrom: previous.speedFrom ?? next.speedFrom }) },
      });
    save(4, 5);
    mock.clock.advance(3 * MINUTE_MS);
    const merged = save(5, 7);
    assert.equal(rowsOf(mock, "student_profile.update").length, 1);
    assert.deepEqual(resolveAuditText(merged.meta)?.params, { name: "Илья Смирнов", speedFrom: 4, speedTo: 7, noteChanged: false });
  });

  it("writes a plain row when no merge is asked, even for the same actor and target", () => {
    const mock = createTestMock();
    const write = () => mock.ctx.audit.write({ category: "DATA", action: "lesson.attendance", actor: ANNA, targetId: "lp_1", text: { key: "lesson.attendance", params: { status: "PRESENT" } } });
    write();
    write();
    assert.equal(rowsOf(mock, "lesson.attendance").length, 2);
  });
});

describe("ctx.audit.throttled (takeAuditSlot)", () => {
  it("writes once per cooldown and hands the swallowed repeats to the next write", () => {
    const mock = createTestMock();
    const written: number[] = [];
    const take = () => mock.ctx.audit.throttled("demo:event", 5 * MINUTE_MS, (suppressed) => written.push(suppressed));
    assert.equal(take(), true);
    mock.clock.advance(MINUTE_MS);
    assert.equal(take(), false);
    assert.equal(take(), false);
    // Another key has its own slot.
    assert.equal(mock.ctx.audit.throttled("other:event", 5 * MINUTE_MS, () => undefined), true);
    mock.clock.advance(4 * MINUTE_MS);
    assert.equal(take(), true);
    assert.deepEqual(written, [0, 2]);
  });

  it("forgets the slots on resetThrottle (a reset of the dataset)", () => {
    const mock = createTestMock();
    let runs = 0;
    const take = () => mock.ctx.audit.throttled("demo:event", 5 * MINUTE_MS, () => (runs += 1));
    take();
    assert.equal(take(), false);
    mock.ctx.audit.resetThrottle();
    assert.equal(take(), true);
    assert.equal(runs, 2);
  });
});

describe("ai.refused and ai.plan_failed (lib/audit-events.ts)", () => {
  it("writes one ai.refused row per kind and reason in 10 minutes, with the repeats in meta.suppressed", () => {
    const mock = createTestMock();
    const refuse = () => mock.ctx.audit.aiRefused("plans", "budgetExhausted", ANNA, { count: 2, limit: 300 });
    refuse();
    refuse();
    refuse();
    mock.ctx.audit.aiRefused("plans", "queueFull", ANNA, { count: 1 });
    let rows = rowsOf(mock, "ai.refused");
    assert.equal(rows.length, 2);
    assert.deepEqual([rows[0]!.category, rows[0]!.outcome, rows[0]!.actorId], ["AI", "failed", "usr_anna"]);
    assert.deepEqual(rows[0]!.meta, { kind: "plans", reason: "budgetExhausted", suppressed: 0, count: 2, limit: 300, i18n: { key: "ai.refused", params: { kind: "plans", reason: "budgetExhausted" } } });

    mock.clock.advance(AI_REFUSAL_COOLDOWN_MS);
    refuse();
    rows = rowsOf(mock, "ai.refused");
    assert.equal(rows.length, 3);
    assert.equal((rows[2]!.meta as { suppressed?: unknown }).suppressed, 2);
  });

  it("writes ai.plan_failed about the participant's student, but not for `failed` nor for a participant that is gone", () => {
    const mock = createTestMock();
    const participant = mock.store.participants.all().find((row) => mock.store.users.get(row.studentId) !== undefined)!;
    const student = mock.store.users.get(participant.studentId)!;
    mock.ctx.audit.planFailed(participant.id, "plan-error:noCandidates", "lesson", ANNA);
    mock.ctx.audit.planFailed(participant.id, "plan-error:failed", "lesson", ANNA);
    mock.ctx.audit.planFailed("lp_missing", "plan-error:noCandidates", "lesson", ANNA);
    const rows = rowsOf(mock, "ai.plan_failed");
    assert.equal(rows.length, 1);
    assert.deepEqual(
      [rows[0]!.category, rows[0]!.outcome, rows[0]!.actorId, rows[0]!.targetType, rows[0]!.targetId, rows[0]!.targetLabel],
      ["AI", "failed", "usr_anna", "LessonParticipant", participant.id, student.name],
    );
    assert.deepEqual(rows[0]!.meta, {
      kind: "lesson",
      lessonId: participant.lessonId,
      studentId: participant.studentId,
      reason: "noCandidates",
      i18n: { key: "ai.plan_failed", params: { name: student.name, reason: "noCandidates" } },
    });
  });
});

describe("server.error (the method wrapper, 93-sync-developer §3.3.5)", () => {
  it("journals a thrown non-ApiError once per method every 5 minutes and rethrows it", async () => {
    const mock = createTestMock();
    await mock.signIn("dev@example.com");
    const original = mock.ctx.q.allStudents;
    mock.ctx.q.allStudents = () => {
      throw new TypeError("Cannot read properties of undefined (reading 'name')");
    };
    try {
      await assert.rejects(mock.api.developer.getPanel(), TypeError);
      await assert.rejects(mock.api.developer.getPanel(), TypeError);
      let rows = rowsOf(mock, "server.error");
      assert.equal(rows.length, 1);
      assert.deepEqual(
        [rows[0]!.outcome, rows[0]!.actorId, rows[0]!.targetType, rows[0]!.targetId, rows[0]!.error],
        ["failed", "usr_dev", "Event", "developer.getPanel", "TypeError: Cannot read properties of undefined (reading 'name')"],
      );
      assert.equal((rows[0]!.meta as { suppressed?: unknown }).suppressed, 0);

      mock.clock.advance(5 * MINUTE_MS);
      await assert.rejects(mock.api.developer.getPanel(), TypeError);
      rows = rowsOf(mock, "server.error");
      assert.equal(rows.length, 2);
      assert.equal((rows[1]!.meta as { suppressed?: unknown }).suppressed, 1);
    } finally {
      mock.ctx.q.allStudents = original;
    }
    // An ApiError is an answer, not a server error.
    await assert.rejects(mock.api.developer.runAction("nope" as "test-ai"));
    assert.equal(rowsOf(mock, "server.error").length, 2);
  });
});

describe("rules/files: an implausible file id is missing (shell §7.1)", () => {
  it("never resolves an empty, over-long or control-character id", () => {
    const mock = createTestMock();
    const known = mock.store.files.all()[0]!;
    assert.ok(mock.ctx.files.get(known.id));
    for (const id of ["", `${known.id}\u0000`, `\n${known.id}`, "x".repeat(10_000)]) {
      assert.equal(mock.ctx.files.get(id), undefined, JSON.stringify(id.slice(0, 20)));
    }
  });
});

describe("board rows in the cascade (whiteboard §3.6.7)", () => {
  const stroke = (mock: TestMock, lessonId: string, authorId: string): MockBoardItem =>
    mock.store.boardItems.insert({
      id: mock.store.nextId("bi"),
      lessonId,
      page: 0,
      kind: "STROKE",
      authorId,
      data: { tool: "pen", color: "#111111", width: 2, points: [0, 0, 10, 10] },
      createdAt: TEST_T0,
      deletedAt: null,
      sample: null,
      localUri: null,
      imageMime: null,
      imageBytes: 0,
    });

  it("deletes the board with its lesson and keeps an item whose author is deleted, without the author", () => {
    const mock = createTestMock();
    const lesson = mock.store.lessons.all().find((row) => row.kind === "LESSON" && mock.store.participants.by("lessonId", row.id).length > 0)!;
    const studentId = mock.store.participants.by("lessonId", lesson.id)[0]!.studentId;
    mock.store.boards.insert({ id: lesson.id, lessonId: lesson.id, pageCount: 1, studentsLocked: false, teacherPage: 0, sheetOwners: [] });
    const byStudent = stroke(mock, lesson.id, studentId);
    stroke(mock, lesson.id, lesson.teacherId ?? studentId);

    mock.ctx.cascade.deleteStudent(studentId);
    assert.equal(mock.store.boardItems.get(byStudent.id)?.authorId, null);

    mock.ctx.cascade.deleteLesson(lesson.id);
    assert.equal(mock.store.boards.has(lesson.id), false);
    assert.equal(mock.store.boardItems.by("lessonId", lesson.id).length, 0);
  });
});

describe("row facts of a student (q.filterFacts, q.nextLessonAt, q.redCount)", () => {
  it("gives the nearest open homework deadline, the next lesson within 14 days and the red count", () => {
    const mock = createTestMock();
    const { q } = mock.ctx;
    for (const student of q.allStudents()) {
      const facts = q.filterFacts(student.id);
      if (facts.openHomeworkDueAt !== null) assert.ok(Date.parse(facts.openHomeworkDueAt) >= T0, student.id);
      const next = q.nextLessonAt(student.id);
      if (next !== null) assert.ok(Date.parse(next) > T0 && Date.parse(next) <= T0 + 14 * 24 * 60 * MINUTE_MS, student.id);
      assert.equal(q.redCount(student.id), mock.store.statuses.by("studentId", student.id).filter((row) => row.status === "RED").length);
    }
    // A homework whose numbers are all solved gives no «ДЗ до …».
    const solvedHomework = mock.store.homeworks.all().find((homework) => {
      const links = mock.store.homeworkNumbers.by("assignmentId", homework.id);
      return homework.deadlineAt !== null && Date.parse(homework.deadlineAt) >= T0 && links.length > 0 && links.every((link) => ["GREEN", "YELLOW"].includes(q.status(homework.studentId, link.homeworkNumberId)?.status ?? ""));
    });
    if (solvedHomework) assert.notEqual(q.filterFacts(solvedHomework.studentId).openHomeworkDueAt, solvedHomework.deadlineAt);
  });
});
