import { View } from 'react-native';

import type { AssignBoardTopic, StudentOverviewDto, TeacherHomeworkAssignment } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Skeleton, Text } from '@/ui';

import { unbrokenFacts } from '../facts-line';
import { noMistakesNamed, overviewMistakes, unsolvedNumbers } from './about-logic';
import { AboutBlock, Fact, FactValue, Muted } from './about-parts';

export type AboutWeakProps = {
  weak: StudentOverviewDto['weak'];
  /** He is at the school for less than a month (`daysAtSchool`): the thirty days of the label are longer than that. */
  isNew: boolean;
  /** Whether anything was handed in is read there; `null` — it could not be read, undefined — not yet. */
  assignments: readonly TeacherHomeworkAssignment[] | null | undefined;
  /** «Выдать» of this student: the marks of every number; `null` and undefined as above. */
  topics: readonly AssignBoardTopic[] | null | undefined;
  now: number;
  /** A topic of «Не решено» was pressed: its numbers are chosen on «Выдать». */
  onUnsolvedTopic: (topicId: string) => void;
};

/**
 * Where he fails: the mistakes of the homework with the topics they were made in, and the numbers that are not solved. A topic of «Не
 * решено» leads to «Выдать» on it: the fact asked for that very step, and the topic had to be found there again. The API sends no
 * mistake of a single number, and none is shown.
 */
export function AboutWeak({ weak, isNew, assignments, topics, now, onUnsolvedTopic }: AboutWeakProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.students.about;
  const mt = m.teacher.card;
  const mistakes = overviewMistakes(weak.mistakes, t);
  const none = { notIssued: t.discipline.noHomework, notDue: mt.errorsNotDue, nothingSent: mt.errorsNothingSent, unchecked: mt.errorsUnchecked, unnamed: mt.errorsUnnamed, none: mt.errorsNoneFound };
  // «— 1» does not go down to a line of its own.
  const count = (topic: string, n: number) => format(t.weak.topicCount, { topic, n }).replace(/ — (?=\d+$)/, '\u00a0—\u00a0');
  return (
    <AboutBlock title={t.weak.title} testID="about-weak">
      <Fact label={isNew ? mt.newLabels.errors : t.weak.errors}>
        {mistakes.length > 0 ? (
          mistakes.map((mistake) => <FactValue key={mistake.label}>{count(mistake.label, mistake.n)}</FactValue>)
        ) : weak.errorTopics.length > 0 ? null : assignments === undefined ? (
          <Skeleton width="60%" />
        ) : (
          <Muted testID="about-no-errors">{assignments === null ? t.weak.noErrors : none[noMistakesNamed(assignments, now)]}</Muted>
        )}
        {weak.errorTopics.length > 0 ? (
          <Muted testID="about-error-topics">{unbrokenFacts(format(mt.errorsByTopic, { topics: weak.errorTopics.map((topic) => count(topic.topic, topic.count)).join(', ') }))}</Muted>
        ) : null}
      </Fact>
      <Fact label={t.weak.redTopics}>
        {weak.redTopics.length > 0 ? (
          weak.redTopics.map((topic) => {
            const numbers = unsolvedNumbers(topics ?? undefined, topic.id, m.teacher);
            return (
              <PressableScale
                key={topic.id}
                accessibilityRole="button"
                accessibilityLabel={[format(m.teacher.assign.fromUnsolved, { topic: topic.title, n: topic.red }), numbers].filter(Boolean).join('. ')}
                scaleTo={1}
                onPress={() => onUnsolvedTopic(topic.id)}
                pressedStyle={styles.pressed}
                testID={`about-unsolved-${topic.id}`}
                style={styles.unsolved}
              >
                <View style={styles.unsolvedTexts}>
                  <Text variant="bodyStrong">{topic.title}</Text>
                  {/* Its place is kept while the numbers are read. */}
                  {numbers || topics === undefined ? <Muted testID={`about-red-numbers-${topic.id}`}>{numbers ?? '\u00a0'}</Muted> : null}
                </View>
                <Text variant="bodyStrong" tabular>
                  {topic.red}
                </Text>
                <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />
              </PressableScale>
            );
          })
        ) : (
          <Muted>{t.weak.noRed}</Muted>
        )}
      </Fact>
    </AboutBlock>
  );
}

const useStyles = makeStyles((t) => ({
  unsolved: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.xxs },
  unsolvedTexts: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  pressed: { opacity: 0.6 },
}));
