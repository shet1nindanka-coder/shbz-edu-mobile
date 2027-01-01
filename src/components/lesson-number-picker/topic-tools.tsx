import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, IconButton, Segmented, TextField, widthForText } from '@/ui';

import { topicLevels, typedDigits, type TopicFilter } from './topic-filter';

export type TopicToolsProps = {
  /** All numbers of the chosen topic: its levels are read from them. */
  numbers: readonly { number: string }[];
  filter: TopicFilter;
  /** Another level. */
  onLevel: (level: number | null) => void;
  /** Other digits; "" — cleared. The caller goes to the topic that has them (`useTopicFilter`). */
  onDigits: (digits: string) => void;
  /** `{testID}-levels`, `{testID}-search`, `{testID}-search-clear`. */
  testID: string;
};

const ALL = 'all';
/** Six digits, and the ✕ behind them. */
const FIELD_WIDTH = 104;
/** «Все уровни» beside three levels and the field; narrower it is «Все». */
const ROOM_FOR_WORDS = 385;

/**
 * The row under the select of a topic wherever a number is chosen — in the picker of lessons and homeworks, on «Выдать»: the level, when the topic has
 * more than one, and a field for a number that is known already. The word «Все уровни» names the control, so nothing stands over it. Without levels the
 * field has the whole row and says what it is for: a bare «№» at the end of an empty line was not taken for a search (Анна, round 9). The typed number may
 * lead to a topic of the other kind: while it stands there the row stays as it was, and the field does not leave the finger.
 */
export function TopicTools({ numbers, filter, onLevel, onDigits, testID }: TopicToolsProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const { dict, m } = useI18n();
  const t = m.common.numbers;
  const levels = topicLevels(numbers);
  // Which row it was when the first digit was typed.
  const [began, setBegan] = useState(false);
  const alone = filter.digits === '' ? levels.length === 0 : began;
  return (
    <View style={styles.row}>
      {levels.length > 0 && !alone ? (
        <Segmented
          fill
          accessibilityLabel={t.level}
          options={[
            { value: ALL, label: t.allLevels, shortLabel: t.allLevelsShort },
            ...levels.map((level) => ({ value: String(level), label: String(level), accessibilityLabel: format(dict.numberSearch.level, { n: level }) })),
          ]}
          value={filter.level === null ? ALL : String(filter.level)}
          onChange={(value) => onLevel(value === ALL ? null : Number(value))}
          compact={!theme.tablet && window.width < widthForText(ROOM_FOR_WORDS, window.fontScale)}
          testID={`${testID}-levels`}
          style={styles.levels}
        />
      ) : null}
      <TextField
        value={filter.digits}
        onChangeText={(text) => {
          if (filter.digits === '') setBegan(alone);
          onDigits(typedDigits(text));
        }}
        placeholder={alone ? t.find : format(dict.planner.common.numberSign, { n: '' }).trim()}
        left={alone ? <Icon name="search" size={theme.sizes.icon.md} color="textMuted" /> : undefined}
        accessibilityLabel={t.find}
        keyboardType="number-pad"
        inputMode="numeric"
        autoCorrect={false}
        returnKeyType="done"
        right={
          filter.digits === '' ? null : (
            <IconButton
              icon="close"
              variant="ghost"
              iconSize={theme.sizes.icon.sm}
              accessibilityLabel={dict.students.scope.reset}
              onPress={() => onDigits('')}
              style={alone ? styles.clearAlone : styles.clear}
              testID={`${testID}-search-clear`}
            />
          )
        }
        testID={`${testID}-search`}
        inputStyle={styles.digits}
        containerStyle={alone ? styles.fieldAlone : [styles.field, { width: widthForText(FIELD_WIDTH, window.fontScale) }]}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  levels: { flex: 1, minWidth: 0 },
  // At the right edge also when the typed number has led to a topic without levels.
  field: { marginLeft: 'auto' },
  fieldAlone: { flex: 1, minWidth: 0 },
  // Six digits and the ✕ share the field: the air between them is the button's own.
  digits: { paddingRight: 0 },
  clear: { width: t.sizes.control.xs },
  clearAlone: { marginRight: t.space.xxs },
}));
