// Ported 1:1 from the site (lib/journal-query.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]:
// - `journalPeopleWhere` / `journalWhere` return predicates over a `JournalRow` (the mock filters
//   its AuditLog array) instead of Prisma `where` objects; the conditions are the same;
// - `journalSectionWhere` returns a predicate too (sections are ANDed with the people search, as on the site);
// - `journalQueryString` builds the query by hand (no URLSearchParams#set in React Native),
//   with the same form encoding (space → «+»).
import { AuditCategory } from "@/domain/enums";

import type { LessonCallFailure } from "./lesson-call";
import type { PlanErrorCode } from "./plan-error";
import { studentSearchVariants, studentSearchWords } from "./student-list";
import { normalizeSingleLineText } from "./text";

/*
 * Фильтры журнала действий (/developer/panel/journal). Одни и те же для страницы и выгрузки:
 * скачивается ровно то, что видно на экране с текущими фильтрами, только без порций.
 *
 * Журнал устроен как журналы аудита GitHub и события Stripe: поиск по имени и фамилии, фильтры
 * в панели (период, раздел, итог, человек), одна лента с днём в строке, «Показать ещё». Поиск — только
 * людей (решение владельца 08.12.2026): по тексту действий и ошибок строки не ищут.
 */

export type JournalSearchParams = {
  q?: string;
  section?: string;
  category?: string;
  actor?: string;
  action?: string;
  outcome?: string;
  days?: string;
  show?: string;
};

export type JournalFilters = {
  /** Имя и/или фамилия: кто действовал или над кем. */
  query: string | null;
  /**
   * Разделы журнала (ДЗ, занятия, входы, …) — основной фильтр панели. Можно выбрать несколько
   * (?section=homework,lessons); пусто — все разделы.
   */
  sections: JournalSection[];
  /** Старый фильтр по категории (?category=AI) — ссылки и закладки до разделов. */
  category: AuditCategory | null;
  actorId: string | null;
  /** Старый фильтр по коду действия (?action=lesson_plan) — ссылки из уведомлений и закладки. */
  actionQuery: string | null;
  /** failed — всё, что не вышло; broken — только сбои сайта (brokenWhere). */
  outcome: JournalOutcome | null;
  days: number;
};

export type JournalOutcome = "failed" | "broken";

/** Сколько записей лента показывает сразу и на сколько растёт по «Показать ещё». */
export const JOURNAL_STEP = 50;
/** Потолок ленты: дальше — сужать фильтры или выгружать CSV. */
export const JOURNAL_MAX = 500;
const MAX_QUERY_LENGTH = 100;

/** Периоды панели фильтров; 7 — по умолчанию. */
export const JOURNAL_PERIODS = [1, 7, 30, 90, 0] as const;
export const JOURNAL_DEFAULT_DAYS = 7;

/*
 * Разделы журнала (решение владельца 09.12.2026: «Раздел» вместо «Категории»). Раздел ИИ — вся
 * категория AI; остальные — по префиксу кода действия среди записей не-ИИ. Новое действие
 * получает раздел по своему префиксу; префикс, которого нет ниже, — только в «Все».
 */
export const JOURNAL_SECTIONS = ["homework", "lessons", "progress", "students", "accounts", "bank", "ai", "panel", "errors"] as const;

export type JournalSection = (typeof JOURNAL_SECTIONS)[number];

const SECTION_ACTION_PREFIXES: Record<Exclude<JournalSection, "ai">, readonly string[]> = {
  homework: ["homework."],
  lessons: ["lesson.", "open_lesson."],
  progress: ["progress."],
  students: ["student_profile.", "parent_call."],
  accounts: ["auth.", "account.", "student.", "teacher.", "profile."],
  bank: ["topic."],
  panel: ["developer.", "system."],
  errors: ["server."]
};

/** «homework,lessons» → разделы в порядке JOURNAL_SECTIONS; неизвестные и повторы отбрасываются. */
export function parseJournalSections(raw: string | undefined): JournalSection[] {
  const requested = new Set((raw ?? "").split(",").map((part) => part.trim()));
  return JOURNAL_SECTIONS.filter((section) => requested.has(section));
}

/**
 * Раздел записи — для метки в строке ленты; null — действие без раздела. [MOBILE] `category` is the
 * row's string (the mock's AuditLog), compared with the same enum values.
 */
export function journalSectionOf(entry: { action: string; category: AuditCategory | string }): JournalSection | null {
  if (entry.category === AuditCategory.AI) {
    return "ai";
  }

  for (const [section, prefixes] of Object.entries(SECTION_ACTION_PREFIXES)) {
    if (prefixes.some((prefix) => entry.action.startsWith(prefix))) {
      return section as JournalSection;
    }
  }

  return null;
}

function parseCategory(raw: string | undefined): AuditCategory | null {
  if (raw === AuditCategory.AI || raw === AuditCategory.DATA || raw === AuditCategory.AUTH) {
    return raw;
  }

  return null;
}

function parseDays(raw: string | undefined) {
  const parsed = Number(raw);
  // 0 — «за всё время»: удобно, когда ищешь редкое событие и не помнишь дату.
  return raw !== undefined && raw !== "" && Number.isFinite(parsed) && parsed >= 0 && parsed <= 365
    ? Math.floor(parsed)
    : JOURNAL_DEFAULT_DAYS;
}

/** Сколько записей показать: порция кратна шагу и прижата к границам. */
export function parseJournalShow(raw: string | undefined): number {
  const parsed = Number(raw);

  return Number.isFinite(parsed) ? Math.min(JOURNAL_MAX, Math.max(JOURNAL_STEP, Math.floor(parsed))) : JOURNAL_STEP;
}

/** Следующая порция для «Показать ещё»; null — показаны все или достигнут потолок. */
export function nextJournalShow(show: number, total: number): number | null {
  return show >= total || show >= JOURNAL_MAX ? null : Math.min(JOURNAL_MAX, show + JOURNAL_STEP);
}

export function parseJournalFilters(params: JournalSearchParams): JournalFilters {
  const query = normalizeSingleLineText(params.q ?? "").slice(0, MAX_QUERY_LENGTH);

  return {
    query: query || null,
    sections: parseJournalSections(params.section),
    category: parseCategory(params.category),
    actorId: params.actor?.trim() || null,
    actionQuery: params.action?.trim() || null,
    outcome: params.outcome === "failed" || params.outcome === "broken" ? params.outcome : null,
    days: parseDays(params.days)
  };
}

/**
 * Эти действия не выходят и у исправного сайта: кончился лимит ИИ, подбору нечего предложить, нет разрешения на камеру.
 * Поломку у них отличает только причина (meta.reason). Упавший вызов модели («failed») здесь не нужен: он в журнале своей
 * записью.
 */
const REFUSABLE_ACTIONS: readonly string[] = ["ai.refused", "ai.plan_failed", "homework.ai_edit", "lesson.call_failed"];
const BROKEN_REASONS: readonly (PlanErrorCode | LessonCallFailure)[] = [
  "unavailable", "emptyPlan", "network", "server", "lost", "other"
];

/**
 * Сбои сайта — без того, что не вышло у людей. Иначе колокольчик писал «ошибок за сутки: 169», а сбой среди неверных
 * паролей был один (тестировщики, 23.12.2026). [MOBILE] A predicate over the row instead of a Prisma `where`.
 */
function brokenWhere(row: JournalRow): boolean {
  return (
    row.outcome === "failed" &&
    row.category !== AuditCategory.AUTH &&
    (!REFUSABLE_ACTIONS.includes(row.action) || (BROKEN_REASONS as readonly unknown[]).includes(metaField(row.meta, "reason")))
  );
}

/** Сколько найденных аккаунтов проверять по ученику в данных записи (отметки прогресса). */
export const JOURNAL_PEOPLE_META_MAX = 30;

/** [MOBILE] The AuditLog fields the journal filters read (the mock's row shape). */
export type JournalRow = {
  actorId: string | null;
  actorName: string | null;
  targetType: string | null;
  targetId: string | null;
  targetLabel: string | null;
  summary: string | null;
  category: string;
  action: string;
  outcome: string;
  createdAt: Date | string;
  meta: unknown;
};

export type JournalRowPredicate = (row: JournalRow) => boolean;

/** Условие выборки раздела. [MOBILE] A predicate over the row instead of a Prisma `where`. */
export function journalSectionWhere(section: JournalSection): JournalRowPredicate {
  if (section === "ai") {
    return (row) => row.category === AuditCategory.AI;
  }

  const prefixes = SECTION_ACTION_PREFIXES[section];

  return (row) => row.category !== AuditCategory.AI && prefixes.some((prefix) => row.action.startsWith(prefix));
}

function metaField(meta: unknown, key: string): string | null {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
    return null;
  }

  const value = (meta as Record<string, unknown>)[key];

  return typeof value === "string" ? value : null;
}

/** Case-insensitive «contains», like Prisma's `mode: "insensitive"`. */
function containsInsensitive(value: string | null, variant: string) {
  return value !== null && value.toLowerCase().includes(variant);
}

/**
 * Поиск по имени: каждое слово — в имени того, кто действовал, в объекте или в описании записи
 * (так находятся и удалённые аккаунты: имя в записи — снимок). Плюс записи об аккаунтах, имя
 * которых подошло (matchedUserIds, resolveUserSearchIds): кто действовал, над кем, и ученик
 * отметки прогресса — у неё имени в тексте нет, только meta.studentId.
 */
export function journalPeopleWhere(query: string | null, matchedUserIds: readonly string[]): JournalRowPredicate | null {
  const words = studentSearchWords(query ?? "");

  if (words.length === 0) {
    return null;
  }

  const variantsByWord = words.map((word) => studentSearchVariants(word));
  const ids = new Set(matchedUserIds);
  const metaIds = new Set(matchedUserIds.slice(0, JOURNAL_PEOPLE_META_MAX));

  return (row) => {
    const byText = variantsByWord.every((variants) =>
      variants.some(
        (variant) =>
          containsInsensitive(row.actorName, variant) ||
          containsInsensitive(row.targetLabel, variant) ||
          containsInsensitive(row.summary, variant)
      )
    );

    if (byText) {
      return true;
    }

    if (ids.size === 0) {
      return false;
    }

    const studentId = metaField(row.meta, "studentId");

    return (
      (row.actorId !== null && ids.has(row.actorId)) ||
      (row.targetType === "User" && row.targetId !== null && ids.has(row.targetId)) ||
      (studentId !== null && metaIds.has(studentId))
    );
  };
}

/** Условие выборки — одно для страницы и выгрузки. matchedUserIds — аккаунты под поиск по имени. */
export function journalWhere(
  filters: JournalFilters,
  now = Date.now(),
  matchedUserIds: readonly string[] = []
): JournalRowPredicate {
  const since = filters.days > 0 ? now - filters.days * 24 * 60 * 60 * 1000 : null;
  const people = journalPeopleWhere(filters.query, matchedUserIds);
  const actionQuery = filters.actionQuery;
  // Раздел и поиск по людям — каждый со своим OR, поэтому через AND, а не в один объект.
  const sectionPredicates = filters.sections.map(journalSectionWhere);
  const sections: JournalRowPredicate | null =
    sectionPredicates.length === 0 ? null : (row) => sectionPredicates.some((matches) => matches(row));

  return (row) =>
    (!filters.category || row.category === filters.category) &&
    (!filters.actorId || row.actorId === filters.actorId) &&
    // contains без mode: insensitive — имена действий и так в нижнем регистре.
    (!actionQuery || row.action.includes(actionQuery)) &&
    (filters.outcome !== "failed" || row.outcome === "failed") &&
    (filters.outcome !== "broken" || brokenWhere(row)) &&
    (since === null || new Date(row.createdAt).getTime() >= since) &&
    (!sections || sections(row)) &&
    (!people || people(row));
}

/** Фильтры обратно в query-строку (без пустых значений) — для пагинации и ссылок выгрузки. */
export function journalQueryString(filters: JournalFilters, extra: Record<string, string | undefined> = {}) {
  const merged: Record<string, string | undefined> = {
    q: filters.query ?? undefined,
    section: filters.sections.join(",") || undefined,
    category: filters.category ?? undefined,
    actor: filters.actorId ?? undefined,
    action: filters.actionQuery ?? undefined,
    outcome: filters.outcome ?? undefined,
    days: filters.days === JOURNAL_DEFAULT_DAYS ? undefined : String(filters.days),
    ...extra
  };

  // [MOBILE] Form encoding by hand; a repeated key keeps its first position, like URLSearchParams#set.
  const pairs = new Map<string, string>();

  for (const [key, value] of Object.entries(merged)) {
    if (value) {
      pairs.set(key, value);
    }
  }

  return Array.from(pairs, ([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&")
    .replace(/%20/g, "+");
}
