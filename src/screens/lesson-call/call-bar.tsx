import { View } from 'react-native';

import { useI18n } from '@/i18n';
import type { CallEngine, CallSnapshot } from '@/services/call';
import { makeStyles, useTheme } from '@/theme';
import { Glass, Icon, PressableScale, Spinner, Text, type IconName } from '@/ui';

export type CallBarItem = {
  key: string;
  icon: IconName;
  /** What the press does; also the accessible name. */
  label: string;
  /** Next to the icon on a tablet: «Перевернуть», «Выйти». */
  caption?: string;
  /** `off` — a switched-off device: white with a dark crossed glyph; `leave` — the colours of the danger button. */
  tone?: 'off' | 'leave';
  busy?: boolean;
  onPress: () => void;
};

/** One round button of a call. */
export function CallControl({ item, size, plain = false }: { item: CallBarItem; size: number; /** On the glass itself, without a fill of its own. */ plain?: boolean }) {
  const theme = useTheme();
  const styles = useStyles();
  const { icon, label, caption, tone, busy = false, onPress } = item;
  const c = theme.colors;
  const ink = tone ? c.tabActiveText : c.textStrong;
  const fill = tone === 'off' ? c.tabActiveBg : tone === 'leave' ? c.dangerSolid : plain ? 'transparent' : c.glassClear;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={[styles.button, { height: size, minWidth: size, backgroundColor: fill }, caption ? styles.captioned : null]}
      pressedStyle={tone ? styles.pressed : styles.pressedPlain}
      testID={`call-${item.key}`}
    >
      {busy ? <Spinner size={theme.sizes.icon.md} tint={ink} /> : <Icon name={icon} size={theme.sizes.icon.md} tint={ink} />}
      {caption ? (
        <Text variant="smallBold" numberOfLines={1} style={{ color: ink }}>
          {caption}
        </Text>
      ) : null}
    </PressableScale>
  );
}

/** Microphone · «Перевернуть» · camera: the same before joining, in the call and in its window. */
export function useDeviceItems(engine: CallEngine, snapshot: CallSnapshot, captions = false): CallBarItem[] {
  const { dict } = useI18n();
  const t = dict.call.controls;
  const { micOn, cameraOn, cameraBusy, canFlip } = snapshot;
  const mic: CallBarItem = { key: 'mic', icon: micOn ? 'mic' : 'micOff', label: micOn ? t.micOff : t.micOn, tone: micOn ? undefined : 'off', onPress: () => void engine.setMic(!micOn) };
  const flip: CallBarItem = { key: 'flip', icon: 'flipCamera', label: t.flip, caption: captions ? t.flipShort : undefined, busy: cameraBusy, onPress: () => void engine.flipCamera() };
  const camera: CallBarItem = {
    key: 'camera',
    icon: cameraOn || cameraBusy ? 'video' : 'videoOff',
    label: cameraOn ? t.cameraOff : t.cameraOn,
    tone: cameraOn || cameraBusy ? undefined : 'off',
    busy: cameraBusy,
    onPress: () => void engine.setCamera(!cameraOn),
  };
  return canFlip ? [mic, flip, camera] : [mic, camera];
}

export type CallBarProps = {
  items: readonly CallBarItem[];
  size: number;
  /** `glass` — the capsule of the stage and of the check; `bare` — a row on the dark card of the window. */
  surface: 'glass' | 'bare';
};

export function CallBar({ items, size, surface }: CallBarProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const buttons = items.map((item) => <CallControl key={item.key} item={item} size={size} />);
  if (surface === 'bare') {
    return (
      <View accessibilityRole="toolbar" accessibilityLabel={dict.call.controls.region} style={styles.bare}>
        {buttons}
      </View>
    );
  }
  return (
    <View accessibilityRole="toolbar" accessibilityLabel={dict.call.controls.region}>
      <Glass variant="regular" contentStyle={styles.capsule}>
        {buttons}
      </Glass>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.xs, borderRadius: t.radii.full },
  captioned: { paddingHorizontal: t.space.lg },
  pressed: { opacity: 0.8 },
  pressedPlain: { backgroundColor: t.colors.glassPressed },
  capsule: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, padding: t.space.sm },
  bare: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.xxxs },
}));
