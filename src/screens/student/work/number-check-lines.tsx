import { View } from 'react-native';

import type { StudentCheckResultDto } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';

import type { MissingKind, NumberVerdict, WrongBefore } from './check-model';
import { CheckResultRow } from './check-result-row';
import { OutcomeLine } from './outcome-line';

export type NumberCheckLinesProps = {
  /** As recorded: of the test ids. */
  number: string;
  /** `numberVerdict(status, result)`. */
  verdict: NumberVerdict | null;
  result: StudentCheckResultDto | undefined;
  /** The verdict is of a check before the last one (`isEarlierVerdict`). */
  earlier: boolean;
  /** The photos of the last check had nothing about the number (`missingKind`). */
  missing: MissingKind | null;
  /** Its mark is not of this homework at all (`isOlderMark`). */
  markIsOlder?: boolean;
  /** What was wrong before it was solved (`KeptVerdict.wrong`); left out of a number whose statement has the mistake. */
  wrong?: WrongBefore;
};

/**
 * What the checks have said about one number, the same on its card in a homework and on its own page: that the last photos had
 * nothing about it, and the last verdict there is. Both may stand: «на фото не нашли», and under it what was wrong the time
 * before — «перерешай» alone read as the answer to the new photo. «Ещё не сдан» does not: «Прошлая проверка: перерешай» says that it is
 * his move. A mark no check of the homework has set is told to be older than it, for the same reason.
 */
export function NumberCheckLines({ number, verdict, result, earlier, missing, markIsOlder = false, wrong }: NumberCheckLinesProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const said = missing === 'left' && verdict !== null && earlier ? null : missing;
  return (
    <>
      {said !== null || markIsOlder ? (
        <View style={styles.lines}>
          {said === null ? null : (
            <OutcomeLine tone="muted" text={said === 'left' ? m.studentWork.check.verdictLeft : m.studentWork.check.verdictMissing} testID={`number-${said === 'left' ? 'left' : 'not-found'}-${number}`} />
          )}
          {markIsOlder ? <OutcomeLine tone="muted" text={m.common.numbers.oldMark} testID={`number-old-mark-${number}`} /> : null}
        </View>
      ) : null}
      {verdict && result ? <CheckResultRow verdict={verdict} result={result} earlier={earlier} wrong={wrong} /> : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  lines: { gap: t.space.xxs },
}));
