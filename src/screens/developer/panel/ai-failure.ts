// What a failed call of the AI means, in words. The journal keeps the provider's own text, «insufficient quota»: the developer had two
// of them and could not tell which one ends by itself and which one has to be paid for. No React — unit-tested in
// tests/developer-panel-logic.test.ts.
import type { MobileDictionary } from '@/i18n';

type AiFailureTexts = MobileDictionary['developer']['ai'];

type AiFailureKind = 'quota' | 'rateLimit' | 'timeout' | 'down';

/** The most telling first: a refusal for want of money is a 429 as well. Null — the raw text says it best. */
function aiFailureKind(error: string | null | undefined): AiFailureKind | null {
  const text = error?.toLowerCase() ?? '';
  if (/insufficient[_ ]quota|exceeded your current quota|billing/.test(text)) return 'quota';
  if (/\b429\b|rate[_ ]limit|too many requests/.test(text)) return 'rateLimit';
  if (/timed? ?out|etimedout|aborted/.test(text)) return 'timeout';
  if (/\b5\d\d\b|overloaded|bad gateway|service unavailable|internal server error/.test(text)) return 'down';
  return null;
}

export function aiFailureText(error: string | null | undefined, t: AiFailureTexts): string | null {
  const kind = aiFailureKind(error);
  return kind && t[kind];
}

/**
 * Which of the failures the row of the panel names, the newest first in `entries`: an empty quota, however many came after it. It is the one
 * that does not end by itself, and under a newer «пройдёт само» the developer would have gone away (round 7).
 */
export function failureToName<T extends { error: string | null }>(entries: readonly T[]): T | undefined {
  return entries.find((entry) => aiFailureKind(entry.error) === 'quota') ?? entries[0];
}
