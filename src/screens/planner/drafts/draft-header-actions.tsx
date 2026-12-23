import { View } from 'react-native';

import { keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button } from '@/ui';

import type { DraftBoardController } from './use-draft-board';
import type { DraftDeadlineText } from './use-draft-deadline';

export type DraftHeaderActionsProps = {
  controller: DraftBoardController;
  /** One student: «Выдать ДЗ»; several: «Выдать всем (3)». */
  single: boolean;
  deadline: DraftDeadlineText;
  onDeadline: () => void;
};

/**
 * The two things done with a draft, in its header (98 §3.7): the ONE main button that issues it and the deadline, changed
 * in place — an ordinary button, red once the time has passed. On a phone the main button takes what the deadline leaves;
 * where both do not fit, each has a row of its own. Everything else is under «⋯».
 */
export function DraftHeaderActions({ controller, single, deadline, onDeadline }: DraftHeaderActionsProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const { issuableCount, draftBusy, anyBusy, waits } = controller;

  return (
    <View style={styles.row}>
      <Button
        // Nothing to issue yet: the button waits, and a zero is not written (98 O2).
        label={single || issuableCount === 0 ? t.issue : format(t.issueAll, { n: issuableCount })}
        leftIcon="send"
        loading={draftBusy === 'issueAll'}
        disabled={issuableCount === 0 || deadline.passed || anyBusy || waits.draft.waiting}
        onPress={controller.issueAll}
        style={theme.tablet ? undefined : styles.main}
        testID="draft-issue-all"
      />
      <Button
        label={keepTogether(theme.tablet && deadline.relative ? `${deadline.text} · ${deadline.relative}` : deadline.text)}
        variant={deadline.passed ? 'danger' : 'outline'}
        // «Срок:» says what the date is; without the glyph both buttons share one row of a phone.
        leftIcon={theme.tablet ? 'calendar' : undefined}
        loading={draftBusy === 'deadline'}
        disabled={anyBusy || waits.draft.waiting}
        onPress={onDeadline}
        accessibilityLabel={deadline.spoken}
        style={theme.tablet ? undefined : styles.rest}
        testID="draft-deadline"
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', flexWrap: t.tablet ? 'nowrap' : 'wrap', gap: t.space.sm },
  // In one row the main button takes all that is left; alone in its row each of them fills it.
  main: { flexGrow: 1000 },
  rest: { flexGrow: 1 },
}));
