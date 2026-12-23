import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

/** Where the lens is, in pt from the corner of the content it is carried over. */
export type LensBox = { x: number; y: number; width: number; height: number };

export type GlassLensProps = {
  /** The icons and labels the lens is carried over, drawn in one ink (their own colours are not kept). */
  children: ReactNode;
  box: SharedValue<LensBox>;
  /** 0 – the lens lies still and is not drawn; 1 – it is carried. */
  amount: SharedValue<number>;
  /** 0 – 1, how fast it moves: what is under it blurs more. */
  speed?: SharedValue<number>;
  /** Corner radius; default: a capsule. */
  radius?: number;
  /** Colour of what lies under the lens, and of the rest. */
  ink: string;
  idleInk: string;
  /** Anything the look of the content depends on (labels, theme, language): a change retakes the picture. */
  contentKey: string;
  /**
   * When the picture of the content is taken: `idle` — once it has settled, ready before the first touch (the
   * dock); `touch` — when a finger lands on it (a control of which a screen may hold several).
   */
  capture?: 'idle' | 'touch';
  /** Layout of the content (a flex row by default). */
  style?: StyleProp<ViewStyle>;
};
