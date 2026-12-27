import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { CallQuality } from '@/domain/lesson-call-view';
import { format, useI18n } from '@/i18n';
import type { CallTile } from '@/services/call';
import { initialsOf, makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text, accessibilityLabelOf } from '@/ui';

import { FittedVideo } from './call-video';
import type { Size } from './layout';
import { FULL_NAME_FROM, shortNames } from './logic';

/** Below this width a tile has no room for a name: the small corner of the window. */
const LABEL_FROM = 80;

/**
 * What a tile is called, short on a narrow one; `spoken` — for a screen reader, with everything the picture shows. To a student the
 * whole app says «ты» (`student`), to a leader «Вы».
 */
export function useTileNames(tiles: readonly CallTile[], student: boolean) {
  const { dict, m } = useI18n();
  const t = dict.call;
  const short = shortNames(tiles);
  const nameOf = (tile: CallTile, width = Infinity) => {
    const name = tile.self ? (student ? m.lessonCall.you : t.you) : width >= FULL_NAME_FROM ? tile.name : (short.get(tile.userId) ?? tile.name);
    return tile.screen ? format(t.tile.screenOf, { name }) : name;
  };
  const spoken = (tile: CallTile) =>
    accessibilityLabelOf([
      nameOf(tile),
      tile.role === 'leader' && !tile.self ? dict.schedule.form.teacherLabel : null,
      tile.screen || tile.micOn ? null : t.tile.micOff,
      tile.video ? null : t.tile.cameraOff,
      tile.speaking && !tile.self ? m.lessonCall.a11y.speaking : null,
    ]);
  return { nameOf, spoken };
}

/** The camera is off: initials in a circle that fits the tile; `caption` — the words under it on the check before the call. */
export function TileAvatar({ name, box, caption }: { name: string; box: Size; caption?: string }) {
  const theme = useTheme();
  const styles = useStyles();
  const room = Math.min(box.width * 0.42, box.height * 0.52);
  const { xs, sm, md, lg } = theme.sizes.control;
  // No room for both on the low tiles of the window: the name in the corner says it all.
  if (box.height < 56 && box.width >= LABEL_FROM) return null;
  const size = room >= 2 * md ? 2 * md : ([lg, md, sm, xs].find((step) => step <= room) ?? xs);
  return (
    // On a low tile the name takes the bottom: the circle stands in the middle of the rest.
    <View style={[styles.centre, box.height < 80 && box.width >= LABEL_FROM ? styles.overLabel : null]} pointerEvents="none">
      <View style={[styles.avatar, { width: size, height: size }]}>
        {name ? (
          <Text variant={size >= 2 * md ? 'loginTitle' : size >= md ? 'avatar' : 'avatarSm'} accessibilityElementsHidden importantForAccessibility="no">
            {initialsOf(name)}
          </Text>
        ) : (
          <Icon name="videoOff" size={theme.sizes.icon.md} />
        )}
      </View>
      {caption ? (
        <Text variant="smallStrong" color="label" align="center">
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/** The name in the corner of a tile, with a crossed microphone. */
export function TileLabel({ tile, name, box, inset }: { tile: CallTile; name: string; box: Size; inset: number }) {
  const theme = useTheme();
  const styles = useStyles();
  if (box.width < LABEL_FROM) return null;
  return (
    <View style={[styles.label, { left: inset, bottom: inset, maxWidth: box.width - 2 * inset }]} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {tile.micOn || tile.screen ? null : <Icon name="micOff" size={12} tint={theme.colors.textStrong} />}
      <Text variant={box.width < 120 ? 'dock' : 'chip'} color="textStrong" numberOfLines={1} style={styles.name}>
        {name}
      </Text>
    </View>
  );
}

/** The ring of the one who speaks; over the picture, so that nothing moves when it appears. */
export function SpeakingRing({ radius }: { radius: number }) {
  const styles = useStyles();
  return <View style={[styles.ring, { borderRadius: radius }]} pointerEvents="none" />;
}

export type SmallTileProps = {
  tile: CallTile;
  box: Size;
  quality: CallQuality;
  label: string;
  spoken: string;
  radius: number;
  /** Pins the tile. */
  onPress: () => void;
  /** «⋯» of a leader on a student. */
  menu?: { label: string; onPress: () => void } | null;
};

/** One of the others: in the strip or in the grid. A tap pins him large. */
export function SmallTile({ tile, box, quality, label, spoken, radius, onPress, menu = null }: SmallTileProps) {
  const styles = useStyles();
  return (
    <View style={[styles.tile, box, { borderRadius: radius }]} testID={`call-tile-${tile.key}`}>
      {tile.video ? <FittedVideo key={tile.video.id} video={tile.video} box={box} quality={quality} /> : <TileAvatar name={tile.name} box={box} />}
      <TileOverlay tile={tile} box={box} label={label} spoken={spoken} radius={radius} onPress={onPress} menu={menu} />
    </View>
  );
}

/** Everything of a small tile that is not the picture: the name, the ring, the press, «⋯». */
export function TileOverlay({
  tile,
  box,
  label,
  spoken,
  radius,
  onPress,
  menu = null,
}: Omit<SmallTileProps, 'quality'>): ReactNode {
  const theme = useTheme();
  const styles = useStyles();
  const { m } = useI18n();
  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={m.lessonCall.actions.pin}
        onPress={onPress}
        scaleTo={1}
        style={styles.fill}
        testID={`call-pin-${tile.key}`}
      />
      <TileLabel tile={tile} name={label} box={box} inset={box.width < 120 ? theme.space.xxs : theme.space.xs} />
      {tile.speaking && !tile.self ? <SpeakingRing radius={radius} /> : null}
      {menu ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={menu.label}
          onPress={menu.onPress}
          hitSlop={theme.space.xs}
          style={[styles.menu, box.width < 120 ? { top: theme.space.xxs, right: theme.space.xxs } : null]}
          testID={`call-menu-${tile.key}`}
        >
          <Icon name="more" size={theme.sizes.icon.sm} />
        </PressableScale>
      ) : null}
    </>
  );
}

const FILL = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 } as const;

const useStyles = makeStyles((t) => ({
  fill: FILL,
  tile: { overflow: 'hidden', backgroundColor: t.colors.softBg },
  centre: { ...FILL, alignItems: 'center', justifyContent: 'center', gap: t.space.sm },
  overLabel: { paddingBottom: t.space.lg },
  avatar: { borderRadius: t.radii.full, backgroundColor: t.colors.line2, alignItems: 'center', justifyContent: 'center' },
  label: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xxs,
    paddingHorizontal: t.space.xxs + t.space.xxxs,
    paddingVertical: t.space.xxxs,
    borderRadius: t.radii.sm,
    backgroundColor: t.colors.overlay,
  },
  name: { flexShrink: 1, minWidth: 0 },
  ring: { ...FILL, borderWidth: t.borders.strong, borderColor: t.colors.accentSolid },
  menu: {
    position: 'absolute',
    top: t.space.xs,
    right: t.space.xs,
    width: t.sizes.control.xs,
    height: t.sizes.control.xs,
    borderRadius: t.radii.full,
    backgroundColor: t.colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
