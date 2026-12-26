import { Fragment } from 'react';
import { View } from 'react-native';

import { factsOf, keepWhen } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { FactLine, Icon, PressableScale, SectionCaption, Text } from '@/ui';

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
 * whole day, not one lesson. One is a line «Дальше: Даша Белова · 17:40–18:25»; several have a caption — without it nothing says
 * what the rows are — and read «17:40–18:25  Даша Белова».
 */
export function LaterLessons({ later, onOpen, onMore }: LaterLessonsProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.teacherHome.next;

  if (later.kind === 'then') {
    const [lead = '', at = ''] = factsOf(t.then);
    // «Открытое занятие · Производная» has a dot of its own.
    const [name = '', ...topic] = factsOf(later.who);
    return (
      <View style={styles.block} testID="teacher-home-later">
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={format(t.then, { who: later.who, when: later.whenSpoken })}
          scaleTo={1}
          onPress={() => onOpen(later)}
          testID={`teacher-home-later-${later.id}`}
          style={styles.row}
          pressedStyle={styles.pressed}
        >
          <FactLine
            variant="body"
            tabular
            facts={[
              <Fragment key="who">
                {lead.replace('{who}', '')}
                <Text variant="bodyStrong">{name}</Text>
              </Fragment>,
              ...topic.map((part) => (
                <Text key={part} variant="bodyStrong">
                  {part}
                </Text>
              )),
              keepWhen(format(at, { when: later.when })),
            ]}
            style={styles.text}
          />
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
          accessibilityLabel={`${row.timeSpoken}, ${row.who}`}
          scaleTo={1}
          onPress={() => onOpen(row)}
          testID={`teacher-home-later-${row.id}`}
          style={styles.row}
          pressedStyle={styles.pressed}
        >
          <Text variant="bodyStrong" tabular numberOfLines={1} style={styles.time}>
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
  // One width in every row (tabular digits), so the names stand on one edge.
  time: { flexShrink: 0 },
  text: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
}));
