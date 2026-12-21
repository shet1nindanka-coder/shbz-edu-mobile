import { charCounterText } from '@/domain/char-counter';

import { Text } from './text';

export type CharCounterProps = {
  /** Characters typed so far. */
  length: number;
  /** The field's `maxLength`. */
  max: number;
};

/**
 * «287 / 300» (the site's `CharCounter`, owner 09.12.2026 №28): a field with a limit stops taking letters
 * silently, so the count shows once less than 20 % is left (`isCharCounterVisible` — the caller decides).
 * Caption size with tabular figures, muted; the error colour once the limit is reached. `TextField` and
 * `TextArea` render it by themselves in the label row (94 R14), so screens only pass `maxLength`.
 */
export function CharCounter({ length, max }: CharCounterProps) {
  return (
    <Text variant="caption" color={length >= max ? 'redText' : 'textMuted'} tabular>
      {charCounterText(length, max)}
    </Text>
  );
}
