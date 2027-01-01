import { View } from 'react-native';

import type { CheckSummary } from '@/domain/check-summary';
import { makeStyles, useTheme } from '@/theme';
import { PressableScale } from '@/ui';

import { OutcomeLine } from './outcome-line';

export type ResultLinesProps = {
  lines: CheckSummary['lines'];
  /** The lines that are his move open their first number, as its tile does. */
  onOpen: (homeworkNumberId: string) => void;
  /** Of the test ids: «…-redo», «…-left». */
  testID: string;
};

/**
 * What has come of a hand-in, a line for each thing, with the glyph and in the colour the tile has: over the numbers when a check has ended, and under
 * «Учитель проверил решение». «Перерешать: 113» and «Ещё сдать: 502» are pressed.
 */
export function ResultLines({ lines, onOpen, testID }: ResultLinesProps) {
  const styles = useStyles();
  const theme = useTheme();
  const aligned = lines.some((line) => line.tone !== 'muted');
  // Up to a finger's height. A line that is not pressed gives its room; of two that are the border is in the middle, and the rest of the height is
  // their own (the review of round 8: twenty-six points between two green lines).
  const whole = (theme.sizes.minTouch - (theme.typography.smallMedium.lineHeight ?? theme.space.lg)) / 2;
  const half = theme.space.xs / 2;
  const isPressed = (index: number) => lines[index]?.opens !== undefined;
  return (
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
  );
}

const useStyles = makeStyles((t) => ({
  lines: { gap: t.space.xs },
  pressed: { opacity: 0.6 },
}));
