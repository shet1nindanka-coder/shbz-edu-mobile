// Ported 1:1 from the site (lib/journal-export.ts) — no imports to adapt. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/*
 * Выгрузка журнала действий: CSV для Excel и JSON со всеми деталями. Чистые функции без БД —
 * покрыты tests/journal-export.test.ts. Маршрут — app/(dashboard)/teacher/panel/journal/export.
 */

/** Сколько строк отдаём за одну выгрузку: журнал хранится 90 дней, этого хватает с запасом. */
export const JOURNAL_EXPORT_MAX_ROWS = 20_000;

/** Что подбор ИИ записал в meta: промпт учителя и итог (lib/lesson-plan-generate.ts). */
export type PlannerJournalMeta = {
  teacherNote: string | null;
  resultItems: string[];
  resultExtraItems: string[];
  resultSummary: string | null;
};

function asRecord(meta: unknown): Record<string, unknown> | null {
  return meta && typeof meta === "object" && !Array.isArray(meta) ? (meta as Record<string, unknown>) : null;
}

function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

/** null, если запись не про подбор (в meta нет ни промпта, ни итога). */
export function plannerMetaOf(meta: unknown): PlannerJournalMeta | null {
  const record = asRecord(meta);

  if (!record || typeof record.planKind !== "string") {
    return null;
  }

  return {
    teacherNote: typeof record.teacherNote === "string" && record.teacherNote.trim() ? record.teacherNote : null,
    resultItems: asStringList(record.resultItems),
    resultExtraItems: asStringList(record.resultExtraItems),
    resultSummary: typeof record.resultSummary === "string" && record.resultSummary.trim() ? record.resultSummary : null
  };
}

export type JournalExportRow = {
  id: string;
  createdAt: Date;
  when: string;
  actorName: string | null;
  actorRole: string | null;
  category: string;
  actionLabel: string;
  action: string;
  outcome: string;
  targetLabel: string | null;
  summary: string | null;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costRub: string | null;
  durationMs: number | null;
  error: string | null;
  clientIp: string | null;
  meta: unknown;
};

export type JournalCsvHeaders = {
  when: string;
  who: string;
  role: string;
  category: string;
  action: string;
  actionCode: string;
  outcome: string;
  target: string;
  summary: string;
  teacherNote: string;
  resultItems: string;
  resultSummary: string;
  model: string;
  inputTokens: string;
  outputTokens: string;
  cost: string;
  duration: string;
  error: string;
  details: string;
};

/**
 * Чужой текст (логин со страницы входа, промпт учителя, ответ модели) не должен стать формулой: перед = + - @ в
 * начале ячейки ставим апостроф. И после запятой, «;», табуляции и перевода строки — тоже: Excel с другим
 * разделителем списков режет строку по ним, и продолжение текста оказывается началом новой ячейки.
 */
function defuseFormulas(text: string): string {
  return text.replace(/(?:^|[,;\t\r\n])[ "]*(?=[=+\-@])/g, "$&'");
}

function quoteCell(text: string): string {
  return `"${text.replace(/"/g, '""')}"`;
}

/** Значение ячейки CSV. Кавычим всегда — в промптах учителей бывают «;», переводы строк и кавычки. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '""';
  }

  return quoteCell(typeof value === "string" ? defuseFormulas(value) : String(value));
}

/**
 * CSV с разделителем «;» и BOM: русский Excel открывает такой файл двойным щелчком
 * сразу по колонкам и в правильной кодировке.
 */
export function buildJournalCsv(rows: JournalExportRow[], headers: JournalCsvHeaders): string {
  const header = [
    headers.when,
    headers.who,
    headers.role,
    headers.category,
    headers.action,
    headers.actionCode,
    headers.outcome,
    headers.target,
    headers.summary,
    headers.teacherNote,
    headers.resultItems,
    headers.resultSummary,
    headers.model,
    headers.inputTokens,
    headers.outputTokens,
    headers.cost,
    headers.duration,
    headers.error,
    headers.details
  ];

  const lines = rows.map((row) => {
    const planner = plannerMetaOf(row.meta);
    // «+» у дополнительных номеров — наш собственный, поэтому обезвреживаем сами номера, а не готовый список.
    const items = [
      ...(planner?.resultItems ?? []).map(defuseFormulas),
      ...(planner?.resultExtraItems ?? []).map((item) => `+ ${defuseFormulas(item)}`)
    ].join("\n");
    const before = [
      row.when,
      row.actorName,
      row.actorRole,
      row.category,
      row.actionLabel,
      row.action,
      row.outcome,
      row.targetLabel,
      row.summary,
      planner?.teacherNote ?? null
    ];
    const after = [
      planner?.resultSummary ?? null,
      row.model,
      row.inputTokens,
      row.outputTokens,
      row.costRub,
      row.durationMs,
      row.error,
      row.meta === null || row.meta === undefined ? null : JSON.stringify(row.meta)
    ];

    return [...before.map(csvCell), quoteCell(items), ...after.map(csvCell)].join(";");
  });

  return `﻿${[header.map(csvCell).join(";"), ...lines].join("\r\n")}\r\n`;
}

/** JSON-выгрузка: всё как в базе, meta целиком — для разбора подборов и проверок. */
export function buildJournalJson(rows: JournalExportRow[]): string {
  return JSON.stringify(
    rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      actorName: row.actorName,
      actorRole: row.actorRole,
      category: row.category,
      action: row.action,
      actionLabel: row.actionLabel,
      outcome: row.outcome,
      targetLabel: row.targetLabel,
      summary: row.summary,
      model: row.model,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      costRub: row.costRub,
      durationMs: row.durationMs,
      error: row.error,
      clientIp: row.clientIp,
      meta: row.meta ?? null
    })),
    null,
    2
  );
}

/** Имя файла выгрузки: journal-2026-11-28.csv (дата по UTC — без зависимости от часового пояса сервера). */
export function journalExportFileName(format: "csv" | "json", now = new Date()) {
  return `journal-${now.toISOString().slice(0, 10)}.${format}`;
}
