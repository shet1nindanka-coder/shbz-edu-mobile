// Ported from the site (lib/homework-pdf-name.ts). [MOBILE] `timeZone` is a `DisplayZone` (the device zone
// in the app), the Moscow fallback is `SCHOOL_ZONE`, and the «12 декабря» text comes from the `dates.ts`
// tables instead of `Intl`.
import { formatInZone } from "./dates";
import { storableText } from "./storable";
import { SCHOOL_ZONE, zonedDayKey, type DisplayZone } from "./time-zone";

/*
 * Имя PDF-файла ДЗ (задания или ответы) — по подписи ДЗ и сроку: «ДЗ 2 · Линейные уравнения —
 * до 12 декабря.pdf» (QA 09.12.2026: по дате выдачи файлы нескольких ДЗ было не различить).
 * PDF не переводится, поэтому и имя русское; срок — по часам того, кто скачивает, как на самой
 * раздатке. ASCII-вариант (для старых клиентов без filename*) — «dz-do-2026-12-12.pdf».
 * Срока нет — дата выдачи по Москве, как раньше.
 */

export type HomeworkPdfFileInfo = {
  /** Подпись ДЗ: своё название учителя или «ДЗ N · Тема». */
  title: string;
  deadlineAt: Date | null;
  createdAt: Date;
  /** Пояс скачивающего: в нём считается дата срока. */
  timeZone: DisplayZone;
};

const MAX_TITLE_LENGTH = 120;

/** Без символов, запрещённых в именах файлов (Windows, macOS) и управляющих; длина — с запасом. */
export function safeFileTitle(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");

  if (cleaned.length <= MAX_TITLE_LENGTH) {
    return cleaned;
  }

  // Эмодзи на месте обрезки — целиком прочь: с его половинкой encodeURIComponent падает, и вместо файла был бы ответ 500.
  return `${storableText(cleaned.slice(0, MAX_TITLE_LENGTH)).trimEnd()}…`;
}

export function homeworkPdfFileNames(info: HomeworkPdfFileInfo, answersOnly: boolean): { ascii: string; utf8: string } {
  const title = safeFileTitle(info.title) || "ДЗ";
  const deadline = info.deadlineAt ? ` — до ${formatInZone(info.deadlineAt, "dayMonth", "ru", info.timeZone) ?? ""}` : "";
  const asciiDate = info.deadlineAt
    ? `do-${zonedDayKey(info.deadlineAt, info.timeZone)}`
    : zonedDayKey(info.createdAt, SCHOOL_ZONE);
  const utf8 = `${title}${deadline}.pdf`;

  return answersOnly
    ? { ascii: `otvety-dz-${asciiDate}.pdf`, utf8: `Ответы — ${utf8}` }
    : { ascii: `dz-${asciiDate}.pdf`, utf8 };
}
