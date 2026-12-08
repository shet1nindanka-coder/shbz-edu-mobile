// Ported 1:1 from the site (lib/lesson-live-panel.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]: times are formatted with the `dates.ts` tables
// in a `DisplayZone` instead of `Intl` with an IANA zone name.
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import { formatInZone, type DateStyle } from "./dates";
import { DEVICE_ZONE, zonedDayNumber, type DisplayZone } from "./time-zone";

/*
 * Чистая логика пульта урока на доске: минуты идущего урока, «когда начнётся» у запланированного,
 * момент окончания и счёт отметок. Время — в часовом поясе пользователя (lib/time-zone.ts):
 * «сегодня» и «завтра» считаются по его календарю. Без prisma и React: модуль
 * пересчитывается в браузере раз в 15 секунд и покрыт тестами tests/lesson-live-panel.test.ts.
 */

type LiveTexts = Dictionary["planner"]["lessonBoard"]["live"];

const MINUTE_MS = 60_000;

type FormatKind = "clock" | "weekdayDate" | "dateClock";

// [MOBILE] the site's Intl option sets, as `dates.ts` styles.
const FORMAT_STYLES: Record<FormatKind, DateStyle> = {
  clock: "time",
  weekdayDate: "weekdayDayMonth",
  dateClock: "dayMonthClock"
};

function zonedFormatter(locale: Locale, kind: FormatKind, zone: DisplayZone) {
  return { format: (date: Date) => formatInZone(date, FORMAT_STYLES[kind], locale, zone) ?? "" };
}

/**
 * Момент окончания урока: досрочное завершение (finishedAt) или конец по расписанию.
 * null — у урока нет даты и он не завершался руками (исторические и ручные сборки).
 */
export function lessonEndsAt(lesson: {
  startsAt: string | null;
  durationMinutes: number;
  finishedAt: string | null;
}): Date | null {
  if (lesson.finishedAt) {
    return new Date(lesson.finishedAt);
  }

  if (!lesson.startsAt) {
    return null;
  }

  return new Date(new Date(lesson.startsAt).getTime() + Math.max(0, lesson.durationMinutes) * MINUTE_MS);
}

export type LessonLiveClock = {
  /** Минут прошло с начала по расписанию: как на главной учителя, от 1 до total. */
  elapsed: number;
  total: number;
  /** Минут до конца: elapsed + left = total, чтобы две цифры на экране не спорили. */
  left: number;
  /** Доля прошедшего времени 0…1 — для шкалы. */
  progress: number;
  /** Время урока вышло, а страница ещё не перерисована в «Завершён». */
  ended: boolean;
};

/** Минуты идущего урока: «23 мин из 90 · до конца 67 мин» и заполнение шкалы времени. */
export function lessonLiveClock(startsAt: Date, durationMinutes: number, now: Date): LessonLiveClock {
  const total = Math.max(0, Math.round(durationMinutes));
  const passedMs = now.getTime() - startsAt.getTime();

  if (total === 0) {
    return { elapsed: 0, total, left: 0, progress: 1, ended: true };
  }

  const ended = passedMs >= total * MINUTE_MS;
  const elapsed = ended ? total : Math.min(total - 1, Math.max(1, Math.floor(passedMs / MINUTE_MS)));
  const progress = Math.min(1, Math.max(0, passedMs / (total * MINUTE_MS)));

  return { elapsed, total, left: total - elapsed, progress, ended };
}

/** «через 3 ч 20 мин», «через 45 мин», «через 2 ч». */
function formatUntil(minutes: number, t: LiveTexts) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) {
    return format(t.inMinutes, { m: rest });
  }

  return rest === 0 ? format(t.inHours, { h: hours }) : format(t.inHoursMinutes, { h: hours, m: rest });
}

/**
 * Начало запланированного урока относительно «сейчас»: сегодня — с отсчётом
 * («сегодня в 12:39» + «через 3 ч 20 мин»), завтра — «завтра в 12:39», дальше — «сб, 14 ноября в 12:39».
 */
export function describePlannedStart(
  startsAt: Date,
  now: Date,
  locale: Locale,
  t: LiveTexts,
  zone: DisplayZone = DEVICE_ZONE
): { when: string; until: string | null } {
  const time = zonedFormatter(locale, "clock", zone).format(startsAt);
  const dayDiff = zonedDayNumber(startsAt, zone) - zonedDayNumber(now, zone);

  if (dayDiff <= 0) {
    const minutes = Math.max(1, Math.ceil((startsAt.getTime() - now.getTime()) / MINUTE_MS));

    return { when: format(t.atTime, { day: t.today, time }), until: formatUntil(minutes, t) };
  }

  const day = dayDiff === 1 ? t.tomorrow : zonedFormatter(locale, "weekdayDate", zone).format(startsAt);

  return { when: format(t.atTime, { day, time }), until: null };
}

/** Когда урок завершился: «12.11, 10:26» / «12/11, 10:26» в поясе пользователя. */
export function formatLessonEnd(date: Date, locale: Locale, zone: DisplayZone = DEVICE_ZONE) {
  return zonedFormatter(locale, "dateClock", zone).format(date);
}

/**
 * Сколько номеров урока у всех учеников уже отмечено итогом и сколько без итога ждут проверки ИИ
 * (сдача PENDING / CHECKING): им итог поставит проверка, а не завершение урока.
 */
export function countLessonMarks(
  participants: { items: { result: string | null; submission: { status: string } | null }[] }[]
) {
  let marked = 0;
  let checking = 0;
  let total = 0;

  for (const participant of participants) {
    for (const item of participant.items) {
      total += 1;

      if (item.result) {
        marked += 1;
      } else if (item.submission?.status === "PENDING" || item.submission?.status === "CHECKING") {
        checking += 1;
      }
    }
  }

  return { marked, checking, total };
}
