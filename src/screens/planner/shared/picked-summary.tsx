import { View } from 'react-native';

import { PickedNumbers, type PickedNumber } from '@/components/picked-numbers';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { IconButton, Text } from '@/ui';

export type PickedSummaryProps = {
  /** What is picked, in the order of picking (`pickedNumbersOf`). */
  numbers: readonly PickedNumber[];
  /** A press on a number takes it out. */
  onRemove: (id: string) => void;
  /** Why no more can be picked, or where the picked ones do not fit. */
  limits?: readonly string[];
  disabled?: boolean;
  onClear: () => void;
  /** Prefix of the test ids: `-selected` (the chips, `-selected-{number}`), `-limit`, `-clear`. */
  testID: string;
};

/**
 * «010132 ✕  010133 ✕» over the button of every form where numbers are picked by hand (a new lesson, a new homework and the two «Добавить
 * номер» sheets), from two on with the way to start over, and the line of the limit: «Выбрано: 5 · тем: 2» did not say which. Nothing
 * picked — nothing drawn.
 */
export function PickedSummary({ numbers, onRemove, limits = [], disabled = false, onClear, testID }: PickedSummaryProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  if (numbers.length === 0 && limits.length === 0) return null;
  return (
    <View>
      {numbers.length > 0 ? (
        <View style={styles.row}>
          <View style={styles.numbers}>
            <PickedNumbers numbers={numbers} onRemove={onRemove} disabled={disabled} testID={`${testID}-selected`} />
          </View>
          {numbers.length > 1 ? (
            <IconButton icon="close" accessibilityLabel={dict.planner.lessonCompose.clearSelection} onPress={onClear} disabled={disabled} testID={`${testID}-clear`} />
          ) : null}
        </View>
      ) : null}
      {limits.length > 0 ? (
        <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID={`${testID}-limit`}>
          {limits.join(' · ')}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  numbers: { flex: 1, minWidth: 0 },
}));
