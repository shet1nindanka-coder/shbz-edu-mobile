import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

import { Icon } from './icon';
import { PressableScale } from './internal/pressable-scale';
import { Text } from './text';

export type ScreenHeaderProps = {
  /** Screen title: 24 on a phone, 34 on a tablet. */
  title?: string;
  /** Replaces the title text (a logo). */
  titleNode?: ReactNode;
  /** One muted line under the title (13): «11А · осталось 52 минуты». */
  subtitle?: string;
  /**
   * The link above the title: «‹ Домашние задания» — where "back" leads. `accessibilityLabel` is what a
   * screen reader says («Вернуться назад»).
   */
  back?: { label: string; onPress: () => void; accessibilityLabel?: string };
  /**
   * Round buttons on the right: search, bell, avatar; «⋯» of a page. On a phone they stand at one place on every
   * screen, whatever the number of lines beside them: a second line of a title does not push them down.
   */
  actions?: ReactNode;
  /**
   * Screen controls that belong to the header: a segmented switch, the main button. On a tablet they sit in
   * the header row between the title and the round buttons; on a phone they take a row of their own under it.
   */
  aside?: ReactNode;
  /**
   * On a phone, give the title a row of its own under the round buttons: a section's page switch
   * («Дев-панель · Журнал · Статистика») needs the whole width, as on the site, or its pages stack into a
   * column beside the buttons. A tablet keeps one row.
   */
  titleOwnRow?: boolean;
  /** Pad the status-bar inset; default on. Switch off inside a sheet. */
  safeTop?: boolean;
  /** Horizontal gutter; default on. Switch off when the parent already pads. */
  padded?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * The header of every screen (`.hd`): the title on the left — with the "back" link above it on a pushed
 * screen — and the round glass buttons on the right. There is no bar: the header sits on the page, over
 * the glow, and scrolls with the content.
 */
export function ScreenHeader({
  title,
  titleNode,
  subtitle,
  back,
  actions,
  aside,
  titleOwnRow = false,
  safeTop = true,
  padded = true,
  testID,
  style,
}: ScreenHeaderProps) {
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const top = (safeTop ? insets.top : 0) + (theme.tablet ? theme.space.xl : theme.space.md);
  const below = titleOwnRow && !theme.tablet && Boolean(actions);
  const titles = (
    <View style={styles.titles}>
      {back ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={back.accessibilityLabel ?? back.label}
          onPress={back.onPress}
          scaleTo={1}
          hitSlop={{ top: 14, bottom: 8, left: 8, right: 16 }}
          pressedStyle={styles.pressed}
          testID={testID ? `${testID}-back` : undefined}
          style={styles.back}
        >
          <Icon name="chevronLeft" size={16} color="textMuted" />
          <Text variant="link" color="textMuted" numberOfLines={1} style={styles.backLabel}>
            {back.label}
          </Text>
        </PressableScale>
      ) : null}
      {titleNode ??
        (title ? (
          // Three lines: a phone shares the row with the round buttons and a tablet with the header's aside,
          // and a lesson or homework title («Домашнее задание 3 · Квадратные функции») must keep its topic.
          <Text variant="pageTitle" accessibilityRole="header" numberOfLines={3}>
            {title}
          </Text>
        ) : null)}
      {subtitle ? (
        // Three lines too: on a 360-point phone the topic of a lesson takes the third.
        <Text variant="small" color="textMuted" numberOfLines={3}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View
      testID={testID}
      style={[styles.header, padded ? styles.padded : null, { paddingTop: top }, style]}
    >
      {/* A title in a row of its own comes first in reading order; the reversed column draws the buttons above it. */}
      <View style={below ? styles.stacked : null}>
        {below ? titles : null}
        <View style={styles.row}>
          {below ? <View style={styles.titles} /> : titles}
          {theme.tablet && aside ? <View style={styles.asideInline}>{aside}</View> : null}
          {actions ? <View style={[styles.actions, theme.tablet ? null : styles.actionsFixed]}>{actions}</View> : null}
        </View>
      </View>
      {!theme.tablet && aside ? <View style={styles.asideBelow}>{aside}</View> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  header: { paddingBottom: t.space.block, gap: t.space.md },
  padded: { paddingHorizontal: t.space.gutter },
  stacked: { flexDirection: 'column-reverse', gap: t.space.xs },
  row: { minHeight: t.sizes.appBar, flexDirection: 'row', alignItems: 'flex-end', gap: t.tablet ? t.space.lg : t.space.md },
  titles: { flex: 1, minWidth: 0, gap: t.tablet ? t.space.xxs : t.space.xxxs },
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: t.space.xxs, maxWidth: '100%' },
  backLabel: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  actions: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  // Where a title of one line puts them: at the bottom of a row of the least height.
  actionsFixed: { alignSelf: 'flex-start', marginTop: t.sizes.appBar - t.sizes.minTouch },
  asideInline: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, flexShrink: 1 },
  asideBelow: { alignSelf: 'stretch' },
}));
