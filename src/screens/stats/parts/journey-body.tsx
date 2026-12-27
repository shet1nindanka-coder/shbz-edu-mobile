import { View } from 'react-native';

import type { StatsStudentRow } from '@/api/types';
import { useI18n } from '@/i18n';
import { markedCounts } from '@/screens/teacher/card/about-logic';
import { unbrokenFacts } from '@/screens/teacher/facts-line';
import { makeStyles } from '@/theme';
import { SectionCaption, StatusBar, Text, TextButton } from '@/ui';

import { journeySteps, reasonTexts, type StatsTextContext, type StepView } from '../logic';

export type JourneyBodyProps = {
  student: StatsStudentRow;
  context: StatsTextContext;
};

/**
 * A student's way through the topics (the site's «По темам»): why he needs attention, then a step per topic in the order of
 * the first work — when, the marks as a bar with their words, the level in words. A stuck one says «трудно» in red. Nothing here needs a
 * key: of a strip, dots and a full red bar the only explanation was behind «i» (разработчик).
 */
export function JourneyBody({ student, context }: JourneyBodyProps) {
  const styles = useStyles();
  const t = context.texts.progress.row;
  const { dict, m } = useI18n();
  const reasons = reasonTexts(student, context);
  const steps = journeySteps(student, context, (marks) => markedCounts(marks, dict.students.about, m.teacher.card.countsOf));
  return (
    <View style={styles.body} testID="stats-journey-body">
      {reasons.length > 0 ? (
        <View style={styles.reasons} testID="stats-journey-reasons">
          {reasons.map((reason) => (
            <Text key={reason} variant="small" color="label">
              {reason}
            </Text>
          ))}
        </View>
      ) : null}
      {steps.length === 0 ? (
        <Text variant="small" color="textMuted" testID="stats-journey-empty">
          {t.noTopics}
        </Text>
      ) : (
        <View>
          <SectionCaption style={styles.caption}>{t.details}</SectionCaption>
          {steps.map((step, index) => (
            <JourneyStep key={step.id} step={step} divider={index < steps.length - 1} />
          ))}
        </View>
      )}
    </View>
  );
}

function JourneyStep({ step, divider }: { step: StepView; divider: boolean }) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel={step.accessibilityLabel} style={[styles.step, divider ? styles.divider : styles.last]} testID={`stats-step-${step.id}`}>
      <View style={styles.line}>
        <Text variant="bodyStrong" style={styles.title}>
          {step.title}
        </Text>
        {step.level && step.level.level > 0 ? (
          <Text variant="small" color="textMuted">
            {step.level.label}
          </Text>
        ) : null}
      </View>
      <View style={styles.line}>
        <Text variant="small" color="textMuted" tabular style={styles.title}>
          {step.when}
        </Text>
        {step.trouble ? (
          <Text variant="smallStrong" color="redText" testID={`stats-step-trouble-${step.id}`}>
            {step.trouble}
          </Text>
        ) : null}
      </View>
      <StatusBar counts={step.counts} style={styles.bar} />
      <Text variant="small" color="textMuted" tabular>
        {unbrokenFacts(step.marks)}
      </Text>
    </View>
  );
}

export type JourneyCardLinkProps = { onPress: () => void };

/** «Карточка ученика» — the way out of the statistics, under the student's way. */
export function JourneyCardLink({ onPress }: JourneyCardLinkProps) {
  const styles = useStyles();
  const { m } = useI18n();
  return <TextButton label={m.stats.journey.openCard} onPress={onPress} style={styles.link} testID="stats-journey-card" />;
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg },
  reasons: { gap: t.space.xxs },
  caption: { paddingHorizontal: 0, paddingBottom: t.space.xxs },
  step: { gap: t.space.xxxs, paddingVertical: t.space.md },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  // The end of the list: the sheet or the panel brings the gap to its footer.
  last: { paddingBottom: 0 },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  title: { flex: 1, minWidth: 0 },
  bar: { marginTop: t.space.xs, marginBottom: t.space.xxs },
  link: { alignSelf: 'flex-start' },
}));
