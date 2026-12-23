import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { ProgressBar, Text, accessibilityLabelOf } from '@/ui';

import type { LessonClockView } from './use-lesson-clock';

export type LessonClockProps = { clock: LessonClockView };

/**
 * «Осталось 67 из 90 мин» and the time bar above the class (docs/design/glass-over-paper.md §7 «The class on the lesson
 * board»; owner 22.12.2026: one phrase instead of three numbers). The figure of the class stands on the right; where
 * both do not fit in one line the figure goes under the phrase, neither is cut.
 */
export function LessonClock({ clock }: LessonClockProps) {
  const styles = useStyles();
  const [before, after] = clock.strong && clock.text.includes(clock.strong) ? splitAt(clock.text, clock.strong) : [clock.text, null];
  return (
    <View style={styles.block} testID="lesson-board-clock">
      <View accessible accessibilityLabel={accessibilityLabelOf([clock.text, clock.figureLabel])} style={styles.line}>
        <Text variant="small" color="textMuted" tabular style={styles.text} testID="lesson-board-kicker">
          {before}
          {after !== null ? (
            <Text variant="smallBold" color="textStrong" tabular>
              {clock.strong}
            </Text>
          ) : null}
          {after}
        </Text>
        {clock.figure ? (
          <Text variant="small" color="textMuted" tabular testID="lesson-board-figure">
            {clock.figure}
          </Text>
        ) : null}
      </View>
      {clock.progress !== null ? <ProgressBar value={clock.progress} accessibilityLabel={clock.progressLabel} /> : null}
    </View>
  );
}

function splitAt(text: string, part: string): [string, string] {
  const at = text.indexOf(part);
  return [text.slice(0, at), text.slice(at + part.length)];
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.xs },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: t.space.md, rowGap: t.space.xxxs },
  text: { flexShrink: 1 },
}));
