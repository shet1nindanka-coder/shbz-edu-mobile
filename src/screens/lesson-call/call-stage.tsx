import { View } from 'react-native';

import type { LessonCallRole } from '@/domain/lesson-call';
import { format, useI18n } from '@/i18n';
import type { CallEngine, CallSnapshot, CallTile } from '@/services/call';
import { makeStyles, useTheme } from '@/theme';
import { Glass, Icon, IconButton, PressableScale, type IconName } from '@/ui';

import { CallBar, useDeviceItems, type CallBarItem } from './call-bar';
import { CallMessageLine, useMessageText } from './call-message';
import { CallProblemCard } from './call-problem';
import { BAR_BUTTON, type CallLayout, type Size } from './layout';
import { canModerate, fitsLine, type CallMessage, type CallProblemView } from './logic';
import { ZOOM_STEP, type ZoomView } from './use-zoom-view';

export type CallStageChromeProps = {
  engine: CallEngine;
  role: LessonCallRole;
  snapshot: CallSnapshot;
  layout: CallLayout;
  /** Of the whole field. */
  field: Size;
  main: CallTile | null;
  mainName: string;
  zoom: ZoomView;
  message: CallMessage | null;
  problem: CallProblemView | null;
  onHideProblem: () => void;
  onMinimize: () => void;
  onMore: () => void;
  onTileMenu: (tile: CallTile) => void;
  onLeave: () => void;
};

/** Everything over and under the pictures of a running call (95 §3.9.2). */
export function CallStageChrome({ engine, role, snapshot, layout, field, main, mainName, zoom, message, problem, onHideProblem, onMinimize, onMore, onTileMenu, onLeave }: CallStageChromeProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.call;
  const { topRow, bar } = layout;
  const canGrid = snapshot.tiles.length > 2;

  // The card says it, and with what to do; the line would only repeat it.
  const line = message?.kind === 'weakOwn' && problem?.source === 'weak' ? null : message;

  const items: CallBarItem[] = useDeviceItems(engine, snapshot, theme.tablet);
  // A menu of one item is a button: a student has at most one rare action.
  if (role === 'leader') items.push({ key: 'more', icon: 'more', label: t.controls.more, onPress: onMore });
  else if (canGrid) {
    const { grid } = snapshot;
    items.push({ key: 'grid', icon: grid ? 'square' : 'gridBoard', label: grid ? t.controls.speaker : t.controls.grid, onPress: () => engine.setGrid(!grid) });
  }
  items.push({ key: 'leave', icon: 'phoneOff', label: t.controls.leaveAria, caption: theme.tablet ? t.controls.leave : undefined, tone: 'leave', onPress: onLeave });

  const pinned = main !== null && main.key === snapshot.pinnedKey;
  const floor = layout.main ?? layout.body;
  const side = topRow.height + theme.space.sm;
  // Between the round button and the rail, in the middle; a long one goes under the button, where there is more room.
  const text = useMessageText(line);
  const across = floor.width - 2 * theme.space.sm;
  const middle = across - 2 * side;
  const below = text !== null && !fitsLine(text, middle - 2 * theme.space.md);
  const linePlace = below
    ? { left: topRow.x, top: topRow.y + side, width: across - (main ? side : 0) }
    : { left: topRow.x + side, top: topRow.y + theme.space.xxs, width: middle };

  return (
    <>
      <View style={[styles.corner, { left: topRow.x, top: topRow.y }]}>
        <IconButton icon="chevronDown" variant="glass" accessibilityLabel={t.controls.minimize} onPress={onMinimize} testID="call-minimize" />
      </View>

      <View style={[styles.message, linePlace]} pointerEvents="box-none">
        <CallMessageLine message={line} room={linePlace.width} />
      </View>

      {main ? (
        <View style={[styles.corner, { left: floor.x + floor.width - theme.space.sm - topRow.height, top: topRow.y }]}>
          <Glass variant="regular" radius={theme.sizes.control.md / 2}>
            {main.video ? <RailButton icon="rotateCw" label={t.tile.rotate} onPress={() => engine.rotate(main.key)} testID="call-rotate" /> : null}
            {pinned || snapshot.tiles.length > 2 ? (
              <RailButton
                icon="pin"
                label={pinned ? t.tile.unpin : format(t.tile.pin, { name: mainName })}
                selected={pinned}
                onPress={() => engine.setPinned(pinned ? null : main.key)}
                testID="call-pin"
              />
            ) : null}
            {main.video ? (
              <>
                <RailButton icon="plus" label={t.tile.zoomIn} onPress={() => zoom.zoomBy(ZOOM_STEP)} testID="call-zoom-in" />
                <RailButton icon="minus" label={t.tile.zoomOut} disabled={!zoom.zoomed} onPress={() => zoom.zoomBy(1 / ZOOM_STEP)} testID="call-zoom-out" />
                {zoom.zoomed ? <RailButton icon="minimize" label={t.tile.reset} onPress={zoom.reset} testID="call-zoom-reset" /> : null}
              </>
            ) : null}
            {canModerate(role, main) ? <RailButton icon="more" label={format(t.tile.menu, { name: main.name })} onPress={() => onTileMenu(main)} testID="call-main-menu" /> : null}
          </Glass>
        </View>
      ) : null}

      {problem ? (
        <View style={[styles.problem, { left: floor.x + theme.space.sm, width: floor.width - 2 * theme.space.sm, bottom: field.height - floor.y - floor.height + theme.space.sm }]} pointerEvents="box-none">
          <CallProblemCard problem={problem} engine={engine} onHide={onHideProblem} />
        </View>
      ) : null}

      <View style={[styles.bar, { left: bar.x, width: bar.width, height: bar.height, bottom: field.height - bar.y - bar.height }]} pointerEvents="box-none">
        <CallBar items={items} size={BAR_BUTTON} surface="glass" />
      </View>
    </>
  );
}

function RailButton({ icon, label, selected, disabled = false, onPress, testID }: { icon: IconName; label: string; selected?: boolean; disabled?: boolean; onPress: () => void; testID: string }) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.rail, selected ? styles.railOn : null]}
      pressedStyle={selected ? null : styles.railPressed}
      testID={testID}
    >
      <View style={disabled ? styles.dimmed : null}>
        <Icon name={icon} size={theme.sizes.icon.md} color={selected ? 'tabActiveText' : 'textStrong'} />
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  corner: { position: 'absolute' },
  message: { position: 'absolute' },
  problem: { position: 'absolute' },
  bar: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  rail: { width: t.sizes.control.md, height: t.sizes.control.md, borderRadius: t.radii.full, alignItems: 'center', justifyContent: 'center' },
  railOn: { backgroundColor: t.colors.tabActiveBg },
  railPressed: { backgroundColor: t.colors.glassPressed },
  dimmed: { opacity: 0.4 },
}));
