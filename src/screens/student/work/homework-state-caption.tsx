import { keepTogether } from '@/domain/keep-together';
import { FactLine, Text } from '@/ui';

export type HomeworkStateCaptionProps = {
  /** «новое», «фото не сдано». */
  state: string;
  /** «сдано, ждёт проверки», «1 фото у учителя»: muted, not bold — bold is what waits for the student (100 §3; `HomeworkRowWords.calm`). */
  calm?: boolean;
  /** The deadline, in its own colour; absent in a homework that is done. */
  deadline?: string;
  tone: 'attention' | 'warning' | 'muted';
};

/** The caption of a homework row that has a state: the state in bold (or `calm`), then the deadline — «новое · до пятницы, 20:00»;
 * in a narrow list the deadline goes down whole, and the dot goes with it. */
export function HomeworkStateCaption({ state, calm = false, deadline, tone }: HomeworkStateCaptionProps) {
  return (
    <FactLine
      facts={[
        <Text key="state" variant={calm ? 'small' : 'smallStrong'} color={calm ? 'textMuted' : 'label'}>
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
