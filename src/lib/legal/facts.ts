// Ported from the site (lib/legal/facts.ts) at the site's own path, because the copied documents beside it import it
// from here. This file is NOT written by `scripts/sync-site-i18n.mjs`: the site takes four of the terms from server
// modules. Re-port instead of hand-editing; what the app does on purpose is marked [MOBILE]:
// - `manualBackupDays` and `sessionCookieDays` are literals (`lib/db-backup.ts`, `lib/session-lifetime.ts` have no port:
//   the app has no backups and no cookies); `tests/legal-documents.test.ts` compares the documents they build with a
//   fingerprint of the site's.
import { WHITEBOARD_KEEP_AFTER_MS, WHITEBOARD_PDF_KEEP_MS } from "@/domain/whiteboard";
import { LOCALE_COOKIE_MAX_AGE_SECONDS } from "@/lib/i18n/locale";

/*
 * Факты о работе сайта, которые называют юридические документы: сроки хранения, получатели данных.
 * Документ обязан описывать то, что сайт делает на самом деле, поэтому числа берутся из тех же констант и
 * настроек, по которым работает код, а не переписываются в текст руками: поменяли срок — поменялся документ.
 * Где константу не подключить (она в серверном модуле), число стоит здесь, а совпадение сторожит
 * tests/legal-documents.test.ts.
 *
 * От настроек зависит только политика: её никто не принимает, она описывает обработку как есть. Согласие и
 * правила — постоянный текст: человек отвечает именно на него, и под одной датой редакции он не меняется.
 *
 * Что читается из базы и окружения — собирает loadLegalFacts (lib/legal/facts-data.ts). Здесь — тип,
 * постоянные сроки и значения по умолчанию для тестов.
 */

const DAY_MS = 86_400_000;

/**
 * Нейросеть — только с этого возраста: младше запрещают условия посредника (proxyapi.ru/privacy). С него же ученик вправе
 * разрешить её сам (разъяснения Роскомнадзора — qa/legal/2026-12-26/zashchita-1.md, В3).
 */
export const AI_MIN_AGE = 14;

/** С этого возраста родитель за ученика уже не решает. */
export const ADULT_AGE = 18;

/** Тот, кому школа поручает обработку или кому уходят данные. */
export type Processor = {
  /** Как назван в документах. */
  name: string;
  /** ИНН, ОГРН и адрес; null — у зарубежной компании хватает названия и страны. */
  requisites: string | null;
  /** Сколько хранит полученное — по его открытым правилам; null — столько, сколько скажет школа. */
  keeps: string | null;
};

export type LegalProcessors = {
  hosting: Processor;
  aiProxy: Processor;
  aiModel: Processor;
};

export type LegalFacts = {
  /** Сколько дней хранятся фото решений; 0 — по сроку не удаляются (настройка дев-панели). */
  photoRetentionDays: number;
  /** Сколько последних проверок ДЗ остаётся, когда фото к ним уже удалены (настройка дев-панели). */
  completedChecksKept: number;
  /** Сколько дней живёт журнал действий с IP-адресами; 0 — уборка выключена. */
  auditRetentionDays: number;
  /** Сколько дней действует вход без захода на сайт. */
  sessionDays: number;
  /** Доска занятия и её PDF. */
  whiteboardHours: number;
  whiteboardPdfDays: number;
  /** Ночных копий базы в хранилище и срок копий, снятых вручную. */
  backupDays: number;
  manualBackupDays: number;
  /** Журналы сервера (nginx, PM2): срок задаёт ротация на сервере, а не код сайта. */
  serverLogDays: number;
  /** Сколько лет хранится ответ о согласии после того, как перестал действовать. */
  consentProofYears: number;
  /** Сроки cookie: входа и настроек (язык, часовой пояс). */
  sessionCookieDays: number;
  settingsCookieDays: number;
  /**
   * Все ли выбранные в дев-панели модели — того разработчика, который назван в документах.
   * false — выбрана модель другого разработчика: политика перестаёт называть получателя и показывает пометку.
   */
  aiVendorMatches: boolean;
  processors: LegalProcessors;
};

/** Ночных копий базы в хранилище — 30 последних (lib/db-backup-job.ts, REMOTE_KEEP). */
export const BACKUP_DAYS = 30;

export const FIXED_LEGAL_FACTS = {
  whiteboardHours: WHITEBOARD_KEEP_AFTER_MS / 3_600_000,
  whiteboardPdfDays: WHITEBOARD_PDF_KEEP_MS / DAY_MS,
  backupDays: BACKUP_DAYS,
  // [MOBILE] `BACKUP_MAX_AGE_DAYS` of lib/db-backup.ts.
  manualBackupDays: 90,
  serverLogDays: 90,
  consentProofYears: 3,
  // [MOBILE] `COOKIE_DAYS` of lib/session-lifetime.ts.
  sessionCookieDays: 400,
  settingsCookieDays: (LOCALE_COOKIE_MAX_AGE_SECONDS * 1000) / DAY_MS
} as const;

/*
 * Кто получает данные. Реквизиты и сроки — из открытых документов самих сервисов, сверены 26.12.2026:
 * yandex.ru/legal/cloud_dpa/ru (условия обработки данных Yandex Cloud), proxyapi.ru/privacy (п. 1.6 и 1.7),
 * proxyapi.ru/models/openai («через прокси-серверы в Европе») и developers.openai.com/api/docs/guides/your-data. У ProxyAPI
 * срок зависит от настройки: включит школа в его кабинете запись запросов — текст станет неверным.
 */
export const PROCESSORS: LegalProcessors = {
  hosting: {
    name: "ООО «Яндекс.Облако»",
    requisites: "ИНН 7704458262, ОГРН 1187746678580, 119021, г. Москва, ул. Льва Толстого, д. 16, пом. 528",
    keeps: null
  },
  aiProxy: {
    name: "ИП Баринбойм Андрей Николаевич (сервис ProxyAPI)",
    requisites:
      "ИНН 341003016406, ОГРНИП 319344300057640, 403840, Волгоградская обл., Камышинский р-н, г. Петров Вал, ул. Спортивная, д. 2А",
    keeps:
      "Запросы — не дольше, чем нужно, чтобы их выполнить: [запись запросов](https://proxyapi.ru/privacy) школа не включает. Их время и объём — по своим правилам."
  },
  aiModel: {
    name: "OpenAI (США)",
    requisites: null,
    // «Обещает», а не «не обучает»: это настройка по умолчанию, управляет ею владелец доступа (ProxyAPI), а поиск нарушений на
    // запросах обучаться может (help.openai.com, статья 10306912).
    keeps:
      "[До 30 дней](https://developers.openai.com/api/docs/guides/your-data), чтобы находить нарушения и улучшать их поиск; дольше — если этого требует закон или защита от вреда. Обещает не обучать на запросах свои модели."
  }
};

/** Разработчик модели по её имени: документы называют OpenAI, и это должно совпадать с настройкой. */
export function isNamedVendorModel(model: string | null | undefined) {
  const name = (model ?? "").trim().toLowerCase().replace(/^openai\//, "");

  // Пустое имя — своей модели нет: берётся основная, а её сверяют отдельно.
  return name === "" || /^(gpt-|chatgpt|o\d)/.test(name);
}

/** Значения настроек по умолчанию — для тестов и на случай, когда база не ответила. */
export const DEFAULT_LEGAL_FACTS: LegalFacts = {
  ...FIXED_LEGAL_FACTS,
  photoRetentionDays: 365,
  completedChecksKept: 50,
  auditRetentionDays: 90,
  sessionDays: 30,
  aiVendorMatches: true,
  processors: PROCESSORS
};
