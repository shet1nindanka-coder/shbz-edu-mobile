import { useI18n } from '@/i18n';
import { Text } from '@/ui';

/** «The documents are published in Russian.» — in the English interface alone, over the documents. */
export function LanguageNote() {
  const { dict, locale } = useI18n();
  if (locale === 'ru') return null;
  return (
    <Text variant="small" color="textMuted" testID="legal-language-note">
      {dict.legal.languageNote}
    </Text>
  );
}
