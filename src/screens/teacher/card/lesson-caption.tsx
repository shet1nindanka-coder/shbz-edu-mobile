import { factsOf } from '@/domain/keep-together';
import { FactLine, Text } from '@/ui';

import type { LessonCardTexts } from './lessons-logic';

export type LessonCaptionProps = {
  texts: LessonCardTexts;
  /** Read by itself (the head of the tablet's panel): everything a screen reader has to hear. */
  spoken?: string;
};

/**
 * The one caption under the name of a student's lesson: a green «Идёт», else muted (98 §3.5); «время не назначено» and «посещаемость не
 * отмечена» are red, the date beside them is not: nothing is wrong with it (Игорь). «до 19:30 · 5 учеников» breaks between its two facts.
 */
export function LessonCaption({ texts, spoken }: LessonCaptionProps) {
  const isLive = texts.tone === 'live';
  const facts = factsOf(texts.caption).map((fact) =>
    fact === texts.alert ? (
      <Text key="alert" variant="small" color="redText">
        {fact}
      </Text>
    ) : (
      fact
    ),
  );
  return <FactLine facts={facts} variant={isLive ? 'smallStrong' : 'small'} color={isLive ? 'greenText' : 'textMuted'} accessibilityLabel={spoken} />;
}
