import type { HomeworkPlanParticipant } from '@/api/types';
import { useAppNavigation } from '@/navigation';
import { makeStyles } from '@/theme';
import { Avatar, ListRow, accessibilityLabelOf } from '@/ui';

export type DraftStudentHeadProps = {
  participant: Pick<HomeworkPlanParticipant, 'id' | 'studentId' | 'studentName' | 'studentLogin'>;
  /** Beside a panel of rows: the avatar stands level with the first row's, which has less air above it. */
  lifted?: boolean;
};

/** Whose set it is, at the head of the card: the whole line opens the student's card. The login only for a namesake. */
export function DraftStudentHead({ participant, lifted = false }: DraftStudentHeadProps) {
  const styles = useStyles();
  const navigation = useAppNavigation();
  const link = { screen: 'teacher.student.about', studentId: participant.studentId } as const;
  const canOpen = navigation.canOpen(link);
  return (
    <ListRow
      left={<Avatar name={participant.studentName} tone="neutral" />}
      title={participant.studentName}
      titleLines={2}
      subtitle={participant.studentLogin ?? undefined}
      emphasized
      chevron={canOpen}
      divider={false}
      inset={0}
      style={[styles.head, lifted ? styles.lifted : null]}
      onPress={canOpen ? () => navigation.open(link) : undefined}
      accessibilityLabel={accessibilityLabelOf([participant.studentName, participant.studentLogin])}
      testID={`draft-student-${participant.id}`}
    />
  );
}

const useStyles = makeStyles((t) => ({
  // The first line of a padded card or panel: 44 to press, without the air of a list row.
  head: { minHeight: t.sizes.minTouch, paddingVertical: 0 },
  lifted: { marginTop: -t.space.sm },
}));
