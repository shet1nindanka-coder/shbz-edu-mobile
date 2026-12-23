import { View } from 'react-native';

import type { TeacherStudentLesson } from '@/api/types';
import { keepTimes } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, CardPressArea, Icon, Text } from '@/ui';

import { LessonCaption } from './lesson-caption';
import { LessonDetail, type LessonDetailProps } from './lesson-detail';
import type { LessonCardTexts } from './lessons-logic';

export type LessonCardProps = Omit<LessonDetailProps, 'meta'> & {
  lesson: TeacherStudentLesson;
  /** How the row names the lesson and its one caption (`lessonCardTexts`). */
  texts: LessonCardTexts;
  expanded: boolean;
  onToggle: () => void;
};

/**
 * One lesson of the student in the list of a phone (docs/spec/04-teacher-students.md S6 "lesson card").
 * Folded it is a row — «Пт, 18 декабря, 18:30», or the teacher's own title, and ONE caption (98 §3.5); a tap unfolds the
 * set with its marks and the actions (`LessonDetail`).
 */
export function LessonCard({ lesson, texts, expanded, onToggle, ...detail }: LessonCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();

  return (
    <Card style={styles.card} testID={`student-lesson-${lesson.id}`}>
      {/* One element for screen readers: the date, duration and status are spoken with the title — lessons of
          the same topic share it. */}
      <CardPressArea
        accessibilityLabel={format(expanded ? m.teacher.card.collapse : m.teacher.card.expand, { title: lesson.title })}
        accessibilityParts={[texts.spoken]}
        expanded={expanded}
        onPress={onToggle}
        testID={`student-lesson-toggle-${lesson.id}`}
        style={styles.head}
      >
        <View style={styles.texts}>
          <Text variant="bodyBold" accessibilityRole="header" numberOfLines={2}>
            {keepTimes(texts.title)}
          </Text>
          <LessonCaption texts={texts} />
        </View>
        <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={theme.sizes.icon.md} color="textMuted" />
      </CardPressArea>
      {expanded ? <LessonDetail lesson={lesson} meta={texts.spoken} {...detail} /> : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.sizes.minTouch },
  texts: { flex: 1, minWidth: 0, gap: t.space.xxxs },
}));
