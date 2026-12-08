// Ported from the site (tests/lesson-live-panel.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { plannerEn, plannerRu } from "@/lib/i18n/dictionaries/planner";
import {
  countLessonMarks,
  describePlannedStart,
  formatLessonEnd,
  lessonEndsAt,
  lessonLiveClock
} from "@/domain/lesson-live-panel";
import { fixedOffsetZone } from "@/domain/time-zone";

const ru = plannerRu.lessonBoard.live;
const en = plannerEn.lessonBoard.live;
const MINUTE = 60_000;
// 13 ноября 2026, 03:30 по Москве.
const START = new Date("2026-11-13T00:30:00Z");
const at = (iso: string) => new Date(iso);
// Пояс пользователя в этих проверках — московский: даты ниже подобраны под него.
const MSK = fixedOffsetZone(180);

test("lessonEndsAt: досрочное завершение важнее расписания, без даты — null", () => {
  assert.equal(
    lessonEndsAt({ startsAt: START.toISOString(), durationMinutes: 90, finishedAt: "2026-11-13T01:10:00.000Z" })?.toISOString(),
    "2026-11-13T01:10:00.000Z"
  );
  assert.equal(
    lessonEndsAt({ startsAt: START.toISOString(), durationMinutes: 90, finishedAt: null })?.toISOString(),
    "2026-11-13T02:00:00.000Z"
  );
  assert.equal(lessonEndsAt({ startsAt: null, durationMinutes: 90, finishedAt: null }), null);
  assert.equal(
    lessonEndsAt({ startsAt: START.toISOString(), durationMinutes: -5, finishedAt: null })?.toISOString(),
    START.toISOString()
  );
});

test("lessonLiveClock: 23-я минута из 90 — «23 мин из 90 · до конца 67 мин»", () => {
  const clock = lessonLiveClock(START, 90, new Date(START.getTime() + 23 * MINUTE + 20_000));

  assert.equal(clock.elapsed, 23);
  assert.equal(clock.left, 67);
  assert.equal(clock.total, 90);
  assert.equal(clock.ended, false);
  assert.ok(Math.abs(clock.progress - (23 * 60 + 20) / (90 * 60)) < 1e-9);
});

test("lessonLiveClock: первая и последняя минуты, часы устройства отстают", () => {
  assert.deepEqual(lessonLiveClock(START, 90, new Date(START.getTime() + 10_000)), {
    elapsed: 1,
    total: 90,
    left: 89,
    progress: 10_000 / (90 * MINUTE),
    ended: false
  });
  // Сервер уже считает урок идущим, а часы устройства — ещё нет: шкала пустая, минуты не отрицательные.
  assert.deepEqual(lessonLiveClock(START, 90, new Date(START.getTime() - 30_000)), {
    elapsed: 1,
    total: 90,
    left: 89,
    progress: 0,
    ended: false
  });

  const lastMinute = lessonLiveClock(START, 90, new Date(START.getTime() + 90 * MINUTE - 1000));

  assert.equal(lastMinute.elapsed, 89);
  assert.equal(lastMinute.left, 1);
  assert.equal(lastMinute.ended, false);
});

test("lessonLiveClock: время вышло — шкала полная, до конца 0", () => {
  assert.deepEqual(lessonLiveClock(START, 90, new Date(START.getTime() + 90 * MINUTE)), {
    elapsed: 90,
    total: 90,
    left: 0,
    progress: 1,
    ended: true
  });
  assert.equal(lessonLiveClock(START, 90, new Date(START.getTime() + 5 * 60 * MINUTE)).progress, 1);
  assert.equal(lessonLiveClock(START, 0, START).ended, true);
});

test("describePlannedStart: сегодня — время и отсчёт", () => {
  // 07:13 по Москве, сейчас 04:17.
  const startsAt = at("2026-11-13T04:13:00Z");

  assert.deepEqual(describePlannedStart(startsAt, at("2026-11-13T01:17:00Z"), "ru", ru, MSK), {
    when: "сегодня в 07:13",
    until: "через 2 ч 56 мин"
  });
  assert.deepEqual(describePlannedStart(startsAt, at("2026-11-13T01:17:00Z"), "en", en, MSK), {
    when: "today at 07:13",
    until: "in 2 h 56 min"
  });
  assert.equal(describePlannedStart(startsAt, at("2026-11-13T02:13:00Z"), "ru", ru, MSK).until, "через 2 ч");
  assert.equal(describePlannedStart(startsAt, at("2026-11-13T03:28:00Z"), "ru", ru, MSK).until, "через 45 мин");
  // Меньше минуты и уже наступившее начало (страница ещё не перерисована) — «через 1 мин».
  assert.equal(describePlannedStart(startsAt, at("2026-11-13T04:12:30Z"), "ru", ru, MSK).until, "через 1 мин");
  assert.equal(describePlannedStart(startsAt, at("2026-11-13T04:14:00Z"), "en", en, MSK).until, "in 1 min");
});

test("describePlannedStart: «сегодня» и «завтра» — по московскому календарю, а не по UTC", () => {
  // По UTC тот же день, по Москве — уже 14 ноября.
  assert.deepEqual(describePlannedStart(at("2026-11-13T21:30:00Z"), at("2026-11-13T20:30:00Z"), "ru", ru, MSK), {
    when: "завтра в 00:30",
    until: null
  });
  // По UTC разные дни, по Москве оба — 13 ноября.
  assert.deepEqual(describePlannedStart(at("2026-11-13T20:00:00Z"), at("2026-11-12T22:30:00Z"), "ru", ru, MSK), {
    when: "сегодня в 23:00",
    until: "через 21 ч 30 мин"
  });
  assert.deepEqual(describePlannedStart(at("2026-11-13T21:30:00Z"), at("2026-11-13T20:30:00Z"), "en", en, MSK), {
    when: "tomorrow at 00:30",
    until: null
  });
});

test("describePlannedStart: дальше завтра — день недели и дата", () => {
  const startsAt = at("2026-11-14T09:39:00Z");
  const now = at("2026-11-12T09:00:00Z");

  assert.deepEqual(describePlannedStart(startsAt, now, "ru", ru, MSK), { when: "сб, 14 ноября в 12:39", until: null });
  assert.deepEqual(describePlannedStart(startsAt, now, "en", en, MSK), { when: "Sat 14 November at 12:39", until: null });
});

test("formatLessonEnd: дата и время окончания по Москве", () => {
  const endedAt = at("2026-11-12T07:26:00Z");

  assert.equal(formatLessonEnd(endedAt, "ru", MSK), "12.11, 10:26");
  assert.equal(formatLessonEnd(endedAt, "en", MSK), "12/11, 10:26");
  // 23:30 UTC 12 ноября — по Москве уже 13-е.
  assert.equal(formatLessonEnd(at("2026-11-12T23:30:00Z"), "ru", MSK), "13.11, 02:30");
});

const mark = (result: string | null, status: string | null = null) => ({
  result,
  submission: status === null ? null : { status }
});

test("countLessonMarks: отмеченные номера всех учеников, основные и доп.", () => {
  assert.deepEqual(
    countLessonMarks([
      { items: [mark("SOLVED", "DONE"), mark("PARTIAL"), mark(null)] },
      { items: [mark("SKIPPED"), mark(null, "DONE")] },
      { items: [] }
    ]),
    { marked: 3, checking: 0, total: 5 }
  );
  assert.deepEqual(countLessonMarks([]), { marked: 0, checking: 0, total: 0 });
});

test("countLessonMarks: без итога на проверке — отдельно (итог поставит проверка); отмеченное важнее проверки", () => {
  assert.deepEqual(
    countLessonMarks([
      { items: [mark(null, "PENDING"), mark(null, "CHECKING"), mark("SOLVED", "CHECKING")] },
      { items: [mark(null, "FAILED"), mark(null, "DONE"), mark(null)] }
    ]),
    { marked: 1, checking: 2, total: 6 }
  );
});
