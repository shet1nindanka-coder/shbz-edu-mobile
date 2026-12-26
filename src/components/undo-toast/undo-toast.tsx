import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Enter, Text, TextButton, accessibilityLabelOf, markNoEnter, useAnnounce, useDockInset, useFloatingInset } from '@/ui';

export type UndoToastProps = {
  /** What happened: «Убрали из избранных: Даша Белова». */
  text: string;
  /** «Вернуть». */
  undoLabel: string;
  onUndo: () => void;
  testID?: string;
};

/**
 * The floating "done — Undo" card (a student taken off the favorites): bottom centre, above the list, the dock and the window
 * of a running call, never blocking them. It is a sibling of the `Screen`, not a part of what scrolls. The owner decides how
 * long it stays and removes it.
 */
export function UndoToast({ text, undoLabel, onUndo, testID }: UndoToastProps) {
  const styles = useStyles();
  const theme = useTheme();
  const room = useDockInset() + useFloatingInset();
  // iOS has no live regions. The undo action is part of the announcement: the toast leaves on its own
  // after a few seconds, and a VoiceOver user must learn that there is something to undo.
  useAnnounce(accessibilityLabelOf([text, undoLabel], '. '));
  return (
    <View style={[styles.layer, { bottom: theme.space.sm + room }]}>
      <Enter>
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, theme.shadows.card]} testID={testID}>
          <Text variant="smallStrong" style={styles.text}>
            {text}
          </Text>
          <TextButton label={undoLabel} onPress={onUndo} testID={testID ? `${testID}-undo` : undefined} style={styles.undo} />
        </View>
      </Enter>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  layer: { position: 'absolute', left: t.space.gutter, right: t.space.gutter, alignItems: 'center', pointerEvents: 'box-none' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    maxWidth: '100%',
    minHeight: t.sizes.minTouch,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: t.radii.md,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.cardBorder,
    backgroundColor: t.colors.cardBg,
  },
  text: { flexShrink: 1, minWidth: 0 },
  // A full-height touch target for the one action of the card.
  undo: { minHeight: t.sizes.minTouch, justifyContent: 'center' },
}));

// A floating layer animates itself and is positioned on the screen: the page entrance leaves it alone.
markNoEnter(UndoToast);
