import { factsOf } from '@/domain/keep-together';
import { FactLine, type FactLineProps } from '@/ui';

import type { LessonCardTexts } from './lessons-logic';

const COLOR = { live: 'greenText', attention: 'redText', muted: 'textMuted' } as const satisfies Record<LessonCardTexts['tone'], FactLineProps['color']>;

export type LessonCaptionProps = {
  texts: LessonCardTexts;
  /** Read by itself (the head of the tablet's panel): everything a screen reader has to hear. */
  spoken?: string;
};

/**
 * The one caption under the name of a student's lesson: a green «Идёт», a red «время не назначено», else muted (98 §3.5). «60 мин ·
 * 5 учеников» breaks between its two facts.
 */
export function LessonCaption({ texts, spoken }: LessonCaptionProps) {
  return <FactLine facts={factsOf(texts.caption)} variant={texts.tone === 'live' ? 'smallStrong' : 'small'} color={COLOR[texts.tone]} accessibilityLabel={spoken} />;
}
