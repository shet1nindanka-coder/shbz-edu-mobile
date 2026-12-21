// The text sheet of the whiteboard (93-sync-whiteboard §3.8.8, the site's `WhiteboardTextDialog`): the text
// (up to 3000), six colours, four sizes («A» in that size), a fixed-height preview drawn exactly like the
// board (white, the item's colour and size), «Отмена» / «Готово». An empty text creates nothing.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { BoardMathText } from '@/components/math';
import { WHITEBOARD_MAX_TEXT_LENGTH, WHITEBOARD_PEN_COLORS, WHITEBOARD_TEXT_SIZES } from '@/domain/whiteboard';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, Text, TextArea } from '@/ui';

import { BoardSwatch, BoardToolButton } from './board-controls';
import { BOARD_CARD_EDGE, BOARD_SHEET } from './board-palette';
import { PEN_COLOR_NAMES } from './board-props';

/** The «A» of each size grows as on the site (`10 + size / 4`), on the app's type scale: 13 · 15 · 17 · 20. */
const SIZE_GLYPHS = ['captionBold', 'bodyBold', 'cardTitle', 'miniStat'] as const;

export type BoardTextValue = { text: string; color: string; size: number };

const useStyles = makeStyles((t) => ({
  // The fixed preview is the last thing above the footer: it keeps a gap to the footer's line.
  body: { gap: t.space.md, paddingBottom: t.space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.xxs },
  preview: {
    height: t.sizes.textareaMin + t.space.xxl,
    borderRadius: t.radii.md,
    borderWidth: t.borders.hairline,
    borderColor: BOARD_CARD_EDGE,
    backgroundColor: BOARD_SHEET,
  },
  previewContent: { padding: t.space.md },
  footer: { flexDirection: 'row', gap: t.space.xs, justifyContent: 'flex-end' },
}));

function BoardTextForm({ title, initial, onCancel, onDone }: { title: string; initial: BoardTextValue; onCancel: () => void; onDone: (value: BoardTextValue) => void }) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard;
  const [text, setText] = useState(initial.text);
  const [color, setColor] = useState(initial.color);
  const [size, setSize] = useState(initial.size);
  return (
    <BottomSheet
      visible
      onClose={onCancel}
      closeLabel={m.common.actions.close}
      title={title}
      footer={
        <View style={styles.footer}>
          <Button label={t.textDialog.cancel} variant="outline" onPress={onCancel} />
          <Button label={t.textDialog.done} variant="dark" leftIcon="check" disabled={!text.trim()} onPress={() => onDone({ text, color, size })} />
        </View>
      }
    >
      <View style={styles.body}>
        <TextArea
          value={text}
          onChangeText={setText}
          placeholder={t.textDialog.placeholder}
          accessibilityLabel={t.textDialog.placeholder}
          maxLength={WHITEBOARD_MAX_TEXT_LENGTH}
          autoFocus
        />
        <View style={styles.row} accessibilityLabel={t.textDialog.color}>
          {WHITEBOARD_PEN_COLORS.map((value, index) => (
            <BoardSwatch
              key={value}
              color={value}
              selected={color === value}
              label={format(t.color, { name: t.colorNames[PEN_COLOR_NAMES[index]] })}
              onPress={() => setColor(value)}
            />
          ))}
        </View>
        <View style={styles.row} accessibilityLabel={t.textDialog.size}>
          {WHITEBOARD_TEXT_SIZES.map((value, index) => (
            <BoardToolButton key={value} label={format(m.board.a11y.textSize, { n: index + 1 })} selected={size === value} onPress={() => setSize(value)}>
              <Text variant={SIZE_GLYPHS[index] ?? 'bodyBold'} color={size === value ? 'pageBg' : 'textStrong'}>
                A
              </Text>
            </BoardToolButton>
          ))}
        </View>
        {/* The preview's place is taken at once: the sheet does not grow and «Готово» stays under the finger. */}
        <View style={styles.preview} accessibilityLabel={t.textDialog.preview}>
          <ScrollView contentContainerStyle={styles.previewContent}>
            {text.trim() ? <BoardMathText text={text} color={color} fontSize={Math.min(size, 32)} /> : null}
          </ScrollView>
        </View>
      </View>
    </BottomSheet>
  );
}

export function BoardTextSheet({
  state,
  onCancel,
  onDone,
}: {
  /** null — closed; the key keeps one form per opened item. */
  state: { key: string; title: string; initial: BoardTextValue } | null;
  onCancel: () => void;
  onDone: (value: BoardTextValue) => void;
}) {
  if (!state) return null;
  return <BoardTextForm key={state.key} title={state.title} initial={state.initial} onCancel={onCancel} onDone={onDone} />;
}
