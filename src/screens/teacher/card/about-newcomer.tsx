import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { TeacherStudentLesson } from '@/api/types';
import { useStudentNextLessonRead } from '@/components/student-next-lesson';
import { shortDay } from '@/domain/dates';
import { formatLessonWhen } from '@/domain/lesson-when';
import { guessNameGender } from '@/domain/person-name';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint, useCurrentUser } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Card, LoadingState, Text } from '@/ui';

import { joinFacts, keepTail } from '../facts-line';
import { newcomerLesson } from './about-logic';
import { AboutRow, FactValue, Facts, Muted } from './about-parts';
import { useTeacherSchedule } from './use-other-lesson';

export type AboutNewcomerProps = {
  studentId: string;
  studentName: string;
  /** Since when he is at the school (the head of the card). */
  createdAt: string | undefined;
  /** The teacher's own lessons with him; null — they could not be read, undefined — not yet. */
  lessons: readonly TeacherStudentLesson[] | null | undefined;
  now: number;
  /** The note about him, under the card. */
  tail: ReactNode;
};

/** The longest the card waits for what it is made of. */
const READS_WAIT_MS = 2000;

/**
 * «Сводка» of a student nobody has worked with yet: since when he is here, his first lesson, and where to start (owner 09.12.2026) —
 * issue a homework or compose a lesson. «Об ученике пока нечего рассказать» did not tell a teacher who had been given him today whether
 * the lesson of Wednesday was set (Игорь).
 *
 * It is drawn once all of that is known: the first lesson came a moment later and moved «Выдать ДЗ» to where «Составить занятие» had been,
 * under the finger (Софья's card of Вера).
 */
export function AboutNewcomer({ studentId, studentName, createdAt, lessons, now, tail }: AboutNewcomerProps) {
  const styles = useStyles();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.about;
  const mt = m.teacher.card;
  const schedule = useTeacherSchedule();
  const nextLesson = useStudentNextLessonRead({ id: studentId, name: studentName });
  const isTeacher = useCurrentUser().role === 'TEACHER';
  const next = newcomerLesson(lessons ?? undefined, nextLesson.at, schedule, now);
  const isKnown = createdAt !== undefined && lessons !== undefined && (schedule !== undefined || !isTeacher) && (next !== null || !nextLesson.reading);
  const [settled, setSettled] = useState(isKnown);
  if (!settled && isKnown) setSettled(true);
  useEffect(() => {
    if (settled) return;
    const timer = setTimeout(() => setSettled(true), READS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [settled]);
  const label = next && lessons?.some((lesson) => lesson.status === 'FINISHED') ? mt.nextLesson : mt.firstLesson;
  const facts = next ? [formatLessonWhen(next.at, now, locale, dict.planner.common.days, zone), next.withOther ? mt.withOther : null].filter((fact): fact is string => fact !== null) : [];
  const lessonId = next?.lessonId ?? null;
  if (!settled) return <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="about-loading" />;
  return (
    <>
      <Card testID="about-empty">
        <View style={styles.body}>
          <View style={styles.texts}>
            <Text variant="emptyTitle" accessibilityRole="header">
              {createdAt ? format(mt.since, { date: shortDay(createdAt, locale, zone, now) }) : t.emptyTitle}
            </Text>
            {createdAt ? <Muted testID="about-not-started">{mt.notStarted[guessNameGender(studentName) ?? 'unknown']}</Muted> : null}
          </View>
          {next ? (
            <AboutRow
              onPress={lessonId ? () => navigation.open({ screen: 'planner.lessonBoard', lessonId, studentId }) : undefined}
              spoken={[label, ...facts].join('. ')}
              testID="about-first-lesson"
            >
              <FactValue>{label}</FactValue>
              <Facts line={joinFacts(facts)} />
            </AboutRow>
          ) : null}
          <Hint>
            <Muted>{keepTail(t.emptyHint)}</Muted>
          </Hint>
          <View style={styles.actions}>
            <Button label={t.emptyAssign} leftIcon="send" onPress={() => navigation.replace({ screen: 'teacher.student.assign', studentId })} testID="about-empty-assign" />
            <Button
              label={next ? mt.oneMoreLesson : t.emptyCompose}
              leftIcon="plus"
              variant="outline"
              onPress={() => navigation.open({ screen: 'planner.lessonNew', studentId })}
              testID="about-empty-compose"
            />
          </View>
        </View>
      </Card>
      {tail}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg },
  texts: { gap: t.space.xxxs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md },
}));
