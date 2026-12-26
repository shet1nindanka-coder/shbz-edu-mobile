import { View } from 'react-native';

import type { TeacherHomeworkCheckResult } from '@/api/types';
import { quoteIn } from '@/domain/checker-note';
import { format, useI18n } from '@/i18n';
import { Notice, accessibilityLabelOf } from '@/ui';

export type ReviewInjectionBannerProps = {
  /** Results of the latest finished check that carry the injection flag. */
  results: readonly TeacherHomeworkCheckResult[];
  testID?: string;
};

/**
 * «На фото приписка для проверяющего» over the numbers of a homework, with the quote of each. The words and the look are those of the
 * number's own window and of a lesson (`checkerNoteQuoted`): the site's «надпись-инструкция для ИИ» in a grey frame here and the red
 * line there read as two different things (Анна, round 5). «Вердикты этой проверки могут быть недостоверны» follows from it and is
 * spoken with it (docs/design/glass-over-paper.md §1a).
 */
export function ReviewInjectionBanner({ results, testID }: ReviewInjectionBannerProps) {
  const { dict, m } = useI18n();
  const t = dict.students.review;
  const title = m.planner.lessonBoard.checkerNoteTitle;
  const quotes = results.flatMap(({ number, injectionNote }) => {
    const note = injectionNote?.trim();
    if (!note) return [];
    const quote = quoteIn(note);
    return [`${format(t.number, { n: number })}: ${quote ? `«${quote}»` : note}`];
  });
  return (
    <View accessible accessibilityRole="alert" accessibilityLabel={accessibilityLabelOf([title, ...quotes, t.injectionUnreliable], '. ')} testID={testID}>
      <Notice tone="error" title={title} text={quotes.join('\n') || undefined} announcement={null} />
    </View>
  );
}
