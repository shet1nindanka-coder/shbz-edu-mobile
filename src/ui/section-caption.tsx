import type { StyleProp, TextStyle } from 'react-native';

import { makeStyles } from '@/theme';

import { Text } from './text';

export type SectionCaptionProps = {
  children: string;
  testID?: string;
  style?: StyleProp<TextStyle>;
};

/**
 * Caption of a PART inside a surface (98 §3.2): 13 / 600, muted, sentence case, on the left edge of its rows. Only for what
 * is subordinate to a title, a person's name or a number standing above it in the same card, panel or sheet. Never above a
 * card — nothing stands there (owner 23.12.2026) — and never for the first caption of a surface: that is a `ListCardTitle`
 * or a `sectionTitle`.
 */
export function SectionCaption({ children, testID, style }: SectionCaptionProps) {
  const styles = useStyles();
  return (
    <Text variant="kicker" color="textMuted" accessibilityRole="header" testID={testID} style={[styles.caption, style]}>
      {children}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  caption: { paddingHorizontal: t.space.xxs, paddingTop: t.space.xxs },
}));
