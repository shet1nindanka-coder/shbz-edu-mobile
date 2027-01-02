// `FileViewer` in a full-screen modal, for screens that open a file in place instead of navigating to
// the `shared.fileViewer` route. Closes on the close button and on the system back gesture / Esc.
import type { ReactNode } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';

import {
  OverlayCoverSlot,
  WindowInsetsScope,
  coveredAccessibilityProps,
  markNoEnter,
  useCloseOnBlur,
  useNavigationFocused,
  useOverlayCovered,
} from '@/ui';

import { FileViewer, type FileViewerProps } from './file-viewer';

export type FileViewerModalProps = FileViewerProps & {
  visible: boolean;
  /** A window that opens over this one (the question before a removal): iOS presents a modal only from the window on top. */
  overlay?: ReactNode;
  /** Another set of photos in the window that is open (the next number of a homework): it begins at `initialIndex` of the new one. Default: one set. */
  setKey?: string;
};

export function FileViewerModal({ visible, overlay, setKey, onClose, ...viewer }: FileViewerModalProps) {
  // Under the lock cover the viewer stays open but the back button must not close it.
  const covered = useOverlayCovered();
  // A full-screen window of its own: leaving the screen that opened it closes it (`useCloseOnBlur`).
  useCloseOnBlur(visible, onClose);
  // Its window never stays above another screen, even if the owner keeps it open on blur.
  const screenFocused = useNavigationFocused();
  const reducedMotion = useReducedMotion();
  return (
    <Modal
      visible={visible && screenFocused}
      // «Уменьшить движение» — it stands at once, as the sheets do (101 §10.3).
      animationType={reducedMotion ? 'none' : 'slide'}
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      // Not portrait-only (the default): on an iPad the viewer follows the orientation of the app.
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']}
      onRequestClose={covered ? undefined : onClose}
    >
      {/* A modal is a separate native root: gestures need their own root view inside it. */}
      <GestureHandlerRootView style={styles.root}>
        {/* Its own window: the viewer pads the device insets, not those of the screen that opened it. */}
        {/* Under the cover the viewer leaves the accessibility tree; only the slot below stays reachable. */}
        <View style={styles.root} {...coveredAccessibilityProps(covered)}>
          <WindowInsetsScope>{visible ? <FileViewer key={setKey} {...viewer} onClose={onClose} /> : null}</WindowInsetsScope>
        </View>
        {overlay}
        {/* The app-wide cover (biometric lock) is repeated inside this window; the root one cannot reach it. */}
        <OverlayCoverSlot />
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

// A window of its own: the page entrance leaves it alone.
markNoEnter(FileViewerModal);
