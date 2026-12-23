import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { describeBrowser } from '@/domain/lesson-call';

/**
 * Who reports a failed call to the developer's journal: «ШБЗ Школа 1.0.0 · iOS 26.1», and in the web build the browser
 * as on the site. An app has no User-Agent worth reading.
 */
export function callClientName(): string {
  if (Platform.OS === 'web') return describeBrowser(navigator.userAgent);
  const app = [Constants.expoConfig?.name, Constants.expoConfig?.version].filter(Boolean).join(' ');
  const system = [Device.osName ?? Platform.OS, Device.osVersion].filter(Boolean).join(' ');
  return `${app} · ${system}`;
}
