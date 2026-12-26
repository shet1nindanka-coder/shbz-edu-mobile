import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text } from '@/ui';

import type { ReviewSummary } from './review-summary';

export type ReviewQuestionLinkProps = {
  question: ReviewSummary['question'];
  /** Opens the number that is asked about, the first of several; nothing — in a row that is pressed as a whole. */
  onOpen?: (homeworkNumberId: string) => void;
  testID?: string;
};

/** «Вопрос к № 310»: the student has asked, and it is seen without opening the homework. */
export function ReviewQuestionLink({ question, onOpen, testID }: ReviewQuestionLinkProps) {
  const styles = useStyles();
  const theme = useTheme();
  if (!question) return null;
  const content = (
    <>
      <Icon name="help" size={theme.sizes.icon.sm} color="accentSolid" />
      <Text variant="link" color="accentSolid" style={styles.text}>
        {question.text}
      </Text>
    </>
  );
  if (!onOpen) {
    return (
      <View style={styles.line} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={question.text}
      onPress={() => onOpen(question.numberId)}
      scaleTo={1}
      hitSlop={{ top: theme.space.xs, bottom: theme.space.xs }}
      pressedStyle={styles.pressed}
      testID={testID}
      style={[styles.line, styles.link]}
    >
      {content}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  link: { alignSelf: 'flex-start', minHeight: t.sizes.control.sm },
  text: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
}));
