import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, Skeleton, markNoEnter } from '@/ui';

/** Placeholder of the number card: the mark, the statement, the note field. */
export function NumberSkeleton() {
  const styles = useStyles();
  const { m } = useI18n();
  return (
    <Card testID="number-skeleton">
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={m.common.a11y.loading}
        accessibilityState={{ busy: true }}
        style={styles.body}
      >
        <Skeleton width={84} height={28} radius="md" />
        <Skeleton height={96} radius="lg" index={1} />
        <Skeleton height={68} radius="lg" index={2} />
      </View>
    </Card>
  );
}

markNoEnter(NumberSkeleton);

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
}));
