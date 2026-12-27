// Ported from the site (tests/open-lesson.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  OPEN_LESSON_MAX_CAPACITY,
  normalizeCapacity,
  resolveLeadState,
  resolveSignupState,
  seatsLeft,
  scheduleListParts,
  type ScheduleLesson
} from "@/domain/open-lesson";

/** Ученик не просился присоединиться. */
const NO_REQUEST = { joinRequest: null };
const asked = (joinRequest: "PENDING" | "APPROVED" | "DECLINED" | null) => ({ joinRequest });

test("normalizeCapacity: число мест прижимается к границам, мусор — null", () => {
  assert.equal(normalizeCapacity(10), 10);
  assert.equal(normalizeCapacity("12"), 12);
  assert.equal(normalizeCapacity(7.9), 7);
  assert.equal(normalizeCapacity(0), 1);
  assert.equal(normalizeCapacity(-5), 1);
  assert.equal(normalizeCapacity(500), OPEN_LESSON_MAX_CAPACITY);
  assert.equal(normalizeCapacity(""), null);
  assert.equal(normalizeCapacity("   "), null);
  assert.equal(normalizeCapacity("много"), null);
  assert.equal(normalizeCapacity(undefined), null);
  assert.equal(normalizeCapacity(null), null);
});

test("seatsLeft: без ограничения — null, перебор не уходит в минус", () => {
  assert.equal(seatsLeft(null, 100), null);
  assert.equal(seatsLeft(10, 3), 7);
  assert.equal(seatsLeft(10, 10), 0);
  assert.equal(seatsLeft(10, 12), 0);
});

test("resolveSignupState: до начала можно записаться, пока есть места", () => {
  assert.equal(resolveSignupState({ status: "PLANNED", capacity: 10, taken: 3, enrolled: false, ...NO_REQUEST }), "available");
  assert.equal(resolveSignupState({ status: "PLANNED", capacity: null, taken: 300, enrolled: false, ...NO_REQUEST }), "available");
  assert.equal(resolveSignupState({ status: "PLANNED", capacity: 10, taken: 10, enrolled: false, ...NO_REQUEST }), "full");
});

test("resolveSignupState: записанный ученик отписывается только до начала", () => {
  assert.equal(resolveSignupState({ status: "PLANNED", capacity: 10, taken: 10, enrolled: true, ...NO_REQUEST }), "enrolled");
  assert.equal(resolveSignupState({ status: "ACTIVE", capacity: 10, taken: 4, enrolled: true, ...NO_REQUEST }), "locked");
  assert.equal(resolveSignupState({ status: "FINISHED", capacity: 10, taken: 4, enrolled: true, ...NO_REQUEST }), "locked");
});

test("resolveSignupState: на прошедшее занятие не попасть", () => {
  assert.equal(resolveSignupState({ status: "FINISHED", capacity: null, taken: 0, enrolled: false, ...NO_REQUEST }), "closed");
  // Учитель завершил урок досрочно — тоже конец, просьба больше не нужна.
  assert.equal(resolveSignupState({ status: "FINISHED", capacity: 10, taken: 1, enrolled: false, ...asked("PENDING") }), "closed");
});

test("resolveSignupState: после начала сам не записаться — только попроситься, пока урок идёт", () => {
  assert.equal(resolveSignupState({ status: "ACTIVE", capacity: 10, taken: 1, enrolled: false, ...NO_REQUEST }), "request");
  assert.equal(resolveSignupState({ status: "ACTIVE", capacity: null, taken: 50, enrolled: false, ...NO_REQUEST }), "request");
  // Места кончились — и попроситься нельзя.
  assert.equal(resolveSignupState({ status: "ACTIVE", capacity: 3, taken: 3, enrolled: false, ...NO_REQUEST }), "full");
  // Пущенный учителем — участник: отписаться уже нельзя.
  assert.equal(resolveSignupState({ status: "ACTIVE", capacity: 10, taken: 2, enrolled: true, ...asked("APPROVED") }), "locked");
});

test("resolveSignupState: просьба ждёт ответа, отказ окончательный", () => {
  assert.equal(resolveSignupState({ status: "ACTIVE", capacity: 10, taken: 1, enrolled: false, ...asked("PENDING") }), "requested");
  // Места кончились, пока просьба ждала, — решает ведущий.
  assert.equal(resolveSignupState({ status: "ACTIVE", capacity: 1, taken: 1, enrolled: false, ...asked("PENDING") }), "requested");
  assert.equal(resolveSignupState({ status: "ACTIVE", capacity: 10, taken: 1, enrolled: false, ...asked("DECLINED") }), "declined");
  // До начала просьбы не нужны: обычная запись.
  assert.equal(resolveSignupState({ status: "PLANNED", capacity: 10, taken: 1, enrolled: false, ...asked("DECLINED") }), "available");
});

test("resolveLeadState: свободное занятие можно взять, пока оно не прошло", () => {
  assert.equal(resolveLeadState({ status: "PLANNED", teacherId: null, viewerId: "t1" }), "claim");
  assert.equal(resolveLeadState({ status: "ACTIVE", teacherId: null, viewerId: "t1" }), "claim");
  assert.equal(resolveLeadState({ status: "FINISHED", teacherId: null, viewerId: "t1" }), "none");
});

test("resolveLeadState: отказаться от своего занятия можно только до начала", () => {
  assert.equal(resolveLeadState({ status: "PLANNED", teacherId: "t1", viewerId: "t1" }), "release");
  assert.equal(resolveLeadState({ status: "ACTIVE", teacherId: "t1", viewerId: "t1" }), "own");
  assert.equal(resolveLeadState({ status: "FINISHED", teacherId: "t1", viewerId: "t1" }), "own");
});

test("resolveLeadState: к занятию с ведущим можно присоединиться, пока оно не прошло", () => {
  assert.equal(resolveLeadState({ status: "PLANNED", teacherId: "t2", viewerId: "t1" }), "join");
  assert.equal(resolveLeadState({ status: "ACTIVE", teacherId: "t2", viewerId: "t1" }), "join");
  assert.equal(resolveLeadState({ status: "FINISHED", teacherId: "t2", viewerId: "t1" }), "taken");
  // Основного ведущего удалили, соведущие остались: занятие не «без ведущего».
  assert.equal(resolveLeadState({ status: "PLANNED", teacherId: null, coTeacherIds: ["t3"], viewerId: "t1" }), "join");
  assert.equal(resolveLeadState({ status: "FINISHED", teacherId: null, coTeacherIds: ["t3"], viewerId: "t1" }), "taken");
});

test("resolveLeadState: соведущий ведёт занятие наравне с основным", () => {
  assert.equal(resolveLeadState({ status: "PLANNED", teacherId: "t2", coTeacherIds: ["t1"], viewerId: "t1" }), "release");
  assert.equal(resolveLeadState({ status: "ACTIVE", teacherId: "t2", coTeacherIds: ["t3", "t1"], viewerId: "t1" }), "own");
  assert.equal(resolveLeadState({ status: "FINISHED", teacherId: "t2", coTeacherIds: ["t1"], viewerId: "t1" }), "own");
});

test("lessonLeaderIds: основной первым, соведущие по порядку, без повторов", async () => {
  const { lessonLeaderIds } = await import("@/domain/lesson-leaders");

  assert.deepEqual(lessonLeaderIds({ teacherId: "t1", coTeacherIds: ["t2", "t3"] }), ["t1", "t2", "t3"]);
  assert.deepEqual(lessonLeaderIds({ teacherId: null, coTeacherIds: ["t2"] }), ["t2"]);
  assert.deepEqual(lessonLeaderIds({ teacherId: "t1", coTeacherIds: ["t1", "t2"] }), ["t1", "t2"]);
  assert.deepEqual(lessonLeaderIds({ teacherId: null, coTeacherIds: [] }), []);
});

test("isOwnScheduleLesson: «моё» — записан ученик или ведёт учитель; у разработчика своих нет", async () => {
  const { isOwnScheduleLesson } = await import("@/domain/open-lesson");

  assert.equal(isOwnScheduleLesson({ enrolled: true, canOpenBoard: false }, "STUDENT"), true);
  assert.equal(isOwnScheduleLesson({ enrolled: false, canOpenBoard: false }, "STUDENT"), false);
  assert.equal(isOwnScheduleLesson({ enrolled: false, canOpenBoard: true }, "TEACHER"), true);
  assert.equal(isOwnScheduleLesson({ enrolled: false, canOpenBoard: false }, "TEACHER"), false);
  // Разработчик открывает доску любого занятия — это не делает занятие «его».
  assert.equal(isOwnScheduleLesson({ enrolled: false, canOpenBoard: true }, "DEVELOPER"), false);
});

test("resolveSignupState: последнее место занято другим — «мест нет», а записанный остаётся записанным", () => {
  // Места закончились ровно на записи: тот, кто успел, видит «записан», остальные — «мест нет».
  assert.equal(resolveSignupState({ status: "PLANNED", capacity: 1, taken: 1, enrolled: true, ...NO_REQUEST }), "enrolled");
  assert.equal(resolveSignupState({ status: "PLANNED", capacity: 1, taken: 1, enrolled: false, ...NO_REQUEST }), "full");
  // Мест стало меньше, чем записанных (лимит уменьшили): записаться нельзя, счётчик не уходит в минус.
  assert.equal(resolveSignupState({ status: "PLANNED", capacity: 2, taken: 5, enrolled: false, ...NO_REQUEST }), "full");
});

test("leaderNamesExceptViewer: учитель не видит себя в «Ведёт …», остальные ведущие остаются по порядку", async () => {
  const { leaderNamesExceptViewer } = await import("@/domain/open-lesson");
  const leaders = [
    { id: "t1", name: "Анна Петрова" },
    { id: "t2", name: "Олег Иванов" },
    { id: "t3", name: "Ирина Ким" }
  ];

  assert.deepEqual(leaderNamesExceptViewer(leaders, "t1"), ["Олег Иванов", "Ирина Ким"]);
  assert.deepEqual(leaderNamesExceptViewer(leaders, "t2"), ["Анна Петрова", "Ирина Ким"]);
  assert.deepEqual(leaderNamesExceptViewer(leaders, "x"), ["Анна Петрова", "Олег Иванов", "Ирина Ким"]);
  assert.deepEqual(leaderNamesExceptViewer([{ id: "t1", name: "Анна Петрова" }], "t1"), []);
});

test("части расписания: свои и остальные подписаны, когда есть и те и другие", () => {
  const texts = { mine: "Мои занятия", open: "Открытые занятия", canSignUp: "Можно записаться", canLead: "Можно вести", canSignUpHint: "до начала", canLeadHint: "откроется доска" };
  const lesson = (over: Partial<Pick<ScheduleLesson, "enrolled" | "canOpenBoard" | "signup" | "lead">> = {}) => ({
    enrolled: false,
    canOpenBoard: false,
    signup: null,
    lead: null,
    ...over
  });
  const mine = lesson({ enrolled: true, signup: "enrolled" });

  assert.deepEqual(scheduleListParts([mine, lesson({ signup: "available" })], "STUDENT", texts), {
    own: "Мои занятия",
    other: "Можно записаться",
    otherHint: "до начала"
  });
  // Только свои или только чужие — «Мои занятия» подписывать нечего.
  assert.equal(scheduleListParts([mine], "STUDENT", texts).own, null);
  assert.equal(scheduleListParts([lesson({ signup: "available" })], "STUDENT", texts).own, null);
  // Мест нет или учитель отказал — записаться нельзя, подпись этого не обещает. Просьба ждёт ответа — ещё можно.
  assert.equal(scheduleListParts([lesson({ signup: "full" }), lesson({ signup: "declined" })], "STUDENT", texts).other, "Открытые занятия");
  assert.equal(scheduleListParts([lesson({ signup: "full" }), lesson({ signup: "requested" })], "STUDENT", texts).other, "Можно записаться");

  const own = lesson({ canOpenBoard: true, lead: "release" });
  assert.deepEqual(scheduleListParts([own, lesson({ lead: "join" })], "TEACHER", texts), { own: "Мои занятия", other: "Можно вести", otherHint: "откроется доска" });
  assert.equal(scheduleListParts([own, lesson({ lead: "none" })], "TEACHER", texts).other, "Открытые занятия");
  // Взять или записаться нельзя — подсказка об этом не рассказывает.
  assert.equal(scheduleListParts([own, lesson({ lead: "none" })], "TEACHER", texts).otherHint, null);
});
