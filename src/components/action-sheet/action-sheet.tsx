import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, markNoEnter, type IconName } from '@/ui';

import { SheetActionRow, SheetActionSeparator } from './sheet-action-row';

export type SheetAction = {
  key: string;
  label: string;
  /** Left out for all rows of a list of places («Разделы» of a document), never for one of them. */
  icon?: IconName;
  /** `danger` — a destructive action (it still asks for confirmation in a dialog); the owner lists it last. */
  tone?: 'default' | 'danger';
  /** An unavailable action is shown with its cause, not left out (owner 22.12.2026) — one of the two below, each in one line. */
  disabled?: boolean;
  /**
   * With `disabled`: a cause that names the action itself («Удалить может только Анна Петрова», «PDF доски нет»). It stands IN
   * PLACE of the label (99 R13); the label is still spoken before it.
   */
  disabledLabel?: string;
  /** With `disabled`: a cause that does not name the action («Пока в наборе нет номеров», «Повторить через 12 с»), under its label. */
  reason?: string;
  onPress: () => void;
};

export type ActionSheetProps = {
  visible: boolean;
  title: string;
  /** What the menu is about, one small muted line under the title («№ 204 · до среды»): read together with the title. */
  subtitle?: string;
  actions: readonly SheetAction[];
  onClose: () => void;
  /** Where the card of a tablet stands (`BottomSheet`): `bottom` for a menu that the button at the bottom edge opens. */
  place?: 'center' | 'bottom';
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
export function ActionSheet({ visible, title, subtitle, actions, onClose, place, note, testID }: ActionSheetProps) {
  const styles = useStyles();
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
    <BottomSheet visible={visible} onClose={onClose} onClosed={runChosen} closeLabel={m.common.actions.close} title={title} subtitle={subtitle} place={place} testID={testID}>
      <View accessibilityRole="menu" style={styles.list}>
        {actions.map((action, index) => (
          <Fragment key={action.key}>
            {index === firstDanger && index > 0 ? <SheetActionSeparator /> : null}
            <SheetActionRow
              label={action.label}
              icon={action.icon}
              tone={action.tone}
              disabled={action.disabled}
              disabledLabel={action.disabledLabel}
              reason={action.reason}
              onPress={() => {
                chosen.current = action;
                onClose();
              }}
              testID={testID ? `${testID}-${action.key}` : undefined}
            />
          </Fragment>
        ))}
      </View>
      {note}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  list: { gap: t.space.xxs, paddingBottom: t.space.sm },
}));

// A sheet lives in its own window: the page entrance leaves it alone.
markNoEnter(ActionSheet);
