// The statement of a number under its «№ 010204» in the lists of the whiteboard («Условие на доску», «К какому номеру это решение?»).
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { MathContent } from '@/components/math';
import { makeStyles } from '@/theme';

const useStyles = makeStyles((t) => ({
  // A formula is a web view on a phone and would swallow the press of the row; on the web the row is a <button>, whose centred text it
  // would inherit.
  under: { gap: t.space.xxs, paddingTop: t.space.xxs, pointerEvents: 'none', ...(Platform.OS === 'web' ? { textAlign: 'left' as const } : null) },
}));

export type BoardStatementProps = {
  /** Empty — nothing is drawn of it. */
  value: string;
  /** Cut after so many lines; the whole of it without. */
  lines?: number;
  children?: ReactNode;
};

export function BoardStatement({ value, lines, children }: BoardStatementProps) {
  const styles = useStyles();
  return (
    <View style={styles.under}>
      {value ? <MathContent value={value} variant="bare" maxCollapsedLines={lines} brokenNote={false} /> : null}
      {children}
    </View>
  );
}
