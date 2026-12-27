import type { ReactNode } from 'react';
import { View } from 'react-native';

import { factsOf } from '@/domain/keep-together';
import { makeStyles, useTheme } from '@/theme';
import { Card, FactLine, Icon, PressableScale, Text } from '@/ui';

/** A block of «Сводка»: its name and the facts under it. */
export function AboutBlock({ title, testID, children }: { title: string; testID: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <Card testID={testID}>
      <View style={styles.block}>
        <Text variant="sectionTitle" accessibilityRole="header">
          {title}
        </Text>
        {children}
      </View>
    </Card>
  );
}

/** A name and its value under it. The value is what the page is opened for: it is the heavier of the two. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.fact}>
      <Text variant="small" color="textMuted">
        {label}
      </Text>
      {children}
    </View>
  );
}

export function FactValue({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <Text variant="bodyStrong" testID={testID}>
      {children}
    </Text>
  );
}

/** Facts joined by dots, a line of `unbrokenFacts` / `joinFacts`: it wraps between them. `attention` — it is for the teacher to do. */
export function Facts({ line, tone = 'muted', testID }: { line: string; tone?: 'muted' | 'attention'; testID?: string }) {
  return <FactLine facts={factsOf(line)} color={tone === 'attention' ? 'redText' : 'textMuted'} accessibilityLabel={line} testID={testID} />;
}

export function Muted({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <Text variant="small" color="textMuted" testID={testID}>
      {children}
    </Text>
  );
}

export type AboutRowProps = {
  /** Where it leads; absent — the row is only read: the lesson of another teacher, a homework that is not read yet. */
  onPress?: () => void;
  /** The whole row in words, for a row that is pressed. */
  spoken: string;
  testID?: string;
  children: ReactNode;
};

/** A fact that leads to the page it is about: the whole of it is pressed, and a chevron says so. */
export function AboutRow({ onPress, spoken, testID, children }: AboutRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  if (!onPress) {
    return (
      <View style={styles.texts} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={spoken} scaleTo={1} onPress={onPress} pressedStyle={styles.pressed} testID={testID} style={styles.row}>
      <View style={styles.rowTexts}>{children}</View>
      <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.lg },
  fact: { gap: t.space.xxs, minWidth: 0 },
  texts: { gap: t.space.xxxs, minWidth: 0 },
  row: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  rowTexts: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  pressed: { opacity: 0.6 },
}));
