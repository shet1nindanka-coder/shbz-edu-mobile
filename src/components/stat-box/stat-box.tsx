import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';
import { Card, Text } from '@/ui';

export type StatBoxProps = {
  /** What the figure counts: one or two words (13, muted). */
  caption: string;
  value: string;
  /** Muted continuation of the value: «/ 300», «39.2 МБ». */
  valueSuffix?: string;
  /** The site's note under the value (12, muted). */
  hint?: string;
  /** Another box of the group has a note: the figure stays under its caption, level with that one, and not at the bottom of the box. */
  hintBeside?: boolean;
  /** Read by a screen reader instead of the caption and the figure: the site's full name and note. */
  accessibilityLabel?: string;
  /** The value signals a problem: the only case in which the figure is coloured. */
  attention?: boolean;
  /** A date or a size instead of a counter: the card-title size, so it fits its box. */
  compact?: boolean;
  /** Under the figure (a progress bar). */
  children?: ReactNode;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A plain figure of the panel (docs/design/glass-over-paper.md §1 rule 3, §1a; mockup D-stats): a caption,
 * a big number and the site's note — no coloured chip unless the value needs attention. On the page it is a
 * card, inside a card a soft panel (`Card` decides).
 */
export function StatBox({ caption, value, valueSuffix, hint, hintBeside = false, accessibilityLabel, attention = false, compact = false, children, testID, style }: StatBoxProps) {
  const styles = useStyles();
  return (
    <Card
      accessibilityLabel={accessibilityLabel ?? [caption, [value, valueSuffix].filter(Boolean).join(' ')].join(', ')}
      style={[styles.box, style]}
      testID={testID}
    >
      <Text variant="small" color="textMuted" numberOfLines={2} style={hint || hintBeside || children ? null : styles.caption}>
        {caption}
      </Text>
      <Text variant={compact ? 'cardTitle' : 'metric'} color={attention ? 'redText' : 'textStrong'} tabular numberOfLines={1}>
        {value}
        {valueSuffix ? (
          <Text variant={compact ? 'small' : 'cardTitle'} color="textMuted" tabular>
            {` ${valueSuffix}`}
          </Text>
        ) : null}
      </Text>
      {hint ? (
        <Text variant="small" color="textMuted">
          {hint}
        </Text>
      ) : null}
      {children}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  box: { gap: t.space.xs },
  // Two boxes side by side, one caption in two lines: the figures still stand on one line.
  caption: { flexGrow: 1 },
}));
