import { useEffect, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { STRIP_HOLDS_ALL, centredOffset, countByStatus, keepStrip, leftCount, shortNumber, tilePrefixLength, type FocusNumber } from '@/domain/number-focus';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, NumberTile, PressableScale, StatusBar, Text, widthForText } from '@/ui';

import { AllNumbersSheet } from './all-numbers-sheet';
import { statusBreakdown } from './status-labels';
import { FOUR_TILES_WIDTH, FittedGrid, TileGrid } from './tile-grid';
import { useNumberTile } from './use-number-tile';
import { WaitingGlyph } from './waiting-glyph';

export type NumbersOverviewProps = {
  numbers: readonly FocusNumber[];
  /** The number whose card is shown below. */
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Numbers a line of the page names («Верно: 204»): they have a tile in the row, solved or not. */
  namedIds?: readonly string[];
  /** The numbers whose last solution waits for the teacher: their tiles are outlined, as on a lesson (`NumberTile`). */
  waitingIds?: ReadonlySet<string>;
  /**
   * Where the page says how many they are: a small tile with that outline stands before the words (`WaitingGlyph`). It is the legend of the outlined
   * tiles: without one of them it is not drawn — before «сдано, ждёт проверки» of a whole homework it was read as a box nobody had ticked.
   */
  waitingSaid?: 'aside' | 'caption' | null;
  /** In place of «Осталось 2 из 2»: the whole homework is in one state, and that is what it is opened for («Сдано, ждёт проверки»). */
  headline?: string;
  /** Short fact on the right of the summary line: the deadline («завтра до 23:59»). */
  aside?: string;
  /**
   * `attention` paints the aside red: the deadline has passed. `warning` paints it yellow: a day or less is
   * left (the student's urgent deadline, 94 R25).
   */
  asideTone?: 'muted' | 'attention' | 'warning';
  /** One muted line under the status bar: the fact the screen is opened for («с ошибками: 2»). */
  caption?: string;
  /** `strong` — the caption is a fact to be read first («Отметки — с прошлых работ…»), not a remark. */
  captionTone?: 'muted' | 'strong';
  /**
   * Show EVERY number as a wrapping grid of tiles instead of one row and the «Все номера» link: a tablet
   * panel has the room (the map of a homework in the mockups). Of more than twelve numbers with one beginning the tiles show the
   * last three digits, and a line over them says the rest.
   */
  grid?: boolean;
  testID?: string;
};

/**
 * The numbers of a homework without growing the screen (docs/design/glass-over-paper.md §7, principle 5):
 * «Осталось 13 из 50» («Все номера решены» when all are green, «засчитаны» when one is yellow), the bar by status, ONE row of tiles — up to six numbers all of them, in the order of the homework, of
 * more the ones that still need work (those that need help first, then the unmarked) with the way to «Все номера», which is always there: with everything
 * solved the row held all forty, and the link was gone; a solved number joined it, and the page jumped under the finger (round 9). Four numbers on a
 * phone are four equal cells from edge to edge. The owner shows one card — of the selected number — under it. Fifty numbers take as much room as five.
 *
 * The row is the one the page was opened with (`keepStrip`): a number solved on it turns green in its place. The selected tile
 * comes to the middle of the row by itself: at once when the page opens, with a slide after a press.
 */
export function NumbersOverview({ numbers, selectedId, onSelect, namedIds, waitingIds, waitingSaid = null, headline, aside, asideTone = 'muted', caption, captionTone = 'muted', grid = false, testID }: NumbersOverviewProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const [sheetOpen, setSheetOpen] = useState(false);
  const statuses = m.common.statuses;
  const counts = countByStatus(numbers);
  const left = leftCount(counts);
  const [shownIds, setShownIds] = useState<readonly string[]>([]);
  const strip = keepStrip(shownIds, numbers, selectedId, namedIds);
  // Remembered while rendering (React's «state from the previous render» pattern): the row is never drawn without them.
  if (strip.length !== shownIds.length || strip.some((entry, index) => entry.id !== shownIds[index])) setShownIds(strip.map((entry) => entry.id));
  const { rowRef, measureRow, measureContent, measureTile } = useCentredTile(selectedId);
  const prefix = grid ? tilePrefixLength(numbers) : 0;
  const tileOf = useNumberTile(waitingIds);
  const window = useWindowDimensions();
  // The card of a phone is as wide as the page; until it is measured its width is known from the window.
  const [measured, setMeasured] = useState<number | null>(null);
  const room = measured ?? window.width - 2 * (theme.space.gutter + theme.space.card);
  // Four whole numbers stuck out six points past the bar, and the last one was cut for the sake of a row that scrolls.
  const four = !grid && numbers.length === 4 && room >= widthForText(FOUR_TILES_WIDTH, window.fontScale);
  const tile = (entry: FocusNumber) => (
    <NumberTile
      key={entry.id}
      label={shortNumber(entry.number, prefix)}
      {...tileOf(entry)}
      current={entry.id === selectedId}
      onPress={() => onSelect(entry.id)}
      testID={testID ? `${testID}-tile-${entry.number}` : undefined}
      style={grid ? styles.gridTile : undefined}
    />
  );
  const legendAt = numbers.some((entry) => waitingIds?.has(entry.id)) ? waitingSaid : null;

  return (
    <View style={styles.block} onLayout={(event) => setMeasured(Math.round(event.nativeEvent.layout.width))} testID={testID}>
      <View style={styles.head}>
        <Text variant="bodyBold" accessibilityRole="header" style={styles.left} testID={testID ? `${testID}-left` : undefined}>
          {/* «Решено» is the word of the green mark: over a yellow tile nothing else on the page called it so. */}
          {headline ?? (left > 0 ? format(m.common.numbers.leftOf, { left, total: numbers.length }) : counts.yellow > 0 ? m.common.numbers.allDone : m.common.numbers.allSolved)}
        </Text>
        {aside ? (
          <View style={styles.aside}>
            {legendAt === 'aside' ? <WaitingGlyph /> : null}
            <Text variant="small" color={asideTone === 'attention' ? 'redText' : asideTone === 'warning' ? 'yellowText' : 'textMuted'} numberOfLines={1} style={styles.shrink}>
              {aside}
            </Text>
          </View>
        ) : null}
      </View>

      <StatusBar counts={counts} accessibilityLabel={statusBreakdown(counts, statuses, true)} />
      {caption ? (
        <View style={styles.caption}>
          {legendAt === 'caption' ? <WaitingGlyph /> : null}
          <Text variant="small" color={captionTone === 'strong' ? 'label' : 'textMuted'} style={styles.shrink} testID={testID ? `${testID}-caption` : undefined}>
            {caption}
          </Text>
        </View>
      ) : null}
      {prefix > 0 ? (
        <Text variant="small" color="textMuted" tabular testID={testID ? `${testID}-prefix` : undefined}>
          {format(m.common.numbers.prefix, { prefix: numbers[0]?.number.slice(0, prefix) ?? '' })}
        </Text>
      ) : null}

      {grid ? (
        <FittedGrid least={GRID_TILE_WIDTH}>{numbers.map(tile)}</FittedGrid>
      ) : four ? (
        <TileGrid columns={4}>{numbers.map(tile)}</TileGrid>
      ) : (
        <>
          {/* One row, scrolled sideways; the card's padding is cancelled so the tiles run to its edges. */}
          <ScrollView
            ref={rowRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            onLayout={(event) => measureRow(event.nativeEvent.layout.width)}
            onContentSizeChange={measureContent}
            style={styles.strip}
            contentContainerStyle={styles.stripContent}
          >
            {strip.map((entry) => (
              <View
                key={entry.id}
                onLayout={(event) => measureTile(entry.id, event.nativeEvent.layout)}
              >
                {tile(entry)}
              </View>
            ))}
          </ScrollView>

          {/* Up to six are all in the row, and there is nothing more behind the link. */}
          {numbers.length > STRIP_HOLDS_ALL ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={m.common.numbers.all}
              onPress={() => setSheetOpen(true)}
              scaleTo={1}
              hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
              pressedStyle={styles.pressed}
              testID={testID ? `${testID}-all` : undefined}
              style={styles.all}
            >
              <Text variant="buttonSm" color="accentSolid">
                {m.common.numbers.all}
              </Text>
              <Icon name="chevronRight" size={theme.sizes.icon.sm} color="accentSolid" />
            </PressableScale>
          ) : null}
        </>
      )}

      <AllNumbersSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        numbers={numbers}
        waitingIds={waitingIds}
        selectedId={selectedId}
        onSelect={(id) => {
          setSheetOpen(false);
          onSelect(id);
        }}
        testID={testID ? `${testID}-sheet` : undefined}
      />
    </View>
  );
}

/** Up to ten to a row of a tablet panel, like the map of a homework in the mockups. */
const GRID_TILE_WIDTH = 88;

/**
 * Brings the tile of the selected number to the middle of the row, once per selection: afterwards the row is the finger's. The
 * tile picked in «Все номера» joins the row only with the next frame, and its place is known when the tile, the row and the
 * content are all measured — so the row is moved one frame after the last of them.
 */
function useCentredTile(selectedId: string | null) {
  const reducedMotion = useReducedMotion();
  const rowRef = useRef<ScrollViewInstance>(null);
  const sizes = useRef({ row: 0, content: 0, tiles: new Map<string, { x: number; width: number }>() });
  const wanted = useRef<string | null>(null);
  const centred = useRef<string | null>(null);
  const frame = useRef<number | null>(null);

  const settle = () => {
    if (frame.current !== null || wanted.current === centred.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const { row: rowWidth, content, tiles } = sizes.current;
      const tile = wanted.current === null ? undefined : tiles.get(wanted.current);
      if (!tile || rowWidth === 0 || content === 0) return;
      const animated = centred.current !== null && !reducedMotion;
      centred.current = wanted.current;
      rowRef.current?.scrollTo({ x: centredOffset(tile, rowWidth, content), animated });
    });
  };

  useEffect(() => {
    wanted.current = selectedId;
    settle();
    // `settle` reads refs alone: only another selection moves the row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  return {
    rowRef,
    measureRow: (width: number) => {
      sizes.current.row = width;
      settle();
    },
    measureContent: (width: number) => {
      sizes.current.content = width;
      settle();
    },
    measureTile: (id: string, { x, width }: { x: number; width: number }) => {
      sizes.current.tiles.set(id, { x, width });
      settle();
    },
  };
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md },
  left: { flexShrink: 1 },
  aside: { flexShrink: 0, maxWidth: '55%', flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  caption: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  shrink: { flexShrink: 1, minWidth: 0 },
  // The padding of a card on a phone and of a soft one in the panel of a tablet (`Card`): with the 24 of a tablet's own card the row stuck out of its edges.
  strip: { marginHorizontal: -t.space.lg, flexGrow: 0 },
  stripContent: { gap: t.space.sm, paddingHorizontal: t.space.lg },
  all: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: t.space.xxs, minHeight: t.sizes.control.sm },
  pressed: { opacity: 0.6 },
  gridTile: { paddingHorizontal: t.space.sm },
}));
