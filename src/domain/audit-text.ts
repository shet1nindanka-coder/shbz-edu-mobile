// Ported 1:1 from the site (lib/audit-text.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]: the reader's zone is a `DisplayZone` (the device
// zone by default) instead of an IANA name.
import { DEFAULT_LOCALE, format, type Locale } from "@/lib/i18n";
import { attendanceLabelFor } from "@/domain/attendance";
import { availabilityErrorText } from "@/domain/availability-errors";
import { guessNameGender } from "@/domain/person-name";
import { getDictionary } from "@/i18n/get-dictionary";
import type { auditRu } from "@/lib/i18n/dictionaries/records";
import { formatDateTime } from "@/domain/utils";
import { DEVICE_ZONE, type DisplayZone } from "@/domain/time-zone";

/*
 * Текст записи журнала на языке интерфейса. В AuditLog.summary лежит русский
 * снимок (как и раньше), а в AuditLog.meta.i18n — ключ шаблона и параметры;
 * по ним страница журнала собирает строку заново для текущего языка.
 * Старые записи без meta.i18n переводятся по точному совпадению summary
 * с шаблонами без параметров — остальные остаются как записаны.
 */

export type AuditTextKey = keyof typeof auditRu.templates;

export type AuditTextParams = Record<string, string | number | boolean | null>;

export type AuditText = {
  key: AuditTextKey;
  params?: AuditTextParams;
};

export const AUDIT_I18N_META_KEY = "i18n";

function isAuditTextKey(value: unknown): value is AuditTextKey {
  return typeof value === "string" && value in getDictionary(DEFAULT_LOCALE).audit.templates;
}

function pick<T extends Record<string, string>>(table: T, code: unknown, fallback: string) {
  return typeof code === "string" && code in table ? table[code as keyof T] : fallback;
}

/**
 * «скорость 4 → 6, заметка изменена» — что поменялось в подсказках ИИ об ученике. Сам текст
 * заметки в журнал не пишется: только факт, что её правили.
 */
export function profileChangesText(
  params: AuditTextParams,
  texts: { speed: string; note: string; none: string; empty: string }
) {
  const speedValue = (value: unknown) => (typeof value === "number" ? String(value) : texts.empty);
  const parts: string[] = [];

  if (params.speedFrom !== params.speedTo) {
    parts.push(format(texts.speed, { from: speedValue(params.speedFrom), to: speedValue(params.speedTo) }));
  }

  if (params.noteChanged === true) {
    parts.push(texts.note);
  }

  return parts.length > 0 ? parts.join(", ") : texts.none;
}

/**
 * Слияние серии автосохранений подсказок ИИ в одну запись: скорость «было» — от первого
 * сохранения серии, «стало» — от последнего; заметку правили, если правили хоть раз.
 */
export function mergeAiProfileParams(previous: AuditTextParams, next: AuditTextParams): AuditTextParams {
  return {
    ...next,
    speedFrom: "speedFrom" in previous ? previous.speedFrom : (next.speedFrom ?? null),
    noteChanged: previous.noteChanged === true || next.noteChanged === true
  };
}

/**
 * «ДЗ ученика Мария Волкова» → «ДЗ ученицы Мария Волкова»: в русских шаблонах журнала слово
 * «ученик» перед {name} ставится в роде ученика (guessNameGender). Род не угадан — как в
 * шаблоне (QA 10.12.2026). В английских шаблонах этих слов нет — строка не меняется.
 */
export function studentNounInGender(template: string, name: unknown) {
  if (typeof name !== "string" || guessNameGender(name) !== "female") {
    return template;
  }

  // «ученика» → «ученицы», «ученику» и «ученике» → «ученице».
  return template.replace(/(^|[^А-Яа-яЁё])(у|У)ченик(а|у|е) \{name\}/gu, (_, before: string, first: string, ending: string) =>
    `${before}${first}чениц${ending === "а" ? "ы" : "е"} {name}`
  );
}

/**
 * Собирает строку по ключу и параметрам. Коды статусов/вердиктов подписываются по словарю.
 * timeZone — пояс читателя журнала: даты из параметров («…At») показываются по его часам.
 * Русский снимок при записи события пишется в поясе по умолчанию.
 */
export function renderAuditText(text: AuditText, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE) {
  const dict = getDictionary(locale);
  const template = studentNounInGender(dict.audit.templates[text.key], text.params?.name);
  const params: Record<string, string | number> = {};

  for (const [name, raw] of Object.entries(text.params ?? {})) {
    if (raw === null || raw === undefined) {
      params[name] = "";
    } else if (typeof raw === "boolean") {
      params[name] = raw ? "1" : "0";
    } else if (typeof raw === "string" && name.endsWith("At")) {
      params[name] = formatDateTime(raw, locale, zone);
    } else {
      params[name] = raw;
    }
  }

  if (text.key === "lesson_item.check") {
    const verdict = text.params?.verdict;
    params.verdict = pick(dict.audit.verdicts, verdict, String(verdict ?? ""));
  }

  if (text.key === "account.created") {
    const role = text.params?.role;
    params.role = pick(dict.roles, role, String(role ?? ""));
  }

  if (text.key === "homework.ai_edit_failed" || text.key === "ai.plan_failed") {
    params.reason = pick(dict.planner.planErrors, text.params?.reason, String(text.params?.reason ?? ""));
  }

  if (text.key === "ai.refused") {
    params.kind = pick(dict.audit.aiKinds, text.params?.kind, String(text.params?.kind ?? ""));
    const reason = text.params?.reason;
    params.reason = pick(dict.audit.aiRefusals, reason, pick(dict.planner.planErrors, reason, String(reason ?? "")));
  }

  if (text.key === "lesson.attendance") {
    const labels = dict.planner.attendance.labels;
    const status = text.params?.status;
    // В роде ученика из записи: «Мария: опоздала»; род не угадан — без рода («опоздание»).
    const name = typeof text.params?.name === "string" ? text.params.name : null;
    params.status =
      typeof status === "string" && status in labels
        ? attendanceLabelFor(labels[status as keyof typeof labels], name)
        : String(status ?? "");
  }

  if (text.key === "server.error" && locale !== DEFAULT_LOCALE) {
    // В параметрах лежит русское название. На другом языке — из словаря, у незнакомого события — его код.
    const event = String(text.params?.event ?? "");
    params.title = pick(dict.audit.eventTitles, event, event || String(text.params?.title ?? ""));
  }

  if (text.key === "developer.availability_check_failed") {
    params.reason = availabilityErrorText(String(text.params?.reason ?? ""), dict.planner.devPanel.status.server.errors);
  }

  if (text.key === "topic.file_deleted") {
    params.kind = pick(dict.audit.fileKinds, text.params?.kind, String(text.params?.kind ?? ""));
  }

  if (text.key === "student_profile.updated") {
    params.changes = profileChangesText(text.params ?? {}, dict.audit.profileChanges);
  }

  if (text.key === "progress.status") {
    const statuses = dict.progress.statuses;
    const statusLabel = (code: unknown) => pick(statuses, code, statuses.none);
    params.source = pick(dict.progress.sources, text.params?.source, String(text.params?.source ?? ""));
    params.decision = pick(dict.progress.decisions, text.params?.decision, String(text.params?.decision ?? ""));
    params.previousStatus = statusLabel(text.params?.previousStatus);
    params.status = statusLabel(text.params?.status);
  }

  return format(template, params);
}

/** Достаёт { key, params } из meta записи; чужие и битые значения игнорирует. */
export function resolveAuditText(meta: unknown): AuditText | null {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
    return null;
  }

  const raw = (meta as Record<string, unknown>)[AUDIT_I18N_META_KEY];

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const { key, params } = raw as { key?: unknown; params?: unknown };

  if (!isAuditTextKey(key)) {
    return null;
  }

  const safeParams: AuditTextParams = {};

  if (params && typeof params === "object" && !Array.isArray(params)) {
    for (const [name, value] of Object.entries(params as Record<string, unknown>)) {
      if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        safeParams[name] = value;
      }
    }
  }

  return { key, params: safeParams };
}

/** Добавляет ключ и параметры в meta записи, не теряя то, что там уже лежит. */
export function withAuditText(meta: unknown, text: AuditText | null | undefined) {
  if (!text) {
    return meta;
  }

  const base =
    meta && typeof meta === "object" && !Array.isArray(meta)
      ? (meta as Record<string, unknown>)
      : meta === null || meta === undefined
        ? {}
        : { value: meta };

  return {
    ...base,
    [AUDIT_I18N_META_KEY]: text.params && Object.keys(text.params).length > 0 ? { key: text.key, params: text.params } : { key: text.key }
  };
}

function legacySummaryKey(summary: string): AuditTextKey | null {
  const templates = getDictionary(DEFAULT_LOCALE).audit.templates;
  const trimmed = summary.trim();

  for (const [key, template] of Object.entries(templates)) {
    if (!template.includes("{") && template === trimmed) {
      return key as AuditTextKey;
    }
  }

  return null;
}

/** Summary записи для показа: по meta.i18n, иначе по старому русскому тексту, иначе как записано. */
export function auditSummaryFor(
  entry: { summary: string | null; meta: unknown },
  locale: Locale = DEFAULT_LOCALE,
  zone: DisplayZone = DEVICE_ZONE
) {
  const text = resolveAuditText(entry.meta);

  if (text) {
    return renderAuditText(text, locale, zone);
  }

  if (!entry.summary) {
    return null;
  }

  const legacyKey = legacySummaryKey(entry.summary);

  return legacyKey ? renderAuditText({ key: legacyKey }, locale, zone) : entry.summary;
}

/** Имя системного актора («Автопроверка») на языке интерфейса; людей не трогает. */
export function auditActorNameFor(actorName: string | null, locale: Locale = DEFAULT_LOCALE) {
  if (!actorName) {
    return actorName;
  }

  const ruActors = getDictionary(DEFAULT_LOCALE).audit.actors;
  const actors = getDictionary(locale).audit.actors;

  for (const [code, label] of Object.entries(ruActors)) {
    if (label === actorName) {
      return actors[code as keyof typeof actors];
    }
  }

  return actorName;
}
