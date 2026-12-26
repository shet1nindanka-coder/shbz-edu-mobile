// The selection bar (93-sync-whiteboard §3.8.7, the site's `.wb-selection-bar`): «Выбрано: n» — [MOBILE] or whose it is, for a leader who
// has taken what one student has drawn: «Софья О. · 3» — recolour
// swatches (pen colours; not for pictures), smaller ×0.8, bigger ×1.25, duplicate, delete.
// A glass control island; on a phone it wraps into rows between its groups (the colours, the actions), so
// «−» and «+» stay together.
import { View } from 'react-native';

import { WHITEBOARD_PEN_COLORS } from '@/domain/whiteboard';
import { presenceLabel } from '@/domain/whiteboard-select';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { BoardDivider, BoardIsland, BoardSwatch, BoardToolButton } from './board-controls';
import { PEN_COLOR_NAMES } from './board-props';

export type BoardSelectionBarProps = {
  count: number;
  /** All of it is of one person, and not of the viewer himself. */
  author: string | null;
  /** Some selected item can take a colour (not only pictures). */
  recolor: boolean;
  onRecolor: (color: string) => void;
  /** Something selected may be changed by the viewer. */
  editable: boolean;
  canDuplicate: boolean;
  onSmaller: () => void;
  onBigger: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  maxWidth?: number;
};

const useStyles = makeStyles((t) => ({
  count: { paddingHorizontal: t.space.xxs },
  group: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxxs },
}));

export function BoardSelectionBar(props: BoardSelectionBarProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.whiteboard;
  const wrap = props.maxWidth !== undefined;
  return (
    <BoardIsland wrap={wrap} style={wrap ? { maxWidth: props.maxWidth } : null}>
      <Text
        variant="captionStrong"
        color={props.author ? 'textStrong' : 'textMuted'}
        tabular
        style={styles.count}
        accessibilityLabel={props.author ? `${props.author}. ${format(t.selected, { n: props.count })}` : undefined}
        testID="board-selected"
      >
        {props.author ? (props.count > 1 ? `${presenceLabel(props.author)} · ${props.count}` : presenceLabel(props.author)) : format(t.selected, { n: props.count })}
      </Text>
      {props.recolor ? (
        <View style={styles.group}>
          {WHITEBOARD_PEN_COLORS.map((color, index) => (
            <BoardSwatch
              key={color}
              color={color}
              dot={16}
              selected={false}
              label={format(t.color, { name: t.colorNames[PEN_COLOR_NAMES[index]] })}
              onPress={() => props.onRecolor(color)}
            />
          ))}
        </View>
      ) : null}
      {wrap ? null : <BoardDivider />}
      <View style={styles.group}>
        <BoardToolButton icon="minus" label={t.selection.smaller} disabled={!props.editable} onPress={props.onSmaller} />
        <BoardToolButton icon="plus" label={t.selection.bigger} disabled={!props.editable} onPress={props.onBigger} />
        <BoardToolButton icon="copy" label={t.duplicate} disabled={!props.canDuplicate} onPress={props.onDuplicate} />
        <BoardToolButton icon="trash" label={t.selection.delete} disabled={!props.editable} onPress={props.onDelete} />
      </View>
    </BoardIsland>
  );
}
