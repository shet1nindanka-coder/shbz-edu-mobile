import type { ReactElement } from 'react';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { useTextScale } from '@/ui';

import type { LessonCallButtonProps } from './lesson-call-button.types';
import { useLessonCallButton } from './use-lesson-call-button';

export type LessonHeaderActionsInput = {
  /** «Доска», when the lesson's board is open. */
  board: ReactElement | null;
  /** The lesson's call; null while there is no lesson. */
  call: LessonCallButtonProps | null;
  /** The lesson's action of the moment. Drawn on a tablet only: a phone keeps it on the page. */
  trailing?: ReactElement | null;
  /** Height of the call button; give «Доска» the same one. Default `md` (44). */
  size?: 'sm' | 'md';
  testID?: string;
};

/**
 * The `aside` of a lesson's header, the same on the student's «Занятие» and on the lesson board (96 R2):
 * «Доска» · «Видеозвонок» (· a third action on a tablet). A hook, not a component: it answers null when there is
 * nothing to show, and the header then keeps no empty row.
 *
 * On a phone «Доска» takes its own width and the call button the rest («Видеозвонок с 17:25» does not fit into half a
 * row); with a large OS font they stand one under the other; one button alone fills the row. A tablet draws them
 * inline in their own widths.
 */
export function useLessonHeaderActions({
  board,
  call,
  trailing = null,
  size = 'md',
  testID,
}: LessonHeaderActionsInput): ReactElement | null {
  const styles = useStyles();
  const { tablet } = useTheme();
  const { large } = useTextScale();
  const callButton = useLessonCallButton(call, { size, beside: board !== null && !large });

  if (tablet) {
    if (!board && !callButton && !trailing) return null;
    return (
      <View testID={testID} style={[styles.row, styles.inline]}>
        {board}
        {callButton}
        {trailing}
      </View>
    );
  }
  if (!board && !callButton) return null;
  const side = board !== null && callButton !== null && !large;
  return (
    <View testID={testID} style={side ? styles.row : styles.column}>
      {board}
      {side ? <View style={styles.rest}>{callButton}</View> : callButton}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  inline: { flexShrink: 1 },
  column: { gap: t.space.sm },
  rest: { flex: 1, minWidth: 0 },
}));
