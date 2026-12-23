// Ported from the site (tests/teacher-hours-reference.test.ts): the same cases against the ported module.
// [MOBILE] The site builds dates in the process zone (TZ=Europe/Moscow); here `msk(…)` builds the same Moscow
// wall-clock instants explicitly, so the rules are checked whatever zone the machine runs in.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { statsRanges, type TimeRange } from "@/domain/stats-period";
import { summarizeTeacherHours, type AttendanceValue, type HoursLessonInput } from "@/domain/teacher-hours";

/** A Moscow wall-clock instant (UTC+3, no DST); `month` is 0-based like `new Date(…)`. */
function msk(year: number, month: number, day: number, hour = 0, minute = 0) {
  return new Date(Date.UTC(year, month, day, hour - 3, minute));
}

/*
 * Перепроверка часов (просьба владельца 21.12.2026): тысячи случайных занятий считаются двумя
 * независимыми способами — правилами src/domain/teacher-hours.ts и прямолинейным пересчётом здесь, написанным
 * заново по словам правил, без общих функций. Итоги по учителям и платформе должны совпасть.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const NOW = msk(2026, 11, 10, 14, 20);
const TEACHERS = [
  { id: "t1", name: "Анна" },
  { id: "t2", name: "Борис" },
  { id: "t3", name: "Вера" }
];
const DEVELOPERS = new Map([["dev", "Дима"]]);
const STATUSES: AttendanceValue[] = ["PRESENT", "LATE", "ABSENT", "EXCUSED", "UNKNOWN"];

function random(seed: number) {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rnd: () => number, items: readonly T[]): T {
  return items[Math.floor(rnd() * items.length)];
}

function randomLessons(seed: number, count: number): HoursLessonInput[] {
  const rnd = random(seed);

  return Array.from({ length: count }, (_, index) => {
    const startsAt = rnd() < 0.03 ? null : new Date(NOW.getTime() + (rnd() * 70 - 60) * DAY);
    const durationMinutes = pick(rnd, [45, 50, 60, 90, 95, 120, 150]);
    const finishedEarly = startsAt && rnd() < 0.1 ? new Date(startsAt.getTime() + rnd() * durationMinutes * MINUTE) : null;

    return {
      id: `l${index}`,
      teacherId: pick(rnd, ["t1", "t2", "t3", "dev", null, "gone"]),
      coTeacherIds: TEACHERS.filter(() => rnd() < 0.15).map((teacher) => teacher.id),
      isOpen: rnd() < 0.4,
      startsAt,
      durationMinutes,
      status: startsAt ? "PLANNED" : "FINISHED",
      finishedAt: startsAt ? finishedEarly : rnd() < 0.5 ? new Date(NOW.getTime() - rnd() * 40 * DAY) : null,
      attendance: Array.from({ length: Math.floor(rnd() * 5) }, () => pick(rnd, STATUSES))
    };
  });
}

/** Пересчёт по словам правил, без функций из src/domain/teacher-hours.ts. */
function reference(lessons: readonly HoursLessonInput[], range: TimeRange, now: Date) {
  const known = new Set([...TEACHERS.map((teacher) => teacher.id), ...DEVELOPERS.keys()]);
  const perLeader = new Map<string, { group: number; individual: number; lessons: number }>();
  const total = { group: 0, individual: 0, lessons: 0 };
  let withoutLeader = 0;

  for (const lesson of lessons) {
    const when = lesson.startsAt ?? lesson.finishedAt;

    if (!when || when.getTime() < range.from.getTime() || when.getTime() >= range.to.getTime()) continue;

    // Прошло: учитель завершил раньше или вышло время по расписанию; у урока без времени — по его статусу.
    const ended = lesson.finishedAt
      ? lesson.finishedAt.getTime() <= now.getTime()
      : lesson.startsAt
        ? lesson.startsAt.getTime() + lesson.durationMinutes * MINUTE <= now.getTime()
        : lesson.status === "FINISHED";

    if (!ended || lesson.attendance.length === 0) continue;
    if (!lesson.attendance.some((value) => value === "PRESENT" || value === "LATE")) continue;

    const isGroup = lesson.isOpen || lesson.attendance.length >= 2;

    total.lessons += 1;
    total[isGroup ? "group" : "individual"] += lesson.durationMinutes;

    const leaders = [...new Set([lesson.teacherId, ...lesson.coTeacherIds])].filter((id): id is string => Boolean(id && known.has(id)));

    if (leaders.length === 0) withoutLeader += lesson.durationMinutes;

    for (const leader of leaders) {
      const row = perLeader.get(leader) ?? { group: 0, individual: 0, lessons: 0 };
      row[isGroup ? "group" : "individual"] += lesson.durationMinutes;
      row.lessons += 1;
      perLeader.set(leader, row);
    }
  }

  return { perLeader, total, withoutLeader };
}

for (const preset of ["month", "prev-month", "week", "prev-week"] as const) {
  test(`часы совпадают с независимым пересчётом на случайных занятиях: ${preset}`, () => {
    for (const seed of [1, 7, 42, 2026, 31337]) {
      const lessons = randomLessons(seed, 600);
      const ranges = statsRanges({ preset }, NOW);
      const summary = summarizeTeacherHours({ lessons, ranges, teachers: TEACHERS, otherLeaders: DEVELOPERS, now: NOW.getTime() });
      const expected = reference(lessons, ranges.current, NOW);
      const previous = reference(lessons, ranges.previous, NOW);

      assert.equal(summary.total.group.minutes, expected.total.group, `группа, seed ${seed}`);
      assert.equal(summary.total.individual.minutes, expected.total.individual, `индивидуальные, seed ${seed}`);
      assert.equal(summary.total.all.lessons, expected.total.lessons, `занятий, seed ${seed}`);
      assert.equal(summary.withoutLeader.minutes, expected.withoutLeader, `без ведущего, seed ${seed}`);
      assert.equal(summary.previous.all.minutes, previous.total.group + previous.total.individual, `прошлый отрезок, seed ${seed}`);

      for (const row of summary.rows) {
        const reference = expected.perLeader.get(row.id);

        assert.ok(reference, `${row.name} есть в пересчёте, seed ${seed}`);
        assert.deepEqual(
          [row.group.minutes, row.individual.minutes, row.total.lessons],
          [reference.group, reference.individual, reference.lessons],
          `${row.name}, seed ${seed}`
        );
      }

      assert.equal(summary.rows.length, expected.perLeader.size, `число строк, seed ${seed}`);
    }
  });
}
