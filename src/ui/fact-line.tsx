import type { ReactNode } from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme, type ColorToken, type TextVariant } from '@/theme';

import { effectiveFontScale } from './font-scale';
import { Text } from './text';

export type FactLineProps = {
  /** The facts in their order: words, or a nested `<Text>` for one that has a colour of its own. An empty one is left out. */
  facts: readonly ReactNode[];
  /** Default `small`: the caption under a title. */
  variant?: TextVariant;
  color?: ColorToken;
  tabular?: boolean;
  /** Lines ONE fact may take; it wraps inside itself, and without a limit is never cut. */
  factLines?: number;
  /**
   * The whole line in words, dots and all: it is then read as one element. Without it the parent speaks (a row with its own
   * `accessibilityLabel`) or every fact is read by itself.
   */
  accessibilityLabel?: string;
  /** With a label; default `text`. A title in its own lines is a `header`. */
  accessibilityRole?: 'text' | 'header';
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * «Ведёт Анна Петрова · Записано: 2» that may need a second line: the line breaks between the facts, and no dot is left hanging at
 * its end. A dot printed as a letter always was — a text cannot know where it will wrap. Here it is a mark before every fact, the
 * row stands to the left by its width and is cut there: whichever fact begins a line, its mark is out of sight.
 */
export function FactLine({ facts, variant = 'small', color = 'textMuted', tabular, factLines, accessibilityLabel, accessibilityRole = 'text', testID, style }: FactLineProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const type = theme.typography[variant];
  const line = Math.round((type.lineHeight ?? type.fontSize * 1.3) * effectiveFontScale(fontScale));
  const shown = facts.filter((fact) => fact !== null && fact !== undefined && fact !== false && fact !== '');
  return (
    <View
      accessible={accessibilityLabel !== undefined ? true : undefined}
      accessibilityRole={accessibilityLabel !== undefined ? accessibilityRole : undefined}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[styles.clip, style]}
    >
      <View style={styles.row}>
        {shown.map((fact, index) => (
          <View key={index} style={styles.fact}>
            <View style={[styles.mark, { height: line }]}>
              <View style={[styles.dot, { backgroundColor: theme.colors[color] }]} />
            </View>
            <Text variant={variant} color={color} tabular={tabular} numberOfLines={factLines} style={styles.words}>
              {fact}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  clip: { overflow: 'hidden' },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: -t.space.md },
  fact: { flexDirection: 'row', alignItems: 'flex-start', maxWidth: '100%' },
  mark: { width: t.space.md, alignItems: 'center', justifyContent: 'center' },
  dot: { width: t.space.xxxs, height: t.space.xxxs, borderRadius: t.radii.full },
  // The web keeps a word whole otherwise and lets it out of the row.
  words: { flexShrink: 1, minWidth: 0 },
}));
