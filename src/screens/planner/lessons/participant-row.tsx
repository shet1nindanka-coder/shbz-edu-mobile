import { View } from 'react-native';

import type { DerivedLessonStatus } from '@/domain/lesson-status';
import { makeStyles, useTheme } from '@/theme';
import { FactLine, Icon, PressableScale, Spinner, Text, accessibilityLabelOf } from '@/ui';

import type { ClassRow } from './board-logic';
import { PresenceAvatar } from './presence-avatar';
import { SegmentScale } from './segment-scale';
import type { ClassRowView } from './use-board-signal';

export type ParticipantRowProps = {
  row: ClassRow;
  view: ClassRowView;
  /** His red numbers with a solution nobody has looked at, part by part. */
  unseen?: { main: readonly boolean[]; extra: readonly boolean[] };
  lessonStatus: DerivedLessonStatus;
  /** The AI plan of this student is being built: the set is not there yet. */
  planPending: boolean;
  /** The student whose numbers the panel next to the list shows (tablet). */
  selected?: boolean;
  divider?: boolean;
  onPress: () => void;
};

/**
 * One student of the lesson (docs/design/glass-over-paper.md §7 «The class on the lesson board»; owner 22.12.2026): four
 * lines, a deliberate exception to «a row is a title and one caption» — the name with «3/7» on the right, his OWN topic where
 * the lesson is not called by it (or that he has no numbers yet), the scale of his numbers, and one signal only when the teacher is needed: marks that were not saved
 * before anything about the student. Before the lesson
 * there is neither scale nor «3/7»: «Логарифмы · 7 номеров» under the name, and «номеров пока нет» in ink under who has none, so that he
 * is seen among the others the day before. The whole row opens the student's numbers.
 *
 * After the lesson the figure counts what counts as done — green and yellow — and has a check before it, when there is anything: a minute
 * earlier the same «7/9» counted what was marked, and «4/9» in its place read as lost marks. Without numbers the row says whether he was
 * there: three bare names were all that was left of such a lesson.
 */
export function ParticipantRow({ row, view, unseen, lessonStatus, planPending, selected = false, divider = true, onPress }: ParticipantRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const live = lessonStatus === 'ACTIVE';
  const signal = view.signal?.drawn ? view.signal : null;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabelOf(view.label)}
      accessibilityState={{ selected }}
      onPress={onPress}
      scaleTo={1}
      testID={`lesson-participant-toggle-${row.id}`}
      style={[styles.row, divider ? styles.divider : null, selected ? styles.selected : null]}
      pressedStyle={styles.pressed}
    >
      <PresenceAvatar name={row.studentName} present={row.present} live={live} />
      <View style={styles.texts}>
        <View style={styles.head}>
          <Text variant="bodyStrong" numberOfLines={2} style={styles.name}>
            {row.studentName}
          </Text>
          {planPending ? (
            <Spinner size={theme.sizes.icon.sm} color="accentSolid" />
          ) : view.figure ? (
            <View style={styles.figure}>
              {view.counted ? (
                <View testID={`lesson-participant-solved-${row.id}`}>
                  <Icon name="check" size={theme.sizes.icon.sm} color="greenText" />
                </View>
              ) : null}
              <Text variant="smallBold" tabular numberOfLines={1}>
                {view.figure}
              </Text>
            </View>
          ) : null}
        </View>
        {view.attendance ? (
          <Text
            variant={view.attendance.toMark ? 'smallStrong' : 'small'}
            color={view.attendance.toMark ? 'textStrong' : 'textMuted'}
            testID={`lesson-participant-attendance-${row.id}`}
          >
            {view.attendance.text}
          </Text>
        ) : view.noNumbers ? (
          <Text variant="smallStrong" color="textStrong" testID={`lesson-participant-no-numbers-${row.id}`}>
            {view.noNumbers}
          </Text>
        ) : view.facts.length > 0 ? (
          <FactLine facts={view.facts} testID={`lesson-participant-facts-${row.id}`} />
        ) : view.topic ? (
          <View style={styles.topic}>
            <Text variant="small" color="textMuted" numberOfLines={1} style={styles.topicName}>
              {view.topic.topic}
            </Text>
            {view.topic.more ? (
              // «и ещё 1» stays whole: without it nobody sees that there are several topics.
              <Text variant="small" color="textMuted" numberOfLines={1}>
                {view.topic.more}
              </Text>
            ) : null}
          </View>
        ) : null}
        {row.total > 0 && lessonStatus !== 'PLANNED' ? (
          <View style={styles.scale}>
            <SegmentScale main={row.main} extra={row.extra} unseen={unseen} selected={selected} testID={`lesson-participant-scale-${row.id}`} />
          </View>
        ) : null}
        {signal ? (
          <Text
            variant={signal.color === 'yellowText' ? 'smallStrong' : 'smallBold'}
            color={signal.color}
            tabular
            style={styles.signal}
            testID={`lesson-participant-signal-${row.id}`}
          >
            {signal.text}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.row, flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md, paddingVertical: t.space.md, paddingHorizontal: t.space.card },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  selected: { backgroundColor: t.colors.rowSelected },
  pressed: { opacity: 0.6 },
  texts: { flex: 1, minWidth: 0, gap: t.space.xxxs, minHeight: t.sizes.avatarSm, justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: t.space.md },
  name: { flexShrink: 1 },
  figure: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  topic: { flexDirection: 'row', gap: t.space.xxs },
  topicName: { flexShrink: 1 },
  scale: { paddingTop: t.space.xxs },
  signal: { paddingTop: t.space.xxs },
}));
