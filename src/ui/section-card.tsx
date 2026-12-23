import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';

import { Card, type CardProps } from './card';
import { Text } from './text';

export type SectionCardProps = {
  title: string;
  /** Explanation under the title. It is a hint: pass it only when hints are switched on. */
  description?: string;
  /** Right-aligned node on the title row (button, link, chip). */
  action?: ReactNode;
  /** Props of the card (variant, padding…). */
  card?: Omit<CardProps, 'children'>;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/**
 * A card with its title inside, as the first line (98 §3.2): 17 / 20, sentence case, with an optional hint under it and an
 * action at its right. Nothing stands above a card (owner 23.12.2026). For rows use `ListCard` + `ListCardTitle`.
 */
export function SectionCard({ title, description, action, card, style, children }: SectionCardProps) {
  const styles = useStyles();
  // A card of rows (`padded: false`) leaves the padding to its content: the title brings its own.
  const flush = card?.padded === false;
  return (
    <Card {...card} style={[card?.style, style]}>
      <View style={[styles.header, flush ? styles.padded : null]}>
        <View style={styles.titles}>
          <Text variant="sectionTitle" accessibilityRole="header">
            {title}
          </Text>
          {description ? (
            <Text variant="small" color="textMuted">
              {description}
            </Text>
          ) : null}
        </View>
        {action}
      </View>
      {children}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md, paddingBottom: t.space.md },
  padded: { paddingHorizontal: t.space.card, paddingTop: t.space.card, paddingBottom: t.space.xxs },
  titles: { flex: 1, minWidth: 0, gap: t.space.xxxs },
}));
