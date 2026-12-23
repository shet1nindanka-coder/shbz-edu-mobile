import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { accessibilityLabelOf, BottomSheet, Divider, Icon, PressableScale, Text, markNoEnter, type IconName } from '@/ui';

export type SheetAction = {
  key: string;
  label: string;
  icon: IconName;
  /** `danger` — a destructive action (it still asks for confirmation in a dialog); the owner lists it last. */
  tone?: 'default' | 'danger';
  disabled?: boolean;
  /**
   * With `disabled`: why the action is not available now («Удалить может только Анна Петрова»), under its
   * label. An unavailable action is shown with its reason, not left out (owner 22.12.2026).
   */
  reason?: string;
  onPress: () => void;
};

export type ActionSheetProps = {
  visible: boolean;
  title: string;
  actions: readonly SheetAction[];
  onClose: () => void;
  /** A line under the actions (e.g. why an expected action is missing); usually a `<Hint>`. */
  note?: ReactNode;
  testID?: string;
};

/**
 * The "⋯" menu of a lesson / draft: the site's row of secondary buttons (handout, answers, assign
 * homework, delete) as a bottom sheet of 48 pt rows (docs/spec/05-teacher-lessons-plans.md §1.1, §1.3
 * "Phone translation"). Deletion stands last, under a line the sheet draws itself (95-sync-shell §2.11). Choosing a row closes the sheet; the action runs only after the sheet has left
 * the tree. An action usually opens the next modal (a confirmation dialog), and two modals must never
 * overlap: on iOS a `Modal` that is asked to appear while another one is still presented (this sheet
 * during its exit animation) is refused by UIKit and never shown, so "Delete" would do nothing.
 */
export function ActionSheet({ visible, title, actions, onClose, note, testID }: ActionSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const firstDanger = actions.findIndex((action) => action.tone === 'danger');
  /** The row that was chosen; it runs when the exit animation has ended. */
  const chosen = useRef<SheetAction | null>(null);
  const runTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (runTimer.current) clearTimeout(runTimer.current);
    },
    [],
  );

  const runChosen = () => {
    const action = chosen.current;
    chosen.current = null;
    if (!action) return;
    // One tick later: the commit that removes this sheet's modal is finished before the action can ask
    // for the next one.
    runTimer.current = setTimeout(() => {
      runTimer.current = null;
      action.onPress();
    }, 0);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} onClosed={runChosen} closeLabel={m.common.actions.close} title={title} testID={testID}>
      <View accessibilityRole="menu" style={styles.list}>
        {actions.map((action, index) => {
          const danger = action.tone === 'danger';
          const tint = danger ? theme.colors.dangerText : theme.colors.textStrong;
          const reason = action.disabled ? action.reason : undefined;
          // Only the action itself is dimmed: its reason has to be read.
          const dimmed = action.disabled ? styles.disabled : null;
          return (
            <Fragment key={action.key}>
              {/* The site's `ActionMenuSeparator`: «Удалить» never stands right next to «Скачать PDF». */}
              {index === firstDanger && index > 0 ? <Divider inset={theme.space.md} style={styles.separator} /> : null}
              <PressableScale
                accessibilityRole="menuitem"
                accessibilityLabel={accessibilityLabelOf([action.label, reason], '. ')}
                accessibilityState={{ disabled: Boolean(action.disabled) }}
                disabled={action.disabled}
                scaleTo={1}
                onPress={() => {
                  chosen.current = action;
                  onClose();
                }}
                testID={testID ? `${testID}-${action.key}` : undefined}
                style={[styles.row, reason ? styles.rowWithReason : null]}
                pressedStyle={styles.pressed}
              >
                <View style={dimmed}>
                  <Icon name={action.icon} size={20} tint={tint} />
                </View>
                <View style={styles.texts}>
                  <Text variant="bodyStrong" numberOfLines={2} style={[{ color: tint }, dimmed]}>
                    {action.label}
                  </Text>
                  {reason ? (
                    <Text variant="caption" color="textMuted">
                      {reason}
                    </Text>
                  ) : null}
                </View>
              </PressableScale>
            </Fragment>
          );
        })}
      </View>
      {note}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  list: { gap: t.space.xxs, paddingBottom: t.space.sm },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingHorizontal: t.space.md,
    borderRadius: t.radii.md,
  },
  rowWithReason: { paddingVertical: t.space.sm },
  // The sheet is glass, not a white card: the stronger of the two line colours.
  separator: { marginVertical: t.space.xxs, backgroundColor: t.colors.line2 },
  pressed: { backgroundColor: t.colors.softBg },
  disabled: { opacity: 0.5 },
  texts: { flex: 1, minWidth: 0 },
}));

// A sheet lives in its own window: the page entrance leaves it alone.
markNoEnter(ActionSheet);
