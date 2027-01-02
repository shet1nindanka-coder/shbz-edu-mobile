// What the profile says of the homeworks when the AI is turned off and on (round 9 of the test people).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { HomeworkSummaryDto } from "../src/api/types";
import { shell } from "../src/i18n/mobile/shell";
import { homeworkNames, isWithTeacherStill, photosForTeacher } from "../src/screens/shell/settings/ai-setting-model";

const homework = (patch: Partial<HomeworkSummaryDto> = {}) => ({
  title: null,
  orderInTopic: 1,
  mainTopicTitle: "Квадратные функции",
  photosCount: 1,
  photosReviewed: false,
  sentWithoutAi: false,
  latestCheckStatus: null,
  totalNumbers: 4,
  solvedCount: 1,
  ...patch,
});

describe("the AI in the profile and the homeworks", () => {
  it("turned off: whose photos the teacher will check", () => {
    const taken = (patch: Partial<HomeworkSummaryDto>) => photosForTeacher([homework(patch)]).length === 1;
    assert.equal(taken({}), true);
    assert.equal(taken({ latestCheckStatus: "DONE" }), true, "what the AI has checked and is not done goes on with the teacher");
    for (const patch of [{ photosCount: 0 }, { solvedCount: 4 }, { photosReviewed: true }, { latestCheckStatus: "PENDING" }, { latestCheckStatus: "CHECKING" }] as const) assert.equal(taken(patch), false);
  });

  it("turned on: something sent without it waits still", () => {
    assert.equal(isWithTeacherStill([homework({ sentWithoutAi: true })]), true);
    assert.equal(isWithTeacherStill([homework(), homework({ sentWithoutAi: true, photosReviewed: true }), homework({ sentWithoutAi: true, solvedCount: 4 })]), false);
  });

  it("three names at most", () => {
    const list = [homework(), homework({ title: "Повторение" }), homework({ orderInTopic: 2 }), homework({ orderInTopic: 3 }), homework({ orderInTopic: 4 })];
    const names = (count: number, locale: "ru" | "en" = "ru") => homeworkNames(list.slice(0, count), shell[locale].settings.aiOffPhotosMore, locale).replace(/\u00a0/g, " ");
    // The first one of a topic has no number (102 · 1.10).
    assert.equal(names(1), "ДЗ · Квадратные функции");
    assert.equal(names(3), "ДЗ · Квадратные функции, Повторение, ДЗ 2 · Квадратные функции");
    assert.equal(names(5), "ДЗ · Квадратные функции, Повторение, ДЗ 2 · Квадратные функции и ещё 2");
    assert.match(names(5, "en"), / and 2 more$/);
  });
});
