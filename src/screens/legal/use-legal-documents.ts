import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { LegalDocument, LegalDocumentSlug } from '@/api/types';
import { legalTypography } from '@/components/legal';
import { formatDayKey } from '@/domain/dates';
import { format, useI18n } from '@/i18n';

/** The documents as the server has them today: the policy names the settings of the panel, and an old app must not show an old one (100 R8). */
export function useLegalDocuments() {
  const api = useApi();
  return useQuery({ queryKey: qk('shell', 'getLegalDocuments'), queryFn: () => api.shell.getLegalDocuments() });
}

export function documentOf(documents: readonly LegalDocument[] | undefined, slug: LegalDocumentSlug): LegalDocument | null {
  return documents?.find((document) => document.slug === slug) ?? null;
}

/** «Редакция от 27 декабря 2026 г.»: always with its year. */
export function useVersionText(): (document: Pick<LegalDocument, 'version'>) => string {
  const { dict, locale } = useI18n();
  return ({ version }) => legalTypography(format(dict.legal.version, { date: formatDayKey(version, 'fullDate', locale) ?? version }));
}
