// Ported from the site (tests/teacher-home.test.ts): `pickNextLesson` and `laterLessonRows` — the rest of that file is about parts
// of the site's card the app does not have (99 §12). [MOBILE] cases at the end: the candidate is a row of `planner.listLessons`.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { LATER_LESSONS_LIMIT, laterLessonRows, pickNextLesson } from "@/domain/teacher-home";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";

const MINUTE = 60_000;
// Четверг, 12 ноября 2026, 09:19 по Москве.
const NOW = Date.parse("2026-11-12T09:19:00+03:00");

function lesson(
  id: string,
  startsInMinutes: number | null,
  extra: { durationMinutes?: number; status?: string; finishedAt?: Date | null; ownStudents?: number } = {}
) {
  return {
    id,
    startsAt: startsInMinutes === null ? null : new Date(NOW + startsInMinutes * MINUTE),
    durationMinutes: extra.durationMinutes ?? 60,
    status: extra.status ?? "PLANNED",
    finishedAt: extra.finishedAt ?? null,
    participantsCount: extra.ownStudents ?? 1
  };
}

const at = (iso: string) => new Date(iso);

test("pickNextLesson: идущий урок важнее ближайшего, а ближайший после него — строка «Дальше»", () => {
  const pick = pickNextLesson([lesson("solo", 200), lesson("live", -23, { durationMinutes: 90 }), lesson("later", 400)], NOW);

  assert.equal(pick?.lesson.id, "live");
  assert.equal(pick?.live, true);
  assert.deepEqual(pick?.later.map((item) => item.id), ["solo", "later"]);
});

test("pickNextLesson: без идущего урока — ближайший запланированный, остальные — за ним по порядку", () => {
  const pick = pickNextLesson([lesson("friday", 2 * 24 * 60), lesson("today", 200), lesson("tomorrow", 24 * 60)], NOW);

  assert.equal(pick?.lesson.id, "today");
  assert.equal(pick?.live, false);
  assert.deepEqual(pick?.later.map((item) => item.id), ["tomorrow", "friday"]);
});

test("laterLessonRows: под ближайшим занятием — остальные занятия сегодняшнего дня, лишние — числом", () => {
  const now = at("2026-12-24T09:00:00+03:00");
  const today = ["12:00", "14:00", "16:00", "18:00", "20:00"].map((time) => ({
    id: time,
    startsAt: at(`2026-12-24T${time}:00+03:00`)
  }));
  const tomorrow = { id: "tomorrow", startsAt: at("2026-12-25T10:00:00+03:00") };
  const day = laterLessonRows([...today, tomorrow], { live: false, now, zone: SCHOOL_ZONE });

  assert.equal(day.today, true);
  assert.deepEqual(day.rows.map((row) => row.id), today.slice(0, LATER_LESSONS_LIMIT).map((row) => row.id));
  assert.equal(day.hidden, today.length - LATER_LESSONS_LIMIT);
});

test("laterLessonRows: сегодня больше ничего — завтрашнее показываем, только пока урок идёт", () => {
  const now = at("2026-12-24T09:00:00+03:00");
  const tomorrow = [{ id: "a", startsAt: at("2026-12-25T10:00:00+03:00") }, { id: "b", startsAt: at("2026-12-25T12:00:00+03:00") }];

  assert.deepEqual(laterLessonRows(tomorrow, { live: false, now, zone: SCHOOL_ZONE }), { rows: [], today: false, hidden: 0 });
  assert.deepEqual(
    laterLessonRows(tomorrow, { live: true, now, zone: SCHOOL_ZONE }).rows.map((row) => row.id),
    ["a"]
  );
});

test("laterLessonRows: «сегодня» — по календарю учителя, а не сервера", () => {
  // 23:30 по Москве 24-го — во Владивостоке (+10) уже 25-е: занятие в 01:00 Мск там «сегодня».
  const now = at("2026-12-24T23:30:00+03:00");
  const night = [{ id: "night", startsAt: at("2026-12-25T01:00:00+03:00") }];

  assert.equal(laterLessonRows(night, { live: false, now, zone: SCHOOL_ZONE }).rows.length, 0);
  assert.equal(laterLessonRows(night, { live: false, now, zone: fixedOffsetZone(600) }).rows.length, 1);
});

test("pickNextLesson: урок, начавшийся ровно сейчас, уже идёт", () => {
  const pick = pickNextLesson([lesson("now", 0)], NOW);

  assert.equal(pick?.lesson.id, "now");
  assert.equal(pick?.live, true);
});

test("pickNextLesson: уроки без времени (ручные сборки) следующими не бывают", () => {
  const manual = lesson("manual", null, { status: "ACTIVE" });
  const draft = lesson("draft", null);

  assert.equal(pickNextLesson([manual, draft], NOW), null);
  assert.equal(pickNextLesson([manual, lesson("solo", 200), draft], NOW)?.lesson.id, "solo");
});

test("pickNextLesson: завершённый по расписанию и досрочно завершённый урок не показываются", () => {
  const finished = lesson("finished", -120, { durationMinutes: 60 });
  const endedEarly = lesson("ended-early", -10, { durationMinutes: 90, status: "ACTIVE", finishedAt: new Date(NOW - MINUTE) });

  assert.equal(pickNextLesson([finished, endedEarly], NOW), null);

  const pick = pickNextLesson([finished, endedEarly, lesson("solo", 200)], NOW);

  assert.equal(pick?.lesson.id, "solo");
  assert.equal(pick?.live, false);
});

test("pickNextLesson: досрочно завершённый урок не отменяет «Дальше» у идущего", () => {
  const endedEarly = lesson("ended-early", -40, { durationMinutes: 90, finishedAt: new Date(NOW - 5 * MINUTE) });
  const live = lesson("live", -23, { durationMinutes: 90 });
  const pick = pickNextLesson([endedEarly, live, lesson("solo", 200)], NOW);

  assert.equal(pick?.lesson.id, "live");
  assert.equal(pick?.later[0]?.id, "solo");
});

test("pickNextLesson: урок без учеников — ни «Идёт», ни «Дальше»", () => {
  const emptyLive = lesson("empty-live", -10, { ownStudents: 0 });
  const emptyNext = lesson("empty-next", 20, { ownStudents: 0 });
  const group = lesson("group", 40, { ownStudents: 2 });
  const pick = pickNextLesson([emptyLive, emptyNext, group], NOW);

  assert.equal(pick?.lesson.id, "group");
  assert.equal(pick?.live, false);
  assert.equal(pickNextLesson([emptyLive, emptyNext], NOW), null);

  const withLive = pickNextLesson([lesson("live", -23, { durationMinutes: 90, ownStudents: 2 }), emptyNext, group], NOW);

  assert.equal(withLive?.lesson.id, "live");
  assert.equal(withLive?.later[0]?.id, "group");
});

test("[MOBILE] an early finish has no `finishedAt` on the wire: the row that came as FINISHED is dropped", () => {
  const ended = lesson("ended", -10, { durationMinutes: 90, status: "FINISHED" });

  assert.equal(pickNextLesson([ended], NOW), null);
  assert.equal(pickNextLesson([ended, lesson("solo", 200)], NOW)?.lesson.id, "solo");
});

test("[MOBILE] «Идёт» stands between the start and the end by the clock, not in the window the server calls ACTIVE", () => {
  // `deriveLessonStatus` says ACTIVE from 5 minutes before the start until 20 minutes after the end.
  const rows = (startsIn: number) => [lesson("a", startsIn, { status: "ACTIVE" }), lesson("b", 200)];

  assert.deepEqual([pickNextLesson(rows(3), NOW)?.lesson.id, pickNextLesson(rows(3), NOW)?.live], ["a", false]);
  assert.deepEqual([pickNextLesson(rows(-59), NOW)?.lesson.id, pickNextLesson(rows(-59), NOW)?.live], ["a", true]);
  assert.deepEqual([pickNextLesson(rows(-60), NOW)?.lesson.id, pickNextLesson(rows(-60), NOW)?.live], ["b", false]);
  assert.equal(pickNextLesson(rows(-80), NOW)?.lesson.id, "b");
});
