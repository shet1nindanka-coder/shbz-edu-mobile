import { View } from 'react-native';

import { keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Card, Text } from '@/ui';

export type StarterCardProps = {
  /** Open lessons ahead the student is not in yet (`countUpcomingOpenLessons`). */
  openLessonCount: number;
  onOpenSchedule: () => void;
  onOpenTheory: () => void;
  testID?: string;
};

/**
 * «С чего начать» (site `components/student-starter-card.tsx`; owner, 09.12.2026, after Duolingo and
 * Skyeng: a newcomer gets the next step, not zeros). An empty state is one line and its actions (design
 * §1a): the line about open lessons stays, the site's two explaining lines go into the Hint. The site's line goes on from
 * the first of them («А пока можно…»), so the app has its own wording of it.
 */
export function StarterCard({ openLessonCount, onOpenSchedule, onOpenTheory, testID }: StarterCardProps) {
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
      <Text variant="body" color="textMuted" style={styles.line} testID={testID ? `${testID}-line` : undefined}>
        {line}
      </Text>
      <Hint>
        <View style={styles.hint}>
          <Text variant="hint" color="textMuted">
            {t.homework}
          </Text>
          <Text variant="hint" color="textMuted">
            {t.theory}
          </Text>
        </View>
      </Hint>
      <View style={styles.actions}>
        <Button label={t.schedule} rightIcon="forward" fullWidth onPress={onOpenSchedule} testID={testID ? `${testID}-schedule` : undefined} />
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
  hint: { marginTop: t.space.xs, gap: t.space.xxs },
  actions: { marginTop: t.space.lg, gap: t.space.sm },
}));
