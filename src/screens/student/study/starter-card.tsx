import { View } from 'react-native';

import { keepEnd, keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Card, Text } from '@/ui';

export type StarterCardProps = {
  /** Open lessons the student can press for right now (`countUpcomingOpenLessons`): the rows of «Можно записаться». */
  openLessonCount: number;
  /** A lesson of his own is ahead or on: it stands over this card, and the first step has been made. */
  hasLesson: boolean;
  onOpenSchedule: () => void;
  onOpenTheory: () => void;
  testID?: string;
};

/**
 * «С чего начать» (site `components/student-starter-card.tsx`; owner, 09.12.2026, after Duolingo and
 * Skyeng: a newcomer gets the next step, not zeros). Two plain lines: the open lessons, and where homework will be and what is
 * solved — a newcomer's hints are off, and as a hint nobody read it. Of the theory its button says it all. The
 * site's first line goes on from its second («А пока можно…») and its second names «Мои ДЗ», so the app has its own wording of
 * both. With a lesson of his own the first line has been done and goes: the card called to sign up right after the sign-up (Тимур).
 */
export function StarterCard({ openLessonCount, hasLesson, onOpenSchedule, onOpenTheory, testID }: StarterCardProps) {
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const t = dict.studentHome.starter;
  // What follows the colon goes to the next line whole: «…занятие: в» / «расписании 9 занятий» read as a slip.
  const line =
    openLessonCount > 0
      ? format(plural(locale, openLessonCount, m.student.home.openLessonsForms), { n: openLessonCount }).replace(/: .+$/, (tail) => `: ${keepTogether(tail.slice(2))}`)
      : t.noOpenLessons;

  return (
    <Card testID={testID}>
      <Text variant="cardTitle" accessibilityRole="header">
        {t.title}
      </Text>
      {hasLesson ? null : (
        <Text variant="body" color="textMuted" style={styles.line} testID={testID ? `${testID}-line` : undefined}>
          {line}
        </Text>
      )}
      <Text variant="body" color="textMuted" style={styles.line} testID={testID ? `${testID}-homework` : undefined}>
        {/* A sentence begins a line of its own: two of them in a run were torn in the middle of both. */}
        {m.student.home.starterHomework.split('\n').map(keepEnd).join('\n')}
      </Text>
      <View style={styles.actions}>
        <Button label={t.schedule} variant={hasLesson ? 'outline' : 'primary'} rightIcon="forward" fullWidth onPress={onOpenSchedule} testID={testID ? `${testID}-schedule` : undefined} />
        <Button
          label={m.shell.tabs.theory}
          variant="outline"
          leftIcon="bookOpen"
          fullWidth
          onPress={onOpenTheory}
          testID={testID ? `${testID}-theory` : undefined}
        />
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  line: { marginTop: t.space.xs },
  actions: { marginTop: t.space.lg, gap: t.space.sm },
}));
