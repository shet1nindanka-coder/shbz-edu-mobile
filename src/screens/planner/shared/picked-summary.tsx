import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { IconButton, Text } from '@/ui';

export type PickedSummaryProps = {
  /** How many numbers are picked, and from how many topics. */
  count: number;
  topics: number;
  /** Why no more can be picked, or where the picked ones do not fit. */
  limits?: readonly string[];
  disabled?: boolean;
  onClear: () => void;
  /** Prefix of the test ids: `-selected`, `-limit`, `-clear`. */
  testID: string;
};

/**
 * «Выбрано: 5 · тем: 2» over the button of every form where numbers are picked by hand (a new lesson, a new homework and
 * the two «Добавить номер» sheets), with the way to start over and the line of the limit. Nothing picked — nothing drawn.
 */
export function PickedSummary({ count, topics, limits = [], disabled = false, onClear, testID }: PickedSummaryProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.planner.lessonCompose;
  if (count === 0 && limits.length === 0) return null;
  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        {count > 0 ? (
          <Text variant="small" color="textMuted" tabular testID={`${testID}-selected`}>
            {topics > 1 ? format(t.selectedAcrossTopics, { n: count, topics }) : format(t.selected, { n: count })}
          </Text>
        ) : null}
        {limits.length > 0 ? (
          <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID={`${testID}-limit`}>
            {limits.join(' · ')}
          </Text>
        ) : null}
      </View>
      {count > 0 ? <IconButton icon="close" accessibilityLabel={t.clearSelection} onPress={onClear} disabled={disabled} testID={`${testID}-clear`} /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  texts: { flex: 1, minWidth: 0 },
}));
