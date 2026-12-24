import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Skeleton } from '@/ui';

/** Sizes of the number's sign, its word and a statement of three lines (`DraftItemCard`). */
const SIGN = { width: 72, height: 16 };
const WORD = { width: 96, height: 12 };
const STATEMENT_HEIGHT = 112;

/** The place of the number card in its own panel while the AI selects the first set. */
export function DraftItemSkeleton({ testID }: { testID?: string }) {
  const styles = useStyles();
  const { m } = useI18n();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={m.common.a11y.loading} accessibilityState={{ busy: true }} style={styles.block} testID={testID}>
      <View style={styles.head}>
        <Skeleton {...SIGN} />
        <Skeleton {...WORD} index={1} />
      </View>
      <Skeleton height={STATEMENT_HEIGHT} radius="lg" index={2} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.md },
  head: { minHeight: t.sizes.control.md, justifyContent: 'center', gap: t.space.xs },
}));
