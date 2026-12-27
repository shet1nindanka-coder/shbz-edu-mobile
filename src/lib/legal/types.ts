/*
 * Юридические документы платформы — данные, а не вёрстка: текст лежит в lib/legal/documents,
 * показывает его один компонент (components/legal-document-view.tsx).
 *
 * В строках допустима одна разметка — ссылка «[текст](/legal/privacy)» или «[текст](mailto:…)».
 */

/**
 * Карточка: название и строки «подпись — текст». Так показаны цели обработки и получатели данных: политику
 * читают с телефона, а таблица на пять колонок уезжала бы там за край экрана.
 */
export type LegalCard = {
  title: string;
  rows: Array<{ label: string; text: string }>;
};

/** Абзац, список или карточки. */
export type LegalBlock = string | { list: string[] } | { cards: LegalCard[] };

export type LegalSection = {
  title: string;
  blocks: LegalBlock[];
};

export type LegalDocumentSlug = "privacy" | "consent" | "terms" | "recommendations";

export type LegalDocument = {
  slug: LegalDocumentSlug;
  /** Полное название — заголовок страницы. */
  title: string;
  /** Название в списке документов и в ссылках. */
  short: string;
  /** Одна строка о том, что в документе, — для списка документов. */
  summary: string;
  /** Редакция: дата, с которой действует этот текст (ГГГГ-ММ-ДД). Меняется текст — меняется дата. */
  version: string;
  /** Текст до первого раздела — без номеров. */
  preamble?: LegalBlock[];
  sections: LegalSection[];
};
