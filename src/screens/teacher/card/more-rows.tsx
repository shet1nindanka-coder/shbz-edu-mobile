import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { Button } from '@/ui';

/** The end of a folded part that has more than it shows: «Показать ещё», the next thirty, as in every list of the app. */
export function MoreRows({ onPress, testID }: { onPress: () => void; testID: string }) {
  const { dict } = useI18n();
  return (
    <View>
      <Button variant="outline" label={dict.students.scope.showMore} onPress={onPress} testID={testID} />
    </View>
  );
}
