import { useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRole } from '@/providers/session-provider';
import { useTheme } from '@/theme';

import { dockFrame, type DockFrame } from './dock-frame';

/** The keyboard is up (iOS: from the moment it starts to rise, so a layer moves with it). Always false on web. */
function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setUp(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
}

/** Where the dock is now (`dock-frame.ts`), for the layers of the root layout that stand above it. */
export function useDockFrame(): DockFrame {
  const theme = useTheme();
  const role = useRole();
  const insets = useSafeAreaInsets();
  const segments = useSegments() as string[];
  const keyboardUp = useKeyboardUp();
  return dockFrame({
    role,
    segment: segments[0],
    keyboardUp,
    bottomInset: insets.bottom,
    tablet: theme.tablet,
    sizes: theme.sizes,
    space: theme.space,
  });
}
