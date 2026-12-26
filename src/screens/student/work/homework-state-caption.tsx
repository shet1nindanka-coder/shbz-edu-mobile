import { keepTogether } from '@/domain/keep-together';
import { Text } from '@/ui';

export type HomeworkStateCaptionProps = {
  /** «новое», «фото не отправлено». */
  state: string;
  /** The deadline, in its own colour; absent in a homework that is done. */
  deadline?: string;
  tone: 'attention' | 'warning' | 'muted';
};

/** The caption of a homework row that has a state: the state in bold, then the deadline — «новое · до пятницы»;
 * in a narrow list the deadline goes down whole. */
export function HomeworkStateCaption({ state, deadline, tone }: HomeworkStateCaptionProps) {
  return (
    <Text variant="small" color="textMuted" numberOfLines={2}>
      <Text variant="smallStrong" color="label">
        {state}
      </Text>
      {deadline ? '\u00a0· ' : null}
      {deadline ? (
        <Text variant="small" color={tone === 'attention' ? 'redText' : tone === 'warning' ? 'yellowText' : 'textMuted'}>
          {keepTogether(deadline)}
        </Text>
      ) : null}
    </Text>
  );
}
