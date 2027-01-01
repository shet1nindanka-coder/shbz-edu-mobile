import { View } from 'react-native';

import type { AiOff } from '@/api/types';
import type { CheckSummaryLine } from '@/domain/check-summary';
import { keepDashes } from '@/domain/keep-together';
import { plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Text, TextButton } from '@/ui';

import { ResultLines } from './result-lines';

export type HomeworkByTeacherProps = {
  /** Nothing is attached · shots lie on the phone, not handed in · it is with the teacher · he has looked at all of it (`isReviewedByTeacher`). */
  state: 'empty' | 'held' | 'sent' | 'reviewed';
  /** Whose word it is that no AI checks; null — it is off for everybody, or on, and nothing is to be said of him. */
  off: AiOff;
  /** Photos nobody has looked at that the AI would take at once, when he has switched it off himself; 0 — there is no link. */
  turnOnPhotos: number;
  /** «Включить и проверить нейросетью · 2 фото». */
  onTurnOn: () => void;
  /** `reviewed`: what is left (`reviewLines`). */
  lines: readonly CheckSummaryLine[];
  /** A press on one of them opens its first number. */
  onOpen: (homeworkNumberId: string) => void;
};

/**
 * The first lines of the photo card while no AI checks this homework (100 §5.6, site `components/student-homework-check.tsx`): who will look at the
 * solution and what has become of it, in place of a grey button and «покажи решение преподавателю». One line (round 9): three stood under every
 * homework in every state. Why there is no quick check is said before the hand-in alone, and only of what he cannot change here himself; that the
 * photos are with the teacher, the headline and «Сдано сегодня, 16:42» say — to a screen reader the site's whole sentence.
 *
 * «Учитель проверил решение» stands with the AI on as well, and under it what is left, in the words of a check: «Перерешать: 211», «Ещё сдать: 161002».
 */
export function HomeworkByTeacher({ state, off, turnOnPhotos, onTurnOn, lines, onOpen }: HomeworkByTeacherProps) {
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const t = dict.student.check;
  const heading = state === 'reviewed' ? t.byTeacherDone : t.byTeacher;
  const why = state !== 'empty' && state !== 'held' ? null : off?.by === 'parent' ? t.whyParent : off?.by === 'underAge' ? t.whyUnderAge : null;
  const line = (words: string, testID: string) => (
    <Text variant="small" color="textMuted" testID={testID}>
      {keepDashes(words)}
    </Text>
  );
  return (
    <View style={styles.block} testID="homework-by-teacher">
      <View style={styles.lines}>
        <Text variant="bodyStrong" accessibilityRole="header" accessibilityLabel={state === 'sent' ? `${heading}. ${t.byTeacherSent}` : heading}>
          {heading}
        </Text>
        {/* He is told of it by «Сдать на проверку» once a photo lies there. */}
        {state === 'empty' ? <Hint>{line(t.byTeacherHint, 'homework-by-teacher-hint')}</Hint> : null}
      </View>
      {why === null ? null : line(why, 'homework-ai-off')}
      {lines.length > 0 ? <ResultLines lines={lines} onOpen={onOpen} testID="homework-reviewed" /> : null}
      {turnOnPhotos > 0 ? (
        <TextButton label={plural(locale, turnOnPhotos, m.studentWork.homework.turnOnForms)} onPress={onTurnOn} testID="homework-ai-turn-on" style={styles.link} />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  lines: { gap: t.space.xxs },
  link: { alignSelf: 'flex-start' },
}));
