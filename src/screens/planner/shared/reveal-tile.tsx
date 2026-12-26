import { useRef, type ReactNode, type RefObject } from 'react';
import { View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '@/theme';

/** A number that has just come into a set: its tile is brought into sight once it is there. */
export type TileReveal = {
  homeworkNumberId: string;
  /** What the tiles scroll in: the sheet of the student, the panel or the page. */
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** What of its top is covered: the clock of a phone's page. */
  coveredTop?: number;
  onShown: () => void;
};

export type RevealTileProps = {
  homeworkNumberId: string;
  reveal?: TileReveal | null;
  /** The card of the picked number under the tiles; not there where it stands in another panel. */
  cardRef: RefObject<ViewInstance | null>;
  children: ReactNode;
};

/** So much of the card has to be seen: the number with its buttons and the beginning of the statement. */
const CARD_SEEN = 140;

/**
 * Around a number tile. The tile of an added number and its card are the answer to «Добавить номер»: when either is under the edge
 * the body scrolls until the tile stands at its top; both in sight, nothing moves.
 */
export function RevealTile({ homeworkNumberId, reveal, cardRef, children }: RevealTileProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const ref = useRef<ViewInstance>(null);
  const wanted = reveal?.homeworkNumberId === homeworkNumberId ? reveal : null;

  const show = () => {
    if (!wanted) return;
    wanted.onShown();
    const scroll = wanted.scrollRef.current;
    const content = scroll?.getInnerViewRef();
    const tile = ref.current;
    if (!scroll || !content || !tile) return;
    const top = (wanted.coveredTop ?? 0) + theme.space.md;
    const toTile = () => tile.measureLayout(content, (_left, offset) => scroll.scrollTo({ y: Math.max(0, offset - top), animated: !reducedMotion }));
    scroll.measureInWindow((_sx, scrollY, _sw, scrollHeight) => {
      const edge = scrollY + scrollHeight;
      tile.measureInWindow((_x, y, _width, height) => {
        const card = cardRef.current;
        if (y < scrollY + top || y + height > edge) toTile();
        else if (card) {
          card.measureInWindow((_cx, cardY) => {
            if (cardY + CARD_SEEN > edge) toTile();
          });
        }
      });
    });
  };

  return (
    <View ref={ref} onLayout={wanted ? show : undefined}>
      {children}
    </View>
  );
}
