import { Linking } from 'react-native';

import { legalTarget } from '@/navigation/targets';
import type { LegalDocumentSlug } from '@/lib/legal/types';
import type { TextVariant, ColorToken } from '@/theme';
import { Text } from '@/ui';

import { inlineParts } from './inline-links';
import { legalTypography } from './legal-typography';

export type LegalTextProps = {
  children: string;
  /** A link to another document of the four. */
  onOpenDocument: (slug: LegalDocumentSlug) => void;
  /** «1.1.» before the text. */
  number?: string;
  variant?: TextVariant;
  color?: ColorToken;
};

/**
 * One paragraph of a legal text with its links: a document opens here, `mailto:`, `tel:` and `https:` — outside the app. It can be selected and copied.
 * Never cut to a number of lines, never a hint. It breaks where a printed page would (`legalTypography`).
 */
export function LegalText({ children, onOpenDocument, number, variant = 'body', color = 'label' }: LegalTextProps) {
  const open = (href: string) => {
    const document = legalTarget(href);
    if (document) onOpenDocument(document.slug);
    // A mail address on a device without a mail app: nothing opens, and the address is there to be copied.
    else if (/^(mailto:|tel:|https:)/.test(href)) void Linking.openURL(href).catch(() => undefined);
  };
  return (
    <Text variant={variant} color={color} selectable accessibilityLanguage="ru">
      {number ? `${number} ` : null}
      {inlineParts(children).map((part, index) =>
        typeof part === 'string' ? (
          legalTypography(part)
        ) : (
          <Text key={index} variant={variant} color="accentSolid" accessibilityRole="link" onPress={() => open(part.href)}>
            {legalTypography(part.label)}
          </Text>
        ),
      )}
    </Text>
  );
}
