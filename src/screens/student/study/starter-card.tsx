import { View } from 'react-native';

import { format, plural, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Card, Text, accessibilityLabelOf } from '@/ui';

export type StarterCardProps = {
  /** Open lessons the student can press for right now (`countUpcomingOpenLessons`): the rows of «Можно записаться». */
  openLessonCount: number;
  /** A lesson of his own is ahead or on: it stands over this card, and the first step has been made. */
  hasLesson: boolean;
  onSignUp: () => void;
  onOpenSchedule: () => void;
  onOpenTheory: () => void;
  testID?: string;
};

/**
 * «С чего начать» (site `components/student-starter-card.tsx`; owner, 09.12.2026, after Duolingo and
 * Skyeng: a newcomer gets the next step, not zeros). One line — what this page is for, in the words of «дз» — and the buttons, which say the rest themselves:
 * two paragraphs stood over «Открыть расписание», which is not what «Занятие» calls the same step, «Записаться» (Глеб, Алиса, Марк,
 * round 8). How many open lessons there are is said with the button. While there is none, the schedule is only a place to look at;
 * with a lesson of his own the step has been done, and the card does not call to it again (Тимур).
 */
export function StarterCard({ openLessonCount, hasLesson, onSignUp, onOpenSchedule, onOpenTheory, testID }: StarterCardProps) {
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const t = dict.studentHome.starter;
  const copy = m.student.home;
  const id = (part: string) => (testID ? `${testID}-${part}` : undefined);

  return (
    <Card testID={testID}>
      <Text variant="cardTitle" accessibilityRole="header">
        {t.title}
      </Text>
      <Text variant="body" color="textMuted" style={styles.line} testID={id('homework')}>
        {m.studentWork.list.empty}
      </Text>
      <View style={styles.actions}>
        {hasLesson ? null : openLessonCount > 0 ? (
          <Button
            label={copy.starterSignUp}
            accessibilityLabel={accessibilityLabelOf([copy.starterSignUp, format(plural(locale, openLessonCount, copy.openLessonsForms), { n: openLessonCount })], '. ')}
            leftIcon="calendarPlus"
            fullWidth
            onPress={onSignUp}
            testID={id('sign-up')}
          />
        ) : (
          <Button label={t.schedule} variant="outline" rightIcon="forward" fullWidth onPress={onOpenSchedule} testID={id('schedule')} />
        )}
        <Button label={m.shell.tabs.theory} variant="outline" leftIcon="bookOpen" fullWidth onPress={onOpenTheory} testID={id('theory')} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  line: { marginTop: t.space.xs },
  actions: { marginTop: t.space.lg, gap: t.space.sm },
}));
