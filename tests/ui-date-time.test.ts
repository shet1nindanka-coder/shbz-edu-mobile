// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { pickerValueInPast, pickPickerDay, pickPickerToday } from '../src/domain/datetime-picker-value';
import {
  currentToday,
  dateToParts,
  dayKeyParts,
  dayOfFieldValue,
  formatDateTimeDisplay,
  formatDateTimeValue,
  fieldDisplayEms,
  formatFieldDisplay,
  isDayInBounds,
  laterDay,
  parseDateTimeValue,
  parseFieldValue,
  partsToDate,
  roundPickedMinute,
  todayDateTimeValue,
  withPickedClock,
  withPickedDate,
  withPickedDay,
  withPickedTime,
  withPickedToday,
} from '../src/ui/internal/date-time';

describe('date-time field value', () => {
  it('parses the wall-clock format and rejects everything else', () => {
    assert.deepEqual(parseDateTimeValue('2026-11-20T23:59'), { year: 2026, month: 11, day: 20, hour: 23, minute: 59 });
    assert.deepEqual(parseDateTimeValue('2026-01-05T07:03:00.000'), { year: 2026, month: 1, day: 5, hour: 7, minute: 3 });
    assert.equal(parseDateTimeValue(''), null);
    assert.equal(parseDateTimeValue('2026-11-20'), null);
    assert.equal(parseDateTimeValue('2026-13-20T10:00'), null);
    assert.equal(parseDateTimeValue('2026-11-20T24:00'), null);
    assert.equal(parseDateTimeValue('2026-11-20T10:60'), null);
  });

  it('formats back with zero padding', () => {
    assert.equal(formatDateTimeValue({ year: 2026, month: 1, day: 5, hour: 7, minute: 3 }), '2026-01-05T07:03');
  });

  it('round-trips through a device-zone Date without shifting the wall clock', () => {
    const parts = { year: 2026, month: 3, day: 29, hour: 23, minute: 59 };
    assert.deepEqual(dateToParts(partsToDate(parts)), parts);
  });

  it('displays dd.MM.yyyy, HH:mm in Russian and dd/MM/yyyy, HH:mm in English', () => {
    assert.equal(formatDateTimeDisplay('2026-11-20T23:59'), '20.11.2026, 23:59');
    assert.equal(formatDateTimeDisplay('2026-11-20T23:59', 'ru'), '20.11.2026, 23:59');
    assert.equal(formatDateTimeDisplay('2026-01-05T07:03', 'en'), '05/01/2026, 07:03');
    assert.equal(formatDateTimeDisplay(''), '');
    assert.equal(formatDateTimeDisplay('garbage', 'en'), '');
  });
});

describe('date-time picking rules of the site', () => {
  const now = new Date(2026, 10, 16, 14, 30);

  it('"today" is today at 23:59', () => {
    assert.equal(todayDateTimeValue(now), '2026-11-16T23:59');
  });

  it('picking a day with no value sets 23:59', () => {
    assert.equal(withPickedDate('', 2026, 12, 1), '2026-12-01T23:59');
  });

  it('picking a day keeps the chosen time', () => {
    assert.equal(withPickedDate('2026-11-20T18:15', 2026, 12, 1), '2026-12-01T18:15');
  });

  it('picking a time with no value uses today', () => {
    assert.equal(withPickedTime('', 9, 5, now), '2026-11-16T09:05');
  });

  it('picking a time keeps the chosen day', () => {
    assert.equal(withPickedTime('2026-12-01T23:59', 8, 0, now), '2026-12-01T08:00');
  });

  // Deadlines are Moscow wall clock: near midnight the device's day and the Moscow day differ.
  it('"today" follows the day the caller names, not the device day', () => {
    assert.equal(todayDateTimeValue(now, '2026-11-17'), '2026-11-17T23:59');
    assert.equal(withPickedTime('', 9, 5, now, '2026-11-17'), '2026-11-17T09:05');
    assert.equal(withPickedTime('2026-12-01T23:59', 8, 0, now, '2026-11-17'), '2026-12-01T08:00');
  });

  it('a malformed "today" falls back to the device day', () => {
    assert.equal(todayDateTimeValue(now, 'tomorrow'), '2026-11-16T23:59');
    assert.equal(todayDateTimeValue(now, ''), '2026-11-16T23:59');
  });
});

describe('«today» of the date-time field is read when it is used (#407)', () => {
  // 23:57 MSK on 18 Nov and 00:02 MSK on 19 Nov 2026.
  const BEFORE = new Date('2026-11-18T20:57:00.000Z');
  const AFTER = new Date('2026-11-18T21:02:00.000Z');
  const ZONES = ['Europe/Moscow', 'UTC', 'America/Los_Angeles', 'Asia/Vladivostok', 'Pacific/Kiritimati'];

  function inEveryZone(body: () => void) {
    const original = process.env.TZ;
    try {
      for (const zone of ZONES) {
        process.env.TZ = zone;
        body();
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  }

  it('without a value the Moscow day of the moment of use is today', () => {
    inEveryZone(() => {
      assert.equal(currentToday(undefined, BEFORE), '2026-11-18');
      assert.equal(currentToday(undefined, AFTER), '2026-11-19');
      assert.equal(todayDateTimeValue(AFTER, currentToday(undefined, AFTER)), '2026-11-19T23:59');
      assert.equal(withPickedTime('', 18, 0, AFTER, currentToday(undefined, AFTER)), '2026-11-19T18:00');
    });
  });

  it('a function is called at the moment of use', () => {
    let day = '2026-11-18';
    const today = () => day;
    assert.equal(currentToday(today, BEFORE), '2026-11-18');
    day = '2026-11-19';
    assert.equal(currentToday(today, BEFORE), '2026-11-19');
  });

  it('a day computed at a render before Moscow midnight moves on to the new day after it', () => {
    inEveryZone(() => {
      const rendered = '2026-11-18'; // mskToday() of the screen's last render, at 23:57
      const anchor = { value: rendered, day: '2026-11-18' };
      assert.equal(currentToday(rendered, BEFORE, anchor), '2026-11-18');
      assert.equal(currentToday(rendered, AFTER, anchor), '2026-11-19');
      assert.equal(todayDateTimeValue(AFTER, currentToday(rendered, AFTER, anchor)), '2026-11-19T23:59');
      assert.equal(withPickedTime('', 18, 0, AFTER, currentToday(rendered, AFTER, anchor)), '2026-11-19T18:00');
      // A chosen date is never touched.
      assert.equal(withPickedTime('2026-11-25T10:00', 18, 0, AFTER, currentToday(rendered, AFTER, anchor)), '2026-11-25T18:00');
      // Across a month end.
      const late = { value: '2026-11-30', day: '2026-11-30' };
      assert.equal(currentToday('2026-11-30', new Date('2026-11-30T21:00:00.000Z'), late), '2026-12-01');
    });
  });

  it('a deliberate other day keeps its offset; a string with no anchor is taken as given', () => {
    const anchor = { value: '2026-11-20', day: '2026-11-18' };
    assert.equal(currentToday('2026-11-20', BEFORE, anchor), '2026-11-20');
    assert.equal(currentToday('2026-11-20', AFTER, anchor), '2026-11-21');
    assert.equal(currentToday('2026-11-20', AFTER), '2026-11-20');
    // An anchor of another value (the screen passed a new day) does not apply.
    assert.equal(currentToday('2026-11-19', AFTER, anchor), '2026-11-19');
  });
});

// The 09.12.2026 picker (93-sync-shell §2.11): a lesson start (`requireTime`) never gets a substituted time,
// its minute goes in steps of 5, and a time picked today moves to the nearest future step. The site rules
// these helpers wrap are tested in domain-datetime-picker-value.test.ts; this is the field's own glue.
describe('date-time field: the date-only form and the lesson-start rules', () => {
  // Wall clocks of the device zone, as the field's value is.
  const now = new Date(2026, 10, 16, 14, 30);

  it('reads a date-only value as a day with no time', () => {
    assert.deepEqual(parseFieldValue('2026-12-01'), {
      parts: { year: 2026, month: 12, day: 1, hour: 0, minute: 0 },
      hasTime: false,
    });
    assert.deepEqual(parseFieldValue('2026-12-01T18:15'), {
      parts: { year: 2026, month: 12, day: 1, hour: 18, minute: 15 },
      hasTime: true,
    });
    assert.equal(parseFieldValue(''), null);
    assert.equal(parseFieldValue('2026-13-01'), null);
    assert.equal(parseFieldValue('2026-12-00'), null);
    assert.equal(parseFieldValue('garbage'), null);
    assert.equal(dayOfFieldValue('2026-12-01T18:15'), '2026-12-01');
    assert.equal(dayOfFieldValue('2026-12-01'), '2026-12-01');
    assert.equal(dayOfFieldValue(''), null);
  });

  it('shows the weekday before the date, also for a date-only value («--:--») and in the date mode', () => {
    assert.equal(formatFieldDisplay('2027-01-01T23:59'), 'пт, 01.01.2027, 23:59');
    assert.equal(formatFieldDisplay('2027-01-01T23:59', 'en'), 'Fri, 01/01/2027, 23:59');
    assert.equal(formatFieldDisplay('2026-12-01'), 'вт, 01.12.2026, --:--');
    assert.equal(formatFieldDisplay('2026-12-01', 'en'), 'Tue, 01/12/2026, --:--');
    // The day of the wall clock itself, whatever the zone of the device and the hour.
    assert.equal(formatFieldDisplay('2026-12-06T00:05'), 'вс, 06.12.2026, 00:05');
    assert.equal(formatFieldDisplay('2026-12-01', 'ru', 'date'), 'вт, 01.12.2026');
    assert.equal(formatFieldDisplay('2026-12-01T18:15', 'ru', 'date'), 'вт, 01.12.2026');
    assert.equal(formatFieldDisplay(''), '');
    assert.equal(formatFieldDisplay('garbage', 'en', 'date'), '');
  });

  it('a field too narrow for the weekday shows the site\'s text: the date and the year whole', () => {
    assert.equal(formatFieldDisplay('2027-01-01T23:59', 'ru', 'datetime', { weekday: false }), '01.01.2027, 23:59');
    assert.equal(formatFieldDisplay('2026-12-01', 'ru', 'date', { weekday: false }), '01.12.2026');
    assert.ok(fieldDisplayEms('пт, 01.01.2027') > fieldDisplayEms('01.01.2027'));
  });

  it('picking a day: a lesson start stays the day alone, a deadline gets 23:59, a chosen time is kept', () => {
    assert.equal(withPickedDay('', 2026, 12, 1, true), '2026-12-01');
    assert.equal(withPickedDay('2026-11-20', 2026, 12, 1, true), '2026-12-01');
    assert.equal(withPickedDay('', 2026, 12, 1, false), '2026-12-01T23:59');
    assert.equal(withPickedDay('2026-11-20', 2026, 12, 1, false), '2026-12-01T23:59');
    assert.equal(withPickedDay('2026-11-20T18:15', 2026, 12, 1, true), '2026-12-01T18:15');
    assert.equal(withPickedDay('2026-11-20T18:15', 2026, 12, 1, false), '2026-12-01T18:15');
  });

  it('picking a day agrees with the site\'s pickPickerDay', () => {
    const day = new Date(2026, 11, 1);
    for (const current of ['', '2026-11-20', '2026-11-20T18:15', '2026-11-20T00:00']) {
      for (const requireTime of [true, false]) {
        assert.equal(withPickedDay(current, 2026, 12, 1, requireTime), pickPickerDay(day, current, requireTime), `${current} ${requireTime}`);
      }
    }
  });

  it('a picked minute goes up to the 5-minute step, never past :55; the current minute is kept', () => {
    assert.equal(roundPickedMinute(0, null), 0);
    assert.equal(roundPickedMinute(3, null), 5);
    assert.equal(roundPickedMinute(5, null), 5);
    assert.equal(roundPickedMinute(52, null), 55);
    assert.equal(roundPickedMinute(55, null), 55);
    assert.equal(roundPickedMinute(58, null), 55);
    // An old lesson at 12:03: only its hour changes, the native picker returns :03 again.
    assert.equal(roundPickedMinute(3, 3), 3);
    // Another off-step minute than the current one is rounded.
    assert.equal(roundPickedMinute(4, 3), 5);
  });

  it('picking a time of a lesson start: the day of the value (or today), the minute on the step', () => {
    assert.equal(withPickedClock('2026-12-01', 10, 7, true, now), '2026-12-01T10:10');
    assert.equal(withPickedClock('2026-12-01', 10, 58, true, now), '2026-12-01T10:55');
    assert.equal(withPickedClock('2026-12-01T18:00', 10, 0, true, now), '2026-12-01T10:00');
    assert.equal(withPickedClock('2026-12-01T12:03', 14, 3, true, now), '2026-12-01T14:03');
    assert.equal(withPickedClock('', 18, 2, true, now), '2026-11-16T18:05');
    assert.equal(withPickedClock('', 18, 2, true, now, '2026-11-17'), '2026-11-17T18:05');
  });

  it('picking a time of a deadline is withPickedTime: no step, a date-only value keeps its day', () => {
    assert.equal(withPickedClock('', 9, 7, false, now), '2026-11-16T09:07');
    assert.equal(withPickedClock('2026-12-01', 9, 7, false, now), '2026-12-01T09:07');
    assert.equal(withPickedClock('2026-12-01T23:59', 8, 58, false, now), '2026-12-01T08:58');
    assert.equal(withPickedTime('2026-12-01', 9, 5, now), '2026-12-01T09:05');
  });

  it('a lesson-start hour picked today moves to the nearest future step; a wholly past time stays as picked', () => {
    const at1032 = new Date(2026, 11, 1, 10, 32);
    assert.equal(withPickedClock('2026-12-01', 10, 0, true, at1032), '2026-12-01T10:35');
    assert.equal(withPickedClock('', 10, 0, true, at1032, '2026-12-01'), '2026-12-01T10:35');
    assert.equal(withPickedClock('2026-12-01T18:00', 10, 30, true, at1032), '2026-12-01T10:35');
    // A future minute of the same hour is not touched.
    assert.equal(withPickedClock('2026-12-01', 10, 45, true, at1032), '2026-12-01T10:45');
    // The hour is wholly gone: kept, and the field shows it as a time in the past.
    assert.equal(withPickedClock('2026-12-01', 9, 0, true, at1032), '2026-12-01T09:00');
    assert.equal(pickerValueInPast(withPickedClock('2026-12-01', 9, 0, true, at1032), at1032), true);
    // :55 is the last step: at 10:57 nothing of hour 10 is left.
    const at1057 = new Date(2026, 11, 1, 10, 57);
    assert.equal(withPickedClock('2026-12-01', 10, 58, true, at1057), '2026-12-01T10:55');
    // Another day is never bumped.
    assert.equal(withPickedClock('2026-12-02', 10, 0, true, at1032), '2026-12-02T10:00');
    // A deadline is never bumped either.
    assert.equal(withPickedClock('2026-12-01', 10, 0, false, at1032), '2026-12-01T10:00');
  });

  it('«Сегодня»: the date mode — the day; a deadline — today 23:59; a lesson start — today with the chosen time or none', () => {
    assert.equal(withPickedToday('2026-12-01', false, 'date', now), '2026-11-16');
    assert.equal(withPickedToday('', true, 'date', now, '2026-11-17'), '2026-11-17');
    assert.equal(withPickedToday('2026-12-01T18:15', false, 'datetime', now), '2026-11-16T23:59');
    assert.equal(withPickedToday('', false, 'datetime', now, '2026-11-17'), '2026-11-17T23:59');
    assert.equal(withPickedToday('2026-12-01T18:15', true, 'datetime', now), '2026-11-16T18:15');
    assert.equal(withPickedToday('2026-12-01', true, 'datetime', now), '2026-11-16');
    assert.equal(withPickedToday('', true, 'datetime', now), '2026-11-16');
    assert.equal(withPickedToday('', true, 'datetime', now, '2026-11-17'), '2026-11-17');
  });

  it('«Сегодня» of a datetime field agrees with the site\'s pickPickerToday', () => {
    for (const current of ['', '2026-12-01', '2026-12-01T18:15']) {
      for (const requireTime of [true, false]) {
        assert.equal(withPickedToday(current, requireTime, 'datetime', now), pickPickerToday(current, requireTime, now), `${current} ${requireTime}`);
      }
    }
  });

  it('day bounds: an absent bound does not limit, both bounds are inclusive', () => {
    assert.equal(isDayInBounds('2026-12-01', null, null), true);
    assert.equal(isDayInBounds('2026-12-01', '2026-12-01', '2026-12-01'), true);
    assert.equal(isDayInBounds('2026-11-30', '2026-12-01', null), false);
    assert.equal(isDayInBounds('2026-12-02', null, '2026-12-01'), false);
    assert.equal(isDayInBounds('2027-01-01', '2026-12-01', null), true);
    assert.equal(isDayInBounds('2026-11-30', null, '2026-12-01'), true);
  });

  it('the effective lower bound is the later of two optional days', () => {
    assert.equal(laterDay(null, null), null);
    assert.equal(laterDay('2026-12-01', null), '2026-12-01');
    assert.equal(laterDay(null, '2026-12-01'), '2026-12-01');
    assert.equal(laterDay('2026-12-01', '2026-12-05'), '2026-12-05');
    assert.equal(laterDay('2026-12-05', '2026-12-01'), '2026-12-05');
    assert.equal(laterDay('2026-12-31', '2027-01-01'), '2027-01-01');
  });

  it('a day key becomes the parts of the native pickers\' minimum / maximum', () => {
    assert.deepEqual(dayKeyParts('2026-12-01', 0, 0), { year: 2026, month: 12, day: 1, hour: 0, minute: 0 });
    assert.deepEqual(dayKeyParts('2026-12-01', 23, 59), { year: 2026, month: 12, day: 1, hour: 23, minute: 59 });
    assert.equal(dayKeyParts('', 0, 0), null);
    assert.equal(dayKeyParts('2026-13-01', 0, 0), null);
  });
});
