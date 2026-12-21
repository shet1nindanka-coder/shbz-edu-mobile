// Ported from the site (lib/parent-call-state.ts). [MOBILE] The site reads the process-local clock (TZ=Europe/Moscow);
// here every calendar-day computation goes through the fixed-offset helpers of ./moscow-time, so the result
// is the same on a device in any time zone. The call-date helpers for the form (`localDayKey`,
// `parentCallDayBounds`, `parentCallMomentFor`) read the device clock on purpose, as the site's browser does.
/*
 * Чистая логика напоминаний о звонках родителям (без БД и сети).
 *
 * Якорь напоминания — последний звонок с исходом REACHED; если успешных звонков
 * не было, якорь — дата создания ученика (новому ученику нужно позвонить в
 * течение первого месяца). Неудачная попытка (NO_ANSWER) якорь не двигает.
 *
 * Дни считаются календарно по московскому времени: «1 день назад» — это
 * «вчера», а не «24 часа назад». Так «сегодня» здесь совпадает со стриками
 * и дедлайнами.
 */

import { calendarDaysBetweenMsk } from "./moscow-time";

export const PARENT_CALL_DUE_DAYS = 30;
export const PARENT_CALL_OVERDUE_DAYS = 45;

/** How many journal entries the calls screen shows per student (newest first). */
export const PARENT_CALL_HISTORY_LIMIT = 20;

/** Календарная разница в днях между двумя датами по московскому времени. */
export function calendarDaysBetween(from: Date, to: Date): number {
  return calendarDaysBetweenMsk(from, to);
}

export type ParentCallReminderState = "ok" | "due" | "overdue";

export type ParentCallReminder = {
  state: ParentCallReminderState;
  /** Календарных дней с якоря (последний успешный звонок или создание ученика). */
  daysSinceAnchor: number;
  /** Через сколько дней наступит «пора позвонить»; 0, если уже наступило. */
  daysUntilDue: number;
  /** Был ли вообще успешный звонок (для копирайта «звонков ещё не было»). */
  hasReachedCall: boolean;
};

export function resolveParentCallReminder(input: {
  lastReachedAt: Date | null;
  studentCreatedAt: Date;
  now?: Date;
}): ParentCallReminder {
  const now = input.now ?? new Date();
  const anchor = input.lastReachedAt ?? input.studentCreatedAt;
  const daysSinceAnchor = Math.max(0, calendarDaysBetween(anchor, now));

  const state: ParentCallReminderState =
    daysSinceAnchor >= PARENT_CALL_OVERDUE_DAYS ? "overdue" : daysSinceAnchor >= PARENT_CALL_DUE_DAYS ? "due" : "ok";

  return {
    state,
    daysSinceAnchor,
    daysUntilDue: Math.max(0, PARENT_CALL_DUE_DAYS - daysSinceAnchor),
    hasReachedCall: input.lastReachedAt !== null
  };
}

/**
 * Нужно ли создавать уведомление «пора созвониться». За один период
 * задолженности уведомлений максимум два: одно при входе в «пора позвонить»
 * и одно эскалационное при входе в «просрочено» (иначе учитель, видевший
 * напоминание на 30-й день, никогда не узнал бы об эскалации на 45-й).
 */
export function shouldCreateParentCallNotification(input: {
  reminderState: ParentCallReminderState;
  anchorAt: Date;
  /** Момент, с которого состояние считается «просрочено» (якорь + 45 дней). */
  overdueAt: Date;
  lastNotificationCreatedAt: Date | null;
}): boolean {
  if (input.reminderState === "ok") {
    return false;
  }

  if (!input.lastNotificationCreatedAt) {
    return true;
  }

  // Уведомление из прошлого периода (создано до якоря) не считается.
  if (input.lastNotificationCreatedAt.getTime() <= input.anchorAt.getTime()) {
    return true;
  }

  // Эскалация: состояние уже «просрочено», а последнее уведомление было
  // создано ещё в фазе «пора позвонить».
  if (input.reminderState === "overdue" && input.lastNotificationCreatedAt.getTime() < input.overdueAt.getTime()) {
    return true;
  }

  return false;
}

/*
 * Дата звонка (решение владельца 09.12.2026): учитель записывает звонок «сегодня», «вчера» или
 * другой датой — не позже сегодняшнего дня и не раньше PARENT_CALL_MAX_BACKDATE_DAYS назад.
 * День выбирается по часам устройства учителя, в момент времени его переводит браузер, сервер
 * получает ISO и проверяет его сам (`resolveParentCallDate`).
 */

export const PARENT_CALL_MAX_BACKDATE_DAYS = 60;
/** Сервер считает дни в своём поясе: на сутки мягче, чтобы граница не резала учителя из другого пояса. */
const SERVER_BACKDATE_SLACK_DAYS = 1;
/** Часы устройства и сервера расходятся: «сейчас» из браузера чуть впереди — не будущее. */
const FUTURE_SKEW_MS = 5 * 60 * 1000;

export type ParentCallDayChoice = "today" | "yesterday" | "custom";

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** «2026-12-09» по часам устройства — для границ поля даты. */
export function localDayKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Границы поля «другая дата»: от PARENT_CALL_MAX_BACKDATE_DAYS дней назад до сегодня. */
export function parentCallDayBounds(now: Date = new Date()) {
  const min = new Date(now.getFullYear(), now.getMonth(), now.getDate() - PARENT_CALL_MAX_BACKDATE_DAYS);
  return { min: localDayKey(min), max: localDayKey(now) };
}

/**
 * Момент звонка по выбору учителя (в браузере). «Сегодня» — сейчас; «вчера» — вчера в это же
 * время; другая дата — полдень этого дня (сегодня — сейчас). null — дата не выбрана, не разобрана
 * или вне границ.
 */
export function parentCallMomentFor(choice: ParentCallDayChoice, customDay: string, now: Date = new Date()): Date | null {
  if (choice === "today") {
    return now;
  }

  if (choice === "yesterday") {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, now.getHours(), now.getMinutes());
  }

  const match = DAY_KEY.exec(customDay);

  if (!match) {
    return null;
  }

  const bounds = parentCallDayBounds(now);

  if (customDay < bounds.min || customDay > bounds.max) {
    return null;
  }

  if (customDay === bounds.max) {
    return now;
  }

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
}

export type ParentCallDateResult =
  | { ok: true; calledAt: Date }
  | { ok: false; code: "invalid" | "future" | "too_old" };

/**
 * Проверка даты звонка на сервере. Без даты — сейчас. Будущее отклоняется (с запасом на
 * расхождение часов: чуть впереди — это «сейчас»), старше границы — тоже.
 */
export function resolveParentCallDate(raw: unknown, now: Date = new Date()): ParentCallDateResult {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, calledAt: now };
  }

  if (typeof raw !== "string") {
    return { ok: false, code: "invalid" };
  }

  const calledAt = new Date(raw);

  if (Number.isNaN(calledAt.getTime())) {
    return { ok: false, code: "invalid" };
  }

  if (calledAt.getTime() > now.getTime() + FUTURE_SKEW_MS) {
    return { ok: false, code: "future" };
  }

  if (calendarDaysBetween(calledAt, now) > PARENT_CALL_MAX_BACKDATE_DAYS + SERVER_BACKDATE_SLACK_DAYS) {
    return { ok: false, code: "too_old" };
  }

  return { ok: true, calledAt: calledAt.getTime() > now.getTime() ? now : calledAt };
}
