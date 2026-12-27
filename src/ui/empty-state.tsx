import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';

import { Card, useInsideSurface } from './card';
import { Enter } from './enter';
import { Icon, type IconName } from './icon';
import { Text } from './text';

export type EmptyStateProps = {
  /**
   * One line. A place that has never had anything says what will be here («Здесь будут ваши ученики»), one that is empty only now
   * says so («Твоих занятий впереди нет»).
   */
  title: string;
  /**
   * The glyph (24) of a page that is nothing but its state: a closed board (`pen`), a call that is not on (`video`). It stands in the
   * middle of its card, and so do the words under it. An empty place of a page that has other things has no glyph.
   */
  icon?: IconName;
  /** A second muted line: only a hint, so the caller asks the "hints" preference (design doc §1a). */
  hint?: string;
  /**
   * The one button that fills the place, at its own width. The main button of the page in the header right above («Составить», «Добавить»,
   * «Новое ДЗ») is not repeated here; an empty result of a filter has «Сбросить».
   */
  action?: ReactNode;
  /**
   * `panel` — a card with a title (17 / 20; a dashed soft panel when it sits inside a card); the default.
   * `plain` — a muted line in a card, a sheet or a panel of a tablet that is there already.
   */
  variant?: 'panel' | 'plain';
  /**
   * `plain` alone: the side padding, as of the rows that would stand here (`ListRow`). None by default — the container has its own;
   * one without (`<Panel padded={false}>`) passes `theme.space.card`.
   */
  inset?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * An empty place. It has one voice in the whole app: at the left edge, where every title and row of the app stands, one line and one
 * button (eleven test people, round 8: two empty pages of one pupil, the one in the middle and the other at the left, read as two apps). It
 * enters with the 260 ms item animation, as on the site.
 */
export function EmptyState({ title, icon, hint, action, variant = 'panel', inset = 0, testID, style }: EmptyStateProps) {
  const styles = useStyles();
  const nested = useInsideSurface();
  if (variant === 'plain') {
    return (
      <View testID={testID} style={[styles.plain, { paddingHorizontal: inset }, style]}>
        <Text variant="small" color="textMuted">
          {title}
        </Text>
        {hint ? <Text variant="caption">{hint}</Text> : null}
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
    );
  }
  const align = icon ? 'center' : undefined;
  return (
    <Enter duration={260} style={style}>
      <Card dashed={nested} padded={!icon} style={icon ? styles.page : undefined}>
        <View testID={testID} style={[styles.content, icon ? styles.centred : null]}>
          {icon ? <Icon name={icon} size={24} color="textMuted" /> : null}
          <Text variant="emptyTitle" align={align}>
            {title}
          </Text>
          {hint ? (
            <Text variant="small" color="textMuted" align={align}>
              {hint}
            </Text>
          ) : null}
          {action ? <View style={styles.action}>{action}</View> : null}
        </View>
      </Card>
    </Enter>
  );
}

const useStyles = makeStyles((t) => ({
  page: { alignSelf: 'stretch', paddingVertical: t.space.xxl, paddingHorizontal: t.space.xl },
  content: { alignItems: 'flex-start', gap: t.space.xxs },
  centred: { alignItems: 'center', gap: t.space.sm },
  // 12 above the button with the gap of the texts; a wide one may take the whole row.
  action: { marginTop: t.space.sm, maxWidth: '100%' },
  plain: { alignItems: 'flex-start', gap: t.space.xxs, paddingVertical: t.space.sm },
}));
