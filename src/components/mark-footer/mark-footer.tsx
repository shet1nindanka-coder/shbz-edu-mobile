import type { ReactNode } from 'react';
import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Text, TextButton, useSheetWide } from '@/ui';

import { MarkMeaning } from './mark-meaning';

export type MarkFooterProps = {
  /** The marks of the number (`StatusOptionGroup`) with their own «Отметка снята · Вернуть» over them. */
  children: ReactNode;
  /** The word of the mark that gives a number back to the student: «не решено» in a homework, «не решил» on a lesson. */
  redo: string;
  /** The number is «с ошибками» now: what that means is said over the marks. */
  explained: boolean;
  /** The number to go on to; nothing — this was the last one, and the button is «Готово». */
  next?: string | null;
  onNext?: () => void;
  onDone: () => void;
  /** Why the last mark was not saved. The owner speaks it (`useStatusAnnouncement`): the same words may stand on his page too. */
  error?: string | null;
  /** «Повторить» beside it: that very mark once more. Without it he had to guess that the lit mark is to be pressed again. */
  retry?: { label?: string; disabled?: boolean; onPress: () => void } | null;
  /** A window over this one has the same marks and speaks for both: the line about «с ошибками» is not said twice. */
  silent?: boolean;
  testID?: string;
};

/**
 * The foot of a sheet or a panel in which a teacher marks ONE number — of a homework and of a lesson alike: the marks, what the
 * yellow one means, and the way on. Two teachers took «с ошибками» for «to be done again», and after each mark they closed the
 * sheet to look for the next number. Nothing under a finger moves and no room is kept empty: the marks and the one button of one
 * height are the lowest, and every line that comes and goes stands above them, where the foot grows upwards. In a wide sheet
 * (`useSheetWide`) the button stands beside the marks, on their line.
 */
export function MarkFooter({ children, redo, explained, next, onNext, onDone, error, retry, silent, testID }: MarkFooterProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const beside = useSheetWide();
  const goesOn = Boolean(next) && onNext !== undefined;
  return (
    <View style={styles.footer} testID={testID}>
      {error ? (
        <View style={styles.error}>
          <Text variant="smallStrong" color="redText" accessibilityRole="alert" style={styles.errorText} testID={testID ? `${testID}-error` : undefined}>
            {error}
          </Text>
          {retry ? (
            <TextButton
              label={m.common.actions.retry}
              accessibilityLabel={retry.label}
              disabled={retry.disabled}
              onPress={retry.onPress}
              testID={testID ? `${testID}-retry` : undefined}
            />
          ) : null}
        </View>
      ) : null}
      <MarkMeaning shown={explained} redo={redo} silent={silent} testID={testID ? `${testID}-meaning` : undefined} />
      {/* The same boxes in both forms: a turn of the tablet does not take the answer to the last press away. */}
      <View style={beside ? styles.row : styles.column}>
        <View style={[styles.marks, beside ? styles.marksBeside : null]}>{children}</View>
        <View style={beside ? styles.next : null}>
          <Button
            label={goesOn ? format(m.common.marks.next, { n: next ?? '' }) : m.common.actions.done}
            variant="tonal"
            rightIcon={goesOn ? 'forward' : undefined}
            fullWidth
            onPress={goesOn ? onNext : onDone}
            testID={testID ? `${testID}-${goesOn ? 'next' : 'done'}` : undefined}
          />
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: t.space.xs },
  column: { gap: t.space.xs },
  // Both stand on the bottom line: «Отметка снята» comes over the marks, and neither they nor the button move.
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space.md },
  marks: { gap: t.space.xs },
  marksBeside: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  next: { flexGrow: 1, flexShrink: 0, flexBasis: 0, minWidth: 200 },
  // As over the marks of a lesson (`ItemResultBar`).
  error: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.sizes.control.xs },
  errorText: { flexShrink: 1 },
}));
