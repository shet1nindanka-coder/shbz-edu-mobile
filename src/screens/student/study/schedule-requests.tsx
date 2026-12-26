import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { nameLines } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { ListCard, ListRow, Text, accessibilityLabelOf, useRowInset } from '@/ui';

import { lessonWhen, waitingRequests } from './schedule-model';

export type ScheduleRequestsProps = {
  /** The whole schedule. */
  lessons: readonly ScheduleLessonDto[];
  now: number;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
};

/**
 * The lessons the student has asked to be let into, on top of «Обзор»: the page told of his own lessons only, and whether the
 * request had gone at all was seen nowhere but in the schedule. A row is the name, «Ждём ответа учителя» and when the lesson is; it
 * opens the window of the lesson, with «Отозвать просьбу». Nothing is waited for — no card.
 */
export function ScheduleRequests({ lessons, now, onOpenLesson }: ScheduleRequestsProps) {
  const { dict, locale, zone } = useI18n();
  const inset = useRowInset();
  const state = dict.schedule.card.requestedBadge;
  const requests = waitingRequests(lessons);
  if (requests.length === 0) return null;
  return (
    <ListCard accessibilityLabel={state} testID="home-requests">
      {requests.map((lesson) => {
        const when = lessonWhen(lesson, now, locale, zone, dict.schedule.nextUp);
        return (
          <ListRow
            key={lesson.id}
            title={nameLines(lesson.nameNearTime)}
            titleLines={3}
            subtitleNode={
              <View>
                <Text variant="smallStrong" color="greenText">
                  {state}
                </Text>
                <Text variant="small" color="textMuted">
                  {when}
                </Text>
              </View>
            }
            chevron
            inset={inset}
            onPress={() => onOpenLesson(lesson)}
            accessibilityLabel={accessibilityLabelOf([lesson.nameNearTime, state, when], '. ')}
            testID={`home-request-${lesson.id}`}
          />
        );
      })}
    </ListCard>
  );
}
