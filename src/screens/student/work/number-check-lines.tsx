import type { StudentCheckResultDto } from '@/api/types';
import { useI18n } from '@/i18n';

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
  /** New photos are on their way to a check, or to the teacher (`CheckResultRow`). */
  checking?: boolean;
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
 * his move. A mark no check of the homework has set is told to be older than it, for the same reason — in the same line: two grey ones under a red tile
 * were a paragraph (round 10).
 */
export function NumberCheckLines({ number, verdict, result, earlier, checking, missing, markIsOlder = false, wrong }: NumberCheckLinesProps) {
  const { m } = useI18n();
  const said = missing === 'left' && verdict !== null && earlier ? null : missing;
  const ofPhotos = said === null ? null : said === 'left' ? m.studentWork.check.verdictLeft : m.studentWork.check.verdictMissing;
  const line = [ofPhotos, markIsOlder ? m.common.numbers.oldMark : null].filter(Boolean).join('. ');
  return (
    <>
      {line ? <OutcomeLine tone="muted" text={line} testID={`number-${said === null ? 'old-mark' : said === 'left' ? 'left' : 'not-found'}-${number}`} /> : null}
      {verdict && result ? <CheckResultRow verdict={verdict} result={result} earlier={earlier} checking={checking} wrong={wrong} /> : null}
    </>
  );
}
