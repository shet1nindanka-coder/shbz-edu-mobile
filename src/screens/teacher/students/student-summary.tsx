import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import type { TeacherHomeworkAssignment, TeacherStudentLesson, TeacherStudentRow } from '@/api/types';
import { MoreButton } from '@/components/action-sheet';
import { LessonRowBase, lessonRunning, type LessonRowMark } from '@/components/lesson-row';
import { useLostPicks } from '@/components/lost-picks';
import { homeworkAssignmentLabelWithTopics } from '@/domain/homework-label';
import { factsOf, keepTimes, keepWhen, longestWordWidth } from '@/domain/keep-together';
import { formatLessonWhen, lessonUntilText } from '@/domain/lesson-when';
import { studentRowDetails } from '@/domain/student-row-details';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useNowTick } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Button, FactLine, ListRow, LoadingState, SectionCaption, Text, useTextScale } from '@/ui';

import { lessonsForSummary } from '../card/lessons-logic';
import { reviewSummary } from '../card/review-summary';
import { useOpenDoubts } from '../card/use-open-doubts';
import { useOtherTeacherLesson, useTeacherSchedule } from '../card/use-other-lesson';
import { unbrokenFacts } from '../facts-line';

export type StudentSummaryProps = { student: TeacherStudentRow };

const NO_LESSONS: readonly TeacherStudentLesson[] = [];
const NO_HOMEWORKS: readonly TeacherHomeworkAssignment[] = [];
/** Nothing is answered here: that is done on his card. */
const NOTHING_ANSWERED: ReadonlySet<string> = new Set();

/**
 * The selected student next to the list (tablet; docs/design/glass-over-paper.md §7 "Tablet", texts: §1a):
 * the homeworks that are still open (the deadline, or that it waits for the teacher, and «1/3») and the lessons ahead (what and when; his name is the head, so no row repeats it),
 * under them a line about a nearer one with another teacher (`useOtherTeacherLesson`). Who it is and the way into his card stand over them
 * (`StudentSummaryHead`). All of them: the panel scrolls, and four of five read as «that is all». A lesson without a time is quiet and stands
 * last (`lessonsForSummary`): red here was read as something wrong with the student.
 * Two kinds of rows in one panel, so each has its caption under the name (98 §3.7). Everything here is a way into the student's card — the review, a
 * homework, a lesson board.
 *
 * The homeworks and the lessons are the reads of the card's «Проверка ДЗ» and «Занятия» segments (the same
 * cache entries), so opening the card afterwards shows them at once.
 */
export function StudentSummary({ student }: StudentSummaryProps) {
  const styles = useStyles();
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
  const open = homeworks.data?.assignments.filter((assignment) => assignment.solvedCount < assignment.totalNumbers);
  // «на проверку · 3 номера» is one figure here, on the overview and in his «ДЗ» (100 §3.1).
  const { open: doubts } = useOpenDoubts(student.id, open ?? NO_HOMEWORKS, NOTHING_ANSWERED);
  const ahead = lessons.data
    ? lessonsForSummary(
        lessons.data.lessons.filter((lesson) => lesson.status !== 'FINISHED'),
        (lesson) => lessonRunning(lesson, now),
      )
    : undefined;

  const lost = useLostPicks(ahead?.filter((lesson) => lesson.planPending) ?? NO_LESSONS);

  // His row says «занятие сегодня в 17:40» of a lesson with anybody, and here are the teacher's own.
  const { text: otherLesson } = useOtherTeacherLesson(student.nextLessonAt, lessons.data?.lessons, useTeacherSchedule(), now);

  return (
    <View style={styles.summary} testID={`student-summary-${student.id}`}>
      <View>
        <SectionCaption style={styles.caption}>{m.shell.tabs.homeworks}</SectionCaption>
        {open ? (
          open.length > 0 ? (
            open.map((assignment, index) => {
              // Dated as on his «ДЗ», word for word: «ДЗ до 2 янв.» and «до субботы» of one homework were two dates.
              // One that was sent in time stood here with nothing but a day that is over: whose move it was nobody could tell.
              const { captionAlone, attention, done } = reviewSummary(assignment, now, locale, dict, m, zone, { doubts: doubts.get(assignment.id), aiConsent: homeworks.data?.aiConsent });
              return (
                <ListRow
                  key={assignment.id}
                  title={homeworkAssignmentLabelWithTopics(assignment, locale)}
                  // The topic at the end is what tells one homework (and one lesson) from another: not cut.
                  titleLines={3}
                  subtitle={keepTimes(unbrokenFacts(captionAlone))}
                  subtitleLines={2}
                  subtitleTone={attention ? 'attention' : 'muted'}
                  meta={done}
                  inset={0}
                  divider={index < open.length - 1}
                  onPress={() => navigation.open({ screen: 'teacher.student.review', studentId: student.id, assignmentId: assignment.id })}
                  testID={`student-summary-homework-${assignment.id}`}
                />
              );
            })
          ) : (
            <ListRow title={homeworks.data?.assignments.length ? m.teacher.students.allDone : dict.students.review.emptyTitle} titleLines={2} inset={0} divider={false} />
          )
        ) : homeworks.isError ? null : (
          <LoadingState variant="list" count={2} accessibilityLabel={m.common.a11y.loading} />
        )}
      </View>

      {ahead && (ahead.length > 0 || otherLesson) ? (
        <View>
          <SectionCaption style={styles.caption}>{dict.students.detail.tabLessons}</SectionCaption>
          {ahead.map((lesson, index) => {
            const common = dict.planner.common;
            // A lesson with no time says so instead of the day it was created (93 §2.13.2).
            const when = lesson.startsAt ? formatLessonWhen(lesson.startsAt, now, locale, common.days, zone) : common.noTimeShort;
            const active = lessonRunning(lesson, now);
            // His set has numbers: the AI has only refused to change them, and the lesson is ready (as in «Занятия», `lessonChips`).
            // One student, one set: in the words of his card, not «ошибка подбора: 1».
            const gone = lesson.planPending && lost.has(lesson.id, lesson.participantId);
            // Only while there is a time ahead: then his set is really missing.
            const due = lesson.startsAt !== null && (active || Date.parse(lesson.startsAt) > now);
            const failed = due && (gone || lesson.planError !== null) && lesson.items.length === 0 ? m.planner.planState.pickFailed : null;
            const picking = lesson.planPending && !gone;
            const mark: LessonRowMark = active ? { kind: 'status', status: 'ACTIVE' } : picking ? { kind: 'selecting', ready: 0, total: 1 } : null;
            return (
              <LessonRowBase
                key={lesson.id}
                title={lesson.nameNearTime}
                caption={lesson.startsAt ? keepWhen(when) : when}
                errors={failed}
                mark={mark}
                accessibilityLabel={[
                  lesson.title,
                  when,
                  lessonUntilText(lesson, now, locale, m.common.schedule.until, zone),
                  active ? dict.planner.lessonStatus.ACTIVE : null,
                  failed ?? (picking ? dict.students.lessons.aiPicking : null),
                ]
                  .filter(Boolean)
                  .join('. ')}
                inset={0}
                divider={index < ahead.length - 1}
                // On him, as from his card: in a class he had to be looked for once more.
                onPress={() => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id, studentId: student.id })}
                testID={`student-summary-lesson-${lesson.id}`}
              />
            );
          })}
          {otherLesson ? (
            <Text variant="small" color="textMuted" style={ahead.length > 0 ? styles.other : null} testID="student-summary-lesson-other">
              {otherLesson}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export type StudentSummaryHeadProps = {
  student: TeacherStudentRow;
  /** «⋯»: «Выдать ДЗ», the login to copy, reset the password. */
  onActions: (student: TeacherStudentRow) => void;
};

/**
 * Over the lists, in the fixed head of the panel: the name with what the lists do not say («не решено: 4 · занимался сегодня»), and under
 * it, on a row of their own, «Открыть» (the student's card) and, at the right edge, «⋯». At the bottom of the panel the button was
 * half a screen away from the name it opens; beside the name the two left it a third of an upright iPad's panel. A name with a word that has no
 * room beside the avatar («Крестовоздвиженская-Оболенская» on an upright iPad was torn in the middle of it) stands under it.
 */
export function StudentSummaryHead({ student, onActions }: StudentSummaryHeadProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const { scale } = useTextScale();
  const now = useNowTick(60_000);
  const details = studentRowDetails({ ...student, nextLessonAt: null, homeworkDueAt: null }, student.name, now, locale, dict.students.row, zone);
  return (
    <View style={styles.header}>
      <View style={styles.head}>
        <Avatar name={student.name} size={theme.sizes.avatarLg} />
        <View style={[styles.titles, { flexBasis: longestWordWidth(student.name, theme.typography.sectionTitle.fontSize * scale) }]}>
          <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={3}>
            {student.name}
          </Text>
          {details ? (
            // Never cut: the line wraps between the facts (95 §2.4), and no dot is left at the end of one.
            <FactLine facts={factsOf(details)} accessibilityLabel={details} />
          ) : null}
        </View>
      </View>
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
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  summary: { gap: t.space.lg },
  header: { gap: t.space.lg },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.md },
  titles: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: t.space.xxxs },
  // On the left edge of the rows under it.
  caption: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: t.space.xxs },
  other: { paddingTop: t.space.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  open: { flex: 1 },
}));
