import { View } from 'react-native';

import type { CheckSummary } from '@/domain/check-summary';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Notice, PressableScale } from '@/ui';

import { OutcomeLine } from './outcome-line';

export type CheckResultNoticeProps = {
  tone: CheckSummary['tone'] | 'error';
  /** What is spoken, in one line. */
  text: string;
  /** `checkSummary`; without them the text stands alone: a check that broke off, or has found nothing. */
  lines?: CheckSummary['lines'];
  /** The lines that are his move open their first number, as its tile does. */
  onOpen: (homeworkNumberId: string) => void;
  onDismiss: () => void;
  announcement: string | null;
  testID: string;
};

/**
 * The end of a check over the numbers: a line for each thing it has said, with the glyph and in the colour the tile has. In one yellow
 * box «Верно: 112» looked like a mistake (Вера). Everything right is green as a whole. «Перерешать: 113» and «Ещё сдать: 502» are pressed:
 * under them stayed the card of the number that was solved, and it was not seen that there was another one (Алиса, round 8).
 */
export function CheckResultNotice({ tone, text, lines = [], onOpen, onDismiss, announcement, testID }: CheckResultNoticeProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const plain = lines.length === 0 || lines.every((line) => line.tone === 'GREEN');
  const aligned = lines.some((line) => line.tone !== 'muted');
  // Up to a finger's height. A line that is not pressed gives its room; of two that are the border is in the middle, and the rest of the height is
  // their own (the review of round 8: twenty-six points between two green lines).
  const whole = (theme.sizes.minTouch - (theme.typography.smallMedium.lineHeight ?? theme.space.lg)) / 2;
  const half = theme.space.xs / 2;
  const isPressed = (index: number) => lines[index]?.opens !== undefined;
  return (
    <Notice
      tone={plain ? tone : 'neutral'}
      text={plain ? text : undefined}
      onDismiss={onDismiss}
      dismissLabel={m.common.actions.close}
      announcement={announcement}
      testID={testID}
    >
      {plain ? null : (
        <View style={styles.lines}>
          {lines.map(({ tone: lineTone, text: said, opens }, index) =>
            opens === undefined ? (
              <OutcomeLine key={said} tone={lineTone} text={said} aligned={aligned} />
            ) : (
              <PressableScale
                key={said}
                accessibilityRole="button"
                accessibilityLabel={said}
                onPress={() => onOpen(opens)}
                scaleTo={1}
                pressedStyle={styles.pressed}
                hitSlop={{ top: isPressed(index - 1) ? half : whole, bottom: isPressed(index + 1) ? half : whole, left: whole }}
                style={isPressed(index - 1) || isPressed(index + 1) ? { minHeight: theme.sizes.minTouch - whole - half, justifyContent: 'center' } : undefined}
                testID={`${testID}-${lineTone === 'RED' ? 'redo' : 'left'}`}
              >
                <OutcomeLine tone={lineTone} text={said} aligned={aligned} chevron />
              </PressableScale>
            ),
          )}
        </View>
      )}
    </Notice>
  );
}

const useStyles = makeStyles((t) => ({
  lines: { gap: t.space.xs },
  pressed: { opacity: 0.6 },
}));
