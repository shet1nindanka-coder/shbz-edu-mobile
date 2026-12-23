import { View } from 'react-native';

import type { StatsStudentRow } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { SectionCaption, StatusBar, Text, TextButton } from '@/ui';

import { journeySteps, reasonTexts, type StatsTextContext, type StepView } from '../logic';
import { LevelDots } from './level-dots';

export type JourneyBodyProps = {
  student: StatsStudentRow;
  context: StatsTextContext;
};

/**
 * A student's way through the topics (the site's «По темам»): why he needs attention, then a step per topic in the order of
 * the first work — when, the marks as a bar, the level. The step of the last work says «сейчас», a stuck one has a red bar
 * at its left. The three counts are spoken.
 */
export function JourneyBody({ student, context }: JourneyBodyProps) {
  const styles = useStyles();
  const t = context.texts.progress.row;
  const reasons = reasonTexts(student, context);
  const steps = journeySteps(student, context);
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
      {step.trouble ? <View style={[styles.trouble, divider ? null : styles.troubleLast]} /> : null}
      <View style={styles.line}>
        <Text variant="bodyStrong" style={styles.title}>
          {step.title}
        </Text>
        <LevelDots level={step.level} silent />
      </View>
      <View style={styles.line}>
        <Text variant="small" color="textMuted" tabular style={styles.title}>
          {step.when}
        </Text>
        {step.current ? (
          <Text variant="small" color="textMuted">
            {step.current}
          </Text>
        ) : null}
      </View>
      <StatusBar counts={step.counts} style={styles.bar} />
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
  // In the side padding of the sheet or the panel: every title stands on one line with the student's name.
  trouble: {
    position: 'absolute',
    left: -t.space.md,
    top: t.space.md,
    bottom: t.space.md,
    width: t.space.xxs,
    borderRadius: t.radii.full,
    backgroundColor: t.status.RED.solid,
  },
  troubleLast: { bottom: 0 },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  title: { flex: 1, minWidth: 0 },
  bar: { marginTop: t.space.xs },
  link: { alignSelf: 'flex-start' },
}));
