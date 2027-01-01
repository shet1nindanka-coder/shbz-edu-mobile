import { keepNames } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useTheme } from '@/theme';
import { Card, ListCard, ListRow, accessibilityLabelOf, useInsideSurface } from '@/ui';

import { joinFacts } from './schedule-model';

export type ScheduleRequest = {
  lessonId: string;
  name: string;
  /** «Сегодня, 16:05–17:35», spoken. */
  when: string;
  /** Who leads it: half of the lessons are called «Математика». */
  teacherNames?: readonly string[];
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
 * three, and the same request turned into another card in five minutes (Даша, round 8). A row is the state, the name of the lesson and who leads
 * it — «Математика · Игорь Соколов», by the name alone three people could not say which of two it was (round 10) —, and no
 * time: «Сегодня, 16:05–17:35» right over «Начнётся в 16:40» was two times of two lessons one under the other. It is spoken, and it is in the
 * window the row opens, with «Отозвать просьбу». Nothing is waited for — no card.
 *
 * In a panel of a tablet the rows lie on the soft card the next lesson and the homework lie on there: flat on the panel their text and their
 * arrow stood beside those of the card under them (Саша, round 10).
 */
export function ScheduleRequests({ requests, onOpenLesson, testID, rowTestID }: ScheduleRequestsProps) {
  const theme = useTheme();
  const { dict, m } = useI18n();
  const nested = useInsideSurface();
  const state = dict.schedule.card.requestedBadge;
  if (requests.length === 0) return null;
  const rows = requests.map(({ lessonId, name, when, teacherNames = [] }, index) => {
    const [first = ''] = teacherNames;
    const leaders = teacherNames.length > 1 ? format(m.student.schedule.leadersMore, { name: first, n: teacherNames.length - 1 }) : first;
    return (
      <ListRow
        key={lessonId}
        title={state}
        titleColor="greenText"
        subtitle={joinFacts([name, keepNames(leaders, teacherNames)])}
        subtitleLines={3}
        chevron
        divider={index < requests.length - 1}
        inset={nested ? theme.space.lg : undefined}
        onPress={() => onOpenLesson(lessonId)}
        accessibilityLabel={accessibilityLabelOf([state, name, leaders, when])}
        testID={`${rowTestID}-${lessonId}`}
      />
    );
  });
  return nested ? (
    <Card padded={false} accessibilityLabel={state} testID={testID}>
      {rows}
    </Card>
  ) : (
    <ListCard accessibilityLabel={state} testID={testID}>
      {rows}
    </ListCard>
  );
}
