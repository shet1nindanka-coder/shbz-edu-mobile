import { useState, type ReactNode } from 'react';
import { View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { makeStyles } from '@/theme';

export type KeptRoomProps = {
  /** The card that gives way to another one of another height: the number whose tile is pressed. */
  card: ReactNode;
  /** What stands under it, to the end of the page; left out — the card is the last thing. */
  children?: ReactNode;
};

/**
 * The end of a page whose middle card changes. A shorter card shortened the page, and a page scrolled to its end jumped — with the
 * row of tiles under the finger. So the room of the tallest card shown so far is kept while the page is open: not inside the card,
 * where it would be a hole, but after the last one. The height is held by a minimum known before the next card is drawn: given
 * after it, the page would have jumped already.
 */
export function KeptRoom({ card, children }: KeptRoomProps) {
  const styles = useStyles();
  // Turned on its side, a tablet has cards of other heights.
  const { width } = useWindowDimensions();
  const [room, setRoom] = useState({ width, tallest: 0, below: 0 });
  if (room.width !== width) setRoom({ width, tallest: 0, below: 0 });
  const measure = (part: 'tallest' | 'below') => (event: LayoutChangeEvent) => {
    const height = Math.ceil(event.nativeEvent.layout.height);
    // The web lays a covered screen out with no size at all.
    if (height === 0) return;
    setRoom((known) => {
      const next = part === 'tallest' ? Math.max(known.tallest, height) : height;
      return next === known[part] ? known : { ...known, [part]: next };
    });
  };
  const kept = !children ? room.tallest : room.tallest > 0 && room.below > 0 ? room.tallest + styles.parts.gap + room.below : 0;
  return (
    <View style={[styles.parts, { minHeight: kept }]}>
      {card ? <View onLayout={measure('tallest')}>{card}</View> : null}
      {children ? <View onLayout={measure('below')}>{children}</View> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // As far apart as the cards of the page they stand in: a panel of a tablet has them closer.
  parts: { gap: t.tablet ? t.space.md : t.space.block },
}));
