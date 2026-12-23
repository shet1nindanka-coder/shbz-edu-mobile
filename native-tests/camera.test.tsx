// The camera on a phone's own modules: a solution photo borrows it from a running lesson call and gives it back
// (docs/spec/95-sync-lesson-call.md §3.4.5), and expo-camera works over the simulated device.
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { Camera, CameraView } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';

import { registerCameraHolder } from '@/services/camera';
import { pickFromCamera } from '@/services/photos';

import { device, resetNativeFakes } from './support/fakes';

const PHOTO = { uri: 'file:///camera/photo.jpg', name: 'photo.jpg', mimeType: 'image/jpeg', size: 40_000, width: 900, height: 1200 };

async function pick(): Promise<{ status: string; log: string[] }> {
  const log: string[] = [];
  const unregister = registerCameraHolder({
    suspend: async () => {
      log.push(`suspended before ${device().calls.filter((call) => call.name === 'ImagePicker.launchCameraAsync').length} shots`);
      return () => void log.push('returned');
    },
  });
  try {
    const { status } = await pickFromCamera();
    expect(log).toHaveLength(1);
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { status, log };
  } finally {
    unregister();
  }
}

describe('a solution photo while a call shows the notebook', () => {
  it('the call lets the camera go first and gets it back after a cancel', async () => {
    resetNativeFakes();
    expect(await pick()).toEqual({ status: 'cancelled', log: ['suspended before 0 shots', 'returned'] });
    expect(device().calls.some((call) => call.name === 'ImagePicker.launchCameraAsync')).toBe(true);
  });

  it('after a photo', async () => {
    resetNativeFakes();
    device().picker.nextAssets = [PHOTO];
    expect((await pick()).log).toEqual(['suspended before 0 shots', 'returned']);
  });

  it('after an error of the camera', async () => {
    resetNativeFakes();
    const launch = jest.spyOn(ImagePicker, 'launchCameraAsync').mockRejectedValueOnce(new Error('no camera'));
    expect(await pick()).toEqual({ status: 'unavailable', log: ['suspended before 0 shots', 'returned'] });
    launch.mockRestore();
  });

  it('a refused permission does not touch the call', async () => {
    resetNativeFakes();
    device().picker.cameraPermission = false;
    const suspend = jest.fn(async () => () => undefined);
    const unregister = registerCameraHolder({ suspend });
    expect((await pickFromCamera()).status).toBe('denied');
    expect(suspend).not.toHaveBeenCalled();
    unregister();
  });
});

describe('expo-camera over the simulated device', () => {
  it('answers with the device permission', async () => {
    resetNativeFakes();
    expect((await Camera.getCameraPermissionsAsync()).granted).toBe(true);
    device().picker.cameraPermission = false;
    expect(await Camera.requestCameraPermissionsAsync()).toMatchObject({ granted: false, status: 'denied' });
  });

  it('draws the view and passes its events', async () => {
    const onCameraReady = jest.fn();
    const screen = await render(<CameraView testID="own-camera" facing="front" mode="picture" onCameraReady={onCameraReady} />);
    await fireEvent(screen.getByTestId('own-camera'), 'cameraReady');
    expect(onCameraReady).toHaveBeenCalledTimes(1);
  });
});
