import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';

import { BottomSheet } from './bottom-sheet';
import { Button, type ButtonVariant } from './button';
import { Text } from './text';
import { markNoEnter } from './internal/no-enter';

export type DialogProps = {
  visible: boolean;
  title: string;
  /** Always explain the consequences. */
  description?: string;
  /** Extra content under the description: a list, a consent checkbox. */
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** Label of the confirm button while `pending` ("Удаляем…"). */
  pendingLabel?: string;
  /** The action is running: confirm shows the spinner and every way of closing is blocked. */
  pending?: boolean;
  /** Blocks confirm until e.g. a consent checkbox is ticked. */
  confirmDisabled?: boolean;
  /**
   * `danger` — it deletes: a solid red confirm (default); `neutral` — it cannot be undone at a tap but deletes nothing
   * (step down from a lesson, give up a place, finish a lesson): the dark button of an action with consequences; `default` —
   * the main action itself (send, save): the primary one.
   */
  tone?: 'danger' | 'neutral' | 'default';
  onConfirm: () => void;
  onCancel: () => void;
  /** Accessible name of the backdrop; defaults to `cancelLabel`. */
  closeLabel?: string;
  /** After the exit animation, one tick after its modal is removed: open the next sheet only from here (two modals never overlap on iOS). */
  onClosed?: () => void;
  testID?: string;
};

const CONFIRM_VARIANT = { danger: 'dangerSolid', neutral: 'dark', default: 'primary' } as const satisfies Record<NonNullable<DialogProps['tone']>, ButtonVariant>;

/** The second tap of a double tap on the button that opened the dialog lands on its backdrop (the site's `DOUBLE_CLICK_MS`). */
const DOUBLE_TAP_MS = 400;

/**
 * Confirmation dialog (`ConfirmDialog`). On a phone it is a bottom sheet: title, explanation,
 * then Cancel (outline) and the confirm action. Backdrop, back button and drag cancel it — unless pending;
 * the backdrop only after 400 ms, so a double tap on the opening button does not close it again.
 */
export function Dialog({
  visible,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  pending = false,
  confirmDisabled = false,
  tone = 'danger',
  onConfirm,
  onCancel,
  closeLabel,
  onClosed,
  testID,
}: DialogProps) {
  const styles = useStyles();
  return (
    <BottomSheet
      visible={visible}
      onClose={onCancel}
      closeLabel={closeLabel ?? cancelLabel}
      dismissible={!pending}
      scrimGuardMs={DOUBLE_TAP_MS}
      showClose={false}
      onClosed={onClosed}
      testID={testID}
    >
      <View style={styles.content} accessibilityRole="alert">
        <Text variant="dialogTitle" accessibilityRole="header">
          {title}
        </Text>
        {description ? (
          <Text variant="small" color="label" style={styles.description}>
            {description}
          </Text>
        ) : null}
        {children}
      </View>
      <View style={styles.actions}>
        <Button label={cancelLabel} variant="outline" disabled={pending} onPress={onCancel} style={styles.action} />
        <Button
          label={pending && pendingLabel ? pendingLabel : confirmLabel}
          variant={CONFIRM_VARIANT[tone]}
          loading={pending}
          disabled={confirmDisabled}
          onPress={onConfirm}
          style={styles.action}
        />
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.sm, paddingTop: t.space.xxs },
  description: {},
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md, marginTop: t.space.lg },
  action: { flexGrow: 1, flexBasis: 120 },
}));

// A dialog lives in its own window: the page entrance leaves it alone.
markNoEnter(Dialog);
