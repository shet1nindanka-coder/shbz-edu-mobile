import type { ReactNode } from 'react';
import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

import { factsOf, titleFacts } from '@/domain/keep-together';
import { makeStyles, useTheme, type ColorToken } from '@/theme';

import { FactLine } from './fact-line';
import { Icon } from './icon';
import { PressableScale } from './internal/pressable-scale';
import { Text } from './text';

export type ListRowProps = {
  title: string;
  /** The title is a state in the colour of that state («Ждём ответа учителя»); default — the strong text. */
  titleColor?: ColorToken;
  /**
   * One small thing in the line of the title, right after it: a `Chip` («с нейросетью», 100 R18). It keeps its width, the title gives way.
   * It is no part of the row's name: say it in the `accessibilityLabel`.
   */
  titleRight?: ReactNode;
  /** Second line (13, muted): one caption per row. */
  subtitle?: string;
  /**
   * `attention` draws the caption in the status red: something is overdue or needs help. `warning` draws it in
   * the status yellow — only the student's urgent deadline (≤ 1 day, 94 R25) and a typed text that is not saved in the
   * topic editor (98 R11). Default `muted`.
   */
  subtitleTone?: 'muted' | 'attention' | 'warning';
  /**
   * A caption that is a shape, not text (a status bar), in place of `subtitle`. Say what it shows in the row's
   * `accessibilityLabel`.
   */
  subtitleNode?: ReactNode;
  /** Short trailing text (13, muted, tabular): a neutral fact such as «37 из 50». */
  meta?: string;
  /** Node before the texts (avatar, icon tile, unread dot). */
  left?: ReactNode;
  /** Node after the texts; replaces `meta` and the chevron. At most ONE element on the right of a row. */
  right?: ReactNode;
  /** Trailing chevron: only for navigation rows of a menu (settings, «ещё»). Default off — the whole row is pressed. */
  chevron?: boolean;
  onPress?: (event: GestureResponderEvent) => void;
  /** Bottom hairline (`rowBorder`). Switch it off on the last row. */
  divider?: boolean;
  /** Horizontal padding; default = the card padding (16, 24 on a tablet). Pass 0 for rows inside an already padded card. */
  inset?: number;
  /** Bold title (unread notification). */
  emphasized?: boolean;
  /** The row whose content the panel next to the list shows (tablet): a soft fill behind it. */
  selected?: boolean;
  /** From two on, a name of two parts breaks between them (`titleFacts`): «Парабола: вершина и нули» / «Квадратные функции». */
  titleLines?: number;
  /** From two on, short facts joined by a dot wrap between them (`FactLine`): «сб, 19 декабря, 16:00» / «пока никто не записался». */
  subtitleLines?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A longer part is a sentence, not a fact («Открытое занятие · Итоги закрыты автоматически: не решил — 1, …» of the journal): such a
 * caption stays one text of `subtitleLines` lines, or every part of it would take that many.
 */
const FACT_LENGTH = 40;

/**
 * List row (`.row`): at least 60 high — a title (15 / 600), one caption (13, muted) and at most one element
 * on the right. The whole row is pressed (it dims); there are no «Открыть» buttons in rows.
 */
export function ListRow({
  title,
  titleColor = 'textStrong',
  titleRight,
  subtitle,
  subtitleTone = 'muted',
  subtitleNode,
  meta,
  left,
  right,
  chevron,
  onPress,
  divider = true,
  inset,
  emphasized = false,
  selected = false,
  titleLines = 1,
  subtitleLines = 1,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ListRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const showChevron = chevron ?? false;
  const captionColor = subtitleTone === 'attention' ? 'redText' : subtitleTone === 'warning' ? 'yellowText' : 'textMuted';
  const parts = subtitle && subtitleLines > 1 ? factsOf(subtitle) : [];
  const facts = parts.every((part) => part.length <= FACT_LENGTH) ? parts : [];
  const names = titleLines !== undefined && titleLines > 1 ? titleFacts(title) : [];
  const titleVariant = emphasized ? 'bodyBold' : 'bodyStrong';
  const name =
    names.length > 1 ? (
      <FactLine facts={names} variant={titleVariant} color={titleColor} factLines={titleLines} />
    ) : (
      <Text variant={titleVariant} color={titleColor} numberOfLines={titleLines} style={titleRight ? styles.titleText : null}>
        {title}
      </Text>
    );
  const content = (
    <>
      {left}
      <View style={styles.texts}>
        {titleRight ? (
          <View style={styles.titleLine}>
            {name}
            <View style={styles.titleRight}>{titleRight}</View>
          </View>
        ) : (
          name
        )}
        {subtitleNode ??
          (facts.length > 1 ? (
            <FactLine facts={facts} color={captionColor} factLines={subtitleLines} />
          ) : subtitle ? (
            <Text variant="small" color={captionColor} numberOfLines={subtitleLines}>
              {subtitle}
            </Text>
          ) : null)}
      </View>
      {right ? (
        <View style={styles.right}>{right}</View>
      ) : meta ? (
        <Text variant="small" color="textMuted" tabular numberOfLines={1} style={styles.meta}>
          {meta}
        </Text>
      ) : null}
      {showChevron ? <Icon name="chevronRight" size={20} color="textMuted" /> : null}
    </>
  );
  const rowStyle: StyleProp<ViewStyle> = [
    styles.row,
    { paddingHorizontal: inset ?? theme.space.card },
    divider ? styles.divider : null,
    selected ? styles.selected : null,
    disabled ? styles.disabled : null,
    style,
  ];

  if (!onPress) {
    return (
      <View accessibilityLabel={accessibilityLabel} testID={testID} style={rowStyle}>
        {content}
      </View>
    );
  }
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}. ${subtitle}` : title)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      scaleTo={1}
      testID={testID}
      style={rowStyle}
      pressedStyle={styles.pressed}
    >
      {content}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    minHeight: t.sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingVertical: t.space.sm,
  },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  pressed: { opacity: 0.6 },
  selected: { backgroundColor: t.colors.rowSelected },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  titleText: { flexShrink: 1 },
  titleRight: { flexShrink: 0 },
  meta: { flexShrink: 0, maxWidth: '45%' },
  // A box of its own: a chip aligns itself to the start of its row and would stand at the top of a tall one.
  right: { flexShrink: 1 },
  disabled: { opacity: 0.5 },
}));
