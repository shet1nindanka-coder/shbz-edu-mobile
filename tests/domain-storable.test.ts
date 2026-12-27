// Ported from the site (tests/request-body.test.ts, tests/storable.test.ts): the cases of `storableText` and `isStorableDate`. The readers of a
// request body stay on the server; the mock's own cleaning of arguments is tested with the mock.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { clippedText, isStorableDate, storableText } from "@/domain/storable";

test("storableText: убирает нулевой символ и половинки эмодзи, остальное не трогает", () => {
  assert.equal(storableText("a\u0000b"), "ab");
  assert.equal(storableText("итог \ud83d"), "итог ");
  assert.equal(storableText("\ude00 итог"), " итог");
  assert.equal(storableText("\ud83d\u0000\ude00"), "");
  assert.equal(storableText("всё верно 😀👍\n$x^2$"), "всё верно 😀👍\n$x^2$");
});

test("storableText: эмодзи, разрезанный обрезкой по лимиту, не портит заметку", () => {
  const cut = `${"а".repeat(239)}😀`.slice(0, 240);

  assert.equal(cut.length, 240);
  assert.equal(storableText(cut), "а".repeat(239));
});

test("isStorableDate: годы 2000–2100", () => {
  assert.equal(isStorableDate(new Date("2026-12-22T10:00:00Z")), true);
  assert.equal(isStorableDate(new Date("+275760-09-13T00:00:00Z")), false);
  assert.equal(isStorableDate(new Date("0001-01-01T00:00:00Z")), false);
  assert.equal(isStorableDate(new Date("завтра")), false);
  // The edges themselves.
  assert.equal(isStorableDate(new Date("2000-01-01T00:00:00Z")), true);
  assert.equal(isStorableDate(new Date("1999-12-31T23:59:59Z")), false);
  assert.equal(isStorableDate(new Date("2100-12-31T23:59:59Z")), true);
  assert.equal(isStorableDate(new Date("2101-01-01T00:00:00Z")), false);
});

test("clippedText: обрезка по пределу, эмодзи на границе уходит целиком", () => {
  assert.equal(clippedText("  ответ 12  ", 100), "ответ 12");
  assert.equal(clippedText("абв🙂г", 4), "абв");
  assert.equal(clippedText("абв🙂г", 5), "абв🙂");
  assert.equal(clippedText("\u0000 \u0000", 10), "");
  assert.equal(clippedText(12, 10), "");
  assert.equal(clippedText(null, 10), "");
});
