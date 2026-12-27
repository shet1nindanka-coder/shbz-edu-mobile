import { View } from 'react-native';

import type { StudentOverviewDto, TeacherHomeworkAssignment, TeacherStudentLesson } from '@/api/types';
import { shortDay } from '@/domain/dates';
import { nameLines } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { makeStyles } from '@/theme';
import { Chip, Skeleton, StatusBar, Text } from '@/ui';

import { joinFacts, keepFact, unbrokenFacts } from '../facts-line';
import { aboutHomeworks, aboutLessonFacts, aboutLessonResult, aboutLessons, daysAgoText, markedCounts } from './about-logic';
import { AboutBlock, AboutRow, Fact, FactValue, Facts, Muted } from './about-parts';
import { useComingLesson } from './use-coming-lesson';
import { useLessonAttendance } from './use-lesson-attendance';

export type AboutTopicsProps = {
  studentId: string;
  studentName: string;
  current: StudentOverviewDto['current'];
  /** The lessons of the card: a teacher's own ones, for a developer all; undefined — not read, null — they did not come. */
  lessons: readonly TeacherStudentLesson[] | null | undefined;
  assignments: readonly TeacherHomeworkAssignment[] | undefined;
  now: number;
};

/** A line that is being read: its height, and no words. */
const BLANK = '\u00a0';

/**
 * What he has been at lately: the topics by their last mark, the last lessons, the homework to speak of. A lesson of the viewer's own and
 * a homework lead to their pages.
 */
export function AboutTopics({ studentId, studentName, current, lessons, assignments, now }: AboutTopicsProps) {
  const styles = useStyles();
  const navigation = useAppNavigation();
  const i18n = useI18n();
  const { dict, m, locale, zone } = i18n;
  const t = dict.students.about;
  const teacher = useCurrentUser().role === 'TEACHER';
  const shownLessons = aboutLessons(current.lessons, lessons ?? undefined, { now, teacher, untitled: t.current.untitledLesson });
  const attendanceOf = useLessonAttendance(
    studentId,
    shownLessons.flatMap((lesson) => (lesson.asks && lesson.lessonId ? [lesson.lessonId] : [])),
  );
  const homeworks = aboutHomeworks(current.homeworks, assignments, now, locale, i18n);
  return (
    <AboutBlock title={m.teacher.card.topicsTitle} testID="about-current">
      {current.topics.length > 0 ? (
        <View style={styles.list}>
          {current.topics.map((topic) => {
            const counts = markedCounts(topic, t, m.teacher.card.countsOf);
            return (
              <View key={topic.id} style={styles.topic} testID={`about-topic-${topic.id}`}>
                <Text variant="bodyStrong">{topic.title}</Text>
                <StatusBar counts={{ green: topic.green, yellow: topic.yellow, red: topic.red, none: Math.max(0, topic.total - topic.green - topic.yellow - topic.red) }} />
                {/* Under the bar, not next to the title: a long topic pushed the day onto a line of its own. */}
                <View style={styles.topicFoot}>
                  <Muted>{unbrokenFacts(counts)}</Muted>
                  {topic.lastActivityAt ? <Muted>{daysAgoText(topic.lastActivityAt, now, zone, t, locale)}</Muted> : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Muted>{t.current.noTopics}</Muted>
      )}
      {shownLessons.length > 0 ? (
        <Fact label={t.current.lessons}>
          <View style={styles.list}>
            {shownLessons.map((lesson) => {
              const { attendance, reading } = attendanceOf(lesson.lessonId);
              const facts = aboutLessonFacts(lesson, now, locale, zone, i18n);
              const result = aboutLessonResult(lesson, attendance, studentName, i18n);
              const { lessonId } = lesson;
              return (
                <AboutRow
                  key={lesson.key}
                  onPress={lessonId ? () => navigation.open({ screen: 'planner.lessonBoard', lessonId, studentId }) : undefined}
                  spoken={[lesson.name, facts.join(', '), reading ? null : result.text].filter(Boolean).join('. ')}
                  testID={`about-lesson-${lesson.key}`}
                >
                  {/* The day stands under it: an auto-title is «Математика» here, not «Математика, пятница 18:30» (98 R7). */}
                  <Text variant="bodyStrong">{nameLines(lesson.name)}</Text>
                  <Facts line={joinFacts(facts)} />
                  {reading ? <Muted>{BLANK}</Muted> : <Facts line={unbrokenFacts(result.text)} tone={result.toMark ? 'attention' : 'muted'} testID={`about-lesson-result-${lesson.key}`} />}
                </AboutRow>
              );
            })}
          </View>
        </Fact>
      ) : (
        <NoLessonsYet studentId={studentId} studentName={studentName} lessons={lessons} now={now} />
      )}
      <Fact label={t.current.homeworks}>
        {homeworks.length > 0 ? (
          <View style={styles.list}>
            {homeworks.map((homework) => {
              const { assignmentId } = homework;
              const facts = [
                markedCounts(homework.marks, t, m.teacher.card.countsOf),
                homework.deadlineAt ? format(t.current.homeworkDeadline, { date: shortDay(homework.deadlineAt, locale, zone, now) }) : null,
                homework.photos,
              ].filter((fact): fact is string => fact !== null);
              return (
                <AboutRow
                  key={homework.key}
                  onPress={assignmentId ? () => navigation.replace({ screen: 'teacher.student.review', studentId, assignmentId }) : undefined}
                  spoken={[homework.title, homework.chip.label, ...facts].join('. ')}
                  testID={`about-homework-${homework.key}`}
                >
                  <View style={styles.homeworkHead}>
                    <Text variant="bodyStrong" style={styles.shrink}>
                      {homework.title}
                    </Text>
                    <Chip label={homework.chip.label} tone={homework.chip.tone} size="sm" />
                  </View>
                  <Facts line={unbrokenFacts(facts.join(' · '))} />
                </AboutRow>
              );
            })}
          </View>
        ) : (
          <Muted>{t.current.noHomeworks}</Muted>
        )}
      </Fact>
    </AboutBlock>
  );
}

/**
 * In place of the last lessons: the first one, when it is set — «Занятий пока не было» was read as «nobody has planned any» (Анна) —,
 * else the site's words.
 */
function NoLessonsYet({ studentId, studentName, lessons, now }: Pick<AboutTopicsProps, 'studentId' | 'studentName' | 'lessons' | 'now'>) {
  const navigation = useAppNavigation();
  const { dict } = useI18n();
  const t = dict.students.about;
  const { lesson, known } = useComingLesson({ id: studentId, name: studentName }, lessons, now);
  if (!lesson) {
    return <Fact label={t.current.lessons}>{known ? <Muted>{t.current.noLessons}</Muted> : <Skeleton width="60%" />}</Fact>;
  }
  const { lessonId } = lesson;
  const [first = '', ...rest] = lesson.facts;
  return (
    <AboutRow
      onPress={lessonId ? () => navigation.open({ screen: 'planner.lessonBoard', lessonId, studentId }) : undefined}
      spoken={[lesson.label, ...lesson.facts].join('. ')}
      testID="about-first-lesson"
    >
      <Fact label={lesson.label}>
        <FactValue>{keepFact(first)}</FactValue>
        {rest.length > 0 ? <Facts line={joinFacts(rest)} /> : null}
      </Fact>
    </AboutRow>
  );
}

const useStyles = makeStyles((t) => ({
  list: { gap: t.space.md },
  topic: { gap: t.space.xs },
  // The day takes a line of its own where it has no room beside the counts.
  topicFoot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: t.space.md, rowGap: t.space.xxxs },
  homeworkHead: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, flexWrap: 'wrap' },
  shrink: { flexShrink: 1 },
}));
