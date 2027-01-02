// A deleted lesson leaves every list in the memory at once (test people, round 4: «сработало или нет?»), and a window that changes a
// lesson waits for the page under it — not for ever (`src/screens/planner/shared/invalidate`, `untilReadAgain`).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { QueryClient } from "@tanstack/query-core";

import type { LessonListItem, LessonListResponse, PlatformScheduleResponse, ScheduleLessonDto } from "@/api/types";
import { fixedOffsetZone } from "@/domain/time-zone";
import { dropLesson, listWithoutLesson, platformWithoutLesson } from "@/screens/planner/shared/invalidate";
import { untilReadAgain } from "@/services/query/until-read-again";

const MSK = fixedOffsetZone(180);
const NOW = "2026-12-26T13:30:00.000Z";
const item = (id: string, startsAt: string | null, status: LessonListItem["status"] = "PLANNED") => ({ id, startsAt, status, createdAt: "2026-12-01T09:00:00.000Z" }) as LessonListItem;
const row = (id: string, startsAt: string) => ({ id, startsAt, status: "PLANNED" }) as ScheduleLessonDto;

describe("a deleted lesson leaves the lists", () => {
  const list: LessonListResponse = {
    serverNow: NOW,
    lessons: [item("untimed", null), item("today", "2026-12-26T15:00:00.000Z"), item("30th", "2026-12-30T13:30:00.000Z"), item("past", "2026-12-20T13:30:00.000Z", "FINISHED")],
    upcomingTotal: 5,
    pastTotal: 14,
  };

  it("«Занятия»: the row and the figure of its section", () => {
    const figures = (id: string) => {
      const next = listWithoutLesson(list, id, MSK);
      return [next.lessons.length, next.upcomingTotal, next.pastTotal];
    };
    assert.deepEqual(figures("30th"), [3, 4, 14]);
    assert.deepEqual(figures("past"), [3, 5, 13]);
    assert.deepEqual(figures("today"), [3, 5, 14]);
    assert.deepEqual(figures("untimed"), [3, 5, 14]);
    assert.equal(listWithoutLesson(list, "nobody", MSK), list);
    // Over, and of today: its row is counted by the page, not by the server. One that never had a time is in the server's figure, whenever it was made.
    const evening = { ...list, lessons: [item("noon", "2026-12-26T09:00:00.000Z", "FINISHED"), { ...item("old", null, "FINISHED"), createdAt: NOW }] };
    assert.deepEqual(["noon", "old"].map((id) => listWithoutLesson(evening, id, MSK).pastTotal), [14, 13]);
  });

  it("the developer's calendar: the day, the coming ones, and the dot of an emptied day", () => {
    const schedule: PlatformScheduleResponse = {
      serverNow: NOW,
      day: "2026-12-26",
      month: "2026-12",
      counts: { "2026-12-26": 2, "2026-12-30": 1 },
      lessons: [row("a", "2026-12-26T15:00:00.000Z"), row("b", "2026-12-26T16:00:00.000Z")],
      upcoming: { lessons: [row("c", "2026-12-30T13:30:00.000Z")], total: 1 },
    };
    const day = platformWithoutLesson(schedule, "a", MSK);
    assert.deepEqual([day.lessons.map((entry) => entry.id), day.counts, day.upcoming.total], [["b"], { "2026-12-30": 1, "2026-12-26": 1 }, 1]);
    const coming = platformWithoutLesson(schedule, "c", MSK);
    assert.deepEqual([coming.upcoming, coming.counts], [{ lessons: [], total: 0 }, { "2026-12-26": 2 }]);
  });

  it("every portion in the memory, and the age of the answer stays: the clock of the page is counted from it", () => {
    const client = new QueryClient();
    const key = ["planner", "listLessons", { upcoming: 30 }];
    client.setQueryData(key, list, { updatedAt: 1000 });
    client.setQueryData(["planner", "listLessons", { upcoming: 30, past: 30 }], list, { updatedAt: 2000 });
    client.setQueryData(["planner", "getSchedule"], { serverNow: NOW, lessons: [row("30th", "2026-12-30T13:30:00.000Z")] }, { updatedAt: 3000 });
    client.setQueryData(["teacherStudents", "listStudentLessons", "a"], { lessons: [{ id: "30th" }, { id: "today" }] });
    dropLesson(client, "30th", MSK);
    // The card of the student it was opened from (round 10: it stood there for a second more).
    assert.deepEqual(client.getQueryData(["teacherStudents", "listStudentLessons", "a"]), { lessons: [{ id: "today" }] });
    assert.deepEqual(client.getQueryData<LessonListResponse>(key)?.lessons.map((entry) => entry.id), ["untimed", "today", "past"]);
    assert.equal(client.getQueryData<LessonListResponse>(["planner", "listLessons", { upcoming: 30, past: 30 }])?.lessons.length, 3);
    assert.deepEqual(client.getQueryData<{ lessons: unknown[] }>(["planner", "getSchedule"])?.lessons, []);
    assert.equal(client.getQueryState(key)?.dataUpdatedAt, 1000);
  });
});

describe("untilReadAgain", () => {
  it("ends with the read, also with one that has failed", async () => {
    await untilReadAgain(() => Promise.resolve("read"));
    await untilReadAgain(() => Promise.reject(new Error("no connection")));
  });

  it("does not wait for a read that never comes", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    let done = false;
    const waiting = untilReadAgain(() => new Promise(() => undefined)).then(() => (done = true));
    mock.timers.tick(3_900);
    await Promise.resolve();
    assert.equal(done, false);
    mock.timers.tick(200);
    await waiting;
    assert.equal(done, true);
    mock.timers.reset();
  });
});
