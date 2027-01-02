// Ported from the site (lib/progress-timeline.ts). [MOBILE] differences:
// - day boundaries are MOSCOW days computed with the fixed-offset helpers of ./moscow-time (the site uses
//   the process-local clock, TZ=Europe/Moscow) — no dependency on the device zone;
// - `buildProgressTimelineEntries` is the pure core of the site's `getProgressTimeline`
//   (lib/platform-data.ts): it turns current status rows into per-day entries.
// The statistics chart, its filter, the teacher timeline and the chart geometry are gone with the old
// statistics on the site (docs/spec/93-sync-developer.md R3).
//
// Таймлайн прогресса по дням (getProgressTimeline в lib/platform-data.ts): из него стрик ученика,
// счётчики главной и недельный PDF. График динамики на странице статистики убран вместе со старой
// статистикой (10.12.2026).
import { HomeworkNumberStatus } from "@/domain/enums";
import { mskAddDays, mskDayKey, mskStartOfDay, type DateInput } from "@/domain/moscow-time";

export type TimelineEntry = {
  date: string;
  /** Решено (зелёные) и с ошибками (жёлтые) вместе. */
  closedCount: number;
  /**
   * Из них с ошибками (жёлтые): главная ученика пишет «решено N, с ошибками M». Необязательное —
   * старая запись кэша таймлайна поля не несёт.
   */
  yellowCount?: number;
  redCount: number;
};

/**
 * Когда номеру поставили текущий цвет. Опираемся на statusChangedAt, а для строк без него
 * (до бэкфилла, данные сида) — на updatedAt, как таймлайн главной учителя. Без этого отката
 * главная показывала «решено 5 за 7 дней», а «Об ученике» по тем же строкам — 0.
 */
export function statusMarkedAt(row: {
  status: HomeworkNumberStatus | null;
  statusChangedAt: Date | null;
  updatedAt: Date;
}): Date | null {
  if (row.statusChangedAt) {
    return row.statusChangedAt;
  }

  return row.status ? row.updatedAt : null;
}

/** The timeline never looks further back than this many days: the report of a school year shows all of it (the site's limit since 28.12.2026). */
export const MAX_TIMELINE_DAYS = 366;

/** One current `StudentTopicNumberStatus` row, as far as the timeline cares. */
export type TimelineStatusRow = {
  status: HomeworkNumberStatus | null;
  /** When the colour last changed; rows written before that column existed fall back to `updatedAt`. */
  statusChangedAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

/**
 * Per-day entries for the last `days` Moscow days, oldest first, the last one being today.
 * Every row that has a status is counted once, on the Moscow day of `statusChangedAt ?? updatedAt`:
 * GREEN / YELLOW → `closedCount` (YELLOW also → `yellowCount`), RED → `redCount` (so re-marking a number
 * moves it to the new day).
 * Rows outside the window or without a usable date are ignored.
 */
export function buildProgressTimelineEntries(
  rows: TimelineStatusRow[],
  days: number = MAX_TIMELINE_DAYS,
  now: DateInput = Date.now()
): TimelineEntry[] {
  const normalizedDays = Math.max(1, Math.min(MAX_TIMELINE_DAYS, Math.floor(days)));
  const timelineStart = mskAddDays(mskStartOfDay(now), -(normalizedDays - 1));
  const grouped = new Map<string, TimelineEntry>();

  for (let index = 0; index < normalizedDays; index += 1) {
    const key = mskDayKey(mskAddDays(timelineStart, index));

    grouped.set(key, { date: key, closedCount: 0, yellowCount: 0, redCount: 0 });
  }

  for (const row of rows) {
    if (!row.status) {
      continue;
    }

    const changedAt = parseTimelineDate(row.statusChangedAt ?? row.updatedAt);
    const current = changedAt ? grouped.get(mskDayKey(changedAt)) : undefined;

    if (!current) {
      continue;
    }

    if (row.status === HomeworkNumberStatus.RED) {
      current.redCount += 1;
    } else {
      current.closedCount += 1;

      if (row.status === HomeworkNumberStatus.YELLOW) {
        current.yellowCount = (current.yellowCount ?? 0) + 1;
      }
    }
  }

  return Array.from(grouped.values());
}

function parseTimelineDate(value?: Date | string | null) {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}
