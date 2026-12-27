import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text } from '@/ui';

export type AskTeacherRowProps = {
  /** The recorded spelling of the number, spoken with the row. */
  number: string;
  onPress: () => void;
};

/**
 * «Спросить учителя»: what the field of the question is until it is pressed — in the homework and on the page of the number. An empty box
 * right under an equation, the only one there, was taken for the place of the answer by every newcomer of round 8, whatever its placeholder said.
 */
export function AskTeacherRow({ number, onPress }: AskTeacherRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const label = m.studentWork.homework.askTeacher;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${format(dict.common.numberSign, { n: number })}`}
      onPress={onPress}
      pressedStyle={styles.pressed}
      scaleTo={1}
      style={styles.row}
      testID={`number-ask-${number}`}
    >
      <Icon name="message" size={theme.sizes.icon.sm} color="label" />
      <Text variant="smallStrong" color="label" style={styles.text}>
        {label}
      </Text>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  // As high as a finger inside the padding of the card: the row is quiet, and what stands under the card comes up to it.
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.minTouch, alignSelf: 'flex-start', marginVertical: -t.space.sm },
  text: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
}));
