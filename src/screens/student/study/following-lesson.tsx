import { Fragment } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { factsOf } from '@/domain/keep-together';
import { studentLessonName } from '@/domain/student-lesson-name';
import { format, useI18n } from '@/i18n';
import { useLessonMove } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { FactLine, Icon, PressableScale, Text } from '@/ui';

import { alsoFollowing, lessonWhen } from './schedule-model';

export type FollowingLessonProps = {
  /** `lessonUnderTab`: his own lesson at the time of the one over it, or after it. */
  lesson: ScheduleLessonDto;
  /** It goes at the same time: «В это же время: …». */
  sameTime: boolean;
  /** The one over it. */
  nextId: string;
  /** His own lessons. */
  lessons: readonly ScheduleLessonDto[];
  now: number;
  onOpen: (lesson: ScheduleLessonDto) => void;
  /** The padding of the card it stands in. */
  style?: StyleProp<ViewStyle>;
  testID: string;
};

/**
 * «Потом: Индивидуальное · Знакомство» / «Завтра, 19:00–20:00» under the next lesson, on «Обзор» and in the tab «Занятие»: after a sign-up
 * for an earlier lesson his first one was gone from the tab, and he thought it was cancelled (Глеб, round 8). Its name, then when — short
 * lines instead of one that breaks inside «18:00–19:00». It opens the window of that lesson over the page. Of a lesson at the same hour «Потом» was not true: «В это
 * же время: …», and the window leads into it (102 · 4.14).
 */
export function FollowingLesson({ lesson, sameTime, nextId, lessons, now, onOpen, style, testID }: FollowingLessonProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.nextUp;
  const copy = m.student.schedule;
  const moved = useLessonMove()(lesson) ? copy.moved : null;
  // The line names one of them.
  const { count, atOnce } = alsoFollowing(lesson, nextId, lessons, zone);
  const when = [lessonWhen(lesson, now, locale, zone, t), count > 0 ? format(atOnce ? copy.followingMore : copy.followingMoreDay, { n: count }) : null].filter(Boolean).join(' ');
  const name = studentLessonName(lesson, copy.individual);
  const label = sameTime ? copy.sameTime : t.followingLabel;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label} ${format(t.following, { title: name, when: [moved, when].filter(Boolean).join(', ') })}`}
      onPress={() => onOpen(lesson)}
      scaleTo={1}
      pressedStyle={styles.pressed}
      style={[styles.row, style]}
      testID={testID}
    >
      <View style={styles.texts}>
        <FactLine
          factLines={2}
          facts={factsOf(name).map((part, index) => (
            <Fragment key={index}>
              {index === 0 ? `${label} ` : null}
              <Text variant="smallStrong" color="label">
                {part}
              </Text>
            </Fragment>
          ))}
          testID={`${testID}-name`}
        />
        <FactLine
          facts={[
            moved === null ? null : (
              <Text key="moved" variant="smallStrong" color="label">
                {moved}
              </Text>
            ),
            when,
          ]}
          testID={`${testID}-when`}
        />
      </View>
      <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  texts: { flex: 1, minWidth: 0, gap: t.space.xxs },
  pressed: { opacity: 0.6 },
}));
