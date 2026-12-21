// Ported from the site (tests/datetime-picker-value.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  bumpPickerValueToFuture,
  formatPickerValue,
  isPickerDayBeforeToday,
  pickerHourAnchor,
  pickerHourDisabled,
  pickerMinuteOptions,
  pickerValueInPast,
  parsePickerValue,
  pickerTimeMissing,
  pickPickerDay,
  pickPickerTime,
  pickPickerToday
} from "@/domain/datetime-picker-value";

const day = new Date(2026, 11, 14);

test("formatPickerValue: с временем и только день", () => {
  assert.equal(formatPickerValue(new Date(2026, 0, 5, 8, 7)), "2026-01-05T08:07");
  assert.equal(formatPickerValue(new Date(2026, 0, 5, 8, 7), false), "2026-01-05");
});

test("parsePickerValue: день без времени — полночь по часам устройства", () => {
  const parsed = parsePickerValue("2026-12-01");
  assert.ok(parsed);
  assert.equal(parsed.hasTime, false);
  assert.equal(parsed.date.getDate(), 1);
  assert.equal(parsed.date.getHours(), 0);
  assert.equal(parsePickerValue("2026-12-01T18:30")?.hasTime, true);
  assert.equal(parsePickerValue(""), null);
  assert.equal(parsePickerValue("мусор"), null);
});

test("pickerTimeMissing: только для дня без времени", () => {
  assert.equal(pickerTimeMissing(""), false);
  assert.equal(pickerTimeMissing("2026-12-01"), true);
  assert.equal(pickerTimeMissing("2026-12-01T18:00"), false);
});

test("выбор дня: у дедлайна 23:59, у урока время не подставляется", () => {
  assert.equal(pickPickerDay(day, "", false), "2026-12-14T23:59");
  assert.equal(pickPickerDay(day, "", true), "2026-12-14");
  assert.equal(pickPickerDay(day, "2026-12-01", true), "2026-12-14");
});

test("выбор дня сохраняет уже выбранное время", () => {
  assert.equal(pickPickerDay(day, "2026-12-01T18:30", true), "2026-12-14T18:30");
  assert.equal(pickPickerDay(day, "2026-12-01T18:30", false), "2026-12-14T18:30");
});

test("выбор часа: у урока ровный час, у дедлайна :59", () => {
  assert.equal(pickPickerTime("2026-12-14", { hours: 18 }, true), "2026-12-14T18:00");
  assert.equal(pickPickerTime("2026-12-14T23:59", { hours: 18 }, false), "2026-12-14T18:59");
  assert.equal(pickPickerTime("", { hours: 18 }, false, day), "2026-12-14T18:59");
});

test("выбор минут без часа: у урока час не угадывается", () => {
  assert.equal(pickPickerTime("2026-12-14", { minutes: 30 }, true), "2026-12-14");
  assert.equal(pickPickerTime("", { minutes: 30 }, false, day), "2026-12-14T23:30");
  assert.equal(pickPickerTime("2026-12-14T18:00", { minutes: 45 }, true), "2026-12-14T18:45");
});

test("«Сегодня»: у дедлайна 23:59, у урока — день без времени или с выбранным", () => {
  const now = new Date(2026, 11, 9, 10, 15);
  assert.equal(pickPickerToday("2026-12-20T18:00", false, now), "2026-12-09T23:59");
  assert.equal(pickPickerToday("", true, now), "2026-12-09");
  assert.equal(pickPickerToday("2026-12-20T18:00", true, now), "2026-12-09T18:00");
});

test("isPickerDayBeforeToday: вчера выключено, сегодня и завтра доступны", () => {
  const now = new Date(2026, 11, 9, 14, 30);

  assert.equal(isPickerDayBeforeToday(new Date(2026, 11, 8, 23, 59), now), true);
  assert.equal(isPickerDayBeforeToday(new Date(2026, 10, 30), now), true);
  // Сегодняшний день доступен, даже если выбранное время уже прошло: срок проверит сервер.
  assert.equal(isPickerDayBeforeToday(new Date(2026, 11, 9, 0, 0), now), false);
  assert.equal(isPickerDayBeforeToday(new Date(2026, 11, 10), now), false);
  assert.equal(isPickerDayBeforeToday(new Date(2027, 0, 1), now), false);
});

test("начало занятия: прошедшие часы сегодня выключены, будущие дни — нет", () => {
  const now = new Date(2026, 11, 14, 10, 32);

  assert.equal(pickerHourDisabled(day, 9, now), true);
  // В 10-м часе ещё есть 10:35 … 10:55.
  assert.equal(pickerHourDisabled(day, 10, now), false);
  assert.equal(pickerHourDisabled(day, 18, now), false);
  // Завтра доступно всё, вчера — ничего.
  assert.equal(pickerHourDisabled(new Date(2026, 11, 15), 0, now), false);
  assert.equal(pickerHourDisabled(new Date(2026, 11, 13), 23, now), true);
  // В 10:56 десятый час закончился: 10:55 уже прошло.
  assert.equal(pickerHourDisabled(day, 10, new Date(2026, 11, 14, 10, 56)), true);
});

test("список часов открывается на 18:00 в другой день, а сегодня — на текущем часе", () => {
  assert.equal(pickerHourAnchor(day, new Date(2026, 11, 14, 10, 0)), 10);
  assert.equal(pickerHourAnchor(day, new Date(2026, 11, 14, 5, 0)), 5);
  // В 10:56 в десятом часе будущих минут нет — список на 11.
  assert.equal(pickerHourAnchor(day, new Date(2026, 11, 14, 10, 56)), 11);
  assert.equal(pickerHourAnchor(new Date(2026, 11, 20), new Date(2026, 11, 14, 21, 0)), 18);
  assert.equal(pickerHourAnchor(day, new Date(2026, 11, 14, 20, 10)), 20);
  assert.equal(pickerHourAnchor(null, new Date(2026, 11, 14, 23, 58)), 23);
});

test("минуты шагом 5, выбранное не по шагу остаётся в списке", () => {
  assert.deepEqual(pickerMinuteOptions(null), [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  assert.deepEqual(pickerMinuteOptions(3).slice(0, 3), [0, 3, 5]);
  assert.equal(pickerMinuteOptions(30).length, 12);
});

test("прошедшее время: значение без времени — ещё не прошедшее, час сегодня — ближайшие минуты", () => {
  const now = new Date(2026, 11, 14, 10, 32);

  assert.equal(pickerValueInPast("2026-12-14T10:30", now), true);
  assert.equal(pickerValueInPast("2026-12-14T10:35", now), false);
  assert.equal(pickerValueInPast("2026-12-14", now), false);
  assert.equal(pickerValueInPast("", now), false);

  assert.equal(bumpPickerValueToFuture("2026-12-14T10:00", now), "2026-12-14T10:35");
  assert.equal(bumpPickerValueToFuture("2026-12-14T18:00", now), "2026-12-14T18:00");
  assert.equal(bumpPickerValueToFuture("2026-12-14", now), "2026-12-14");
});
