import { View } from 'react-native';

import { keepWhen } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, SectionCaption, Text } from '@/ui';

import { lessonNameLines, type LaterLessons as LaterLessonsView } from './overview-model';

export type LaterLessonsProps = {
  later: LaterLessonsView;
  /** A row opens the board of its lesson. */
  onOpen: (lesson: { id: string }) => void;
  /** «Ещё сегодня: 1» opens the schedule. */
  onMore: () => void;
};

export type LiveLessonsProps = {
  /** The other lessons that are on right now (`alsoLive`); nothing — nothing is drawn. */
  lessons: readonly { id: string; who: string }[];
  /** A row opens the board of its lesson. */
  onOpen: (lesson: { id: string }) => void;
};

/** «Идёт  Открытое занятие · Логарифмические уравнения»: a second lesson that is on beside the shown one, under a hairline of its card. */
export function LiveLessons({ lessons, onOpen }: LiveLessonsProps) {
  const styles = useStyles();
  const { tablet } = useTheme();
  const { dict } = useI18n();
  const live = dict.planner.lessonStatus.ACTIVE;
  if (lessons.length === 0) return null;
  return (
    <View style={styles.block} testID="teacher-home-live">
      {lessons.map((lesson) => (
        <PressableScale
          key={lesson.id}
          accessibilityRole="button"
          accessibilityLabel={`${live}, ${lesson.who}`}
          scaleTo={1}
          onPress={() => onOpen(lesson)}
          testID={`teacher-home-live-${lesson.id}`}
          style={styles.row}
          pressedStyle={styles.pressed}
        >
          <Text variant="bodyStrong" color="greenText">
            {live}
          </Text>
          <Text variant="body" numberOfLines={3} style={styles.text}>
            {lessonNameLines(lesson.who, tablet)}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

/**
 * What comes after the nearest lesson, under a hairline of the same card (owner 24.12.2026, 99 §7.2): the overview shows the
 * whole day, not one lesson. One is a line «Дальше: Даша Белова · 17:40»; several have a caption — without it nothing says
 * what the rows are — and read «17:40  Даша Белова».
 */
export function LaterLessons({ later, onOpen, onMore }: LaterLessonsProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.teacherHome.next;

  if (later.kind === 'then') {
    const [before = '', after = ''] = t.then.split('{who}');
    return (
      <View style={styles.block} testID="teacher-home-later">
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={format(t.then, { who: later.who, when: later.when })}
          scaleTo={1}
          onPress={() => onOpen(later)}
          testID={`teacher-home-later-${later.id}`}
          style={styles.row}
          pressedStyle={styles.pressed}
        >
          <Text variant="body" color="textMuted" tabular numberOfLines={3} style={styles.text}>
            {before}
            <Text variant="bodyStrong">{later.who}</Text>
            {keepWhen(format(after, { when: later.when }))}
          </Text>
        </PressableScale>
      </View>
    );
  }
  return (
    <View style={[styles.block, styles.today]} testID="teacher-home-later">
      <SectionCaption style={styles.caption}>{t.laterToday}</SectionCaption>
      {later.rows.map((row) => (
        <PressableScale
          key={row.id}
          accessibilityRole="button"
          accessibilityLabel={`${row.time}, ${row.who}`}
          scaleTo={1}
          onPress={() => onOpen(row)}
          testID={`teacher-home-later-${row.id}`}
          style={styles.row}
          pressedStyle={styles.pressed}
        >
          <Text variant="bodyStrong" tabular>
            {row.time}
          </Text>
          <Text variant="body" numberOfLines={3} style={styles.text}>
            {lessonNameLines(row.who, theme.tablet)}
          </Text>
        </PressableScale>
      ))}
      {later.hidden > 0 ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={format(t.moreToday, { n: later.hidden })}
          scaleTo={1}
          onPress={onMore}
          testID="teacher-home-later-more"
          style={styles.row}
          pressedStyle={styles.pressed}
        >
          <Text variant="body" color="textMuted" tabular style={styles.text}>
            {format(t.moreToday, { n: later.hidden })}
          </Text>
          <Icon name="chevronRight" size={theme.sizes.icon.md} color="textMuted" />
        </PressableScale>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The last row brings room of its own: the padding of the card under it would read as a hole.
  block: { borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder, paddingTop: t.space.xxs, marginBottom: -t.space.sm },
  today: { paddingTop: t.space.md },
  caption: { paddingHorizontal: 0, paddingTop: 0 },
  row: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.xxs },
  text: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
}));
