import { View } from 'react-native';

import type { AiOff } from '@/api/types';
import { keepDashes } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Text, TextButton } from '@/ui';

export type HomeworkByTeacherProps = {
  /** Nothing is attached · it is with the teacher · he has looked at all of it (`photosReviewed`). */
  state: 'empty' | 'sent' | 'reviewed';
  /** Whose word it is that no AI checks; null — it is off for everybody, and nothing is to be said of him. */
  off: AiOff;
  /** «Включить проверку нейросетью»: of his own word alone. */
  onTurnOn: () => void;
};

/**
 * The first lines of the photo card while no AI checks this homework (100 §5.6, site `components/student-homework-check.tsx`): who will look at the
 * solution and what has become of it, in place of a grey button and «покажи решение преподавателю». It is no hint: this is what happens to his work.
 * Only «прикрепи фото, он получит уведомление» is one, the button says the same. Under it why there is no quick check, when it is a word about him.
 */
export function HomeworkByTeacher({ state, off, onTurnOn }: HomeworkByTeacherProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.student.check;
  const text = state === 'reviewed' ? m.studentWork.homework.byTeacherDoneHint : state === 'sent' ? t.byTeacherSent : null;
  const line = (words: string, testID: string) => (
    <Text variant="small" color="textMuted" testID={testID}>
      {keepDashes(words)}
    </Text>
  );
  return (
    <View style={styles.block} testID="homework-by-teacher">
      <View style={styles.lines}>
        <Text variant="bodyStrong" accessibilityRole="header">
          {state === 'reviewed' ? t.byTeacherDone : t.byTeacher}
        </Text>
        {text === null ? <Hint>{line(t.byTeacherHint, 'homework-by-teacher-hint')}</Hint> : line(text, 'homework-by-teacher-text')}
      </View>
      {off === null ? null : (
        <View style={styles.why}>
          {line(off.by === 'student' ? t.whyOwn : off.by === 'parent' ? t.whyParent : t.whyUnderAge, 'homework-ai-off')}
          {off.by === 'student' ? <TextButton label={t.turnOn} onPress={onTurnOn} testID="homework-ai-turn-on" /> : null}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  lines: { gap: t.space.xxs },
  why: { alignItems: 'flex-start' },
}));
