import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { SectionCaption, Text } from '@/ui';

export type BlockHeadProps = {
  title: string;
  /**
   * `block` — the title of a block of the statistics, the first line of its card (a panel of a tablet holds two of them);
   * `part` — what is subordinate to it: «Тема», «Учитель», «Требуют внимания · 5» (98 §3.2). Default `part`.
   */
  level?: 'block' | 'part';
  /** What stands at the right edge: the marks of the block, or the word that names the figures of the list. */
  children?: ReactNode;
  testID?: string;
};

/** The head of a block of the statistics or of a part of it, always inside a card: the name on the left, at most two marks on the right. */
export function BlockHead({ title, level = 'part', children, testID }: BlockHeadProps) {
  const styles = useStyles();
  if (level === 'block') {
    return (
      <View style={styles.row} testID={testID}>
        <Text variant="sectionTitle" accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {children ? <View style={styles.marks}>{children}</View> : null}
      </View>
    );
  }
  return (
    <View style={styles.row} testID={testID}>
      <SectionCaption style={[styles.title, styles.flush]}>{title}</SectionCaption>
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  title: { flex: 1, minWidth: 0 },
  // On the edge of the rows, which have no inset of their own inside a card.
  flush: { paddingHorizontal: 0 },
  // The marks are 44 to the touch and 20 to the eye: they reach into the padding of the card, so the glyph stands on the
  // right edge of the rows and the title no lower than in a card without marks.
  marks: { flexDirection: 'row', alignItems: 'center', marginVertical: -t.space.sm, marginRight: -(t.sizes.minTouch - t.sizes.icon.md) / 2 },
}));
