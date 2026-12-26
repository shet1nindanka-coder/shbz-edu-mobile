import { useEffect, useState } from 'react';
import { View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import {
  Enter,
  IconButton,
  Text,
  TextButton,
  accessibilityLabelOf,
  markNoEnter,
  setFloatingCardRoom,
  useDockInset,
  useFloatingWindow,
  usePinnedFooters,
  useStatusAnnouncement,
} from '@/ui';

import { toastPlace } from './place';

export type UndoToastProps = {
  /** What happened: «Убрали из избранных: Даша Белова». */
  text: string;
  /** A grey line under it that may change every second («Повторить можно через 45 секунд.»): it is not spoken. */
  note?: string;
  /** «Вернуть», «Повторить»; without it the card only says what happened. */
  undoLabel?: string;
  onUndo?: () => void;
  /** The action is on its way, or may not be asked for yet. */
  undoDisabled?: boolean;
  /** A round ✕ at the end: for a card that does not leave by itself, or says what went wrong. */
  onDismiss?: () => void;
  /** `error` — something was not done: the soft red of a `Notice`. White over the white rows it read as one more of them. */
  tone?: 'neutral' | 'error';
  /** It does not leave by itself: the page may be scrolled on by its height, or its last row and its button stay under the card. */
  stays?: boolean;
  testID?: string;
};

/**
 * The floating "done — Undo" card (a student taken off the favorites): above the dock and a pinned button, in the middle of a phone and
 * at the left of a tablet, beside the window of a running call or over it (`toastPlace`), never blocking them. It is a sibling of the
 * `Screen`, not a part of what scrolls. The owner decides how long it stays and removes it.
 */
export function UndoToast({ stays = false, ...card }: UndoToastProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const dock = useDockInset();
  const window = useFloatingWindow();
  const footers = usePinnedFooters();
  const { tablet, space } = theme;
  const { narrow, ...place } = toastPlace({
    window,
    screen: { width, height },
    // On a tablet it lies in the corner of the panel, a little off its edges: flush with them, it cut the round corner off.
    bottom: dock + (tablet ? space.lg : space.sm),
    gutter: space.gutter + (tablet ? space.md : 0),
    gap: theme.space.sm,
    footers,
    tablet,
  });
  const [cardHeight, setCardHeight] = useState(0);
  // Beside the window the page has its room already.
  const room = stays && !narrow ? cardHeight + theme.space.sm : 0;
  useEffect(() => setFloatingCardRoom(room), [room]);
  useEffect(() => () => setFloatingCardRoom(0), []);
  return (
    <View style={[styles.layer, tablet ? styles.layerLeft : null, place]} onLayout={stays ? (event) => setCardHeight(event.nativeEvent.layout.height) : undefined}>
      <Enter>
        <UndoCard {...card} narrow={narrow} style={theme.shadows.popover} />
      </Enter>
    </View>
  );
}

export type UndoCardProps = Omit<UndoToastProps, 'stays'> & { narrow?: boolean; style?: StyleProp<ViewStyle> };

/** The card itself, for a place in the flow of a page: one look for one message, floating on a phone and in the foot of a panel on a tablet. */
export function UndoCard({ text, note, undoLabel, onUndo, undoDisabled = false, onDismiss, tone = 'neutral', narrow = false, testID, style }: UndoCardProps) {
  const styles = useStyles();
  const { m } = useI18n();
  // Spoken by a call on both phones: iOS has no live regions, and TalkBack says nothing of a region that has only just come. The undo
  // action is part of it: the toast leaves on its own after a few seconds, and whoever does not see it must learn that it is there.
  useStatusAnnouncement(accessibilityLabelOf([text, undoLabel], '. '));
  return (
    <View
      accessibilityRole="alert"
      style={[styles.toast, tone === 'error' ? styles.error : null, onDismiss ? styles.closable : null, narrow ? styles.narrow : null, style]}
      testID={testID}
    >
      <View style={[styles.text, narrow ? null : styles.textBeside]}>
        <Text variant="smallStrong" color={tone === 'error' ? 'redText' : undefined}>
          {text}
        </Text>
        {note ? (
          <Text variant="caption" color="textMuted">
            {note}
          </Text>
        ) : null}
      </View>
      {(undoLabel && onUndo) || onDismiss ? (
        <View style={[styles.buttons, narrow ? styles.buttonsUnder : null]}>
          {undoLabel && onUndo ? (
            <TextButton label={undoLabel} disabled={undoDisabled} onPress={onUndo} testID={testID ? `${testID}-undo` : undefined} style={styles.undo} />
          ) : null}
          {onDismiss ? (
            <IconButton icon="close" variant="ghost" accessibilityLabel={m.common.actions.close} onPress={onDismiss} testID={testID ? `${testID}-close` : undefined} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  layer: { position: 'absolute', alignItems: 'center', pointerEvents: 'box-none' },
  layerLeft: { alignItems: 'flex-start' },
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
    borderColor: t.colors.line2,
    backgroundColor: t.colors.cardBg,
  },
  error: { backgroundColor: t.colors.redSoft, borderColor: t.colors.redText },
  // The ✕ is as high as the card: its own room is the padding on that side.
  closable: { paddingVertical: 0, paddingRight: 0, gap: t.space.xs },
  narrow: { flexDirection: 'column', alignItems: 'stretch', gap: 0, paddingLeft: t.space.md },
  text: { minWidth: 0, paddingVertical: t.space.xs },
  textBeside: { flexGrow: 1, flexShrink: 1 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  buttonsUnder: { justifyContent: 'space-between' },
  // A full-height touch target for the one action of the card.
  undo: { minHeight: t.sizes.minTouch, justifyContent: 'center' },
}));

// A floating layer animates itself and is positioned on the screen: the page entrance leaves it alone.
markNoEnter(UndoToast);
