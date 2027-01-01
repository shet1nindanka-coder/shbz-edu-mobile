import { useEffect, useRef, type ReactNode } from 'react';
import { ScrollView, View, useWindowDimensions, type LayoutChangeEvent, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { LessonItemDto } from '@/api/types';
import { TileGrid } from '@/components/numbers';
import { homeworkStatusLabel } from '@/domain/statuses';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { NumberTile, Text, useWideTablet } from '@/ui';

import { isCheckRunning, lessonGridColumns, lessonTileStatus, planGroups, stripRest, waitsForTeacher } from './logic';
import { lessonTopics } from './sync-model';

/** The lock of the extra part among the widths of the tiles. */
const TRAILING = 'trailing';

export type LessonNumbersProps = {
  /** The numbers the student may look at, main part first. */
  items: readonly LessonItemDto[];
  currentId: string | null;
  /** The number whose photos are on their way. */
  sendingId: string | null;
  /** The numbers whose solution was sent and has not arrived. */
  unsentIds: ReadonlySet<string>;
  /** … and those whose shots were taken and never handed in. */
  keptIds: ReadonlySet<string>;
  onSelect: (itemId: string) => void;
};

/**
 * The tile of a number of the lesson, the same in the strip, the grid and the plan of a tablet: the colour of its outcome, the outline of
 * one that waits for the teacher, a ring while a hand-in is on its way or being checked — the old cross under it read as the answer to
 * the new photo —, a crossed cloud when it has not arrived: «не отправлено: 1» over the tiles did not say which. The same when its photo lies on the phone
 * and «Сдать» was never pressed: after a restart only its own card knew of it (Мария, round 10). In words: «010203, решено», «010206, проверяется», «010208, проверит учитель»; an untouched number is just its number.
 */
function LessonTile({ item, current, sending, unsent, kept, onSelect, style }: { item: LessonItemDto; current: boolean; sending: boolean; unsent: boolean; kept: boolean; onSelect: (itemId: string) => void; style?: StyleProp<ViewStyle> }) {
  const { dict, m } = useI18n();
  const { checking, results, verdicts } = dict.student.lessonView;
  const status = lessonTileStatus(item);
  const busy = sending || isCheckRunning(item.submission?.status);
  const waiting = waitsForTeacher(item);
  const skipped = item.result === 'SKIPPED';
  const said = busy
    ? checking.replace(/[.…]+$/, '').toLocaleLowerCase()
    : status
      ? homeworkStatusLabel(status, dict)
      : (waiting ? verdicts.UNCERTAIN : skipped ? results.SKIPPED : '').toLocaleLowerCase();
  return (
    <NumberTile
      label={item.number}
      status={status}
      waiting={waiting}
      skipped={skipped}
      busy={busy}
      unsent={unsent || kept}
      current={current}
      onPress={() => onSelect(item.id)}
      accessibilityLabel={[item.number, said, busy ? null : unsent ? m.studentWork.lesson.notSentTile : kept ? m.studentWork.list.unsent : null].filter(Boolean).join(', ')}
      testID={`lesson-tile-${item.number}`}
      style={style}
    />
  );
}

export type LessonNumberStripProps = LessonNumbersProps & {
  accessibilityLabel: string;
  /** After the last tile: the lock of the extra part. */
  trailing?: ReactNode;
  /** The tab is in front. A strip that nobody sees does not scroll: it catches up when the student is back. */
  visible: boolean;
};

/** The numbers of a lesson on a phone: all of them in two rows of equal tiles, or, when there are more, the strip (`lessonGridColumns`). */
export function LessonPhoneNumbers(props: LessonNumberStripProps) {
  const { items, currentId, sendingId, unsentIds, keptIds, onSelect, accessibilityLabel, trailing } = props;
  const columns = lessonGridColumns(items.length + (trailing ? 1 : 0), useWindowDimensions().width);
  if (columns === null) return <LessonNumberStrip {...props} />;
  return (
    <View accessibilityLabel={accessibilityLabel} testID="lesson-items">
      <TileGrid columns={columns}>
        {[
          ...items.map((item) => <LessonTile key={item.id} item={item} current={item.id === currentId} sending={item.id === sendingId} unsent={unsentIds.has(item.id)} kept={keptIds.has(item.id)} onSelect={onSelect} />),
          ...(trailing ? [<View key="trailing">{trailing}</View>] : []),
        ]}
      </TileGrid>
    </View>
  );
}

/**
 * Many numbers of a lesson on a phone: one row, scrolled sideways, its tiles running to the edges of the screen. The tile
 * of the card below stands in sight: the screen often opens on a number of the extra part, and its tile lay past the edge. The last
 * tile in sight is always cut by the edge (`stripRest`).
 */
function LessonNumberStrip({ items, currentId, sendingId, unsentIds, keptIds, onSelect, accessibilityLabel, trailing, visible }: LessonNumberStripProps) {
  const styles = useStyles();
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const strip = useRef<ScrollViewInstance>(null);
  const width = useRef(0);
  // The widths alone: the place of a tile follows from those before it (the web tells of a new size, not of a new place).
  const widths = useRef(new Map<string, number>());
  // The first reveal is where the strip starts, not a movement.
  const revealed = useRef(false);
  const revealedId = useRef<string | null>(null);

  const reveal = (animated = true) => {
    if (!visible) {
      revealedId.current = null;
      return;
    }
    const index = items.findIndex((item) => item.id === currentId);
    const before = items.slice(0, index + 1).map((item) => widths.current.get(item.id));
    if (index < 0 || width.current === 0 || !before.every((tile) => tile !== undefined)) return;
    const { gutter, sm: gap } = theme.space;
    const end = gutter + before.reduce((sum, tile) => sum + tile, 0) + index * gap;
    const tiles = [...items.map((item) => item.id), ...(trailing ? [TRAILING] : [])].map((id) => widths.current.get(id));
    // Centred: the neighbours on both sides stay in sight. The scroller stops at its ends by itself.
    const x = Math.max(0, end - (width.current + before[index]) / 2);
    strip.current?.scrollTo({
      x: tiles.every((tile) => tile !== undefined) ? stripRest(x, { width: width.current, edge: gutter, gap, tiles }) : x,
      animated: animated && revealed.current && !reducedMotion,
    });
    revealed.current = true;
    revealedId.current = currentId;
  };
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });
  const wasVisible = useRef(visible);
  useEffect(() => {
    // The number handed in on the whiteboard was chosen under it: its tile is in sight at once, not after a movement.
    const back = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (revealedId.current !== currentId) revealRef.current(!back);
  }, [currentId, visible]);

  const measure = (itemId: string, index: number) => (event: LayoutChangeEvent) => {
    const tile = event.nativeEvent.layout.width;
    // The web lays a covered screen out with no size at all: that is not a new width.
    if (tile === 0 || widths.current.get(itemId) === tile) return;
    const known = widths.current.has(itemId);
    widths.current.set(itemId, tile);
    // Also when a mark of the teacher has widened a tile before the current one and pushed it past the edge; and once all the widths are
    // known, for the piece of the next tile at the edge.
    if (index <= items.findIndex((item) => item.id === currentId)) reveal();
    else if (!known && widths.current.size >= items.length + (trailing ? 1 : 0)) reveal(false);
  };

  return (
    <ScrollView
      ref={strip}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={accessibilityLabel}
      onLayout={(event) => {
        width.current = event.nativeEvent.layout.width;
        if (revealedId.current !== currentId) reveal(false);
      }}
      style={styles.strip}
      contentContainerStyle={{ gap: theme.space.sm, paddingHorizontal: theme.space.gutter }}
      testID="lesson-items"
    >
      {items.map((item, index) => (
        <View key={item.id} onLayout={measure(item.id, index)}>
          <LessonTile item={item} current={item.id === currentId} sending={item.id === sendingId} unsent={unsentIds.has(item.id)} kept={keptIds.has(item.id)} onSelect={onSelect} />
        </View>
      ))}
      {trailing ? <View onLayout={(event) => measure(TRAILING, items.length)(event)}>{trailing}</View> : null}
    </ScrollView>
  );
}

/**
 * The plan of a lesson on a tablet: its numbers under the name of their topic, said once — a row per number repeated it seven
 * times. A lesson of one topic has it in the header (`lessonHeaderLine`), and the plan does not name it again. The extra part
 * starts a group of its own.
 */
export function LessonPlan({ items, currentId, sendingId, unsentIds, keptIds, onSelect }: LessonNumbersProps) {
  const styles = useStyles();
  // Narrower, two fifths of the window hold two six-digit numbers with their marks in a row, not three.
  const columns = useWideTablet() ? 3 : 2;
  const severalTopics = lessonTopics(items).length > 1;
  return (
    <View style={styles.groups}>
      {planGroups(items).map((group) => (
        <View key={group.items[0].id} style={styles.group}>
          {severalTopics && group.topicTitle ? (
            <Text variant="small" color="textMuted" accessibilityRole="header">
              {group.topicTitle}
            </Text>
          ) : null}
          <TileGrid columns={columns}>
            {group.items.map((item) => (
              <LessonTile key={item.id} item={item} current={item.id === currentId} sending={item.id === sendingId} unsent={unsentIds.has(item.id)} kept={keptIds.has(item.id)} onSelect={onSelect} style={styles.planTile} />
            ))}
          </TileGrid>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The screen gutter is cancelled so the tiles run to the edges.
  strip: { marginHorizontal: -t.space.gutter, flexGrow: 0 },
  groups: { gap: t.space.lg },
  group: { gap: t.space.sm },
  planTile: { paddingHorizontal: t.space.xs },
}));
