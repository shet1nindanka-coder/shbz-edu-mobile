// Ported from the site (tests/lesson-call.test.ts): the same cases against the ported modules (`lesson-call.ts`,
// `lesson-call-link.ts`). Left out: the nginx config of the video server (the site only).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  CALL_REMOVAL_TTL_MS,
  callIntruders,
  callUserId,
  describeBrowser,
  hasCallSeat,
  isCallRemovalActive,
  LESSON_CALL_MAX_STUDENTS,
  lessonCallPhase,
  lessonCallRoomName,
  lessonCallsEnabled,
  lessonCallWindow,
  lessonIdFromCallRoom,
  parseCallFailure,
  parseIdList,
  seatsExceedCall
} from "@/domain/lesson-call";
import { lessonCallPath, safeCallNextPath } from "@/domain/lesson-call-link";
import { SITE_HOST } from "@/domain/site-host";
import { plural } from "@/lib/i18n";
import { ru } from "@/lib/i18n/dictionaries/ru";

const START = Date.UTC(2026, 11, 23, 15, 0);
const MIN = 60_000;
const lesson = { startsAt: new Date(START), durationMinutes: 60, status: "PLANNED", finishedAt: null };
const at = (minutes: number) => START + minutes * MIN;

test("окно звонка: ведущий за 30 минут, ученик за 5, закрытие через 20 минут после конца", () => {
  assert.equal(lessonCallPhase(lesson, "leader", at(-31)), "upcoming");
  assert.equal(lessonCallPhase(lesson, "leader", at(-30)), "open");
  assert.equal(lessonCallPhase(lesson, "student", at(-6)), "upcoming");
  assert.equal(lessonCallPhase(lesson, "student", at(-5)), "open");
  assert.equal(lessonCallPhase(lesson, "student", at(79)), "open");
  assert.equal(lessonCallPhase(lesson, "leader", at(80)), "closed");
  assert.equal(lessonCallPhase({ ...lesson, startsAt: null }, "leader", at(0)), "unscheduled");
  assert.equal(lessonCallWindow({ ...lesson, startsAt: null }, "leader"), null);
});

test("окно звонка: «Завершить занятие» закрывает и звонок", () => {
  const finished = { ...lesson, finishedAt: new Date(at(40)) };
  assert.equal(lessonCallPhase(finished, "leader", at(41)), "closed");
  assert.equal(lessonCallWindow(finished, "student")?.closesAt.getTime(), at(40));
});

test("комнаты: стенд и прод различаются приставкой", () => {
  assert.equal(lessonCallRoomName("stage", "abc123"), "stage-abc123");
  assert.equal(lessonIdFromCallRoom("stage", "stage-abc123"), "abc123");
  assert.equal(lessonIdFromCallRoom("prod", "stage-abc123"), null);
  assert.equal(lessonIdFromCallRoom("stage", "stage-"), null);
  assert.throws(() => lessonCallRoomName("", "abc"));
  assert.throws(() => lessonCallRoomName("a-b", "abc"));
});

test("открытое занятие: мест больше, чем помещается в звонок, — об этом сказано, если звонки включены", () => {
  assert.equal(seatsExceedCall(LESSON_CALL_MAX_STUDENTS, true), false);
  assert.equal(seatsExceedCall(String(LESSON_CALL_MAX_STUDENTS + 1), true), true);
  assert.equal(seatsExceedCall("30", false), false);
  // Поле пустое или недописанное.
  assert.equal(seatsExceedCall("", true), false);
  assert.equal(seatsExceedCall("-", true), false);
  assert.equal(plural("ru", LESSON_CALL_MAX_STUDENTS, ru.schedule.form.callSeatsForms), "В видеозвонок помещаются 11 учеников");
  // Ученику — на карточке занятия, до записи: в звонок попадёт не каждый записавшийся.
  assert.equal(
    plural("ru", LESSON_CALL_MAX_STUDENTS, ru.schedule.card.callSeatsForms),
    "В видеозвонок помещаются 11 учеников, место занимает тот, кто вошёл раньше"
  );
});

test("выключатель: никому, выбранным ведущим, всем", () => {
  const ids = { lessonCallTeacherIds: "t1, t2" };
  assert.equal(lessonCallsEnabled({ lessonCallsMode: "off", ...ids }, ["t1"]), false);
  assert.equal(lessonCallsEnabled({ lessonCallsMode: "selected", ...ids }, ["t9", "t2"]), true);
  assert.equal(lessonCallsEnabled({ lessonCallsMode: "selected", ...ids }, ["t9"]), false);
  assert.equal(lessonCallsEnabled({ lessonCallsMode: "selected", lessonCallTeacherIds: "" }, []), false);
  assert.equal(lessonCallsEnabled({ lessonCallsMode: "all", lessonCallTeacherIds: "" }, []), true);
  assert.deepEqual(parseIdList(" a ,a,,b c,d'--,x_1"), ["a", "x_1"]);
});

test("места: 12 вместе с учителем, ведущий входит всегда", () => {
  const students = (n: number) => Array.from({ length: n }, () => ({ role: "student" as const }));
  assert.equal(hasCallSeat("student", students(10)), true);
  assert.equal(hasCallSeat("student", students(11)), false, "место учителя не занимают");
  assert.equal(hasCallSeat("student", [{ role: "leader" }, ...students(10)]), true);
  assert.equal(hasCallSeat("student", [{ role: "leader" }, { role: "leader" }, ...students(10)]), false);
  assert.equal(hasCallSeat("leader", students(11)), true);
});

test("адрес возврата после входа — только ссылка звонка", () => {
  assert.equal(safeCallNextPath("/call/abc-1_2"), "/call/abc-1_2");

  for (const bad of ["//evil.ru", "https://evil.ru", "/call/", "/call/a/b", "/call/a?x=1", "/teacher", "/call/../x", "/call/a\n", null, ["/call/a"]]) {
    assert.equal(safeCallNextPath(bad), null, String(bad));
  }
});

test("the shared link of a call is an address of the site, and it leads back to the call", () => {
  assert.equal(safeCallNextPath(lessonCallPath("les_live")), "/call/les_live");
  assert.equal(`https://${SITE_HOST}${lessonCallPath("les_live")}`, "https://shbz-edu.ru/call/les_live");
});

test("причина сбоя и браузер для журнала", () => {
  assert.equal(parseCallFailure("camera_denied"), "camera_denied");
  assert.equal(parseCallFailure("<script>"), "other");
  assert.equal(
    describeBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"),
    "Safari 18.1 · iOS 18.1"
  );
  assert.equal(
    describeBrowser("Mozilla/5.0 (Linux; Android 14; Pixel) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 YaBrowser/25.8.0 Mobile Safari/537.36"),
    "Yandex 25.8 · Android 14"
  );
});

test("подключение с приписанным «#…» — тот же человек", () => {
  assert.equal(callUserId("cm123"), "cm123");
  assert.equal(callUserId("cm123#a"), "cm123");
  assert.equal(callUserId("cm123#a#b"), "cm123");
  assert.equal(callUserId("#a"), "");
});

test("удаление из звонка действует всё занятие, но не вечно", () => {
  assert.equal(isCallRemovalActive(null, START), false);
  assert.equal(isCallRemovalActive(new Date(START), at(240)), true);
  assert.equal(isCallRemovalActive(new Date(START), START + CALL_REMOVAL_TTL_MS), false);
});

test("сверка звонка: кого отключать", () => {
  const person = (identity: string) => ({ id: callUserId(identity), identity });
  const rules = {
    leaderIds: ["teacher"],
    studentIds: ["s1", "s2", "s3"],
    removedIds: ["s2"],
    developerIds: ["dev"],
    signedInIds: ["teacher", "s1", "s2", "dev", "stranger"]
  };
  const out = (...identities: string[]) => callIntruders(identities.map(person), rules).map((item) => item.identity);

  assert.deepEqual(out("teacher", "s1", "dev"), [], "свои остаются");
  assert.deepEqual(out("s1#a", "s1", "teacher#x"), ["s1#a", "teacher#x"], "сайт таких подключений не открывает");
  assert.deepEqual(out("s2"), ["s2"], "удалён ведущим");
  assert.deepEqual(out("s3"), ["s3"], "пароль сбросили — входа больше нет");
  assert.deepEqual(out("stranger"), ["stranger"], "не относится к занятию");
  // Пока звонок ученикам закрыт, их список пуст.
  assert.deepEqual(callIntruders([person("s1"), person("teacher")], { ...rules, studentIds: [] }).map((item) => item.id), ["s1"]);
});
