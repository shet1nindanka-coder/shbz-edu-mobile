import type { ReactNode } from 'react';
import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Text } from '@/ui';

import { MarkMeaning } from './mark-meaning';

export type MarkFooterProps = {
  /** The marks of the number (`StatusOptionGroup`) with their own «Отметка снята · Вернуть» over them. */
  children: ReactNode;
  /** The word of the mark that gives a number back to the student: «не решено» in a homework, «не решил» on a lesson. */
  redo: string;
  /** The number is «с ошибками» now: what that means is said under the marks. */
  explained: boolean;
  /** The number to go on to; nothing — this was the last one, and the button is «Готово». */
  next?: string | null;
  onNext?: () => void;
  onDone: () => void;
  /** Why the last mark was not saved. The owner speaks it (`useStatusAnnouncement`): the same words may stand on his page too. */
  error?: string | null;
  testID?: string;
};

/**
 * The foot of a sheet or a panel in which a teacher marks ONE number — of a homework and of a lesson alike: the marks, what the
 * yellow one means, and the way on. Two teachers took «с ошибками» for «to be done again», and after each mark they closed the
 * sheet to look for the next number. Nothing under a finger moves: the room for the line under the marks is always there, the
 * button is one and of one height, and the two lines that come and go stand above the marks, where the foot grows upwards.
 */
export function MarkFooter({ children, redo, explained, next, onNext, onDone, error, testID }: MarkFooterProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const goesOn = Boolean(next) && onNext !== undefined;
  return (
    <View style={styles.footer} testID={testID}>
      {error ? (
        <Text variant="smallStrong" color="redText" accessibilityRole="alert" testID={testID ? `${testID}-error` : undefined}>
          {error}
        </Text>
      ) : null}
      {children}
      <MarkMeaning shown={explained} redo={redo} testID={testID ? `${testID}-meaning` : undefined} />
      <Button
        label={goesOn ? format(m.common.marks.next, { n: next ?? '' }) : m.common.actions.done}
        variant="tonal"
        rightIcon={goesOn ? 'forward' : undefined}
        fullWidth
        onPress={goesOn ? onNext : onDone}
        testID={testID ? `${testID}-${goesOn ? 'next' : 'done'}` : undefined}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: t.space.xs },
}));
