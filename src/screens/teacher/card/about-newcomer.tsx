import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { TeacherHomeworkAssignment, TeacherStudentLesson } from '@/api/types';
import { shortDay } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Card, LoadingState, Text } from '@/ui';

import { joinFacts, keepTail } from '../facts-line';
import { newcomerHomeworks, newcomerState } from './about-logic';
import { AboutRow, FactValue, Facts, Muted } from './about-parts';
import { useComingLesson } from './use-coming-lesson';

export type AboutNewcomerProps = {
  studentId: string;
  studentName: string;
  /** Since when he is at the school (the head of the card). */
  createdAt: string | undefined;
  /** When he was at work last, however long ago (`isNewcomer` looks at two months); null — never. */
  lastActivityAt: string | null;
  /** The teacher's own lessons with him; null — they could not be read, undefined — not yet. */
  lessons: readonly TeacherStudentLesson[] | null | undefined;
  /** What he has been given; null and undefined as above. */
  assignments: readonly TeacherHomeworkAssignment[] | null | undefined;
  now: number;
  /** The note about him, under the card. */
  tail: ReactNode;
};

/** The longest the card waits for what it is made of. */
const READS_WAIT_MS = 2000;

/**
 * «Сводка» of a student nobody has worked with yet, or not for two months (`isNewcomer`): since when he is here, whether he was ever at work
 * (`newcomerState`), his first lesson, what he has been given, and
 * what is still missing (owner 09.12.2026) — a homework or a lesson; that one is the main button. «Об ученике пока нечего рассказать»
 * did not tell a teacher who had been given him today whether the lesson of Wednesday was set (Игорь), and the first homework turned the
 * card into four blocks of zeros, where nothing asked for the lesson any more (Анна).
 *
 * It is drawn once all of that is known: the first lesson came a moment later and moved «Выдать ДЗ» to where «Составить занятие» had been,
 * under the finger (Софья's card of Вера).
 */
export function AboutNewcomer({ studentId, studentName, createdAt, lastActivityAt, lessons, assignments, now, tail }: AboutNewcomerProps) {
  const styles = useStyles();
  const navigation = useAppNavigation();
  const i18n = useI18n();
  const { dict, m, locale, zone } = i18n;
  const t = dict.students.about;
  const mt = m.teacher.card;
  const { lesson, known } = useComingLesson({ id: studentId, name: studentName }, lessons, now);
  const isKnown = createdAt !== undefined && assignments !== undefined && known;
  const [settled, setSettled] = useState(isKnown);
  if (!settled && isKnown) setSettled(true);
  useEffect(() => {
    if (settled) return;
    const timer = setTimeout(() => setSettled(true), READS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [settled]);
  if (!settled) return <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="about-loading" />;

  const homeworks = newcomerHomeworks(assignments ?? [], now, locale, zone, i18n);
  const given = homeworks.length > 0;
  const lessonId = lesson?.lessonId ?? null;
  const assign = (
    <Button
      key="assign"
      label={given ? mt.oneMoreHomework : t.emptyAssign}
      leftIcon="send"
      variant={given ? 'outline' : 'primary'}
      onPress={() => navigation.replace({ screen: 'teacher.student.assign', studentId })}
      testID="about-empty-assign"
    />
  );
  // The lesson is what is missing: its button is the first one.
  const asksLesson = given && !lesson;
  const compose = (
    <Button
      key="compose"
      label={lesson ? mt.oneMoreLesson : t.emptyCompose}
      leftIcon="plus"
      variant={asksLesson ? 'primary' : 'outline'}
      onPress={() => navigation.open({ screen: 'planner.lessonNew', studentId })}
      testID="about-empty-compose"
    />
  );
  return (
    <>
      <Card testID="about-empty">
        <View style={styles.body}>
          <View style={styles.texts}>
            <Text variant="emptyTitle" accessibilityRole="header">
              {createdAt ? format(mt.since, { date: shortDay(createdAt, locale, zone, now) }) : t.emptyTitle}
            </Text>
            {createdAt ? <Muted testID="about-not-started">{newcomerState(lastActivityAt, studentName, now, locale, zone, i18n)}</Muted> : null}
          </View>
          {lesson ? (
            <AboutRow
              onPress={lessonId ? () => navigation.open({ screen: 'planner.lessonBoard', lessonId, studentId }) : undefined}
              spoken={[lesson.label, ...lesson.facts].join('. ')}
              testID="about-first-lesson"
            >
              <FactValue>{lesson.label}</FactValue>
              <Facts line={joinFacts(lesson.facts)} />
            </AboutRow>
          ) : null}
          {homeworks.map((homework) => (
            <AboutRow
              key={homework.id}
              onPress={() => navigation.replace({ screen: 'teacher.student.review', studentId, assignmentId: homework.id })}
              spoken={[homework.title, ...homework.facts].join('. ')}
              testID={`about-first-homework-${homework.id}`}
            >
              <FactValue>{homework.title}</FactValue>
              {homework.facts.length > 0 ? <Facts line={joinFacts(homework.facts)} /> : null}
            </AboutRow>
          ))}
          {/* «Сводка появится сама, когда будут … занятия или ДЗ»: once there is one, it is not what the page waits for. */}
          {given || lesson ? null : (
            <Hint>
              <Muted>{keepTail(t.emptyHint)}</Muted>
            </Hint>
          )}
          <View style={styles.actions}>{asksLesson ? [compose, assign] : [assign, compose]}</View>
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
