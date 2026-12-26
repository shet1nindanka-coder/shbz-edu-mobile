import { useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { useSheetWide } from './bottom-sheet';

export type SheetSplitProps = {
  /** What the sheet is about: the question, the statement with its answer. */
  head?: ReactNode;
  /** What needs the width: the photos of a hand-in. The right column, three parts of five. */
  aside?: ReactNode;
  /** What follows from both: the words of the AI, a note. Under `head`. */
  tail?: ReactNode;
  /** Between the parts that stand under one another. Default 16. */
  gap?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * The body of a `BottomSheet size="wide"`: two columns there — `head` and under it `tail` on the left, `aside` on the right — and in
 * any other window one column, head, aside, tail. It is one tree in both: an iPad that is turned moves the three and mounts none of them
 * again, so a photo that has come and a line that is being typed stay. That is why `aside` hangs beside the column by its place and not
 * by a row of its own. Even so, keep what must live through a turn in the owner of the sheet, not in here. A screen reader hears head,
 * aside, tail in both.
 */
export function SheetSplit({ head, aside, tail, gap, testID, style }: SheetSplitProps) {
  const theme = useTheme();
  const styles = useStyles();
  const wide = useSheetWide();
  const [asideHeight, setAsideHeight] = useState(0);
  const beside = wide && Boolean(aside) && Boolean(head || tail);
  return (
    <View testID={testID} style={[{ gap: gap ?? theme.space.lg }, beside ? [styles.split, { minHeight: asideHeight }] : null, style]}>
      {head ? <View>{head}</View> : null}
      {aside ? (
        <View onLayout={(event) => setAsideHeight(Math.ceil(event.nativeEvent.layout.height))} style={beside ? styles.aside : null}>
          {aside}
        </View>
      ) : null}
      {tail ? <View>{tail}</View> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  split: { paddingRight: '60%' },
  aside: { position: 'absolute', top: 0, right: 0, width: '60%', paddingLeft: t.space.xl },
}));
