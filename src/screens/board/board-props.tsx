// The properties island above the tools (the site's `.wb-props`): shape kinds for the shape tool, the pen or
// marker colours, then the widths (a dot of the stroke's size). On a phone it wraps into rows.
import { View } from 'react-native';

import {
  WHITEBOARD_HIGHLIGHTER_COLORS,
  WHITEBOARD_HIGHLIGHTER_WIDTHS,
  WHITEBOARD_PEN_COLORS,
  WHITEBOARD_PEN_WIDTHS,
} from '@/domain/whiteboard';
import { SHAPE_KINDS, type ShapeKind } from '@/domain/whiteboard-select';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import type { IconName } from '@/ui';

import { BoardDivider, BoardIsland, BoardSwatch, BoardToolButton } from './board-controls';
import type { PenPrefs } from './board-logic';
import type { BoardTool } from './board-pointer';

export const SHAPE_ICONS: Record<ShapeKind, IconName> = {
  rect: 'square',
  ellipse: 'circle',
  diamond: 'diamond',
  triangle: 'triangle',
  line: 'line',
  arrow: 'arrowUpRight',
};

export const PEN_COLOR_NAMES = ['black', 'blue', 'red', 'green', 'orange', 'purple'] as const;
export const HIGHLIGHTER_COLOR_NAMES = ['yellow', 'lime', 'pink', 'sky'] as const;

export type BoardPropsProps = {
  tool: BoardTool;
  shapeKind: ShapeKind;
  onShapeKind: (kind: ShapeKind) => void;
  prefs: PenPrefs;
  onPrefs: (patch: Partial<PenPrefs>) => void;
  /** A phone: the island wraps into rows within this width. */
  maxWidth?: number;
};

/** Whether the tool has properties to show (null — the island is hidden). */
export function hasBoardProps(tool: BoardTool): boolean {
  return tool === 'pen' || tool === 'shape' || tool === 'highlighter';
}

const useStyles = makeStyles((t) => ({ group: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxxs } }));

export function BoardProps({ tool, shapeKind, onShapeKind, prefs, onPrefs, maxWidth }: BoardPropsProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.whiteboard;
  if (!hasBoardProps(tool)) return null;
  const marker = tool === 'highlighter';
  const colors = marker
    ? WHITEBOARD_HIGHLIGHTER_COLORS.map((color, index) => ({ color, name: t.colorNames[HIGHLIGHTER_COLOR_NAMES[index]] }))
    : WHITEBOARD_PEN_COLORS.map((color, index) => ({ color, name: t.colorNames[PEN_COLOR_NAMES[index]] }));
  const widths: readonly number[] = marker ? WHITEBOARD_HIGHLIGHTER_WIDTHS : WHITEBOARD_PEN_WIDTHS;
  const currentColor = marker ? prefs.highlighterColor : prefs.penColor;
  const currentWidth = marker ? prefs.highlighterWidth : prefs.penWidth;
  const wrap = maxWidth !== undefined;
  // Each group stays one row; on a phone the island wraps the groups (shape kinds, then colours and widths).
  return (
    <BoardIsland wrap={wrap} style={wrap ? { maxWidth } : null}>
      {tool === 'shape' ? (
        <View style={styles.group}>
          {SHAPE_KINDS.map((kind) => (
            <BoardToolButton key={kind} icon={SHAPE_ICONS[kind]} label={t.shapes[kind]} selected={shapeKind === kind} onPress={() => onShapeKind(kind)} />
          ))}
        </View>
      ) : null}
      {tool === 'shape' && !wrap ? <BoardDivider /> : null}
      <View style={styles.group}>
        {colors.map(({ color, name }) => (
          <BoardSwatch
            key={color}
            color={color}
            label={format(t.color, { name })}
            selected={currentColor === color}
            onPress={() => onPrefs(marker ? { highlighterColor: color } : { penColor: color })}
          />
        ))}
      </View>
      {wrap ? null : <BoardDivider />}
      <View style={styles.group}>
        {widths.map((width, index) => (
          <BoardSwatch
            key={width}
            color={currentColor}
            dot={6 + index * 5}
            opacity={marker ? 0.6 : 1}
            label={format(t.width, { n: index + 1 })}
            selected={currentWidth === width}
            onPress={() => onPrefs(marker ? { highlighterWidth: width } : { penWidth: width })}
          />
        ))}
      </View>
    </BoardIsland>
  );
}
