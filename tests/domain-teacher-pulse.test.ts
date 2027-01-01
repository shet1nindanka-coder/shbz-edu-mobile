// Ported from the site (tests/teacher-students-pulse.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { SCHOOL_ZONE } from "@/domain/time-zone";
import { en } from "@/lib/i18n/dictionaries/en";
import { ru } from "@/lib/i18n/dictionaries/ru";
import {
  describeLastActivity,
  describePulseMeta,
  calendarDaysAgo,
  pickLessonsToday,
  sortStudentsPulse,
  studentInitial,
  type PulseLessonInput
} from "@/domain/teacher-pulse";

// Пятница, 13 ноября 2026, 02:50 по Москве — сразу после полуночи «вчера» ещё близко.
const NOW = new Date("2026-11-13T02:50:00+03:00");
const ruPulse = ru.teacherHome.pulse;
const enPulse = en.teacherHome.pulse;

const at = (iso: string) => new Date(iso);
// Пояс пользователя в этих проверках — московский: даты ниже подобраны под него.
const MSK = SCHOOL_ZONE;

test("calendarDaysAgo: сутки считаются по календарю пользователя, а не по 24 часам", () => {
  assert.equal(calendarDaysAgo(null, NOW, MSK), null);
  assert.equal(calendarDaysAgo(at("2026-11-13T00:00:00+03:00"), NOW, MSK), 0);
  assert.equal(calendarDaysAgo(at("2026-11-13T02:49:00+03:00"), NOW, MSK), 0);
  // Час назад, но до полуночи — уже «вчера».
  assert.equal(calendarDaysAgo(at("2026-11-12T23:50:00+03:00"), NOW, MSK), 1);
  assert.equal(calendarDaysAgo(at("2026-11-12T00:00:00+03:00"), NOW, MSK), 1);
  assert.equal(calendarDaysAgo(at("2026-11-11T23:59:00+03:00"), NOW, MSK), 2);
  assert.equal(calendarDaysAgo(at("2026-11-06T09:15:00+03:00"), NOW, MSK), 7);
  // Полночь по UTC — это 03:00 по Москве того же дня.
  assert.equal(calendarDaysAgo(at("2026-11-12T00:30:00Z"), NOW, MSK), 1);
  assert.equal(calendarDaysAgo(at("2026-11-12T21:30:00Z"), NOW, MSK), 0);
});

test("sortStudentsPulse: больше красных → дольше без активности → по имени", () => {
  const students = [
    { id: "a", name: "Артём", redCount: 0, daysAgo: 0 },
    { id: "p", name: "Полина", redCount: 1, daysAgo: 7 },
    { id: "k", name: "Кирилл", redCount: 3, daysAgo: 0 },
    { id: "d", name: "Даша", redCount: 1, daysAgo: 7 },
    { id: "b", name: "Борис", redCount: 0, daysAgo: 12 },
    { id: "v", name: "Вера", redCount: 0, daysAgo: null },
    { id: "g", name: "Глеб", redCount: 0, daysAgo: null },
    { id: "e", name: "Ева", redCount: 1, daysAgo: 2 }
  ];

  assert.deepEqual(
    sortStudentsPulse(students).map((student) => student.id),
    // Кирилл (3 красных); Даша и Полина (1, неделю без отметок) по имени, Ева (1, два дня);
    // без красных: никогда не отмечались (Вера, Глеб) дольше всех, затем Борис (12 дн.), Артём (сегодня).
    ["k", "d", "p", "e", "v", "g", "b", "a"]
  );
  // Исходный массив не меняется: порядок важен вызывающему.
  assert.equal(students[0].id, "a");
});

test("describeLastActivity: сегодня, вчера, N дней назад, больше месяца — ru и en", () => {
  assert.equal(describeLastActivity(0, "ru", ruPulse), "сегодня");
  assert.equal(describeLastActivity(1, "ru", ruPulse), "вчера");
  assert.equal(describeLastActivity(2, "ru", ruPulse), "2 дня назад");
  assert.equal(describeLastActivity(5, "ru", ruPulse), "5 дней назад");
  assert.equal(describeLastActivity(21, "ru", ruPulse), "21 день назад");
  assert.equal(describeLastActivity(30, "ru", ruPulse), "30 дней назад");
  assert.equal(describeLastActivity(31, "ru", ruPulse), "больше месяца назад");

  assert.equal(describeLastActivity(0, "en", enPulse), "today");
  assert.equal(describeLastActivity(1, "en", enPulse), "yesterday");
  assert.equal(describeLastActivity(7, "en", enPulse), "7 days ago");
  assert.equal(describeLastActivity(45, "en", enPulse), "over a month ago");
});

test("describePulseMeta: занятие сегодня важнее активности; для скринридера — словами", () => {
  const lessonAt = at("2026-11-13T06:05:00+03:00");

  assert.deepEqual(describePulseMeta({ solved7: 4, daysAgo: 0, lessonAt }, "ru", ruPulse, MSK), {
    text: "занятие сегодня в 06:05",
    sr: "занятие сегодня в 06:05"
  });
  assert.deepEqual(describePulseMeta({ solved7: 4, daysAgo: 0, lessonAt }, "en", enPulse, MSK), {
    text: "lesson today at 06:05",
    sr: "lesson today at 06:05"
  });
  assert.deepEqual(describePulseMeta({ solved7: 4, daysAgo: 0, lessonAt: null }, "ru", ruPulse, MSK), {
    text: "4 за 7 дней · сегодня",
    sr: "решено 4 за 7 дней, последняя активность — сегодня"
  });
  assert.deepEqual(describePulseMeta({ solved7: 0, daysAgo: 7, lessonAt: null }, "en", enPulse, MSK), {
    text: "active 7 days ago",
    sr: "0 solved in the last 7 days, last active 7 days ago"
  });
  assert.deepEqual(describePulseMeta({ solved7: 0, daysAgo: null, lessonAt: null }, "ru", ruPulse, MSK), {
    text: "пока без отметок",
    sr: "пока без отметок"
  });
});

test("studentInitial: первая буква имени, заглавная", () => {
  assert.equal(studentInitial("Кирилл Тестовый"), "К");
  assert.equal(studentInitial("  ёлка"), "Ё");
  assert.equal(studentInitial("artem"), "A");
  assert.equal(studentInitial("   "), "?");
});

const lesson = (
  startsAt: string | null,
  studentIds: string[],
  overrides: Partial<Pick<PulseLessonInput, "durationMinutes" | "finishedAt">> = {}
): PulseLessonInput => ({
  startsAt: startsAt ? at(startsAt) : null,
  durationMinutes: 60,
  status: "PLANNED",
  finishedAt: null,
  participants: studentIds.map((studentId) => ({ studentId })),
  ...overrides
});

const pickedTimes = (picked: Map<string, Date>) =>
  Object.fromEntries(Array.from(picked, ([studentId, startsAt]) => [studentId, startsAt.toISOString()]));

test("pickLessonsToday: только ещё не начавшийся урок — идущий, прошедший и без времени не в счёт", () => {
  const picked = pickLessonsToday(
    [
      // Идёт 20-ю минуту из 90.
      lesson("2026-11-13T02:30:00+03:00", ["live"], { durationMinutes: 90 }),
      // Прошёл ночью.
      lesson("2026-11-13T00:30:00+03:00", ["past"]),
      // Начинается ровно сейчас — уже идёт.
      lesson("2026-11-13T02:50:00+03:00", ["now"]),
      // Ручная сборка без времени.
      lesson(null, ["manual"]),
      // Завершён досрочно ещё до начала.
      lesson("2026-11-13T15:00:00+03:00", ["closed"], { finishedAt: at("2026-11-13T01:00:00+03:00") }),
      lesson("2026-11-13T12:39:00+03:00", ["later"])
    ],
    NOW, MSK
  );

  assert.deepEqual(pickedTimes(picked), { later: "2026-11-13T09:39:00.000Z" });
});

test("pickLessonsToday: сегодня — до московской полуночи; у ученика — самый ранний урок", () => {
  const picked = pickLessonsToday(
    [
      // Поздний урок в списке первым — всё равно берётся ранний; групповой даёт время всем участникам.
      lesson("2026-11-13T18:00:00+03:00", ["two"]),
      lesson("2026-11-13T09:15:00+03:00", ["two", "group"]),
      // 23:59 — ещё сегодня, полночь — уже завтра (по UTC сейчас ещё 12 ноября).
      lesson("2026-11-13T23:59:00+03:00", ["late"]),
      lesson("2026-11-14T00:00:00+03:00", ["tomorrow"])
    ],
    NOW, MSK
  );

  assert.deepEqual(pickedTimes(picked), {
    two: "2026-11-13T06:15:00.000Z",
    group: "2026-11-13T06:15:00.000Z",
    late: "2026-11-13T20:59:00.000Z"
  });
});

test("describePulseMeta: у ученика без отметок — ближайшее занятие или срок ДЗ (QA 09.12.2026)", () => {
  const upcoming = { rowTexts: ru.students.row, now: NOW };
  const tomorrow = at("2026-11-14T17:00:00+03:00");
  const due = at("2026-11-20T23:59:00+03:00");

  assert.deepEqual(
    describePulseMeta({ solved7: 0, daysAgo: null, lessonAt: null, nextLessonAt: tomorrow, homeworkDueAt: due }, "ru", ruPulse, MSK, upcoming),
    { text: "занятие завтра в 17:00", sr: "пока без отметок, занятие завтра в 17:00" }
  );
  assert.equal(
    describePulseMeta({ solved7: 0, daysAgo: null, lessonAt: null, nextLessonAt: null, homeworkDueAt: due }, "ru", ruPulse, MSK, upcoming).text,
    "ДЗ до 20 нояб."
  );
  // С отметками — по-прежнему активность, а не расписание.
  assert.equal(
    describePulseMeta({ solved7: 2, daysAgo: 1, lessonAt: null, nextLessonAt: tomorrow, homeworkDueAt: due }, "ru", ruPulse, MSK, upcoming).text,
    "2 за 7 дней · вчера"
  );
});

// [MOBILE] Round 9: «активность 18 дней назад» stood under who comes tomorrow.
test("describePulseMeta: no activity for more than a week — his next lesson, when he has one", () => {
  const upcoming = { rowTexts: ru.students.row, now: NOW };
  const lessonAt = at("2026-11-20T17:00:00+03:00");
  const meta = (daysAgo: number, nextLessonAt: Date | null) => describePulseMeta({ solved7: 0, daysAgo, lessonAt: null, nextLessonAt }, "ru", ruPulse, MSK, upcoming);

  assert.deepEqual(meta(18, lessonAt), {
    text: "занятие 20 нояб. в 17:00",
    sr: "решено 0 за 7 дней, последняя активность — 18 дней назад, занятие 20 нояб. в 17:00"
  });
  assert.equal(meta(8, lessonAt).text, "занятие 20 нояб. в 17:00");
  assert.equal(meta(7, lessonAt).text, "активность 7 дней назад");
  assert.equal(meta(18, null).text, "активность 18 дней назад");
});
