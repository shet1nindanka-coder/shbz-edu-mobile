import { View } from 'react-native';

import type { HomeworkNumberStatus, NumberSuggestion } from '@/api/types';
import { statusLabel } from '@/components/numbers';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, STATUS_ICONS, Text } from '@/ui';

import { levelText, matchedDigits, suggestionLabel } from './logic';

export type SuggestionRowProps = {
  item: NumberSuggestion;
  /** The digits in the field: the same ones of the number are strong. */
  typed: string;
  /** The student's own mark; null — not marked, not known, or it is not a student who looks. */
  mark?: HomeworkNumberStatus | null;
  divider: boolean;
  onPress: (item: NumberSuggestion) => void;
};

/**
 * One number under the search field (99 §7.1): «№ 021001» with the typed digits strong, under it its topic and its level — beside the
 * topic, which gives way to it: at the right edge the level was taken for one's own. There stands the student's mark, as on a tile: a
 * glyph in the colour of the status, and nothing for a number that has none.
 */
export function SuggestionRow({ item, typed, mark = null, divider, onPress }: SuggestionRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.numberSearch;
  const { from, to } = matchedDigits(item.number, typed);
  const level = levelText(item, t);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={suggestionLabel(item, t, dict.common.numberSign, mark && statusLabel(mark, m.common.statuses))}
      scaleTo={1}
      onPress={() => onPress(item)}
      testID={`number-search-row-${item.number}`}
      style={[styles.row, divider ? styles.divider : null]}
      pressedStyle={styles.pressed}
    >
      <View style={styles.texts}>
        <Text variant="bodyStrong" color="textMuted" numberOfLines={1}>
          {format(dict.common.numberSign, { n: item.number.slice(0, from) })}
          <Text variant="bodyStrong">
            {item.number.slice(from, to)}
          </Text>
          {item.number.slice(to)}
        </Text>
        <View style={styles.about}>
          <Text variant="small" color="textMuted" numberOfLines={1} style={styles.topic}>
            {item.topicTitle}
          </Text>
          {level === null ? null : (
            <Text variant="small" color="textMuted" numberOfLines={1} style={styles.level}>
              {`\u00a0· ${level}`}
            </Text>
          )}
        </View>
      </View>
      {mark === null ? null : (
        <View testID={`number-search-mark-${item.number}`}>
          <Icon name={STATUS_ICONS[mark]} size={theme.sizes.icon.md} tint={theme.status[mark].text} />
        </View>
      )}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.control.lg, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.xxs, paddingHorizontal: t.space.lg },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  texts: { flex: 1, minWidth: 0 },
  about: { flexDirection: 'row' },
  topic: { flexShrink: 1 },
  // A long topic is cut, and the level is not broken under it: the rows are of one height.
  level: { flexShrink: 0 },
  pressed: { opacity: 0.6 },
}));
