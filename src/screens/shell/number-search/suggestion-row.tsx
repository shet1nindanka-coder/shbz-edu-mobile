import { View } from 'react-native';

import type { NumberSuggestion } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { PressableScale, Text } from '@/ui';

import { matchedDigits, suggestionLabel } from './logic';

export type SuggestionRowProps = {
  item: NumberSuggestion;
  /** The digits in the field: the same ones of the number are strong. */
  typed: string;
  divider: boolean;
  onPress: (item: NumberSuggestion) => void;
};

/** One number under the search field (99 §7.1): «№ 021001» with the typed digits strong, its topic, its level at the right. */
export function SuggestionRow({ item, typed, divider, onPress }: SuggestionRowProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const { from, to } = matchedDigits(item.number, typed);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={suggestionLabel(item, dict.numberSearch, dict.common.numberSign)}
      scaleTo={1}
      onPress={() => onPress(item)}
      testID={`number-search-row-${item.number}`}
      style={[styles.row, divider ? styles.divider : null]}
      pressedStyle={styles.pressed}
    >
      <View style={styles.texts}>
        <Text variant="bodyStrong" color="textMuted" tabular numberOfLines={1}>
          {format(dict.common.numberSign, { n: item.number.slice(0, from) })}
          <Text variant="bodyStrong" tabular>
            {item.number.slice(from, to)}
          </Text>
          {item.number.slice(to)}
        </Text>
        <Text variant="small" color="textMuted" numberOfLines={1}>
          {item.topicTitle}
        </Text>
      </View>
      {item.level !== null ? (
        <Text variant="small" color="textMuted" tabular>
          {format(dict.numberSearch.level, { n: item.level })}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.control.lg, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.xxs, paddingHorizontal: t.space.lg },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  texts: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
}));
