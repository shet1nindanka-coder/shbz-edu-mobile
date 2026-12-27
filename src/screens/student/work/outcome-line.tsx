import { View } from 'react-native';

import type { HomeworkNumberStatus } from '@/api/types';
import { makeStyles, useTheme, type ColorToken } from '@/theme';
import { Icon, STATUS_ICONS, Text, type IconName } from '@/ui';

/** `waiting` — nobody has judged it yet: the teacher will; `failed` — its check broke off, and the photo is to be handed in once more. */
export type OutcomeTone = HomeworkNumberStatus | 'waiting' | 'failed' | 'muted';

const TONE_COLOR: Record<OutcomeTone, ColorToken> = {
  GREEN: 'greenText',
  YELLOW: 'yellowText',
  RED: 'redText',
  waiting: 'label',
  failed: 'dangerText',
  muted: 'textMuted',
};

export type OutcomeLineProps = {
  tone: OutcomeTone;
  text: string;
  /** One of several under each other: a line without a glyph keeps its place, and the words stand level. */
  aligned?: boolean;
  /** The line is pressed: the sign of it right after its words. */
  chevron?: boolean;
  testID?: string;
};

/**
 * What has come of a number, in one line on its card: the glyph of the status its tile has, and the words in the colour of that
 * status. The same line in a homework («Автопроверка: верно») and on a lesson («Принято»).
 */
export function OutcomeLine({ tone, text, aligned = false, chevron = false, testID }: OutcomeLineProps) {
  const styles = useStyles();
  const theme = useTheme();
  const color = TONE_COLOR[tone];
  const icon: IconName | null = tone === 'waiting' ? 'clock' : tone === 'muted' || tone === 'failed' ? null : STATUS_ICONS[tone];
  return (
    <View style={styles.row}>
      {icon ? (
        <View style={styles.icon}>
          <Icon name={icon} size={theme.sizes.icon.sm} color={color} />
        </View>
      ) : aligned ? (
        <View style={{ width: theme.sizes.icon.sm }} />
      ) : null}
      <Text variant="smallMedium" color={color} style={chevron ? styles.short : styles.text} testID={testID}>
        {text}
      </Text>
      {chevron ? (
        <View style={styles.icon}>
          <Icon name="chevronRight" size={theme.sizes.icon.sm} color={color} />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The glyph stands at the first line of a text that wraps.
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.xxs },
  icon: { height: t.typography.smallMedium.lineHeight, justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  short: { flexShrink: 1, minWidth: 0 },
}));
