// An AI pick and an edit without a consent (docs/spec/100-sync-contract.md §4.2, O6; 100-sync-staff.md §3.4 rules 1–4, 7): open to the teacher
// always, and the request holds not a word about the pupil — no gap, no speed, no comment, no «пробел» in the summary.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DAY_MS } from "../src/domain/moscow-time";
import { ru } from "../src/lib/i18n/dictionaries/ru";
import { TOPIC, USER, numberId } from "../src/mock/fixtures/ids";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const iso = (offset: number) => new Date(T0 + offset).toISOString();
const PICKED_MS = 60_000;

async function anna(consents: "all" | "fixtures"): Promise<TestMock> {
  const mock = createTestMock({ consents });
  await mock.signIn("teacher@example.com");
  return mock;
}

/** Кирилл has red numbers of this topic: with a consent they come first, as gaps. */
async function pickFor(mock: TestMock, studentId: string) {
  const { lessonId } = await mock.api.planner.createLesson({ studentIds: [studentId], startsAt: iso(3 * DAY_MS), topicIds: [TOPIC.linear], durationMinutes: 60 });
  mock.clock.advance(PICKED_MS);
  const board = await mock.api.planner.getLessonBoard(lessonId);
  const participant = board.participants[0]!;
  return { lessonId, participant, items: [...participant.items] };
}

describe("a pick for a lesson", () => {
  it("with a consent begins with the gaps and says why; without one there is no gap, no comment and nothing of him in the summary", async () => {
    const known = await pickFor(await anna("all"), USER.kirill);
    assert.equal(known.participant.aiByNoteOnly, false);
    assert.ok(known.items.some((item) => item.reason === "GAP" && item.comment));

    const mock = await anna("fixtures");
    const blind = await pickFor(mock, USER.kirill);
    assert.equal(blind.participant.aiByNoteOnly, true);
    assert.ok(blind.items.length > 0);
    assert.deepEqual([...new Set(blind.items.map((item) => item.reason))], ["NEW"]);
    assert.ok(blind.items.every((item) => item.comment === null));
    assert.doesNotMatch(mock.store.participants.by("lessonId", blind.lessonId)[0]!.planSummary ?? "", /пробел|ошиб|не решен|красн/i);
  });

  it("does not know how fast he is: the same minutes for everybody", async () => {
    const minutes = async (speed: number) => {
      const mock = await anna("fixtures");
      const { lessonId } = await mock.api.planner.createLesson({ studentIds: [USER.kirill], startsAt: iso(3 * DAY_MS), topicIds: [TOPIC.linear], speeds: { [USER.kirill]: speed } });
      mock.clock.advance(PICKED_MS);
      return (await mock.api.planner.getLessonBoard(lessonId)).participants[0]!.items.map((item) => item.minutes);
    };
    assert.deepEqual(await minutes(1), await minutes(10));
  });

  it("asks when it runs, not when it was asked for: a «no» in between makes it a blind one", async () => {
    const mock = await anna("fixtures");
    const { lessonId } = await mock.api.planner.createLesson({ studentIds: [USER.ilya], startsAt: iso(3 * DAY_MS), topicIds: [TOPIC.linear] });
    await mock.api.consent.turnStudentAiOff(USER.ilya, "parent-asked");
    mock.clock.advance(PICKED_MS);
    const participant = (await mock.api.planner.getLessonBoard(lessonId)).participants[0]!;
    assert.equal(participant.aiByNoteOnly, true);
    assert.ok(participant.items.length > 0 && participant.items.every((item) => item.reason === "NEW" && item.comment === null));
  });

  it("the forms know it beforehand", async () => {
    const mock = await anna("fixtures");
    assert.equal((await mock.api.planner.getLessonNewForm({ studentId: USER.kirill })).aiByNoteOnly, true);
    assert.equal((await mock.api.planner.getLessonNewForm({ studentId: USER.ilya })).aiByNoteOnly, false);
    const form = await mock.api.planner.getHomeworkPlanNewForm({ studentId: USER.kirill });
    assert.match(JSON.stringify(form), /"aiByNoteOnly":true/);
  });
});

describe("an edit", () => {
  it("a number he has worked on stays and is named; what was to come in its place does not", async () => {
    const mock = await anna("fixtures");
    const { lessonId, participant } = await pickFor(mock, USER.kirill);
    const ids = ["112", "113", "118"].map(numberId);
    await mock.api.planner.saveLessonItems(lessonId, participant.id, ids);
    const worked = mock.store.lessonItems.by("participantId", participant.id).find((item) => item.homeworkNumberId === numberId("112"))!;
    mock.store.lessonItems.update(worked.id, { result: "SOLVED" as never });
    const edit = async (teacherNote: string) => {
      await mock.api.planner.regenerateParticipant(lessonId, participant.id, { teacherNote, edit: true });
      mock.clock.advance(PICKED_MS);
      return (await mock.api.planner.getLessonBoard(lessonId)).participants[0]!;
    };
    // Nothing else was asked for: nothing has changed, and the outcome says so.
    const same = await edit("замени 112 на 121");
    assert.deepEqual([[...same.items.map((item) => item.number)].sort(), same.planError !== null], [["112", "113", "118"], true]);
    const after = await edit("убери 112 и 113, добавь 127");
    assert.deepEqual([...after.items.map((item) => item.number)].sort(), ["112", "118", "127"]);
    const said = mock.store.participants.get(participant.id)!.planSummary ?? "";
    assert.ok(after.planError === null && said.includes(ru.planner.common.keptWorked.split("{")[0]!.trim()) && said.includes("112"), `${after.planError} ${said}`);
  });

  it("an issued homework: the same, and its outcome names what stayed", async () => {
    // Issued by Игорь; for Лев 118 is marked by the teacher, 120 as well — both are worked on.
    const mock = createTestMock({ consents: "fixtures" });
    await mock.signIn("teacher2@example.com");
    await mock.api.teacherStudents.requestHomeworkAiEdit("hw_orphan_checked", "убери 118 и добавь 121");
    mock.clock.advance(PICKED_MS);
    const { assignments } = await mock.api.teacherStudents.getStudentHomeworks(USER.orphan);
    const homework = assignments.find((entry) => entry.id === "hw_orphan_checked")!;
    assert.ok(homework.numbers.some((entry) => entry.number === "118"), "a number he has worked on is not taken out");
    const summary = mock.store.homeworks.get("hw_orphan_checked")!.aiEdit?.summary ?? "";
    assert.ok(summary.includes(ru.planner.common.keptWorked.split("{")[0]!.trim()) && summary.includes("118"), summary);
  });
});
