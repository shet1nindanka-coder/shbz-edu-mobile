import { useI18n } from '@/i18n';
import { ListCard, ListRow, accessibilityLabelOf } from '@/ui';

export type ScheduleRequest = {
  lessonId: string;
  name: string;
  /** «Сегодня, 16:05–17:35», spoken. */
  when: string;
};

export type ScheduleRequestsProps = {
  requests: readonly ScheduleRequest[];
  onOpenLesson: (lessonId: string) => void;
  testID: string;
  /** Of a row, with the id of its lesson after it. */
  rowTestID: string;
};

/**
 * The lessons the student has asked to be let into, over the lesson of his own: on «Обзор», where nothing else but the schedule said whether
 * the request had gone at all, and on «Занятие» — while it waits for his next lesson and while that one is on. One look in all of them: it had
 * three, and the same request turned into another card in five minutes (Даша, round 8). A row is the state and the name of the lesson, and no
 * time: «Сегодня, 16:05–17:35» right over «Начнётся в 16:40» was two times of two lessons one under the other. It is spoken, and it is in the
 * window the row opens, with «Отозвать просьбу». Nothing is waited for — no card.
 */
export function ScheduleRequests({ requests, onOpenLesson, testID, rowTestID }: ScheduleRequestsProps) {
  const { dict } = useI18n();
  const state = dict.schedule.card.requestedBadge;
  if (requests.length === 0) return null;
  return (
    <ListCard accessibilityLabel={state} testID={testID}>
      {requests.map(({ lessonId, name, when }, index) => (
        <ListRow
          key={lessonId}
          title={state}
          titleColor="greenText"
          subtitle={name}
          subtitleLines={2}
          chevron
          divider={index < requests.length - 1}
          onPress={() => onOpenLesson(lessonId)}
          accessibilityLabel={accessibilityLabelOf([state, name, when])}
          testID={`${rowTestID}-${lessonId}`}
        />
      ))}
    </ListCard>
  );
}
