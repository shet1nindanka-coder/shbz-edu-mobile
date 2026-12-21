// The selection bar (93-sync-whiteboard §3.8.7, the site's `.wb-selection-bar`): «Выбрано: n», recolour
// swatches (pen colours; not for pictures), edit (one text), smaller ×0.8, bigger ×1.25, duplicate, delete.
// A glass control island; on a phone it wraps into rows between its groups (the colours, the actions), so
// «−» and «+» stay together.
import { View } from 'react-native';

import { WHITEBOARD_PEN_COLORS } from '@/domain/whiteboard';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { BoardDivider, BoardIsland, BoardSwatch, BoardToolButton } from './board-controls';
import { PEN_COLOR_NAMES } from './board-props';

export type BoardSelectionBarProps = {
  count: number;
  /** Some selected item can take a colour (not only pictures). */
  recolor: boolean;
  onRecolor: (color: string) => void;
  /** One editable text is selected. */
  onEdit: (() => void) | null;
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
      <Text variant="captionStrong" color="textMuted" tabular style={styles.count}>
        {format(t.selected, { n: props.count })}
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
        {props.onEdit ? <BoardToolButton icon="type" label={t.selection.edit} onPress={props.onEdit} /> : null}
        <BoardToolButton icon="minus" label={t.selection.smaller} disabled={!props.editable} onPress={props.onSmaller} />
        <BoardToolButton icon="plus" label={t.selection.bigger} disabled={!props.editable} onPress={props.onBigger} />
        <BoardToolButton icon="copy" label={t.duplicate} disabled={!props.canDuplicate} onPress={props.onDuplicate} />
        <BoardToolButton icon="trash" label={t.selection.delete} disabled={!props.editable} onPress={props.onDelete} />
      </View>
    </BoardIsland>
  );
}
