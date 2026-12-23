/**
 * The phone's camera before its view opens it (docs/spec/95-sync-lesson-call.md §3.4.4): is there one, may the app use
 * it, which way up is its picture. The microphone is never asked for: the demo call records no sound.
 */
import { CameraView, Camera } from 'expo-camera';
import * as Device from 'expo-device';
import { Dimensions, Platform } from 'react-native';

import type { CameraPort } from './demo-engine';

const WEB = Platform.OS === 'web';

export function createCameraPort(): CameraPort {
  /** Safari answers «not decided» again after it has allowed the camera for this page. */
  let granted = false;

  const known = async () => {
    try {
      return await Camera.getCameraPermissionsAsync();
    } catch {
      // A browser without the permissions API: only the question itself tells.
      return null;
    }
  };

  return {
    // An insecure page has no media devices at all; a phone always does.
    isSupported: () => !WEB || typeof navigator.mediaDevices?.getUserMedia === 'function',
    async hasCamera() {
      if (WEB) return CameraView.isAvailableAsync().catch(() => true);
      // The only phone without a camera is the iOS simulator; its view would wait for a picture for ever.
      return Platform.OS !== 'ios' || Device.isDevice;
    },
    async ensurePermission({ ask }) {
      let permission = await known();
      if (permission?.granted || (granted && permission?.status !== 'denied')) return 'granted';
      if (ask && permission?.canAskAgain !== false) permission = await Camera.requestCameraPermissionsAsync();
      granted = permission?.granted ?? false;
      return granted ? 'granted' : permission?.canAskAgain === false ? 'blocked' : 'denied';
    },
    asksOnce: Platform.OS === 'ios',
    aspect() {
      const { width, height } = Dimensions.get('window');
      return !WEB && height > width ? 3 / 4 : 4 / 3;
    },
    onAspectChange(listener) {
      const subscription = Dimensions.addEventListener('change', listener);
      return () => subscription.remove();
    },
  };
}
