import { View } from 'react-native';

import { TileGrid } from '@/components/numbers';
import { makeStyles } from '@/theme';
import { NumberTile, PressableScale, type NumberTileProps } from '@/ui';

import { useTileColumns } from './use-tile-columns';

/** So many numbers are drawn; the rest is one tile, «+5». Three rows of four. */
const SHOWN = 12;

export type SetPreviewProps = {
  /** The numbers of the set in their order, each with what its tile shows on the page of the lesson or of the draft. */
  tiles: readonly (Pick<NumberTileProps, 'label' | 'status' | 'waiting' | 'unseen' | 'skipped' | 'solvedBefore'> & { key: string })[];
  /** All of it in words: the tiles are one button. */
  accessibilityLabel: string;
  onPress: () => void;
  testID: string;
};

/** The set of the only student in the panel beside a list: its tiles as on the page they lead to. A press anywhere on them opens it. */
export function SetPreview({ tiles, accessibilityLabel, onPress, testID }: SetPreviewProps) {
  const styles = useStyles();
  const { columns, dense, onLayout } = useTileColumns();
  const all = tiles.length <= SHOWN;
  const shown = all ? tiles : tiles.slice(0, SHOWN - 1);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} scaleTo={1} pressedStyle={styles.pressed} testID={testID}>
      <View onLayout={onLayout} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <TileGrid columns={columns} dense={dense}>
          {[
            ...shown.map(({ key, ...tile }) => <NumberTile key={key} {...tile} />),
            ...(all ? [] : [<NumberTile key="more" label={`+${tiles.length - shown.length}`} status={null} skipped icon={false} />]),
          ]}
        </TileGrid>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  pressed: { opacity: 0.6 },
}));
