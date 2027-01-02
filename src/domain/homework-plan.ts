// Ported 1:1 from the site (lib/homework-plan.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]: the site's DEFAULT_TIME_ZONE is `SCHOOL_ZONE`.
import { MAX_TEACHER_NOTE_LENGTH, MAX_TITLE_LENGTH, toFiniteInteger } from "@/domain/lesson-plan";
import { isStorableDate } from "@/domain/storable";
import { SCHOOL_ZONE, zonedDayNumber } from "@/domain/time-zone";

/*
 * Факты и валидация ИИ-подбора домашнего задания. Парсеры и сбор кандидатов
 * переиспользуются из lib/lesson-plan.ts — здесь только специфика ДЗ:
 * темы учитель не выбирает — пишет словами в комментарии (их определяет подбор), объём задаётся
 * сроком (дата следующего занятия = дедлайн).
 */

export const MIN_HOMEWORK_DAYS = 1;
export const MAX_HOMEWORK_DAYS = 60;
export const MIN_DAILY_MINUTES = 15;
export const MAX_DAILY_MINUTES = 240;
export const DEFAULT_DAILY_MINUTES = 60;
/** [MOBILE] What the form offers; the site's 60 came to forty numbers a week (owner 02.01.2027, 102 · 10.6). The server still takes 60 when nothing is sent. */
export const OFFERED_DAILY_MINUTES = 30;
// Срок в неделю не означает семь дней домашки: по умолчанию считаем максимум три захода.
/** Больше тем в одном ДЗ — уже не домашняя работа, а контрольная по курсу. */
export const MAX_HOMEWORK_TOPICS = 6;

export type HomeworkPlanParams = {
  title: string;
  /**
   * Темы, заданные явно: старые черновики и запросы, где тему выбирали в форме. Пусто — тему
   * определяет подбор по комментарию учителя, уроку-источнику и прогрессу ученика.
   */
  topicIds: string[];
  /** Основная из явно заданных тем — topicIds[0]; null — темы не заданы. */
  topicId: string | null;
  deadlineAt: Date; // срок сдачи
  teacherNote: string;
  sourceLessonId: string | null;
  dailyMinutes: number; // минут домашней работы в день, 15..240, дефолт 60
};

/**
 * Календарных дней до срока, минимум 1, максимум MAX_HOMEWORK_DAYS. Считается как «через N дней» на карточке
 * ДЗ (lib/homework-deadline.ts): раньше неполные сутки округлялись вверх, и ДЗ с 23 на 30 декабря получало
 * объём на 8 дней вместо 7 (тестировщики, 23.12.2026).
 */
export function daysUntil(deadlineAt: Date, now: Date): number {
  const days = zonedDayNumber(deadlineAt, SCHOOL_ZONE) - zonedDayNumber(now, SCHOOL_ZONE);

  return Math.min(MAX_HOMEWORK_DAYS, Math.max(MIN_HOMEWORK_DAYS, days));
}

export function normalizeHomeworkParams(raw: unknown, now: Date): HomeworkPlanParams | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const record = raw as Record<string, unknown>;
  // topicIds — новые черновики; topicId — черновики и запросы, знавшие одну тему. Основная
  // тема (topicId) всегда идёт первой, даже если в списке она стоит не первой.
  const singleTopicId = typeof record.topicId === "string" ? record.topicId.trim() : "";
  const listedTopicIds = Array.isArray(record.topicIds)
    ? record.topicIds.filter((value): value is string => typeof value === "string").map((value) => value.trim())
    : [];
  const topicIds = Array.from(new Set([singleTopicId, ...listedTopicIds].filter(Boolean))).slice(0, MAX_HOMEWORK_TOPICS);
  const topicId = topicIds[0] ?? null;

  const deadlineRaw = record.deadlineAt;
  const deadlineAt =
    typeof deadlineRaw === "string" || deadlineRaw instanceof Date ? new Date(deadlineRaw as string | Date) : null;

  if (!deadlineAt || !isStorableDate(deadlineAt) || deadlineAt.getTime() <= now.getTime()) {
    return null;
  }

  const title = typeof record.title === "string" ? record.title.trim().slice(0, MAX_TITLE_LENGTH) : "";
  const teacherNote =
    typeof record.teacherNote === "string" ? record.teacherNote.trim().slice(0, MAX_TEACHER_NOTE_LENGTH) : "";
  const sourceLessonId =
    typeof record.sourceLessonId === "string" && record.sourceLessonId.trim() ? record.sourceLessonId.trim() : null;

  const dailyRaw = toFiniteInteger(record.dailyMinutes);
  const dailyMinutes =
    dailyRaw === null ? DEFAULT_DAILY_MINUTES : Math.min(MAX_DAILY_MINUTES, Math.max(MIN_DAILY_MINUTES, dailyRaw));

  return { title, topicIds, topicId, deadlineAt, teacherNote, sourceLessonId, dailyMinutes };
}

/** Доминирующая тема занятия: большинство номеров; при равенстве — первая по порядку появления. */
export function pickDominantTopicId(items: { topicId: string }[]): string | null {
  if (items.length === 0) {
    return null;
  }

  const counts = new Map<string, number>();

  for (const item of items) {
    counts.set(item.topicId, (counts.get(item.topicId) ?? 0) + 1);
  }

  let best: string | null = null;
  let bestCount = 0;

  // Map сохраняет порядок вставки — тай-брейк детерминированный: первая встреченная тема.
  for (const [topicId, count] of counts) {
    if (count > bestCount) {
      best = topicId;
      bestCount = count;
    }
  }

  return best;
}
