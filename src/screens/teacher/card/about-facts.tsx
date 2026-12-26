import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { StudentOverviewDto } from '@/api/types';
import { shortDay } from '@/domain/dates';
import { joinCounts } from '@/domain/join-counts';
import { factsOf, nameLines } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, Chip, FactLine, Icon, PressableScale, StatusBar, Text } from '@/ui';

import { joinFacts, unbrokenFacts } from '../facts-line';
import { daysAgoText, lessonExtraTopics, markedCounts, overviewHomeworkChip, overviewLessonResult, overviewMistakes, weekBarHeights } from './about-logic';

export type AboutFactsProps = {
  overview: StudentOverviewDto;
  /** The names of the last homework, by when they were issued (`homeworkNames`); one it does not know is called by its topic. */
  homeworkNames: ReadonlyMap<number, string>;
  /** «Сейчас» of "N days ago", in ms. */
  now: number;
  /** A tablet lays the four blocks out in two columns. */
  columns: boolean;
  /** A topic of «Не решено» was pressed: its numbers are chosen on «Выдать». */
  onUnsolvedTopic: (topicId: string) => void;
  /** Ends the second column of a tablet: it is the shorter one, and a hole would stand under it. */
  tail?: ReactNode;
};

const WEEK_BAR_MAX = 40;

/**
 * The four blocks of «Об ученике» (the site's `StudentOverviewView`): what the student works on now, level
 * and pace, mistakes and weak spots, discipline. Everything is counted from data — no AI here; the summary in
 * words is the portrait card above. The next numbers are never named (owner decision 01.12.2026), and there
 * is no «Разборы последних ошибок» block. A topic of «Не решено» leads to «Выдать» on it: the fact asked for that very step, and the topic
 * had to be found there again.
 */
export function AboutFacts({ overview, homeworkNames, now, columns, onUnsolvedTopic, tail }: AboutFactsProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.about;
  const { current, level, weak, discipline } = overview;
  const mistakes = overviewMistakes(weak.mistakes, t);
  const topicLevels = current.topics.filter((topic) => topic.maxSolvedLevel !== null);
  const bars = weekBarHeights(level.solvedByWeek, WEEK_BAR_MAX);
  const date = (value: string) => shortDay(value, locale, zone, now);

  const currentBlock = (
    <Block title={t.current.title} testID="about-current">
      {current.topics.length > 0 ? (
        <View style={styles.list}>
          {current.topics.map((topic) => (
            <View key={topic.id} style={styles.topic} testID={`about-topic-${topic.id}`}>
              <Text variant="bodyStrong">{topic.title}</Text>
              {/* The bar shows the statuses, so the site's sentence with the same four figures is spoken, not drawn. */}
              <StatusBar
                counts={{ green: topic.green, yellow: topic.yellow, red: topic.red, none: Math.max(0, topic.total - topic.green - topic.yellow - topic.red) }}
                accessibilityLabel={format(t.current.progress, {
                  percent: topic.solvedPercent,
                  counts: joinCounts([
                    [topic.green, t.counts.green],
                    [topic.yellow, t.counts.yellow],
                    [topic.red, t.counts.red],
                  ]),
                  total: topic.total,
                })}
              />
              {/* Under the bar, not next to the title: a long topic pushed the day onto a line of its own. */}
              <View style={styles.topicFoot}>
                <Muted>{unbrokenFacts(markedCounts(topic, t, m.teacher.card.countsOf))}</Muted>
                {topic.lastActivityAt ? <Muted>{daysAgoText(topic.lastActivityAt, now, zone, t, locale)}</Muted> : null}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Muted>{t.current.noTopics}</Muted>
      )}
      <Fact label={t.current.lessons}>
        {current.lessons.length > 0 ? (
          <View style={styles.list}>
            {current.lessons.map((lesson, index) => (
              <View key={index} style={styles.lesson}>
                {/* The day stands under it: an auto-title is «Математика» here, not «Математика, пятница 18:30» (98 R7). */}
                <Text variant="bodyStrong">{nameLines(lesson.nameNearTime?.trim() || t.current.untitledLesson)}</Text>
                <Facts line={joinFacts([date(lesson.date), lessonExtraTopics(lesson).join(', ')].filter(Boolean))} />
                <Facts line={unbrokenFacts(overviewLessonResult(lesson, t))} />
              </View>
            ))}
          </View>
        ) : (
          <Muted>{t.current.noLessons}</Muted>
        )}
      </Fact>
      <Fact label={t.current.homeworks}>
        {current.homeworks.length > 0 ? (
          <View style={styles.list}>
            {current.homeworks.map((homework, index) => {
              const chip = overviewHomeworkChip(homework, t);
              return (
                <View key={index} style={styles.homework}>
                  <View style={styles.homeworkHead}>
                    <Text variant="bodyStrong" style={styles.shrink}>
                      {homeworkNames.get(Date.parse(homework.issuedAt)) ?? (homework.topic?.trim() || t.current.noTopicHomework)}
                    </Text>
                    <Chip label={chip.label} tone={chip.tone} size="sm" />
                  </View>
                  <Facts
                    line={unbrokenFacts(
                      [
                        markedCounts(homework, t, m.teacher.card.countsOf),
                        homework.deadlineAt ? format(t.current.homeworkDeadline, { date: date(homework.deadlineAt) }) : null,
                      ]
                        .filter(Boolean)
                        .join(' · '),
                    )}
                  />
                </View>
              );
            })}
          </View>
        ) : (
          <Muted>{t.current.noHomeworks}</Muted>
        )}
      </Fact>
    </Block>
  );

  const levelBlock = (
    <Block title={t.level.title} testID="about-level">
      <Fact label={t.level.clean}>
        {level.cleanPercent !== null ? (
          <>
            <Text variant="body">{format(t.level.cleanValue, { percent: level.cleanPercent })}</Text>
            <Muted>
              {unbrokenFacts(
                joinCounts([
                  [level.green, t.counts.green],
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
      <Fact label={t.level.recent}>
        <Text variant="body">
          {unbrokenFacts(
            format(t.level.recentValue, {
              week: level.solvedLast7Days,
              month: level.solvedLast30Days,
            }),
          )}
        </Text>
      </Fact>
      <Fact label={t.level.weeks}>
        {/* Solved per week, the current one on the right. The weeks follow the statistics' (Moscow) buckets,
            so there are no dates under the bars — the site's rule. */}
        <View
          style={styles.weeks}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${t.level.weeksAria}: ${level.solvedByWeek.join(', ')}`}
          testID="about-weeks"
        >
          {level.solvedByWeek.map((count, index) => (
            <View key={index} style={styles.week}>
              <Text variant="captionStrong">{count}</Text>
              <View
                style={[
                  styles.bar,
                  {
                    height: bars[index],
                    // An empty week is a grey stub on the baseline (`cardBorder` is clear in the light palette);
                    // only the bars of past weeks are dimmed, a dimmed stub would vanish again.
                    backgroundColor: count > 0 ? theme.colors.accentSolid : theme.colors.line2,
                    opacity: count > 0 && index < level.solvedByWeek.length - 1 ? 0.55 : 1,
                  },
                ]}
              />
            </View>
          ))}
        </View>
      </Fact>
      <Fact label={t.level.lesson}>
        {level.lessonAverage ? (
          <Text variant="body">
            {format(plural(locale, level.lessonAverage.total, t.level.lessonValueForms), {
              solved: level.lessonAverage.solved,
            })}
          </Text>
        ) : (
          <Muted>{t.level.noLessons}</Muted>
        )}
      </Fact>
      {topicLevels.length > 0 ? (
        <Fact label={t.level.levels}>
          {topicLevels.map((topic) => (
            <Text key={topic.id} variant="body">
              {format(t.level.topicLevel, {
                topic: topic.title,
                level: topic.maxSolvedLevel ?? 0,
              })}
            </Text>
          ))}
        </Fact>
      ) : null}
    </Block>
  );

  const weakBlock = (
    <Block title={t.weak.title} testID="about-weak">
      <Fact label={t.weak.errors}>
        {mistakes.length > 0 ? (
          mistakes.map((mistake) => (
            <Text key={mistake.label} variant="body">
              {format(t.weak.topicCount, {
                topic: mistake.label,
                n: mistake.n,
              })}
            </Text>
          ))
        ) : (
          <Muted>{t.weak.noErrors}</Muted>
        )}
      </Fact>
      {weak.errorTopics.length > 0 ? (
        <Fact label={t.weak.errorTopics}>
          {weak.errorTopics.map((topic) => (
            <Text key={topic.topic} variant="body">
              {format(t.weak.topicCount, {
                topic: topic.topic,
                n: topic.count,
              })}
            </Text>
          ))}
        </Fact>
      ) : null}
      <Fact label={t.weak.redTopics}>
        {weak.redTopics.length > 0 ? (
          weak.redTopics.map((topic) => (
            <PressableScale
              key={topic.id}
              accessibilityRole="button"
              accessibilityLabel={format(m.teacher.assign.fromUnsolved, { topic: topic.title, n: topic.red })}
              scaleTo={1}
              onPress={() => onUnsolvedTopic(topic.id)}
              pressedStyle={styles.pressed}
              testID={`about-unsolved-${topic.id}`}
              style={styles.unsolved}
            >
              <Text variant="body" style={styles.unsolvedTitle}>
                {topic.title}
              </Text>
              <Text variant="body" tabular>
                {topic.red}
              </Text>
              <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />
            </PressableScale>
          ))
        ) : (
          <Muted>{t.weak.noRed}</Muted>
        )}
        {weak.lessonNotSolved > 0 ? <Muted>{format(t.weak.lessonNotSolved, { n: weak.lessonNotSolved })}</Muted> : null}
      </Fact>
    </Block>
  );

  const disciplineBlock = (
    <Block title={t.discipline.title} testID="about-discipline">
      <Fact label={t.discipline.attendance}>
        {discipline.attendance.total > 0 ? (
          <Text variant="body">
            {unbrokenFacts(
              joinCounts([
                [discipline.attendance.present, t.counts.present],
                [discipline.attendance.late, t.counts.late],
                [discipline.attendance.absent, t.counts.absent],
                [discipline.attendance.excused, t.counts.excused],
              ]),
            )}
          </Text>
        ) : (
          <Muted>{t.discipline.noAttendance}</Muted>
        )}
      </Fact>
      <Fact label={t.discipline.homework}>
        {discipline.homework.total > 0 ? (
          <>
            <Text variant="body">
              {unbrokenFacts(
                joinCounts([
                  [discipline.homework.done, t.counts.done],
                  [discipline.homework.partial, t.counts.partial],
                  [discipline.homework.untouched, t.counts.untouched],
                ]),
              )}
            </Text>
            {discipline.homework.overdue > 0 ? (
              <Muted>
                {format(t.discipline.homeworkOverdue, {
                  n: discipline.homework.overdue,
                })}
              </Muted>
            ) : null}
          </>
        ) : (
          <Muted>{t.discipline.noHomework}</Muted>
        )}
      </Fact>
      <Fact label={t.discipline.activity}>
        {discipline.lastActivityAt ? (
          <>
            <Text variant="body">{format(t.discipline.activeDays, { n: discipline.activeDays30 })}</Text>
            <Muted>
              {format(t.discipline.lastActivity, {
                when: daysAgoText(discipline.lastActivityAt, now, zone, t, locale),
              })}
            </Muted>
          </>
        ) : (
          <Muted>{t.discipline.noActivity}</Muted>
        )}
      </Fact>
    </Block>
  );

  if (!columns) {
    return (
      <View style={styles.stack}>
        {currentBlock}
        {levelBlock}
        {weakBlock}
        {disciplineBlock}
      </View>
    );
  }
  return (
    <View style={styles.columns}>
      <View style={styles.column}>
        {currentBlock}
        {weakBlock}
      </View>
      <View style={styles.column}>
        {levelBlock}
        {disciplineBlock}
        {tail}
      </View>
    </View>
  );
}

function Block({ title, testID, children }: { title: string; testID: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <Card testID={testID}>
      <View style={styles.block}>
        <Text variant="sectionTitle" accessibilityRole="header">
          {title}
        </Text>
        {children}
      </View>
    </Card>
  );
}

/** A label and its value under it: one line of facts. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.fact}>
      <Text variant="captionStrong" color="label">
        {label}
      </Text>
      {children}
    </View>
  );
}

/** Facts joined by dots, a line of `unbrokenFacts` / `joinFacts`: it wraps between them. */
function Facts({ line }: { line: string }) {
  return <FactLine facts={factsOf(line)} accessibilityLabel={line} />;
}

function Muted({ children }: { children: ReactNode }) {
  return (
    <Text variant="small" color="textMuted">
      {children}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space.block },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.space.block,
  },
  column: { flex: 1, minWidth: 0, gap: t.space.block },
  block: { gap: t.space.lg },
  fact: { gap: t.space.xxs, minWidth: 0 },
  list: { gap: t.space.md },
  topic: { gap: t.space.xs },
  // The day takes a line of its own where it has no room beside the counts.
  topicFoot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: t.space.md, rowGap: t.space.xxxs },
  lesson: { gap: t.space.xxxs },
  homework: { gap: t.space.xxxs },
  homeworkHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    flexWrap: 'wrap',
  },
  shrink: { flexShrink: 1 },
  unsolved: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.xxs },
  unsolvedTitle: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  weeks: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space.sm },
  week: { width: 36, alignItems: 'center', gap: t.space.xxs },
  bar: { width: '100%', borderRadius: 4 },
}));
