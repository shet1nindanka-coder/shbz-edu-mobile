import { Text } from '@/ui';

/**
 * The topics of a homework that the teacher has named himself, small under its name in the rows of the schedule: in one weight and one
 * line with it they read as a second homework. Null — the title names them. Spoken with the label of the row.
 */
export function HomeworkTopics({ topics }: { topics: string | null }) {
  if (!topics) return null;
  return (
    <Text variant="small" color="textMuted" numberOfLines={2} testID="schedule-homework-topics">
      {topics}
    </Text>
  );
}
