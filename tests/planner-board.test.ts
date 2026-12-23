// Lesson board: set parts, live monitoring, schedule timers, handout names (05 §1.3, §4.8, §5.3) and the
// December sync (93-sync-lessons §2.7): move, results before the start, leaders line, whiteboard button,
// «+ Добавить номер» topics, attendance grace.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import type { LessonBoardItem, LessonBoardModel, LessonBoardSubmission } from "@/api/types";
import {
  addPickerTopics,
  aiPickModes,
  aiPickRequest,
  applyPendingResults,
  availableNumbers,
  canAddToParticipant,
  canAiPick,
  canMove,
  hasScheduleMovedOn,
  leadersLine,
  moveReady,
  markParticipantPending,
  minutesAgo,
  needsSchedule,
  nextScheduleRefreshDelay,
  normalizeAddCount,
  participantLive,
  patchBoardItem,
  patchParticipant,
  replaceParticipantItems,
  resultsHidden,
  scheduledStatus,
  setIdsOf,
  showsAttendance,
  showsJoinRequests,
  showsResultToggle,
  showsWhiteboardButton,
  shownAttendance,
  splitParts,
  withLeader,
  withNumber,
  withNumbers,
  withoutJoinRequest,
  withoutLeader,
  withoutNumber,
} from "@/screens/planner/lessons/board-logic";
import { handoutFileId, handoutFileName } from "@/components/lessons/handout-file";
import { fixedOffsetZone, parseLocalDateTimeInput, toLocalDateTimeInput } from "@/domain/time-zone";

const START = Date.parse("2026-11-16T14:00:00.000Z");
const MINUTE = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

function submission(submittedAt: number, patch: Partial<LessonBoardSubmission> = {}): LessonBoardSubmission {
  return {
    status: "DONE",
    verdict: "CORRECT",
    submittedAt: iso(submittedAt),
    checkedAt: iso(submittedAt + 8000),
    injectionSuspected: false,
    injectionNote: null,
    photoFileIds: [],
    recognizedAnswer: null,
    aiComment: null,
    confidence: null,
    errorNote: null,
    checkSkipped: false,
    ...patch,
  };
}

function item(id: string, patch: Partial<LessonBoardItem> = {}): LessonBoardItem {
  return {
    id,
    homeworkNumberId: `num_${id}`,
    number: id,
    conditionLatex: null,
    reason: "NEW",
    minutes: null,
    comment: null,
    isExtra: false,
    result: null,
    createdAt: iso(START - 2 * MINUTE),
    markedAt: null,
    topicTitle: "Тема",
    studentStatus: null,
    submission: null,
    answerLatex: null,
    inHomeworkUntil: null,
    ...patch,
  };
}

function board(patch: Partial<LessonBoardModel> = {}): LessonBoardModel {
  return {
    serverNow: iso(START),
    id: "les",
    title: "Урок",
    kind: "LESSON",
    status: "ACTIVE",
    startsAt: iso(START),
    createdAt: iso(START - 24 * 60 * MINUTE),
    finishedAt: null,
    durationMinutes: 90,
    isOpen: false,
    capacity: null,
    hasTeacher: true,
    joinRequests: [],
    leaders: [{ id: "t1", name: "Анна" }],
    manage: { canDelete: true, canLeave: false, primaryName: "Анна" },
    leaderControl: null,
    participants: [
      {
        id: "p1",
        studentId: "s1",
        studentName: "Артём",
        speed: null,
        planSummary: "…",
        planGeneratedAt: iso(START - MINUTE),
        planError: "plan-error:failed",
        createdAt: iso(START - 2 * MINUTE),
        planRequestedAt: iso(START - 2 * MINUTE),
        joinedAt: null,
        attendance: "UNKNOWN",
        items: [item("1"), item("2", { isExtra: true })],
        editedAfterPlan: false,
        inHomeworkUntil: {},
      },
      {
        id: "p2",
        studentId: "s2",
        studentName: "Полина",
        speed: null,
        planSummary: null,
        planGeneratedAt: null,
        planError: null,
        createdAt: iso(START),
        planRequestedAt: iso(START),
        joinedAt: null,
        attendance: "UNKNOWN",
        items: [],
        editedAfterPlan: false,
        inHomeworkUntil: {},
      },
    ],
    aiAvailable: true,
    idleWarnMinutes: 8,
    idleAlertMinutes: 15,
    signature: "",
    boardPdfUntil: null,
    call: null,
    ...patch,
  };
}

test("set parts and the id lists of a save", () => {
  const items = [item("1"), item("2", { isExtra: true }), item("3"), item("4", { isExtra: true })];
  const parts = splitParts(items);
  assert.deepEqual(parts.main.map((entry) => entry.id), ["1", "3"]);
  assert.deepEqual(parts.extra.map((entry) => entry.id), ["2", "4"]);
  const ids = setIdsOf(items);
  assert.deepEqual(ids, { mainIds: ["num_1", "num_3"], extraIds: ["num_2", "num_4"] });
  assert.deepEqual(withoutNumber(ids, "num_3"), { mainIds: ["num_1"], extraIds: ["num_2", "num_4"] });
  assert.deepEqual(withoutNumber(ids, "num_4"), { mainIds: ["num_1", "num_3"], extraIds: ["num_2"] });
  assert.deepEqual(withNumber(ids, "num_9", false), { mainIds: ["num_1", "num_3", "num_9"], extraIds: ["num_2", "num_4"] });
  assert.deepEqual(withNumber(ids, "num_9", true), { mainIds: ["num_1", "num_3"], extraIds: ["num_2", "num_4", "num_9"] });
});

test("availableNumbers: the numbers of a topic that are not in the set yet", () => {
  const topic = { topicId: "t", topicTitle: "T", numbers: [{ id: "a", number: "1" }, { id: "b", number: "2" }, { id: "c", number: "3" }] };
  assert.deepEqual(availableNumbers(topic, ["b"]).map((entry) => entry.id), ["a", "c"]);
  assert.deepEqual(availableNumbers(undefined, []), []);
});

test("cache patches touch only the addressed participant / item", () => {
  const source = board();
  const replaced = replaceParticipantItems(source, "p1", [item("9")]);
  assert.deepEqual(replaced.participants[0]?.items.map((entry) => entry.id), ["9"]);
  assert.equal(replaced.participants[1], source.participants[1]);

  const patched = patchBoardItem(source, "p1", "2", { result: "SOLVED", studentStatus: "GREEN" });
  assert.equal(patched.participants[0]?.items[1]?.result, "SOLVED");
  assert.equal(patched.participants[0]?.items[1]?.studentStatus, "GREEN");
  assert.equal(patched.participants[0]?.items[0]?.result, null);

  const pending = markParticipantPending(source, "p1");
  assert.equal(pending.participants[0]?.planGeneratedAt, null);
  assert.equal(pending.participants[0]?.planError, null);
  // The set and the summary stay until the new plan arrives.
  assert.equal(pending.participants[0]?.items.length, 2);
  assert.equal(pending.participants[0]?.planSummary, "…");
});

test("participantLive: counts, last activity, idle level and minutes per problem", () => {
  const lesson = { status: "ACTIVE" as const, startsAt: iso(START), idleWarnMinutes: 8, idleAlertMinutes: 15 };
  const participant = {
    joinedAt: iso(START + MINUTE),
    items: [
      item("1", { submission: submission(START + 6 * MINUTE) }),
      item("2", { submission: submission(START + 16 * MINUTE) }),
      item("3"),
      item("4", { isExtra: true }),
    ],
  };
  const live = participantLive(participant, lesson, START + 25 * MINUTE);
  assert.equal(live.submittedCount, 2);
  assert.equal(live.totalCount, 4);
  assert.equal(live.lastActivityAt, START + 16 * MINUTE);
  assert.deepEqual(live.idle, { level: "warn", idleMinutes: 9 });
  assert.deepEqual(live.spentByItemId, { "1": 5, "2": 10 });
});

test("participantLive: nobody joined — idle is counted from the lesson start", () => {
  const lesson = { status: "ACTIVE" as const, startsAt: iso(START), idleWarnMinutes: 8, idleAlertMinutes: 15 };
  const live = participantLive({ joinedAt: null, items: [item("1")] }, lesson, START + 25 * MINUTE);
  assert.equal(live.lastActivityAt, null);
  assert.deepEqual(live.idle, { level: "alert", idleMinutes: 25 });
  assert.deepEqual(live.spentByItemId, {});
});

test("participantLive: no idle chip outside a live lesson, no minutes without a start time", () => {
  const participant = { joinedAt: iso(START), items: [item("1", { submission: submission(START + 5 * MINUTE) })] };
  const finished = participantLive(participant, { status: "FINISHED", startsAt: iso(START), idleWarnMinutes: 8, idleAlertMinutes: 15 }, START + 200 * MINUTE);
  assert.equal(finished.idle, null);
  assert.deepEqual(finished.spentByItemId, { "1": 5 });
  const unscheduled = participantLive(participant, { status: "PLANNED", startsAt: null, idleWarnMinutes: 8, idleAlertMinutes: 15 }, START);
  assert.equal(unscheduled.idle, null);
  assert.deepEqual(unscheduled.spentByItemId, {});
});

test("minutesAgo: whole minutes, never negative", () => {
  assert.equal(minutesAgo(iso(START), START + 59_000), 0);
  assert.equal(minutesAgo(iso(START), START + 61_000), 1);
  assert.equal(minutesAgo(iso(START + MINUTE), START), 0);
  assert.equal(minutesAgo("nonsense", START), 0);
});

test("scheduledStatus: the open window (5 min before … 20 min after), the arrived status without a start", () => {
  const lesson = board({ status: "PLANNED" });
  assert.equal(scheduledStatus(lesson, START - 5 * MINUTE - 1), "PLANNED");
  // The lesson opens for work 5 minutes before its start…
  assert.equal(scheduledStatus(lesson, START - 5 * MINUTE), "ACTIVE");
  assert.equal(scheduledStatus(lesson, START), "ACTIVE");
  // …and stays open 20 minutes after its end for late submissions.
  assert.equal(scheduledStatus(lesson, START + 90 * MINUTE), "ACTIVE");
  assert.equal(scheduledStatus(lesson, START + 110 * MINUTE), "FINISHED");
  assert.equal(scheduledStatus(board({ startsAt: null, status: "FINISHED" }), START), "FINISHED");
  assert.equal(scheduledStatus(board({ finishedAt: iso(START + 10 * MINUTE) }), START + 11 * MINUTE), "FINISHED");
});

test("hasScheduleMovedOn: only a forward move of the open window asks for a re-read", () => {
  assert.equal(hasScheduleMovedOn(board({ status: "PLANNED" }), START - 6 * MINUTE), false);
  assert.equal(hasScheduleMovedOn(board({ status: "PLANNED" }), START - 5 * MINUTE), true);
  assert.equal(hasScheduleMovedOn(board({ status: "ACTIVE" }), START + 109 * MINUTE), false);
  assert.equal(hasScheduleMovedOn(board({ status: "ACTIVE" }), START + 110 * MINUTE), true);
  // The server already says ACTIVE while the local clock is still a moment before the window.
  assert.equal(hasScheduleMovedOn(board({ status: "ACTIVE" }), START - 5 * MINUTE - 500), false);
  assert.equal(hasScheduleMovedOn(board({ status: "FINISHED" }), START + 10 * MINUTE), false);
  assert.equal(hasScheduleMovedOn(board({ status: "PLANNED", startsAt: null }), START + 10 * MINUTE), false);
});

test("nextScheduleRefreshDelay: the next edge of the open window plus one second", () => {
  // The window opens 5 minutes before the start.
  assert.equal(nextScheduleRefreshDelay(board({ status: "PLANNED" }), START - 10 * MINUTE), 5 * MINUTE + 1000);
  // Inside the window, before the start: the start by schedule is an edge too (a co-leader can no longer
  // step down, «Перенести» goes, results open; 93-sync-lessons §2.7.8).
  assert.equal(nextScheduleRefreshDelay(board({ status: "ACTIVE" }), START - 3 * MINUTE), 3 * MINUTE + 1000);
  // It closes 20 minutes after the scheduled end (90 min).
  assert.equal(nextScheduleRefreshDelay(board({ status: "ACTIVE" }), START + 30 * MINUTE), 80 * MINUTE + 1000);
  assert.equal(nextScheduleRefreshDelay(board({ status: "FINISHED" }), START + 30 * MINUTE), null);
  assert.equal(nextScheduleRefreshDelay(board({ startsAt: null, status: "PLANNED" }), START), null);
  // The window has closed but the board still says ACTIVE: nothing to wait for, the tick re-reads it.
  assert.equal(nextScheduleRefreshDelay(board({ status: "ACTIVE" }), START + 111 * MINUTE), null);
  // Further than a timer can wait (about 24.8 days).
  assert.equal(nextScheduleRefreshDelay(board({ status: "PLANNED", startsAt: iso(START + 40 * 24 * 60 * MINUTE) }), START), null);
});

test("needsSchedule: an unscheduled lesson that is not finished", () => {
  assert.equal(needsSchedule({ startsAt: null, status: "PLANNED" }), true);
  assert.equal(needsSchedule({ startsAt: null, status: "FINISHED" }), false);
  assert.equal(needsSchedule({ startsAt: iso(START), status: "PLANNED" }), false);
});

test("handout names: the day of the lesson (Moscow) and the student, as the sheet itself says", () => {
  // 22:30 UTC on the 21st is already the 22nd in Moscow.
  const lesson = { kind: "LESSON", date: "2026-12-21T22:30:00.000Z", title: "Занятие 22 дек., 18:00", studentNames: ["Илья Смирнов"] } as const;
  assert.equal(handoutFileName(lesson), "Занятие 22 декабря — Илья Смирнов.pdf");
  assert.equal(handoutFileName(lesson, { answers: true }), "Ответы — Занятие 22 декабря — Илья Смирнов.pdf");
  assert.equal(handoutFileName(lesson, { format: "html" }), "Занятие 22 декабря — Илья Смирнов.html");
  // Several students: the title of the lesson; a colon is not allowed in a file name.
  assert.equal(handoutFileName({ ...lesson, studentNames: ["Илья Смирнов", "Анна Котова"] }), "Занятие 22 декабря — Занятие 22 дек., 18.00.pdf");
  assert.equal(handoutFileName({ ...lesson, kind: "HOMEWORK" }, { answers: true }), "Ответы — ДЗ 22 декабря — Илья Смирнов.pdf");
  assert.notEqual(handoutFileId("les", {}), handoutFileId("les", { answers: true }));
  assert.notEqual(handoutFileId("les", {}), handoutFileId("les", { studentId: "s1" }));
  assert.notEqual(handoutFileId("les", {}), handoutFileId("les", { format: "html" }));
});

test("applyPendingResults: a board read that predates a mark in flight keeps the optimistic mark (#222)", () => {
  const read = board();
  // Nothing in flight: the read is shown as it is (same object, nothing re-rendered).
  assert.equal(applyPendingResults(read, {}), read);
  const shown = applyPendingResults(read, { "2": { participantId: "p1", result: "SOLVED" } });
  assert.equal(shown.participants[0]?.items[1]?.result, "SOLVED");
  assert.equal(shown.participants[0]?.items[0]?.result, null);
  assert.equal(read.participants[0]?.items[1]?.result, null);
  // A read that already carries the mark, or an item that is gone, changes nothing.
  const fresh = board({ participants: [{ ...read.participants[0]!, items: [item("1"), item("2", { result: "SOLVED" })] }] });
  assert.equal(applyPendingResults(fresh, { "2": { participantId: "p1", result: "SOLVED" } }), fresh);
  assert.equal(applyPendingResults(read, { gone: { participantId: "p1", result: "PARTIAL" } }), read);
  // Clearing a mark is a pending value too.
  const cleared = applyPendingResults(fresh, { "2": { participantId: "p1", result: null } });
  assert.equal(cleared.participants[0]?.items[1]?.result, null);
});

test("AI pick: offered while the planner is on, no plan is built and the lesson is not over", () => {
  assert.equal(canAiPick(board(), false), true);
  assert.equal(canAiPick(board(), true), false);
  assert.equal(canAiPick(board({ status: "FINISHED" }), false), false);
  assert.equal(canAiPick(board({ aiAvailable: false }), false), false);
  assert.equal(canAiPick(board({ status: "PLANNED" }), false), true);
});

test("AI pick modes: none for an empty set; a regular lesson has no replace (no «Пересобрать»)", () => {
  assert.deepEqual(aiPickModes(false, false), []);
  assert.deepEqual(aiPickModes(false, true), []);
  assert.deepEqual(aiPickModes(true, false), ["append", "edit"]);
  assert.deepEqual(aiPickModes(true, true), ["append", "edit", "replace"]);
});

test("AI pick request: the body the site sends for each mode", () => {
  // An empty set is picked from the comment alone, whatever the mode.
  assert.deepEqual(aiPickRequest({ mode: "edit", note: "  логарифмы ", addCount: 3 }, false, false), { teacherNote: "логарифмы" });
  assert.deepEqual(aiPickRequest({ mode: "append", note: "", addCount: 5 }, true, false), { teacherNote: "", addCount: 5 });
  assert.deepEqual(aiPickRequest({ mode: "edit", note: "убери 283005", addCount: 3 }, true, false), { teacherNote: "убери 283005", edit: true });
  // An edit needs the instruction.
  assert.equal(aiPickRequest({ mode: "edit", note: "   ", addCount: 3 }, true, false), null);
  assert.deepEqual(aiPickRequest({ mode: "replace", note: "заново", addCount: 3 }, true, true), { teacherNote: "заново" });
  // A regular lesson never replaces: the mode falls back to appending.
  assert.deepEqual(aiPickRequest({ mode: "replace", note: "заново", addCount: 3 }, true, false), { teacherNote: "заново", addCount: 3 });
  assert.equal(normalizeAddCount(0), 1);
  assert.equal(normalizeAddCount(99), 10);
  assert.equal(normalizeAddCount(Number.NaN), 3);
});

test("attendance: shown from the lesson's start; a mark patches one participant", () => {
  assert.equal(showsAttendance(board({ status: "PLANNED" })), false);
  assert.equal(showsAttendance(board({ status: "ACTIVE" })), true);
  assert.equal(showsAttendance(board({ status: "FINISHED" })), true);
  const patched = patchParticipant(board(), "p2", { attendance: "LATE" });
  assert.deepEqual(patched.participants.map((participant) => participant.attendance), ["UNKNOWN", "LATE"]);
});

test("join requests: decided while the lesson runs; a decided one leaves the list", () => {
  const request = { id: "jr1", studentId: "s9", studentName: "Вера", createdAt: iso(START + MINUTE) };
  assert.equal(showsJoinRequests(board({ status: "ACTIVE", joinRequests: [request] })), true);
  assert.equal(showsJoinRequests(board({ status: "PLANNED", joinRequests: [request] })), false);
  assert.equal(showsJoinRequests(board({ status: "ACTIVE", joinRequests: [] })), false);
  assert.deepEqual(withoutJoinRequest(board({ joinRequests: [request] }), "jr1").joinRequests, []);
});

test("leaders: added at the end once; removing the primary makes the next one primary", () => {
  assert.deepEqual(withLeader(["a"], "b"), ["a", "b"]);
  assert.deepEqual(withLeader(["a", "b"], "a"), ["a", "b"]);
  assert.deepEqual(withoutLeader(["a", "b", "c"], "a"), ["b", "c"]);
  assert.deepEqual(withoutLeader([], "a"), []);
});

test("canMove / moveReady: a timed lesson that has not begun; a new future time with its hour", () => {
  assert.equal(canMove({ startsAt: iso(START), status: "PLANNED" }), true);
  assert.equal(canMove({ startsAt: iso(START), status: "ACTIVE" }), false);
  assert.equal(canMove({ startsAt: iso(START), status: "FINISHED" }), false);
  // An untimed lesson gets its time from the banner, not from «Перенести».
  assert.equal(canMove({ startsAt: null, status: "PLANNED" }), false);

  const zone = fixedOffsetZone(180);
  // Device-local «now» (the picker's own clock): 16 Nov 2026, 12:00.
  const now = new Date(2026, 10, 16, 12, 0);
  const current = parseLocalDateTimeInput("2026-11-20T18:00", zone)?.toISOString() ?? null;
  assert.equal(moveReady("", current, now, zone), false);
  assert.equal(moveReady("   ", current, now, zone), false);
  // A day without its time cannot be sent (no 23:59 default for a lesson start).
  assert.equal(moveReady("2026-11-21", current, now, zone), false);
  // In the past.
  assert.equal(moveReady("2026-11-16T11:55", current, now, zone), false);
  assert.equal(moveReady("2026-11-15T18:00", current, now, zone), false);
  // The current start again changes nothing.
  assert.equal(moveReady("2026-11-20T18:00", current, now, zone), false);
  assert.equal(moveReady("2026-11-20T18:05", current, now, zone), true);
  assert.equal(moveReady("2026-11-16T12:05", current, now, zone), true);
  // The untimed banner: no current start to compare with.
  assert.equal(moveReady("2026-11-20T18:00", null, now, zone), true);
  // «Перенести» opens on the current start (the site's `formatPickerValue(startsAt)`): the field reads it in
  // the device zone, and it cannot be sent until it is changed.
  assert.equal(toLocalDateTimeInput(current, zone), "2026-11-20T18:00");
  assert.equal(moveReady(toLocalDateTimeInput(current, zone), current, now, zone), false);
});

test("results before the start: hidden, unless one is already set (it can be cleared)", () => {
  assert.equal(resultsHidden({ status: "PLANNED" }), true);
  assert.equal(resultsHidden({ status: "ACTIVE" }), false);
  assert.equal(resultsHidden({ status: "FINISHED" }), false);
  assert.equal(showsResultToggle({ status: "PLANNED" }, { result: null }), false);
  assert.equal(showsResultToggle({ status: "PLANNED" }, { result: "SOLVED" }), true);
  assert.equal(showsResultToggle({ status: "ACTIVE" }, { result: null }), true);
  assert.equal(showsResultToggle({ status: "FINISHED" }, { result: null }), true);
});

test("canAddToParticipant: a finished lesson's empty set stays empty", () => {
  assert.equal(canAddToParticipant({ status: "FINISHED" }, { items: [] }), false);
  assert.equal(canAddToParticipant({ status: "FINISHED" }, { items: [item("1")] }), true);
  assert.equal(canAddToParticipant({ status: "ACTIVE" }, { items: [] }), true);
  assert.equal(canAddToParticipant({ status: "PLANNED" }, { items: [] }), true);
});

test("leadersLine: names, primary first, the viewer as «вы» (owner 09.12.2026)", () => {
  const texts = { you: "вы", noLeader: "Ведущего пока нет", leadersSelf: "Ведёте вы", leadersOne: "Ведёт: {names}", leadersMany: "Ведут: {names}" };
  assert.equal(leadersLine([], "t1", texts), "Ведущего пока нет");
  assert.equal(leadersLine([{ id: "t1", name: "Анна Петрова" }], "t1", texts), "Ведёте вы");
  assert.equal(leadersLine([{ id: "t1", name: "Анна Петрова" }], "dev", texts), "Ведёт: Анна Петрова");
  assert.equal(leadersLine([{ id: "t1", name: "Анна Петрова" }, { id: "t2", name: "Игорь Соколов" }], "t2", texts), "Ведут: Анна Петрова, вы");
  assert.equal(leadersLine([{ id: "t1", name: "Анна Петрова" }, { id: "t2", name: "Игорь Соколов" }], "dev", texts), "Ведут: Анна Петрова, Игорь Соколов");
});

test("showsWhiteboardButton: a timed lesson inside its whiteboard window (30 min before … 1 h after the end)", () => {
  const lesson = { startsAt: iso(START), durationMinutes: 90 };
  assert.equal(showsWhiteboardButton(lesson, START - 31 * MINUTE), false);
  assert.equal(showsWhiteboardButton(lesson, START - 30 * MINUTE), true);
  assert.equal(showsWhiteboardButton(lesson, START + 45 * MINUTE), true);
  // The end is START + 90 min; the board stays an hour more.
  assert.equal(showsWhiteboardButton(lesson, START + 149 * MINUTE), true);
  assert.equal(showsWhiteboardButton(lesson, START + 150 * MINUTE), false);
  assert.equal(showsWhiteboardButton({ startsAt: null, durationMinutes: 60 }, START), false);
});

test("addPickerTopics: the bank minus the set, no statuses or lesson marks, the homework footnote, empty topics dropped", () => {
  const bank = [
    { topicId: "t1", topicTitle: "Дроби", numbers: [{ id: "n1", number: "010101" }, { id: "n2", number: "010102" }] },
    { topicId: "t2", topicTitle: "Проценты", numbers: [{ id: "n3", number: "020101" }] },
    { topicId: "t3", topicTitle: "Пустая", numbers: [] },
  ];
  const topics = addPickerTopics(bank, ["n1", "n3"], { n2: "2026-12-24T20:59:00.000Z" });
  assert.deepEqual(topics, [
    {
      id: "t1",
      title: "Дроби",
      totalNumbers: 1,
      conditionsLoaded: false,
      numbers: [{ id: "n2", number: "010102", lessonMark: null, inHomeworkUntil: "2026-12-24T20:59:00.000Z" }],
    },
  ]);
  // The bank knows no student statuses: the cards carry no badge (`status` absent, not null).
  assert.equal("status" in (topics[0]?.numbers[0] ?? {}), false);
  assert.deepEqual(addPickerTopics(bank, [], {}).map((topic) => topic.numbers.length), [2, 1]);
});

test("withNumbers: several picked numbers go to the end of one part, once each, in the order picked", () => {
  const ids = { mainIds: ["a"], extraIds: ["b"] };
  assert.deepEqual(withNumbers(ids, ["c", "d"], false), { mainIds: ["a", "c", "d"], extraIds: ["b"] });
  assert.deepEqual(withNumbers(ids, ["d", "c"], true), { mainIds: ["a"], extraIds: ["b", "d", "c"] });
  // Already in the set, or picked twice: added once at most.
  assert.deepEqual(withNumbers(ids, ["a", "c", "c", "b"], false), { mainIds: ["a", "c"], extraIds: ["b"] });
  assert.deepEqual(withNumbers(ids, [], true), ids);
});

test("shownAttendance: a fresh click wins over a stale board read for 10 seconds", () => {
  const since = START;
  const pending = { value: "PRESENT" as const, since };
  assert.equal(shownAttendance("UNKNOWN", undefined, START), "UNKNOWN");
  // A read that left before the click was saved.
  assert.equal(shownAttendance("UNKNOWN", pending, since + 3000), "PRESENT");
  assert.equal(shownAttendance("UNKNOWN", pending, since + 9999), "PRESENT");
  // After the grace the server's value is taken (someone else changed it).
  assert.equal(shownAttendance("LATE", pending, since + 10_000), "LATE");
  // The same value is a confirmation at any time.
  assert.equal(shownAttendance("PRESENT", pending, since + 1), "PRESENT");
});
