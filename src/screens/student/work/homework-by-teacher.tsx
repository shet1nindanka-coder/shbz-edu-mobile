import { View } from 'react-native';

import type { AiOff } from '@/api/types';
import { keepDashes } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

export type HomeworkByTeacherProps = {
  /** Nothing is attached · shots lie on the phone, not handed in. Once a photo is with the teacher the page does not draw it at all. */
  state: 'empty' | 'held';
  /** Whose word it is that no AI checks; null — it is off for everybody, and nothing is to be said of him. */
  off: AiOff;
};

/**
 * The first lines of the photo card while no AI checks this homework (100 §5.6, site `components/student-homework-check.tsx`): who will look at the
 * solution, in place of a grey button and «покажи решение преподавателю». One line (round 9): three stood under every homework in every state. [MOBILE] Only
 * before the hand-in (102 · 10.8): under «Сдано, ждёт проверки» it said the same once more; the site's sentence of the photos that are with him is spoken
 * with «Сдано сегодня, 16:42» (`HomeworkPhotosBlock`). Why there is no quick check is said only of what he cannot change here himself. What the teacher has
 * found is the first line of the page (`CheckResultNotice`, round 10).
 */
export function HomeworkByTeacher({ state, off }: HomeworkByTeacherProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.student.check;
  const why = off?.by === 'parent' ? t.whyParent : off?.by === 'underAge' ? t.whyUnderAge : null;
  const line = (words: string, testID: string) => (
    <Text variant="small" color="textMuted" testID={testID}>
      {keepDashes(words)}
    </Text>
  );
  return (
    <View style={styles.block} testID="homework-by-teacher">
      <View style={styles.lines}>
        <Text variant="bodyStrong" accessibilityRole="header">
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
