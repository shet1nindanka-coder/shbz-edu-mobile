import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import type { ScoreRow } from '@/domain/exam-scores';
import { makeStyles, useTheme } from '@/theme';
import { Icon, Text, widthForText } from '@/ui';

export type ScoreScaleGridProps = {
  rows: readonly ScoreRow[];
  /** Raw score whose chip gets the accent border (the pass threshold). */
  highlightPrimary: number;
  /** Said after the framed chip's figures: what the frame means (the threshold line). */
  highlightLabel?: string;
};

/** What «30 → 100» takes with its chip. */
const COLUMN_WIDTH = 103;
const MIN_COLUMNS = 2;
const MAX_COLUMNS = 5;

/** As many columns as the grid itself has room for: the table of 32 marks is seen whole on an iPad on its side, and was two screens long there. */
export function scaleColumns(width: number, fontScale: number): number {
  return Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, Math.floor(width / widthForText(COLUMN_WIDTH, fontScale))));
}

function chunk<T>(list: readonly T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < list.length; index += size) rows.push(list.slice(index, index + size));
  return rows;
}

/**
 * «Первичные → тестовые»: a grid of `{raw} → {scaled}` chips (02 S5). The arrows of a column stand one under another: both figures are set
 * to the arrow, which stands in the middle of its chip.
 */
export function ScoreScaleGrid({ rows, highlightPrimary, highlightLabel }: ScoreScaleGridProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const [width, setWidth] = useState<number | null>(null);
  // Until it is measured: the card of a phone, one of the two panels of a tablet. The rows are not dealt anew before his eyes.
  const { gutter, card, lg } = theme.space;
  const page = window.width - 2 * gutter;
  const columns = scaleColumns(width ?? (theme.tablet ? (page - lg) / 2 : page) - 2 * card, window.fontScale);
  return (
    <View onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))} style={styles.grid} testID="exam-scale-grid">
      {chunk(rows, columns).map((line) => (
        <View key={line[0]?.primary} style={styles.line}>
          {line.map((row) => (
            <View
              key={row.primary}
              accessible
              accessibilityLabel={
                row.primary === highlightPrimary && highlightLabel ? `${row.primary} → ${row.secondary}. ${highlightLabel}` : `${row.primary} → ${row.secondary}`
              }
              style={[styles.chip, row.primary === highlightPrimary ? styles.highlight : null]}
              testID={`exam-scale-${row.primary}`}
            >
              <Text variant="bodyBold" tabular align="right" style={styles.figure}>
                {row.primary}
              </Text>
              <Icon name="forward" size={16} color="textMuted" />
              <Text variant="smallStrong" color="textMuted" tabular style={styles.figure}>
                {row.secondary}
              </Text>
            </View>
          ))}
          {/* Fillers keep the chips of an incomplete last line on the column grid. */}
          {Array.from({ length: columns - line.length }, (_, index) => (
            <View key={`filler-${index}`} style={styles.filler} />
          ))}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  grid: { gap: t.space.sm },
  line: { flexDirection: 'row', gap: t.space.sm },
  chip: {
    flex: 1,
    minHeight: t.sizes.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xxs,
    paddingHorizontal: t.space.xxs,
    paddingVertical: t.space.md,
    borderRadius: t.radii.lg,
    borderWidth: t.borders.interactive,
    borderColor: 'transparent',
    backgroundColor: t.colors.softBg,
  },
  figure: { flex: 1 },
  // The pass threshold: an ink outline, not a colour of its own.
  highlight: { borderColor: t.colors.textStrong },
  // The chip's own padding and border: the free width is shared after them, and an empty box without them got less of it.
  filler: { flex: 1, paddingHorizontal: t.space.xxs, borderWidth: t.borders.interactive, borderColor: 'transparent' },
}));
