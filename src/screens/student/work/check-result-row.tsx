import { useState } from 'react';
import { View } from 'react-native';

import type { StudentCheckResultDto } from '@/api/types';
import { MathInlineText } from '@/components/math';
import { shortenRecognizedAnswer } from '@/domain/latex-inline';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { PressableScale } from '@/ui';

import type { NumberVerdict } from './check-model';
import { recognizedAnswerOf } from './logic';
import { OutcomeLine, type OutcomeTone } from './outcome-line';

const TONE: Record<NumberVerdict, OutcomeTone> = { correct: 'GREEN', correctLater: 'YELLOW', redo: 'RED', teacher: 'waiting' };

export type CheckResultRowProps = {
  /** `numberVerdict(status, result)`. */
  verdict: NumberVerdict;
  result: StudentCheckResultDto;
  /** Said by a check before the last one (`isEarlierVerdict`). */
  earlier?: boolean;
};

/**
 * What the check has said about a number (docs/spec/03-student-homework-lesson.md §1 H2.b "DONE with results"), on the card of
 * that number: one line, and under «перерешай» the answer it has read (shortened; a tap shows it in full) and its remark, both
 * with the AI's formulas drawn. Of a correct solution nothing more is said: «Ответ: 7. Верно.» under «верно» was the same
 * three times.
 */
export function CheckResultRow({ verdict, result, earlier = false }: CheckResultRowProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const copy = m.studentWork.check;
  const [expanded, setExpanded] = useState(false);

  const words: Record<NumberVerdict, string> = {
    correct: copy.verdictCorrect,
    correctLater: copy.verdictCorrectLater,
    redo: earlier ? copy.verdictRedoEarlier : copy.verdictRedo,
    teacher: earlier ? copy.verdictTeacherEarlier : dict.student.lessonView.verdicts.UNCERTAIN,
  };
  const answer = verdict === 'redo' ? recognizedAnswerOf(result) : null;
  const short = answer ? shortenRecognizedAnswer(answer) : null;
  // Whose answer it is: «Ответ: x = 3» under «перерешай» could be the right one.
  const shown = <MathInlineText value={format(copy.answer, { answer: expanded ? (answer ?? '') : (short ?? '') })} variant="small" color="textMuted" />;

  return (
    <View style={styles.block} testID={`check-result-${result.number}`}>
      <OutcomeLine tone={TONE[verdict]} text={words[verdict]} />
      {answer === null ? null : short !== answer ? (
        // The site keeps the full text in a tooltip; here a tap unfolds it.
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={format(expanded ? copy.answerCollapseA11y : copy.answerExpandA11y, { answer })}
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
      {verdict === 'redo' && result.comment ? <MathInlineText value={result.comment} variant="small" color="label" /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.xxs },
  answer: { minHeight: t.sizes.minTouch, justifyContent: 'center' },
}));
