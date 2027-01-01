import type { CheckSummary } from '@/domain/check-summary';
import { useI18n } from '@/i18n';
import { Notice, Text } from '@/ui';

import { ResultLines } from './result-lines';

export type CheckResultNoticeProps = {
  tone: CheckSummary['tone'] | 'error';
  /** What is spoken, in one line. */
  text: string;
  /** `checkSummary`; without them the text stands alone: a check that broke off, or has found nothing. */
  lines?: CheckSummary['lines'];
  /** «Проверено 25 декабря», over the rest: the line stands until he closes it, and a week later it read as today's (Артём, round 9). */
  when?: string;
  /** The lines that are his move open their first number, as its tile does. */
  onOpen: (homeworkNumberId: string) => void;
  onDismiss: () => void;
  announcement: string | null;
  testID: string;
};

/**
 * The end of a check over the numbers: a line for each thing it has said (`ResultLines`). In one yellow box «Верно: 112» looked like a mistake (Вера).
 * Everything right is green as a whole. «Перерешать: 113» and «Ещё сдать: 502» are pressed: under them stayed the card of the number that was solved,
 * and it was not seen that there was another one (Алиса, round 8).
 */
export function CheckResultNotice({ tone, text, lines = [], when, onOpen, onDismiss, announcement, testID }: CheckResultNoticeProps) {
  const { m } = useI18n();
  const plain = lines.length === 0 || lines.every((line) => line.tone === 'GREEN');
  return (
    <Notice tone={plain ? tone : 'neutral'} onDismiss={onDismiss} dismissLabel={m.common.actions.close} announcement={announcement} testID={testID}>
      {when ? (
        <Text variant="small" color="textMuted" testID={`${testID}-when`}>
          {when}
        </Text>
      ) : null}
      {plain ? (
        <Text variant="smallMedium" color={tone === 'success' ? 'greenText' : tone === 'warning' ? 'yellowText' : 'redText'}>
          {text}
        </Text>
      ) : (
        <ResultLines lines={lines} onOpen={onOpen} testID={testID} />
      )}
    </Notice>
  );
}
