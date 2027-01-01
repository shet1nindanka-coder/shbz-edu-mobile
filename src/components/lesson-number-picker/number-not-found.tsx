import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { Button, EmptyState } from '@/ui';

import { takenByDigits } from './topic-filter';

export type NumberNotFoundProps = {
  /** What is typed. */
  digits: string;
  /** The numbers the set has already: they are not offered. */
  taken?: readonly string[];
  onReset: () => void;
  testID?: string;
};

/** «№ 132 нет» in the place of the cards: no topic of the bank holds the typed digits; «№ 132 уже добавлен» of one the set has. */
export function NumberNotFound({ digits, taken = [], onReset, testID }: NumberNotFoundProps) {
  const { m } = useI18n();
  const added = takenByDigits(taken, digits);
  return (
    <View accessibilityLiveRegion="polite">
      <EmptyState
        variant="plain"
        title={added ? format(m.common.numbers.alreadyThere, { n: added }) : format(m.common.numbers.notThere, { n: digits })}
        action={<Button label={m.common.actions.reset} variant="outline" size="sm" onPress={onReset} testID={testID ? `${testID}-reset` : undefined} />}
        testID={testID}
      />
    </View>
  );
}
