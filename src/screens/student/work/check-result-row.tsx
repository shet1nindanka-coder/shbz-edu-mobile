import { useState } from 'react';
import { View } from 'react-native';

import type { StudentCheckResultDto } from '@/api/types';
import { MathInlineText } from '@/components/math';
import { shortenRecognizedAnswer } from '@/domain/latex-inline';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { PressableScale } from '@/ui';

import type { NumberVerdict, WrongBefore } from './check-model';
import { recognizedAnswerOf } from './logic';
import { OutcomeLine, type OutcomeTone } from './outcome-line';

const TONE: Record<NumberVerdict, OutcomeTone> = { correct: 'GREEN', correctLater: 'YELLOW', redo: 'RED', teacher: 'waiting', teacherRedo: 'RED' };

export type CheckResultRowProps = {
  /** `numberVerdict(status, result)`. */
  verdict: NumberVerdict;
  result: StudentCheckResultDto;
  /** Said by a check before the last one (`isEarlierVerdict`). */
  earlier?: boolean;
  /** New photos are being looked at right now: «верно» of before is not about them either. */
  checking?: boolean;
  /** What was wrong before it was solved (`KeptVerdict.wrong`): told under «верно, но не с первого раза» alone. */
  wrong?: WrongBefore;
};

/**
 * What the check has said about a number (docs/spec/03-student-homework-lesson.md §1 H2.b "DONE with results"), on the card of
 * that number: one line, and under «перерешай» the answer it has read (shortened; a tap shows it in full) and its remark, both
 * with the AI's formulas drawn. Of a correct solution nothing more is said: «Ответ: 7. Верно.» under «верно» was the same
 * three times. One that is right only now keeps the mistake of the time before, in grey: it was explained once, and gone with the
 * next photo. When the teacher has looked himself the line is his, and the check has nothing to add.
 */
export function CheckResultRow({ verdict, result, earlier = false, checking = false, wrong }: CheckResultRowProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const copy = m.studentWork.check;
  const [expanded, setExpanded] = useState(false);

  const words: Record<NumberVerdict, string> = {
    // A solved number is rarely in the next photos, so once they have been checked the old word is as good as ever.
    correct: earlier && checking ? copy.verdictCorrectEarlier : copy.verdictCorrect,
    correctLater: earlier && checking ? copy.verdictCorrectLaterEarlier : copy.verdictCorrectLater,
    redo: earlier ? copy.verdictRedoEarlier : copy.verdictRedo,
    teacher: earlier ? copy.verdictTeacherEarlier : dict.student.lessonView.verdicts.UNCERTAIN,
    teacherRedo: copy.verdictTeacherRedo,
  };
  const past = verdict === 'correctLater';
  const mistake = verdict === 'redo' ? result : past ? wrong?.result : undefined;
  const answer = mistake ? recognizedAnswerOf(mistake) : null;
  const short = answer ? shortenRecognizedAnswer(answer) : null;
  // Whose answer it is: «Ответ: x = 3» under «перерешай» could be the right one.
  const line = past ? copy.lastTime : copy.answer;
  const shown = <MathInlineText value={format(line, { answer: expanded ? (answer ?? '') : (short ?? '') })} variant="small" color="textMuted" />;
  const remark = mistake?.comment?.trim();

  return (
    <View style={styles.block} testID={`check-result-${result.number}`}>
      <OutcomeLine tone={TONE[verdict]} text={words[verdict]} />
      {answer === null ? null : short !== answer ? (
        // The site keeps the full text in a tooltip; here a tap unfolds it.
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={past ? format(line, { answer }) : format(expanded ? copy.answerCollapseA11y : copy.answerExpandA11y, { answer })}
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((value) => !value)}
          scaleTo={1}
          style={styles.answer}
        >
          {shown}
        </PressableScale>
      ) : (
        shown
      )}
      {remark ? <MathInlineText value={past && answer === null ? format(copy.lastTimeRemark, { remark }) : remark} variant="small" color={past ? 'textMuted' : 'label'} /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.xxs },
  answer: { minHeight: t.sizes.minTouch, justifyContent: 'center' },
}));
