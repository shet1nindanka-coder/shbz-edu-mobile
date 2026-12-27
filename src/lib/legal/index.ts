import { dataConsent } from "@/lib/legal/documents/consent";
import { privacyPolicy } from "@/lib/legal/documents/privacy";
import { recommendationRules } from "@/lib/legal/documents/recommendations";
import { termsOfUse } from "@/lib/legal/documents/terms";
import { DEFAULT_LEGAL_FACTS, type LegalFacts } from "@/lib/legal/facts";
import { OPERATOR, type Operator } from "@/lib/legal/operator";
import type { LegalDocument, LegalDocumentSlug } from "@/lib/legal/types";

/*
 * Все юридические документы платформы — в порядке, в котором они стоят в списке /legal.
 * Тексты — чистые функции от реквизитов оператора и фактов о работе сайта (lib/legal/facts.ts).
 */

export const LEGAL_SLUGS: LegalDocumentSlug[] = ["privacy", "consent", "terms", "recommendations"];

/** Форм для печати больше нет (28.12.2026), а ссылки на них могли остаться: старый адрес ведёт на новый документ. */
const MOVED_SLUGS = new Map<string, LegalDocumentSlug>([
  ["parent-consent", "consent"],
  ["parent-terms", "terms"]
]);

export function isLegalSlug(value: string): value is LegalDocumentSlug {
  return (LEGAL_SLUGS as string[]).includes(value);
}

/** Куда переехал документ со старого адреса; null — такого адреса не было. */
export function movedLegalSlug(value: string): LegalDocumentSlug | null {
  return MOVED_SLUGS.get(value) ?? null;
}

export function legalDocument(
  slug: LegalDocumentSlug,
  facts: LegalFacts = DEFAULT_LEGAL_FACTS,
  operator: Operator = OPERATOR
): LegalDocument {
  switch (slug) {
    case "privacy":
      return privacyPolicy(operator, facts);
    case "consent":
      return dataConsent(operator, facts);
    case "terms":
      return termsOfUse(operator);
    case "recommendations":
      return recommendationRules(operator);
  }
}

export function legalDocuments(facts: LegalFacts = DEFAULT_LEGAL_FACTS, operator: Operator = OPERATOR): LegalDocument[] {
  return LEGAL_SLUGS.map((slug) => legalDocument(slug, facts, operator));
}

export function legalHref(slug: LegalDocumentSlug) {
  return `/legal/${slug}`;
}
