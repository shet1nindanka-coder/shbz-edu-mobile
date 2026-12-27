// Touches of the whiteboard sheet (93-sync-whiteboard §3.8.4): one RNGH 3 manual gesture reports every
// pointer (finger, stylus, mouse) with its id and type — the shape of the site's pointer events — and
// `BoardPointer` decides what each does. A hover gesture sends the own cursor of a mouse or a hovering
// stylus. The callbacks run on the JS thread: the board's logic lives there.
import {
  GestureStateManager,
  PointerType,
  useHoverGesture,
  useManualGesture,
  useSimultaneousGestures,
  type GestureTouchEvent,
} from 'react-native-gesture-handler';

import type { BoardPointer, BoardPointerType } from './board-pointer';

function pointerTypeOf(type: PointerType): BoardPointerType {
  if (type === PointerType.STYLUS) return 'pen';
  if (type === PointerType.MOUSE) return 'mouse';
  return 'touch';
}

/** `onTouch` — a finger, a stylus or a mouse has come down on the sheet; a stable function. */
export function useBoardGestures(pointer: BoardPointer, onTouch: () => void) {
  const manual = useManualGesture({
    runOnJS: true,
    onTouchesDown: (event: GestureTouchEvent) => {
      try {
        // The sheet owns the touch from its first contact (nothing under it competes).
        GestureStateManager.activate(event.handlerTag);
      } catch {
        // Not every runtime can set a state from the JS thread; the touches arrive either way.
      }
      onTouch();
      const type = pointerTypeOf(event.pointerType);
      for (const touch of event.changedTouches) pointer.down(touch.id, touch.x, touch.y, type);
    },
    onTouchesMove: (event: GestureTouchEvent) => {
      const type = pointerTypeOf(event.pointerType);
      for (const touch of event.changedTouches) pointer.move(touch.id, touch.x, touch.y, type);
    },
    onTouchesUp: (event: GestureTouchEvent) => {
      for (const touch of event.changedTouches) pointer.end(touch.id, false);
      if (event.numberOfTouches === 0) {
        try {
          GestureStateManager.deactivate(event.handlerTag);
        } catch {
          // See above.
        }
      }
    },
    onTouchesCancel: (event: GestureTouchEvent) => {
      for (const touch of event.changedTouches) pointer.end(touch.id, true);
    },
    onFinalize: () => pointer.reset(),
  });

  const hover = useHoverGesture({
    runOnJS: true,
    onUpdate: (event) => pointer.hover(event.x, event.y),
    onFinalize: () => pointer.hoverEnd(),
  });

  return useSimultaneousGestures(manual, hover);
}
