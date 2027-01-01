import { Fragment } from 'react';
import { View } from 'react-native';

import { factsOf, keepTogether, keepWhen } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { FactLine, Icon, PressableScale, SectionCaption, Text, useTextScale, useWideTablet } from '@/ui';

import { lessonNameParts, type LaterLessons as LaterLessonsView } from './overview-model';
import { PairRows, type PairRow } from './pair-rows';

/** The width of «Логарифмические» in the text of a row: with less room beside the time a name goes under it, or it is torn. */
const LONG_WORD = 136;
/** «18:40–19:25» in the semibold of a row: the column of the times has one width in every row, so all names stand on one edge. */
const SPAN_WIDTH = 102;

export type LaterLessonsProps = {
  later: LaterLessonsView;
  /** A row opens the board of its lesson. */
  onOpen: (lesson: { id: string }) => void;
  /** «Ещё сегодня: 2» opens today in the schedule. */
  onMore: () => void;
};

export type LiveLessonsProps = {
  /** The other lessons that are on right now (`alsoLive`); nothing — nothing is drawn. */
  lessons: readonly { id: string; who: string; until: string; untilSpoken: string }[];
  /** A row opens the board of its lesson. */
  onOpen: (lesson: { id: string }) => void;
};

/**
 * «до 17:35  Открытое занятие»: a second lesson that is on beside the shown one, under a hairline of its card — till when, in the
 * column of the times of the rows under it. That it «идёт» is said by the first one right above and by the green, and it is spoken.
 */
export function LiveLessons({ lessons, onOpen }: LiveLessonsProps) {
  const styles = useStyles();
  if (lessons.length === 0) return null;
  return (
    <View style={styles.block} testID="teacher-home-live">
      {lessons.map((lesson) => (
        <PressableScale
          key={lesson.id}
          accessibilityRole="button"
          accessibilityLabel={`${lesson.untilSpoken}, ${lesson.who}`}
          scaleTo={1}
          onPress={() => onOpen(lesson)}
          testID={`teacher-home-live-${lesson.id}`}
          style={[styles.row, styles.named]}
          pressedStyle={styles.pressed}
        >
          <TimeAndName time={keepTogether(lesson.until)} who={lesson.who} live />
        </PressableScale>
      ))}
    </View>
  );
}

/** The time and the name of a row, on the first line of each other; a large text of the OS has the name under the time. */
function TimeAndName({ time, who, live = false, note }: { time: string; who: string; live?: boolean; note?: string }) {
  const styles = useStyles();
  const { tablet } = useTheme();
  const { scale } = useTextScale();
  const { title, facts } = lessonNameParts(who, tablet);
  return (
    <>
      <Text variant="bodyStrong" color={live ? 'greenText' : undefined} tabular numberOfLines={1} style={[styles.time, { minWidth: SPAN_WIDTH * scale }]}>
        {time}
      </Text>
      <View style={[styles.name, { flexBasis: LONG_WORD * scale }]}>
        <Text variant="body" numberOfLines={3}>
          {title}
        </Text>
        {facts.length > 0 ? <FactLine facts={facts} color="label" /> : null}
        {note ? <Text variant="small">{note}</Text> : null}
      </View>
    </>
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
  const wide = useWideTablet();
  const { dict, m } = useI18n();
  const t = dict.teacherHome.next;
  const then = later.before ? m.teacher.home.alsoToday : t.then;
  const notes = { noNumbers: m.common.lesson.noNumbers, nobody: dict.planner.lessonsList.nobodyEnrolled };

  if (later.kind === 'then') {
    const [lead = '', at = ''] = factsOf(then);
    // «Открытое занятие · Производная» has a dot of its own.
    const [name = '', ...topic] = factsOf(later.who);
    return (
      <View style={styles.block} testID="teacher-home-later">
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={[format(then, { who: later.who, when: later.whenSpoken }), later.note && notes[later.note]].filter(Boolean).join(', ')}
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
              later.note ? (
                <Text key="note" color="textMuted">
                  {keepTogether(notes[later.note])}
                </Text>
              ) : null,
            ]}
            style={styles.text}
          />
        </PressableScale>
      </View>
    );
  }
  const rows: PairRow[] = later.rows.map((row) => ({
    key: row.id,
    render: () => (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={[row.timeSpoken, row.who, row.note && notes[row.note]].filter(Boolean).join(', ')}
        scaleTo={1}
        onPress={() => onOpen(row)}
        testID={`teacher-home-later-${row.id}`}
        style={[styles.row, styles.named]}
        pressedStyle={styles.pressed}
      >
        <TimeAndName time={row.time} who={row.who} note={row.note ? notes[row.note] : undefined} />
      </PressableScale>
    ),
  }));
  if (later.hidden > 0) {
    rows.push({
      key: 'more',
      render: () => (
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
      ),
    });
  }
  return (
    <View style={[styles.block, styles.today]} testID="teacher-home-later">
      <SectionCaption style={styles.caption}>{later.before ? m.teacher.home.alsoTodayTitle : t.laterToday}</SectionCaption>
      {/* Five lessons are three lines of an iPad on its side: its window is the lowest. */}
      {wide ? <PairRows rows={rows} /> : rows.map((row) => <Fragment key={row.key}>{row.render(false)}</Fragment>)}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The last row brings room of its own: the padding of the card under it would read as a hole.
  block: { borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder, paddingTop: t.space.xxs, marginBottom: -t.space.sm },
  today: { paddingTop: t.space.md },
  caption: { paddingHorizontal: 0, paddingTop: 0 },
  row: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingVertical: t.space.xxs },
  time: { flexShrink: 0 },
  text: { flex: 1, minWidth: 0 },
  // A time and a name: beside each other while the longest word has room (`LONG_WORD`), else one under the other. The time stands at the
  // first line of the name, not in the middle of two.
  named: { flexWrap: 'wrap', alignItems: 'flex-start', alignContent: 'center', columnGap: t.space.md, rowGap: 0, paddingVertical: t.space.xs },
  name: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
}));
