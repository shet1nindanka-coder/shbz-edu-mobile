// Ported 1:1 from the site (lib/lesson-pdf-name.ts). Re-port instead of hand-editing; anything the app changes on
// purpose is marked [MOBILE]: «22 декабря» comes from the `dates.ts` tables instead of `Intl`, Moscow is `SCHOOL_ZONE`.
import { formatInZone } from "./dates";
import { safeFileTitle } from "./homework-pdf-name";
import { SCHOOL_ZONE, zonedDayKey } from "./time-zone";

/*
 * Имя PDF занятия (раздатка или ответы) — «Занятие 22 декабря — Илья Смирнов.pdf», у занятия на
 * нескольких учеников — с его названием. Раньше в имени стоял день создания («урок-2026-12-19.pdf»):
 * чужое число, и файлы разных учеников не различались. День — по Москве, как на самой раздатке.
 * ASCII-вариант (для старых клиентов без filename*) — «urok-2026-12-22.pdf».
 */

export type LessonPdfFileInfo = {
  /** У черновика ДЗ раздатки нет — только ответы. */
  kind: "LESSON" | "HOMEWORK";
  /** День на раздатке: когда занятие проходит. */
  date: Date;
  title: string;
  /** Чьи номера в файле. */
  studentNames: readonly string[];
};

export function lessonPdfFileNames(info: LessonPdfFileInfo, answersOnly: boolean): { ascii: string; utf8: string } {
  const day = formatInZone(info.date, "dayMonth", "ru", SCHOOL_ZONE) ?? "";
  // Двоеточие в имени файла запрещено: «18:00» из автоназвания — «18.00», а не «18 00».
  const owner = info.studentNames.length === 1 ? info.studentNames[0] : info.title.replace(/(\d):(\d)/g, "$1.$2");
  const parts = [answersOnly ? "Ответы" : null, `${info.kind === "HOMEWORK" ? "ДЗ" : "Занятие"} ${day}`, safeFileTitle(owner)];

  return {
    ascii: `${answersOnly ? "otvety" : "urok"}-${zonedDayKey(info.date, SCHOOL_ZONE)}.pdf`,
    utf8: `${parts.filter(Boolean).join(" — ")}.pdf`
  };
}
