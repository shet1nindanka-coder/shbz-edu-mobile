import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, Panel, Panels, Skeleton, markNoEnter } from '@/ui';

/** Placeholder of the number card: the mark, the statement, the note field; on a tablet in the panel they will stand in. */
export function NumberSkeleton() {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const lines = (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={m.common.a11y.loading} accessibilityState={{ busy: true }} style={styles.body}>
      <Skeleton width={84} height={28} radius="md" />
      <Skeleton height={96} radius="lg" index={1} />
      <Skeleton height={68} radius="lg" index={2} />
    </View>
  );
  return theme.tablet ? (
    <Panels testID="number-skeleton">
      <Panel>{lines}</Panel>
    </Panels>
  ) : (
    <Card testID="number-skeleton">{lines}</Card>
  );
}

markNoEnter(NumberSkeleton);

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
}));
