import { CameraView } from 'expo-camera';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { mediaErrorKind } from '@/domain/lesson-call-view';

import type { CallVideoProps } from '../types';
import type { OwnCamera } from './own-camera';

/**
 * The own camera of the demo engine: `expo-camera` over the store the engine commands. It fills its parent; the box
 * must have the proportions of the picture (`CallVideo.aspect`), or an iPhone cuts the edges off. The front picture is
 * mirrored by the package itself. Nothing is ever captured or recorded: `mode="picture"` has no audio input.
 */
export function createOwnCameraView(camera: OwnCamera) {
  return function OwnCameraView(_props: CallVideoProps) {
    const { active, session, facing } = useSyncExternalStore(camera.subscribe, camera.getState, camera.getState);
    if (!active) return null;
    return <Preview key={session} camera={camera} facing={facing} />;
  };
}

function Preview({ camera, facing }: { camera: OwnCamera; facing: 'user' | 'environment' }) {
  /** The first picture has come: from now on the list of lenses tells that the camera has been turned over. */
  const opened = useRef(false);

  useEffect(() => camera.mounted(), [camera]);

  return (
    <View style={[StyleSheet.absoluteFill, styles.box]} pointerEvents="none">
      <CameraView
        style={StyleSheet.absoluteFill}
        facing={facing === 'user' ? 'front' : 'back'}
        mode="picture"
        ratio="4:3"
        animateShutter={false}
        onCameraReady={() => {
          opened.current = true;
          camera.ready();
        }}
        // An iPhone swaps the camera under the running picture and does not say «ready» a second time.
        onAvailableLensesChanged={() => {
          if (opened.current) camera.ready();
        }}
        onMountError={(event) => camera.failed(Platform.OS === 'web' ? mediaErrorKind(event) : 'busy')}
      />
    </View>
  );
}

const styles = StyleSheet.create({ box: { overflow: 'hidden' } });
