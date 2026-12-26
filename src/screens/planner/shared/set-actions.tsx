import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, useWideTablet } from '@/ui';


type SetAction = { onPress: () => void; disabled: boolean; loading: boolean; testID: string };

export type SetActionsProps = {
  /** «Подобрать ИИ» of an empty set — then the main button of the card — or «Изменить с ИИ»; absent when it cannot run now. */
  ai?: SetAction & { label: string; prominent: boolean };
  /** «+ Добавить номер». */
  add?: SetAction;
};

/** What changes one student's set, under its numbers: the same two buttons on the lesson board and on a homework draft. */
export function SetActions({ ai, add }: SetActionsProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const compact = !useWideTablet();
  if (!ai && !add) return null;
  // Two actions in one row of a phone sheet or of a narrow tablet's panel: at the full size the second one would drop
  // to a line of its own. The size is the window's and not the row's: «Добавить номер» must not grow while the AI selects and
  // its button is away. An 11-inch iPad held upright is still narrow here.
  const size = compact ? 'sm' : 'md';
  const style = compact && ai !== undefined && add !== undefined ? styles.shared : undefined;
  return (
    <View style={styles.row}>
      {ai ? (
        <Button
          label={ai.label}
          variant={ai.prominent ? 'dark' : 'outline'}
          size={size}
          leftIcon="sparkles"
          disabled={ai.disabled}
          loading={ai.loading}
          onPress={ai.onPress}
          style={style}
          testID={ai.testID}
        />
      ) : null}
      {add ? (
        <Button
          label={dict.planner.lessonManualAdd.label}
          variant="outline"
          size={size}
          leftIcon="plus"
          disabled={add.disabled}
          loading={add.loading}
          onPress={add.onPress}
          style={style}
          testID={add.testID}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  shared: { flexGrow: 1 },
}));
