import { View } from 'react-native';

import type { StudentOverviewDto } from '@/api/types';
import { joinCounts } from '@/domain/join-counts';
import { MAX_NUMBER_LEVEL } from '@/domain/topic-progress';
import { format, plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

import { unbrokenFacts } from '../facts-line';
import { weekBarHeights, weekSpan, weeksAtSchool } from './about-logic';
import { AboutBlock, Fact, FactValue, Muted } from './about-parts';

const WEEK_BAR_MAX = 40;

export type AboutLevelProps = {
  level: StudentOverviewDto['level'];
  topics: StudentOverviewDto['current']['topics'];
  /** Since when he is at the school; undefined — not read. */
  createdAt: string | undefined;
};

/**
 * How well and how fast. «Решено» is a green mark, «засчитано» a green or a yellow one, as everywhere in the app: the site calls both
 * «решено» here, and 27 stood over bars of 0, 0, 1 and 20. So the figure is the sum of its four bars, and each of them says which week it is
 * (the weeks are the school's, Moscow: under the site's bars there are no dates). The site's figures of 7 and of 30 days are
 * other spans than either and are left out: the overview has the seven days.
 *
 * Of a student who came this month the weeks before him are left out; of his first one the figure is enough.
 */
export function AboutLevel({ level, topics, createdAt }: AboutLevelProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale } = useI18n();
  const t = dict.students.about;
  const mt = m.teacher.card;
  const here = weeksAtSchool(level, createdAt);
  const counted = here.reduce((sum, { count }) => sum + count, 0);
  const bars = weekBarHeights(
    here.map(({ count }) => count),
    WEEK_BAR_MAX,
  );
  const weeks = here.map(({ count, start }, index) => ({ count, height: bars[index], span: weekSpan(start, locale) }));
  const topicLevels = topics.filter((topic) => topic.maxSolvedLevel !== null);
  return (
    <AboutBlock title={t.level.title} testID="about-level">
      <Fact label={t.level.clean}>
        {level.cleanPercent !== null ? (
          <>
            <FactValue>{format(t.level.cleanValue, { percent: level.cleanPercent })}</FactValue>
            <Muted>
              {unbrokenFacts(
                joinCounts([
                  [level.green, t.counts.solved],
                  [level.yellow, t.counts.yellow],
                  [level.red, t.counts.red],
                ]),
              )}
            </Muted>
          </>
        ) : (
          <Muted>{t.level.noMarks}</Muted>
        )}
      </Fact>
      <Fact label={mt.counted}>
        <FactValue testID="about-counted">{here.length < level.solvedByWeek.length ? counted : format(mt.countedValue, { n: counted })}</FactValue>
        {weeks.length > 1 ? (
          <View
            style={styles.weeks}
            accessible
            accessibilityRole="image"
            accessibilityLabel={format(mt.countedWeeks, { weeks: weeks.map(({ span, count }) => `${span.spoken} ${count}`).join(', ') })}
            testID="about-weeks"
          >
            <View style={styles.bars}>
              {weeks.map(({ count, height }, index) => (
                <View key={index} style={styles.week}>
                  <Text variant="captionStrong" tabular>
                    {count}
                  </Text>
                  <View
                    style={[
                      styles.bar,
                      {
                        height,
                        // An empty week is a grey stub on the baseline (`cardBorder` is clear in the light palette);
                        // only the bars of past weeks are dimmed, a dimmed stub would vanish again.
                        backgroundColor: count > 0 ? theme.colors.accentSolid : theme.colors.line2,
                        opacity: count > 0 && index < weeks.length - 1 ? 0.55 : 1,
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
            {/* A row of their own: a week of two months has two lines, and its bar would be lifted off the baseline. */}
            <View style={styles.spans}>
              {weeks.map(({ span }, index) => (
                <View key={index} style={styles.week}>
                  <Text variant="dock" color="textMuted" align="center" numberOfLines={2}>
                    {span.shown}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        <Hint>
          <Muted>{mt.countedHint}</Muted>
        </Hint>
      </Fact>
      <Fact label={t.level.lesson}>
        {level.lessonAverage ? (
          <FactValue>{format(plural(locale, level.lessonAverage.total, mt.lessonAverageForms), { solved: level.lessonAverage.solved })}</FactValue>
        ) : (
          <Muted>{t.level.noLessons}</Muted>
        )}
      </Fact>
      {topicLevels.length > 0 ? (
        <Fact label={t.level.levels}>
          {topicLevels.map((topic) => (
            <FactValue key={topic.id}>{format(mt.topicLevel, { topic: topic.title, level: topic.maxSolvedLevel ?? 0, max: MAX_NUMBER_LEVEL })}</FactValue>
          ))}
        </Fact>
      ) : null}
    </AboutBlock>
  );
}

const useStyles = makeStyles((t) => ({
  weeks: { gap: t.space.xxs, paddingTop: t.space.xs },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space.sm },
  spans: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  week: { flex: 1, minWidth: 0, maxWidth: 88, alignItems: 'center', gap: t.space.xxs },
  bar: { width: '100%', borderRadius: 4 },
}));
