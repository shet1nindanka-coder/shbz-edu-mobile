import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** VoiceOver or TalkBack is on. The web cannot tell — `react-native-web` answers «yes» to everybody — so there it is «no». */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (live) setOn(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  return on;
}
