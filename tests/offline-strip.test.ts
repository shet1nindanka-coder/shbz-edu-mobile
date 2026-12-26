// The strip about the missing connection (round 5): src/services/network/offline-words.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fixedOffsetZone } from "@/domain/time-zone";
import { getMobileDictionary } from "@/i18n/mobile";
import { newestAnswerAt, offlineStripHeight, offlineWords } from "@/services/network/offline-words";

const MSK = fixedOffsetZone(180);
const ru = getMobileDictionary("ru").common.offline;
const en = getMobileDictionary("en").common.offline;
const NOW = Date.parse("2026-12-26T14:50:00.000Z"); // 17:50 in Moscow
const at = (iso: string) => Date.parse(iso);

describe("the words of the strip", () => {
  it("the connection has gone while the app was open: since when, never how old the page is", () => {
    const facts = { since: at("2026-12-26T14:45:00.000Z"), dataAt: at("2026-12-26T12:00:00.000Z"), now: NOW };
    assert.equal(offlineWords(facts, ru, "ru", MSK), "Нет интернета с 17:45");
    assert.equal(offlineWords(facts, en, "en", MSK), "No internet since 17:45");
  });

  it("a start without a connection: of what time the data are; of another day — with the day", () => {
    assert.equal(offlineWords({ since: null, dataAt: at("2026-12-26T14:45:00.000Z"), now: NOW }, ru, "ru", MSK), "Нет интернета · данные на 17:45");
    assert.equal(offlineWords({ since: null, dataAt: at("2026-12-26T14:45:00.000Z"), now: NOW + 86_400_000 }, ru, "ru", MSK), "Нет интернета · данные на 26 дек., 17:45");
    assert.equal(offlineWords({ since: null, dataAt: at("2026-12-25T14:45:00.000Z"), now: NOW }, en, "en", MSK), "No internet · data as of 25 Dec, 17:45");
    assert.equal(offlineWords({ since: null, dataAt: null, now: NOW }, ru, "ru", MSK), "Нет интернета");
  });

  it("the newest answer of the server counts, not what the phone has written down itself, nor what this run has marked", () => {
    const query = (queryKey: unknown[], dataUpdatedAt: number) => ({ queryKey, state: { dataUpdatedAt } });
    const kept = [query(["studentWork", "listHomeworks"], 100), query(["studentStudy", "getSchedule"], 300), query(["studentWork", "checkRecords", "a"], 400), query(["studentWork", "getHomework", "a"], 900)];
    assert.equal(newestAnswerAt(kept, 500), 300);
    assert.equal(newestAnswerAt([], 500), 0);
  });
});

describe("the height of the strip: it lies over the page and covers no word and no button of it", () => {
  // A header begins 12 points under the inset, an island of the whiteboard 8.
  it("under an island, a camera, the icons of Android: 8 points of the page", () => {
    for (const top of [62, 59, 47, 24]) assert.equal(offlineStripHeight(top), top + 8);
  });
  it("a phone with a button and a browser: two more, for the clock in the middle, and never lower than the words", () => {
    assert.equal(offlineStripHeight(20), 30);
    assert.equal(offlineStripHeight(0), 18);
  });
});
