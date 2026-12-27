import { View } from 'react-native';

import type { TopicNumber } from '@/api/types';
import { MathContent } from '@/components/math';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text } from '@/ui';

import { hasLatex } from '../shared/number-fill-status';

export type NumberReadingProps = {
  number: TopicNumber;
  /** Its page: for a developer the way to edit it. */
  onOpen: (number: TopicNumber) => void;
};

/**
 * Tablet: the statement and the answer of the chosen number beside its tiles, in the words of its page. They come with the topic, and yet
 * each number of an evening's search was a page to open and to leave, while half of the screen stood empty (Анна, Игорь).
 */
export function NumberReading({ number, onOpen }: NumberReadingProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const v = dict.topics.viewNumbers;
  return (
    <View style={styles.root} testID="topic-reading">
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={format(m.content.edit.openNumber, { number: number.number })}
        scaleTo={1}
        onPress={() => onOpen(number)}
        pressedStyle={styles.pressed}
        testID="topic-reading-open"
        style={styles.head}
      >
        <Text variant="sectionTitle" tabular>
          {format(dict.students.review.number, { n: number.number })}
        </Text>
        <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />
      </PressableScale>
      <View accessibilityLabel={m.content.number.condition}>
        {hasLatex(number.conditionLatex) ? (
          <MathContent key={number.id} value={number.conditionLatex ?? ''} testID="topic-reading-condition" />
        ) : (
          <Text variant="small" color="textMuted" testID="topic-reading-condition">
            {v.noCondition}
          </Text>
        )}
      </View>
      <View style={styles.answer}>
        <Text variant="bodyStrong" accessibilityRole="header">
          {v.answer}
        </Text>
        {hasLatex(number.answerLatex) ? (
          <MathContent key={number.id} value={number.answerLatex ?? ''} testID="topic-reading-answer" />
        ) : (
          <Text variant="small" color="textMuted" testID="topic-reading-answer">
            {v.noAnswer}
          </Text>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.md },
  // The chevron right after the number: at the far edge of the panel it would belong to nothing.
  head: { alignSelf: 'flex-start', minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  pressed: { opacity: 0.6 },
  answer: { gap: t.space.sm },
}));
