import { keepTogether } from '@/domain/keep-together';
import { FactLine, Text } from '@/ui';

export type HomeworkStateCaptionProps = {
  /** «новое», «фото не отправлено». */
  state: string;
  /** The deadline, in its own colour; absent in a homework that is done. */
  deadline?: string;
  tone: 'attention' | 'warning' | 'muted';
};

/** The caption of a homework row that has a state: the state in bold, then the deadline — «новое · до пятницы, 20:00»;
 * in a narrow list the deadline goes down whole, and the dot goes with it. */
export function HomeworkStateCaption({ state, deadline, tone }: HomeworkStateCaptionProps) {
  return (
    <FactLine
      facts={[
        <Text key="state" variant="smallStrong" color="label">
          {state}
        </Text>,
        deadline ? (
          <Text key="deadline" variant="small" color={tone === 'attention' ? 'redText' : tone === 'warning' ? 'yellowText' : 'textMuted'}>
            {keepTogether(deadline)}
          </Text>
        ) : null,
      ]}
    />
  );
}
