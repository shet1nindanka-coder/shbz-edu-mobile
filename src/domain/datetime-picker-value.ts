// Ported from the site (lib/datetime-picker-value.ts). [MOBILE] The local
// `Date` getters are the device clock (`DEVICE_ZONE`), exactly as in the browser. A wall-clock value
// «2026-12-01T18:00» is read field by field instead of `new Date(value)`: an offset-less ISO string is local
// time by the spec, but JS engines have disagreed on it (older Hermes builds read it as UTC).
/*
 * Значение выбора даты и времени (`ShbzDateTimePicker`) — строка по часам устройства, без пояса:
 * «2026-12-01T18:00». У начала урока время не подставляется (решение владельца 09.12.2026): после
 * выбора дня значение — один день «2026-12-01», и форма не сохраняется, пока не выбрано время.
 * У дедлайнов по-прежнему подставляется 23:59. В момент времени значение переводит браузер
 * (`toIsoDateTimeString`), значение без времени на сервер не отправляется.
 */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** «2026-12-01T18:00» или, без времени, «2026-12-01» — по часам устройства. */
export function formatPickerValue(date: Date, withTime = true) {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return withTime ? `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}` : day;
}

/**
 * Разбор значения выбора. День без времени читается как полночь по часам устройства
 * (`new Date("2026-12-01")` дал бы полночь UTC и у пользователя западнее Гринвича — вчерашний день).
 */
export function parsePickerValue(value: string): { date: Date; hasTime: boolean } | null {
  if (!value) {
    return null;
  }

  const dateOnly = DATE_ONLY.exec(value);

  if (dateOnly) {
    const date = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    return Number.isNaN(date.getTime()) ? null : { date, hasTime: false };
  }

  // [MOBILE] see the header: the wall-clock form by fields, anything else as the site does.
  const wallClock = WALL_CLOCK.exec(value);
  const parsed = wallClock
    ? new Date(
        Number(wallClock[1]),
        Number(wallClock[2]) - 1,
        Number(wallClock[3]),
        Number(wallClock[4]),
        Number(wallClock[5]),
        Number(wallClock[6] ?? 0)
      )
    : new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return { date: parsed, hasTime: true };
}
/** Выбран день, но не время: форму урока с таким значением не сохраняем. */
export function pickerTimeMissing(value: string) {
  const parsed = parsePickerValue(value);
  return parsed !== null && !parsed.hasTime;
}

/**
 * Новое значение после выбора дня. Уже выбранное время сохраняется; если времени не было —
 * у дедлайна подставляется 23:59, у начала урока (`requireTime`) остаётся только день.
 */
export function pickPickerDay(day: Date, current: string, requireTime: boolean) {
  const parsed = parsePickerValue(current);
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate());

  if (parsed?.hasTime) {
    next.setHours(parsed.date.getHours(), parsed.date.getMinutes(), 0, 0);
    return formatPickerValue(next);
  }

  if (requireTime) {
    return formatPickerValue(next, false);
  }

  next.setHours(23, 59, 0, 0);
  return formatPickerValue(next);
}

/**
 * Новое значение после выбора часа или минут. Если день не выбран — сегодня (`now`).
 * Час без минут даёт ровный час (:00) у начала урока и :59 у дедлайна; минуты без часа —
 * 23 часа у дедлайна, а у урока час не угадываем: значение остаётся без времени.
 */
export function pickPickerTime(
  current: string,
  change: { hours?: number; minutes?: number },
  requireTime: boolean,
  now: Date = new Date()
) {
  const parsed = parsePickerValue(current);
  const base = parsed?.date ?? now;
  const hasTime = parsed?.hasTime ?? false;
  const hours = change.hours ?? (hasTime ? base.getHours() : requireTime ? null : 23);
  const minutes = change.minutes ?? (hasTime ? base.getMinutes() : requireTime ? 0 : 59);

  if (hours === null) {
    return formatPickerValue(new Date(base.getFullYear(), base.getMonth(), base.getDate()), false);
  }

  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hours, minutes, 0, 0);
  return formatPickerValue(next);
}

/** «Сегодня»: у дедлайна — сегодня 23:59, у урока — сегодняшний день с уже выбранным временем или без него. */
export function pickPickerToday(current: string, requireTime: boolean, now: Date = new Date()) {
  return pickPickerDay(now, requireTime ? current : "", requireTime);
}

/**
 * День раньше сегодняшнего (по часам устройства). У сроков ДЗ такие дни в календаре выключены:
 * сервер срок в прошлом всё равно отклоняет, и выбирать его незачем. Сегодняшний день доступен —
 * срок «сегодня 23:59» законный.
 */
export function isPickerDayBeforeToday(day: Date, now: Date = new Date()) {
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return dayStart < todayStart;
}

/*
 * Выбор времени начала занятия (решение владельца 09.12.2026): прошедшие дни и часы сегодня
 * выключены, минуты шагом 5, список часов открывается на 18:00, а сегодня — на текущем часе.
 * Всё — по часам устройства, как и само значение.
 */

/** Шаг минут у начала занятия. */
export const PICKER_MINUTE_STEP = 5;

/** Час, на котором открывается список часов, если час ещё не выбран: обычное время занятий. */
export const PICKER_DEFAULT_HOUR = 18;

/** Выбранное время уже прошло (значение без времени — ещё нет: время не выбрано). */
export function pickerValueInPast(value: string, now: Date = new Date()) {
  const parsed = parsePickerValue(value);
  return parsed !== null && parsed.hasTime && parsed.date.getTime() <= now.getTime();
}

function isSameLocalDay(left: Date, right: Date) {
  return (
    left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate()
  );
}

/** Минуты выбора: 00, 05 … 55 и уже выбранное значение, если оно не по шагу (старое занятие в 12:03). */
export function pickerMinuteOptions(selectedMinute: number | null) {
  const minutes = Array.from({ length: 60 / PICKER_MINUTE_STEP }, (_, index) => index * PICKER_MINUTE_STEP);

  if (selectedMinute !== null && !minutes.includes(selectedMinute)) {
    minutes.push(selectedMinute);
    minutes.sort((left, right) => left - right);
  }

  return minutes;
}

/** Момент «день + час + минута» по часам устройства уже наступил. */
export function pickerSlotInPast(day: Date, hour: number, minute: number, now: Date = new Date()) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0).getTime() <= now.getTime();
}

/** Час сегодня выключен: в нём не осталось ни одной будущей минуты по шагу. */
export function pickerHourDisabled(day: Date | null, hour: number, now: Date = new Date()) {
  const base = day ?? now;

  return isPickerDayBeforeToday(base, now) || pickerSlotInPast(base, hour, 60 - PICKER_MINUTE_STEP, now);
}

/**
 * Час, на котором открывается список часов: на другой день — 18:00, сегодня — текущий час (первый,
 * в котором осталась будущая минута). Сегодня в 05:00 занятие ставят «через 10 минут», и список
 * на 17–23 заставлял листать вверх мимо выключенных часов (QA 10.12.2026).
 */
export function pickerHourAnchor(day: Date | null, now: Date = new Date()) {
  const base = day ?? now;

  if (!isSameLocalDay(base, now)) {
    return PICKER_DEFAULT_HOUR;
  }

  for (let hour = now.getHours(); hour < 24; hour += 1) {
    if (!pickerHourDisabled(base, hour, now)) {
      return hour;
    }
  }

  return 23;
}

/**
 * Время начала занятия после выбора часа сегодня: ровный час, а если он уже прошёл — ближайшие
 * будущие минуты по шагу (сейчас 10:32, выбран час 10 — 10:35). Для прочих значений — как есть.
 */
export function bumpPickerValueToFuture(value: string, now: Date = new Date()) {
  const parsed = parsePickerValue(value);

  if (!parsed?.hasTime || parsed.date.getTime() > now.getTime()) {
    return value;
  }

  const { date } = parsed;

  for (let minute = 0; minute < 60; minute += PICKER_MINUTE_STEP) {
    if (!pickerSlotInPast(date, date.getHours(), minute, now)) {
      return formatPickerValue(new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), minute));
    }
  }

  return value;
}
