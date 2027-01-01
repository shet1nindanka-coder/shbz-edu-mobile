import { View } from 'react-native';

import type { AiOff } from '@/api/types';
import { keepDashes } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

export type HomeworkByTeacherProps = {
  /** Nothing is attached · shots lie on the phone, not handed in · it is with the teacher. */
  state: 'empty' | 'held' | 'sent';
  /** Whose word it is that no AI checks; null — it is off for everybody, and nothing is to be said of him. */
  off: AiOff;
};

/**
 * The first lines of the photo card while no AI checks this homework (100 §5.6, site `components/student-homework-check.tsx`): who will look at the
 * solution, in place of a grey button and «покажи решение преподавателю». One line (round 9): three stood under every
 * homework in every state. Why there is no quick check is said before the hand-in alone, and only of what he cannot change here himself; that the
 * photos are with the teacher, the headline and «Сдано сегодня, 16:42» say — to a screen reader the site's whole sentence. What he has found, once he has
 * looked, is the first line of the page (`CheckResultNotice`, round 10).
 */
export function HomeworkByTeacher({ state, off }: HomeworkByTeacherProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.student.check;
  const why = state === 'sent' ? null : off?.by === 'parent' ? t.whyParent : off?.by === 'underAge' ? t.whyUnderAge : null;
  const line = (words: string, testID: string) => (
    <Text variant="small" color="textMuted" testID={testID}>
      {keepDashes(words)}
    </Text>
  );
  return (
    <View style={styles.block} testID="homework-by-teacher">
      <View style={styles.lines}>
        <Text variant="bodyStrong" accessibilityRole="header" accessibilityLabel={state === 'sent' ? `${t.byTeacher}. ${t.byTeacherSent}` : t.byTeacher}>
          {t.byTeacher}
        </Text>
        {/* He is told of it by «Сдать на проверку» once a photo lies there. */}
        {state === 'empty' ? <Hint>{line(t.byTeacherHint, 'homework-by-teacher-hint')}</Hint> : null}
      </View>
      {why === null ? null : line(why, 'homework-ai-off')}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  lines: { gap: t.space.xxs },
}));
