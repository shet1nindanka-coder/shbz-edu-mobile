import { useSyncExternalStore, type ReactElement } from 'react';
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { useLessonCall } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale } from '@/ui';

const subscribeNothing = () => () => undefined;

/**
 * The microphone of the call of this very lesson, for the sheets of a narrow window: they lie over the window of the call, and the teacher
 * marked without seeing whether he was heard. Null — nothing is drawn and no room is kept: there is no such call, it is not connected, or
 * the window is a tablet's, where the call stays in sight beside the panel. The dot — the call goes on; yellow while the connection comes
 * back. Off is filled, as in the bar of the call.
 */
export function useCallMic(lessonId: string, testID: string): ReactElement | null {
  const { tablet } = useTheme();
  const { call } = useLessonCall();
  const { dict } = useI18n();
  const styles = useStyles();
  const engine = !tablet && call?.lessonId === lessonId ? call.engine : null;
  // A string, not the snapshot: the sheet is drawn anew when one of the two changes, not with every word that is said.
  const state = useSyncExternalStore(
    engine?.subscribe ?? subscribeNothing,
    () => (engine ? `${engine.getSnapshot().status} ${engine.getSnapshot().micOn ? 'on' : 'off'}` : ''),
    () => '',
  );
  const [status, mic] = state.split(' ');
  if (!engine || (status !== 'connected' && status !== 'reconnecting')) return null;
  const on = mic === 'on';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={on ? dict.call.controls.micOff : dict.call.controls.micOn}
      onPress={() => void engine.setMic(!on)}
      style={[styles.button, on ? null : styles.off]}
      pressedStyle={styles.pressed}
      testID={testID}
    >
      <Icon name={on ? 'mic' : 'micOff'} color={on ? 'textStrong' : 'tabActiveText'} />
      <View style={[styles.dot, status === 'reconnecting' ? styles.dotWaits : null]} />
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  button: {
    width: t.sizes.iconCircle,
    height: t.sizes.iconCircle,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radii.full,
    borderWidth: t.borders.interactive,
    borderColor: t.colors.line2,
    backgroundColor: t.colors.cardBg,
  },
  off: { backgroundColor: t.colors.tabActiveBg, borderColor: t.colors.tabActiveBg },
  pressed: { opacity: 0.8 },
  dot: { position: 'absolute', top: 0, right: 0, width: t.space.sm, height: t.space.sm, borderRadius: t.radii.full, backgroundColor: t.colors.accentSolid },
  dotWaits: { backgroundColor: t.colors.yellowSolid },
}));
