import { makeStyles } from '@/theme';
import { TextField } from '@/ui';

export type PlaceFieldProps = {
  /** 1, 2, 3 … */
  place: number;
  /** What is being typed in it; null — the place itself. It is the owner's: «Сохранить» takes it too. */
  typed: string | null;
  onTyped: (digits: string) => void;
  onConfirm: () => void;
  /** The field was left: an answer, too. */
  onLeave: () => void;
  accessibilityLabel: string;
  disabled?: boolean;
  testID: string;
};

/** The place of a topic in the list, as a number that can be typed: from the fourteenth to the second is twelve presses of the arrow. */
export function PlaceField({ place, typed, onTyped, onConfirm, onLeave, accessibilityLabel, disabled, testID }: PlaceFieldProps) {
  const styles = useStyles();
  return (
    <TextField
      value={typed ?? String(place)}
      onChangeText={(text) => onTyped(text.replace(/\D/g, ''))}
      onSubmitEditing={onConfirm}
      onBlur={onLeave}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      keyboardType="number-pad"
      inputMode="numeric"
      returnKeyType="done"
      selectTextOnFocus
      autoCorrect={false}
      testID={testID}
      containerStyle={styles.field}
      inputStyle={styles.input}
    />
  );
}

const useStyles = makeStyles((t) => ({
  field: { width: t.sizes.minTouch },
  // Two digits in the middle of forty-four points.
  input: { paddingHorizontal: 0, textAlign: 'center', fontVariant: ['tabular-nums'] },
}));
