import { Children, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import { Modal, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { Enter } from '../enter';
import { isNoEnter } from './no-enter';

// The page entrance of `Screen` (docs/spec/93-sync-shell.md §2.15, the site's `.ui-page`): the top-level
// blocks of a page fade and rise in a cascade (`Enter`: 45 ms stagger, index capped at 6, 10 pt travel,
// none under reduced motion) when they first mount. A re-render — a filter, new data in the same block —
// never replays it; a block that replaces a loading skeleton plays it then (the skeleton itself is
// `.ui-no-enter`).

/** Layout keys a wrapped block keeps: a block that grows (`flex: 1`) makes its wrapper grow with it. */
const GROWTH_KEYS = ['flex', 'flexGrow', 'flexShrink', 'flexBasis'] as const;

type StyledProps = { style?: StyleProp<ViewStyle> };

function styleOf(element: ReactElement): ViewStyle | undefined {
  const props = element.props as StyledProps | null;
  return props?.style ? (StyleSheet.flatten(props.style) ?? undefined) : undefined;
}

/**
 * A direct child that takes part in the cascade: an element that is not marked `markNoEnter` (skeletons,
 * failures, sheets, dialogs, `Enter` itself), not an RN `Modal` (its own window) and not positioned
 * absolutely (a wrapper would move it).
 */
function isEntranceBlock(child: ReactNode): child is ReactElement {
  if (!isValidElement(child)) return false;
  if (child.type === Modal || isNoEnter(child.type)) return false;
  return styleOf(child)?.position !== 'absolute';
}

function growthOf(element: ReactElement): ViewStyle | null {
  const style = styleOf(element);
  if (!style) return null;
  const growth: ViewStyle = {};
  let any = false;
  for (const key of GROWTH_KEYS) {
    if (style[key] !== undefined) {
      Object.assign(growth, { [key]: style[key] });
      any = true;
    }
  }
  return any ? growth : null;
}

/** The content's gap between blocks (`gap` / `rowGap` of its style). */
export function contentGapOf(style: StyleProp<ViewStyle>): number {
  const flat = StyleSheet.flatten(style);
  if (typeof flat?.rowGap === 'number') return flat.rowGap;
  return typeof flat?.gap === 'number' ? flat.gap : 0;
}

/** True when at least one direct child takes part in the cascade (the content has arrived). */
export function hasEntranceBlock(children: ReactNode): boolean {
  return Children.toArray(children).some(isEntranceBlock);
}

/**
 * Wraps every block among the direct children in its step of the cascade; the rest render as they are.
 * Keys follow the children's positions, so a block that appears or goes away never remounts its siblings.
 */
export function cascadeBlocks(children: ReactNode, gap: number): ReactNode[] {
  let step = 0;
  return Children.toArray(children).map((child) => {
    if (!isEntranceBlock(child)) return child;
    const index = step;
    step += 1;
    return (
      <EntranceBlock key={child.key} index={index} gap={gap} growth={growthOf(child)}>
        {child}
      </EntranceBlock>
    );
  });
}

type EntranceBlockProps = { index: number; gap: number; growth: ViewStyle | null; children: ReactNode };

/**
 * One step of the cascade. A child that renders nothing (a hidden sheet of an area, a notice with nothing to
 * say) leaves an empty wrapper, which the content's `gap` would space like a block: a negative bottom margin
 * of one gap cancels it, wherever it stands.
 *
 * A child may also be SEVERAL blocks: a fragment, or a component that returns one. Without the wrapper they would
 * be spaced by the content's `gap`, so the wrapper repeats it — otherwise their cards stand edge to edge.
 */
function EntranceBlock({ index, gap, growth, children }: EntranceBlockProps) {
  const [empty, setEmpty] = useState(false);
  const onLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height === 0;
    if (next !== empty) setEmpty(next);
  };
  return (
    <Enter index={index} onLayout={onLayout} style={[{ gap }, growth, empty && gap > 0 ? { marginBottom: -gap } : null]}>
      {children}
    </Enter>
  );
}

type WholeEntranceProps = { style: StyleProp<ViewStyle>; children: ReactNode };

/**
 * The entrance of a screen that does not scroll (it owns a list, or tablet panels fill the window): its
 * blocks share the window's height through `flex`, which a wrapper per block would break, so the content
 * enters as one block. It plays once the content has arrived — while only skeletons and failures are shown
 * the content stands still.
 */
export function WholeEntrance({ style, children }: WholeEntranceProps) {
  const blocks = hasEntranceBlock(children);
  const [arrived, setArrived] = useState(blocks);
  // Latched during render (React's "state from props" pattern): the content entering once is final.
  if (!arrived && blocks) setArrived(true);
  if (!arrived) return <View style={style}>{children}</View>;
  return <Enter style={style}>{children}</Enter>;
}
