import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import type { TeacherStudentRow } from '@/api/types';
import { MoreButton } from '@/components/action-sheet';
import { deadlineCaption } from '@/domain/deadline-caption';
import { homeworkAssignmentLabelWithTopics } from '@/domain/homework-label';
import { studentRowDetails } from '@/domain/student-row-details';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useNowTick } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Button, ListRow, LoadingState, Text } from '@/ui';

import { shortWhen } from './short-when';

export type StudentSummaryProps = { student: TeacherStudentRow };

export type StudentSummaryActionsProps = {
  student: TeacherStudentRow;
  /** «⋯»: the login to copy, reset the password. */
  onActions: (student: TeacherStudentRow) => void;
};

/** How many rows each block of the summary shows; the rest is on the student's card. */
const SUMMARY_ROWS = 4;

/**
 * The selected student next to the list (tablet; docs/design/glass-over-paper.md §7 "Tablet", texts: §1a):
 * who it is with the details line of the row («ДЗ до 7 дек. · занимался вчера»), the homeworks that are
 * still open (the deadline and «1/3») and the lessons ahead (when). Everything here is a way into the student's card — the review, a
 * homework, a lesson board; the card itself opens by the button of the panel's footer (`StudentSummaryActions`).
 *
 * The homeworks and the lessons are the reads of the card's «Проверка ДЗ» and «Занятия» segments (the same
 * cache entries), so opening the card afterwards shows them at once.
 */
export function StudentSummary({ student }: StudentSummaryProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const now = useNowTick(60_000);

  const homeworks = useQuery({
    queryKey: qk('teacherStudents', 'getStudentHomeworks', student.id),
    queryFn: () => api.teacherStudents.getStudentHomeworks(student.id),
  });
  const lessons = useQuery({
    queryKey: qk('teacherStudents', 'listStudentLessons', student.id),
    queryFn: () => api.teacherStudents.listStudentLessons(student.id),
  });

  // Open homework only, in the server's attention order; the completed ones are on the card.
  const open = homeworks.data?.assignments.filter((assignment) => assignment.solvedCount < assignment.totalNumbers).slice(0, SUMMARY_ROWS);
  const ahead = lessons.data?.lessons.filter((lesson) => lesson.status !== 'FINISHED').slice(0, SUMMARY_ROWS);

  const details = studentRowDetails(student, student.name, now, locale, dict.students.row, zone);

  return (
    <View style={styles.summary} testID={`student-summary-${student.id}`}>
      <View style={styles.head}>
        <Avatar name={student.name} size={theme.sizes.avatarLg} />
        <View style={styles.titles}>
          <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={2}>
            {student.name}
          </Text>
          {details ? (
            // Never cut: the spaces inside a fact do not break, so the line wraps between the facts (95 §2.4).
            <Text variant="small" color="textMuted">
              {details}
            </Text>
          ) : null}
        </View>
      </View>

      <View>
        <Text variant="kicker" color="textMuted" accessibilityRole="header" style={styles.caption}>
          {dict.student.homeworks.kicker}
        </Text>
        {open ? (
          open.length > 0 ? (
            open.map((assignment, index) => {
              const deadline = deadlineCaption(assignment.deadlineAt, false, now, locale, m.common.deadline, zone);
              return (
                <ListRow
                  key={assignment.id}
                  title={homeworkAssignmentLabelWithTopics(assignment, locale)}
                  // The topic at the end is what tells one homework (and one lesson) from another: not cut.
                  titleLines={3}
                  subtitle={deadline.text}
                  subtitleTone={deadline.attention ? 'attention' : 'muted'}
                  meta={format(m.common.numbers.doneOf, { done: assignment.solvedCount, total: assignment.totalNumbers })}
                  inset={0}
                  divider={index < open.length - 1}
                  onPress={() => navigation.open({ screen: 'teacher.student.review', studentId: student.id, assignmentId: assignment.id })}
                  testID={`student-summary-homework-${assignment.id}`}
                />
              );
            })
          ) : (
            <ListRow title={homeworks.data?.assignments.length ? dict.student.submissions.allDone : dict.students.review.emptyTitle} inset={0} divider={false} />
          )
        ) : homeworks.isError ? null : (
          <LoadingState variant="list" count={2} accessibilityLabel={m.common.a11y.loading} />
        )}
      </View>

      {ahead && ahead.length > 0 ? (
        <View>
          <Text variant="kicker" color="textMuted" accessibilityRole="header" style={styles.caption}>
            {dict.students.detail.tabLessons}
          </Text>
          {ahead.map((lesson, index) => {
            // A lesson with no time says so instead of the day it was created (93 §2.13.2).
            const when = lesson.startsAt ? shortWhen(lesson.startsAt, now, locale, zone) : dict.planner.common.noTimeShort;
            return (
              <ListRow
                key={lesson.id}
                title={lesson.title}
                titleLines={3}
                subtitle={when}
                accessibilityLabel={[lesson.title, when].join('. ')}
                inset={0}
                divider={index < ahead.length - 1}
                onPress={() => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id })}
                testID={`student-summary-lesson-${lesson.id}`}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/**
 * The footer of the summary's panel, the same row as in the panel of «Занятия»: «Открыть» (the student's card) and, at the
 * right edge, «⋯». Out of the head, where the two left the name of a student a third of an upright iPad's panel.
 */
export function StudentSummaryActions({ student, onActions }: StudentSummaryActionsProps) {
  const styles = useStyles();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  return (
    <View style={styles.actions}>
      <Button
        label={dict.planner.common.open}
        // The name starts with the visible word (voice control, WCAG 2.5.3) and says whose card.
        accessibilityLabel={format(m.teacher.students.openCardOf, { name: student.name })}
        rightIcon="forward"
        onPress={() => navigation.open({ screen: 'teacher.student.about', studentId: student.id })}
        style={styles.open}
        testID={`student-summary-open-${student.id}`}
      />
      <MoreButton name={student.name} onPress={() => onActions(student)} testID={`student-actions-${student.id}`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  summary: { gap: t.space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  titles: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  caption: { paddingBottom: t.space.xxs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  open: { flex: 1 },
}));
