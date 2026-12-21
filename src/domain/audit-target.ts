// Ported 1:1 from the site (lib/audit-target.ts) — only the imports differ.
/*
 * «Над кем / чем» в журнале действий (QA 10.12.2026: у удаления темы, рассылки, сброса пароля и
 * удаления занятия в строке ленты не было видно объекта). Объект пишется в `AuditLog.targetLabel`,
 * а строка ленты показывает его рядом с описанием, если описание его ещё не называет.
 */

/** Сколько имён получателей пишется в объект записи: остальные — числом. */
export const AUDIT_TARGET_NAMES_MAX = 5;

/** «Аня Ким, Боря Ли +3» — список имён для объекта записи журнала. Пусто — null. */
export function auditNamesLabel(names: readonly string[], max = AUDIT_TARGET_NAMES_MAX): string | null {
  const clean = names.map((name) => name.trim()).filter(Boolean);

  if (clean.length === 0) {
    return null;
  }

  const shown = clean.slice(0, Math.max(1, max));
  const rest = clean.length - shown.length;

  return rest > 0 ? `${shown.join(", ")} +${rest}` : shown.join(", ");
}

/**
 * Вторая строка записи ленты: ученик и номер отметки прогресса, объект действия и описание.
 * Объект не повторяется, если описание уже называет его («Создана тема «Логарифмы»»).
 */
export function journalSubline(parts: {
  progressTarget: string | null;
  targetLabel: string | null;
  summary: string | null;
}): string {
  const target = parts.targetLabel?.trim() || null;
  const summary = parts.summary?.trim() || null;
  const showTarget =
    target !== null &&
    !(summary && summary.toLowerCase().includes(target.toLowerCase())) &&
    !(parts.progressTarget && parts.progressTarget.toLowerCase().includes(target.toLowerCase()));

  return [parts.progressTarget, showTarget ? target : null, summary].filter(Boolean).join(" · ");
}
