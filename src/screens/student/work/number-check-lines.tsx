import type { StudentCheckResultDto } from '@/api/types';
import { useI18n } from '@/i18n';

import type { NumberVerdict } from './check-model';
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
  /** The photos of the last check had nothing about the number (`isMissingIn`). */
  notFound: boolean;
};

/**
 * What the checks have said about one number, the same on its card in a homework and on its own page: that the last photos had
 * nothing about it, and the last verdict there is. Both may stand: «на фото не нашли», and under it what was wrong the time
 * before — «перерешай» alone read as the answer to the new photo.
 */
export function NumberCheckLines({ number, verdict, result, earlier, notFound }: NumberCheckLinesProps) {
  const { m } = useI18n();
  return (
    <>
      {notFound ? <OutcomeLine tone="muted" text={m.studentWork.check.verdictMissing} testID={`number-not-found-${number}`} /> : null}
      {verdict && result ? <CheckResultRow verdict={verdict} result={result} earlier={earlier} /> : null}
    </>
  );
}
