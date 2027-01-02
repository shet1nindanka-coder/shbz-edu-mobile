import { Children, cloneElement, isValidElement, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Card, useInsideSurface } from './card';
import { ListRow, type ListRowProps } from './list-row';
import { Text } from './text';

export type ListCardProps = {
  children?: ReactNode;
  /**
   * Name of a list without a visible title («Черновики ДЗ»), for a screen reader. Never with `accessible`: the rows
   * stay reachable. iOS does not read a container's label, so every row's own label is complete without it (98 R4).
   */
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A card of rows (`.card.pad-l`): the rows bring the horizontal padding, the card adds 4 above and below
 * (8 on a tablet), and the hairline under the last row is dropped — lines only separate rows.
 *
 * Nothing names it from above (98 O1): a list that needs a caption has a `ListCardTitle` inside, as its first line.
 *
 * Inside a card, a panel or a sheet the rows lie flat: a card in a card would be a third floor (page →
 * card → panel, nothing deeper). Give such rows `inset={useRowInset()}` when their container is padded.
 */
export function ListCard({ children, accessibilityLabel, testID, style }: ListCardProps) {
  const styles = useStyles();
  const items = Children.toArray(children);
  let first = -1;
  let last = -1;
  items.forEach((item, index) => {
    if (!isValidElement(item)) return;
    if (first < 0) first = index;
    last = index;
  });
  const inside = useInsideSurface();
  const theme = useTheme();
  const rows = items.map((item, index) => {
    if (index === last && isValidElement<ListRowProps>(item) && item.type === ListRow) return cloneElement(item, { divider: false });
    if (isValidElement<ListCardTitleProps>(item) && item.type === ListCardTitle) {
      // The list knows where it stands; the title inside it sees only that it is in a card and would lie flat on the card's edge.
      return cloneElement(item, { first: item.props.first ?? index === first, inset: item.props.inset ?? (inside ? 0 : theme.space.card) });
    }
    return item;
  });
  if (inside) {
    return (
      <View accessibilityLabel={accessibilityLabel} testID={testID} style={style}>
        {rows}
      </View>
    );
  }
  return (
    <Card padded={false} accessibilityLabel={accessibilityLabel} testID={testID} style={[styles.card, style]}>
      {rows}
    </Card>
  );
}

export type ListCardTitleProps = {
  children: string;
  /** The first line of the card. `ListCard` finds it by its place; a virtualised list says it itself. */
  first?: boolean;
  /** Horizontal padding, as of the rows under it. `ListCard` knows it; elsewhere the default is `useRowInset()`, else the card padding. */
  inset?: number;
  /** One mark at the right edge: a button, a chip, the time of a snapshot. Never a count, but for «Мой прогресс» (below). */
  right?: ReactNode;
  testID?: string;
};

/**
 * The title of a card of rows, or of one of its equal parts («Мои занятия», «Можно записаться») — INSIDE the card, on the
 * left edge of its rows (98 §3.2). It has no count: what is on the screen is not counted. The one exception is «засчитано 10» of the
 * student's «Мой прогресс», the sum of its column, which is not on the screen (owner 02.01.2027, 102 · 7.16); no other title takes it for a
 * leave. The row before a second title keeps its hairline. A part that is subordinate to a title above it in the same surface is a `SectionCaption`.
 */
export function ListCardTitle({ children, first = false, inset, right, testID }: ListCardTitleProps) {
  const theme = useTheme();
  const styles = useStyles();
  const rowInset = useRowInset();
  const side = inset ?? rowInset ?? theme.space.card;
  // The card adds a little above its rows (`ListCard`, a panel of rows): the title stands `space.card` under the edge. Flat
  // on the padding of its surface it is the first line there already.
  const top = !first ? theme.space.lg : side === 0 ? 0 : theme.space.card - (theme.tablet ? theme.space.sm : theme.space.xxs);
  return (
    <View style={[styles.title, { paddingHorizontal: side, paddingTop: top }]}>
      <Text variant="sectionTitle" accessibilityRole="header" testID={testID} style={styles.titleText}>
        {children}
      </Text>
      {right}
    </View>
  );
}

/**
 * `inset` of a `ListRow` whose list may sit on the page or inside a padded panel / sheet: the card padding
 * on the page (the default), none inside a surface that already pads its content.
 */
export function useRowInset(): number | undefined {
  return useInsideSurface() ? 0 : undefined;
}

const useStyles = makeStyles((t) => ({
  card: { paddingVertical: t.tablet ? t.space.sm : t.space.xxs },
  title: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md, paddingBottom: t.space.xxs },
  titleText: { flexShrink: 1 },
}));
