import { useEffect, useRef, type ReactNode } from 'react';
import { ScrollView, View, useWindowDimensions, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { LessonItemDto } from '@/api/types';
import { TileGrid } from '@/components/numbers';
import { homeworkStatusLabel } from '@/domain/statuses';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { NumberTile, Text } from '@/ui';

import { lessonTileStatus, planGroups, waitsForTeacher } from './logic';
import { lessonTopics } from './sync-model';

/** Narrower, two fifths of the window hold two six-digit numbers with their marks in a row, not three. */
const THREE_IN_ROW_MIN_WINDOW = 1000;

export type LessonNumbersProps = {
  /** The numbers the student may look at, main part first. */
  items: readonly LessonItemDto[];
  currentId: string | null;
  onSelect: (itemId: string) => void;
};

/** «010203, решено», «010208, проверит учитель»: the look of a tile in words; an untouched number is just its number. */
function useTileLabel(): (item: LessonItemDto) => string {
  const { dict } = useI18n();
  return (item) => {
    const status = lessonTileStatus(item);
    if (status) return `${item.number}, ${homeworkStatusLabel(status, dict)}`;
    return waitsForTeacher(item) ? `${item.number}, ${dict.student.lessonView.verdicts.UNCERTAIN.toLocaleLowerCase()}` : item.number;
  };
}

export type LessonNumberStripProps = LessonNumbersProps & {
  accessibilityLabel: string;
  /** After the last tile: the lock of the extra part. */
  trailing?: ReactNode;
  /** The tab is in front. A strip that nobody sees does not scroll: it catches up when the student is back. */
  visible: boolean;
};

/**
 * The numbers of a lesson on a phone: one row, scrolled sideways, its tiles running to the edges of the screen. The tile
 * of the card below stands in sight: the screen often opens on a number of the extra part, and its tile lay past the edge.
 */
export function LessonNumberStrip({ items, currentId, onSelect, accessibilityLabel, trailing, visible }: LessonNumberStripProps) {
  const styles = useStyles();
  const theme = useTheme();
  const tileLabel = useTileLabel();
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
    const end = theme.space.gutter + before.reduce((sum, tile) => sum + tile, 0) + index * theme.space.sm;
    // Centred: the neighbours on both sides stay in sight. The scroller stops at its ends by itself.
    strip.current?.scrollTo({ x: Math.max(0, end - (width.current + before[index]) / 2), animated: animated && revealed.current && !reducedMotion });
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
    widths.current.set(itemId, tile);
    // Also when a mark of the teacher has widened a tile before the current one and pushed it past the edge.
    if (index <= items.findIndex((item) => item.id === currentId)) reveal();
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
          <NumberTile
            label={item.number}
            status={lessonTileStatus(item)}
            waiting={waitsForTeacher(item)}
            current={item.id === currentId}
            onPress={() => onSelect(item.id)}
            accessibilityLabel={tileLabel(item)}
            testID={`lesson-tile-${item.number}`}
          />
        </View>
      ))}
      {trailing}
    </ScrollView>
  );
}

/**
 * The plan of a lesson on a tablet: its numbers under the name of their topic, said once — a row per number repeated it seven
 * times. A lesson of one topic has it in the header (`lessonHeaderLine`), and the plan does not name it again. The extra part
 * starts a group of its own.
 */
export function LessonPlan({ items, currentId, onSelect }: LessonNumbersProps) {
  const styles = useStyles();
  const tileLabel = useTileLabel();
  const columns = useWindowDimensions().width >= THREE_IN_ROW_MIN_WINDOW ? 3 : 2;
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
              <NumberTile
                key={item.id}
                label={item.number}
                status={lessonTileStatus(item)}
                waiting={waitsForTeacher(item)}
                current={item.id === currentId}
                onPress={() => onSelect(item.id)}
                accessibilityLabel={tileLabel(item)}
                testID={`lesson-tile-${item.number}`}
                style={styles.planTile}
              />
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
