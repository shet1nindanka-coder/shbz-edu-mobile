// The crop window of a solution photo (93-sync-student §2.12, §3.8 S8; site components/photo-crop-dialog.tsx):
// «примерно как в Telegram» — the photo on a dark stage, a frame with corner marks and the outside dimmed,
// a quarter turn and «Сбросить» in a floating glass capsule, «Без обрезки» (without the frame; the turn stays), ✕, and the mint
// «Готово».
// The geometry is src/domain/photo-crop.ts; the frame is dragged with one pan gesture over the stage.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Modal, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';

import type { PhotoUpload } from '@/api/types';
import {
  containSize,
  cropToFractions,
  cropToPixels,
  dragCropRect,
  FULL_CROP,
  isUntouchedCrop,
  nextQuarterTurn,
  rotateCropClockwise,
  rotatedSize,
  type CropHandle,
  type CropRect,
  type CropSize,
  type QuarterTurn,
} from '@/domain/photo-crop';
import { titleLines } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, ThemeProvider, useTheme } from '@/theme';
import {
  Button,
  Glass,
  Icon,
  IconButton,
  OverlayCoverSlot,
  PressableScale,
  Spinner,
  Text,
  WindowInsetsScope,
  coveredAccessibilityProps,
  markNoEnter,
  useNavigationFocused,
  useOverlayCovered,
  useTextScale,
  useWindowInsets,
} from '@/ui';

import { cropPhoto, readPhotoSize } from './crop-image';
import { CROP_STAGE_PADDING, cropHandleAt } from './queue';
import { CLICK_SHIELD_MS, useClickShield } from './use-click-shield';

export type PhotoCropSheetProps = {
  /** The photo in the window; null hides the window. */
  photo: PhotoUpload | null;
  /** Remounts the stage for the next photo of the queue (a fresh frame and turn). */
  photoKey: number;
  /** «Фото {position} из {total}» among the photos that get the window. */
  position: number;
  total: number;
  /** What the photo is for: «Фото к № 118», «Фото: ДЗ 1 · Линейные уравнения». In place of «Обрезка фото», which the frame shows. */
  subject?: string;
  /** The cropped or turned JPEG, or the original: an untouched frame, «Без обрезки» of a photo not turned, one the device cannot draw. */
  onDone: (photo: PhotoUpload) => void;
  /** The student's ✕ (or the system back): this photo is not added. */
  onCancel: () => void;
  /** The window has left the screen (iOS: its dismissal is over), so the next modal may be presented. */
  onDismissed?: () => void;
};

/**
 * Full-screen window of its own (`Modal`): it repeats the lock cover inside and pads the device insets. The
 * stage is always dark, whatever the app's theme — the site draws it on black.
 *
 * After the last photo the window stays for a moment, empty and see-through, only to swallow the second tap of a double
 * tap: it used to land on the page below — on «Проверить решение», for one (95-sync-student §2.2 item 9).
 */
export function PhotoCropSheet({ photo, photoKey, position, total, subject, onDone, onCancel, onDismissed }: PhotoCropSheetProps) {
  const covered = useOverlayCovered();
  // Leaving the screen hides the window; the queue waits, and the window comes back with the screen.
  const screenFocused = useNavigationFocused();
  const hasPhoto = photo !== null;
  const [hadPhoto, setHadPhoto] = useState(hasPhoto);
  const [shielding, setShielding] = useState(false);
  if (hadPhoto !== hasPhoto) {
    setHadPhoto(hasPhoto);
    setShielding(!hasPhoto);
  }
  useEffect(() => {
    if (!shielding) return;
    const timer = setTimeout(() => setShielding(false), CLICK_SHIELD_MS - EXIT_SHIELD_MS);
    return () => clearTimeout(timer);
  }, [shielding]);
  const visible = (hasPhoto || shielding) && screenFocused;
  // The window is on screen or still leaving it (iOS reports the end of a dismissal through `onDismiss`).
  const [shown, setShown] = useState(false);
  if (visible && !shown) setShown(true);
  const dismissed = useRef(onDismissed);
  useEffect(() => {
    dismissed.current = onDismissed;
  }, [onDismissed]);

  useEffect(() => {
    if (hasPhoto || shielding) return;
    // Android and web drop a hidden modal at once; so does a window that was never presented.
    if (!shown || Platform.OS !== 'ios') {
      dismissed.current?.();
      return;
    }
    // iOS: `onDismiss` ends the wait; the timer is a fallback should it never come.
    const timer = setTimeout(() => setShown(false), IOS_DISMISS_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [hasPhoto, shielding, shown]);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']}
      onRequestClose={covered ? undefined : onCancel}
      onDismiss={() => setShown(false)}
    >
      <ThemeProvider mode="dark">
        {/* A modal is a separate native root: gestures need their own root view inside it. */}
        <GestureHandlerRootView style={styles.root}>
          <View style={styles.root} {...coveredAccessibilityProps(covered)}>
            <WindowInsetsScope>
              {photo ? (
                <PhotoCropStage key={photoKey} photo={photo} position={position} total={total} subject={subject} onDone={onDone} onCancel={onCancel} />
              ) : (
                // A view that takes the touches: an empty window would let them through.
                <View style={styles.root} onStartShouldSetResponder={takeTouch} testID="photo-crop-shield" />
              )}
            </WindowInsetsScope>
          </View>
          {/* The app-wide cover (biometric lock) is repeated inside this window; the root one cannot reach it. */}
          <OverlayCoverSlot />
        </GestureHandlerRootView>
      </ThemeProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

/** iOS takes no touches while it dismisses a window (its fade, a quarter of a second at least); the others drop it at once. */
const EXIT_SHIELD_MS = Platform.OS === 'ios' ? 250 : 0;

const takeTouch = () => true;

/** Longest wait for iOS to report that the window has gone (its fade takes ~0.3 s). */
const IOS_DISMISS_FALLBACK_MS = 800;

// A window of its own: the page entrance leaves it alone.
markNoEnter(PhotoCropSheet);

type StageProps = {
  photo: PhotoUpload;
  position: number;
  total: number;
  subject?: string;
  onDone: (photo: PhotoUpload) => void;
  onCancel: () => void;
};

type Drag = { handle: CropHandle; start: CropRect; bounds: CropSize };

function PhotoCropStage({ photo, position, total, subject, onDone, onCancel }: StageProps) {
  const theme = useTheme();
  const s = useStyles();
  const { dict, m } = useI18n();
  const t = dict.student.photoCrop;
  const takesPresses = useClickShield();
  const insets = useWindowInsets();
  const [natural, setNatural] = useState<CropSize | null>(null);
  const [stage, setStage] = useState<CropSize>({ width: 0, height: 0 });
  const [rotation, setRotation] = useState<QuarterTurn>(0);
  const [crop, setCrop] = useState<CropRect>(FULL_CROP);
  const [applying, setApplying] = useState(false);
  // The window closes once: a double tap on «Готово» must not add the photo twice.
  const finished = useRef(false);

  const finish = useCallback(
    (result: PhotoUpload | null) => {
      if (finished.current) return;
      finished.current = true;
      if (result) onDone(result);
      else onCancel();
    },
    [onDone, onCancel],
  );

  useEffect(() => {
    let alive = true;
    void readPhotoSize(photo.uri).then((size) => {
      if (!alive) return;
      // A format the device cannot draw: nothing to crop, the photo goes on as it is.
      if (size) setNatural(size);
      else finish(photo);
    });
    return () => {
      alive = false;
    };
  }, [photo, finish]);

  const padding = CROP_STAGE_PADDING;
  const turned = natural ? rotatedSize(natural, rotation) : null;
  const fit = turned
    ? containSize(turned, { width: Math.max(0, stage.width - padding * 2), height: Math.max(0, stage.height - padding * 2) })
    : { width: 0, height: 0, left: 0, top: 0 };
  const bounds: CropSize = { width: fit.width, height: fit.height };
  const frame = cropToPixels(crop, bounds);
  const sideways = rotation === 90 || rotation === 270;
  const ready = natural !== null && fit.width > 0;
  const untouched = isUntouchedCrop(crop, rotation);
  // «Без обрезки» drops the frame: with nothing cut off it did what «Готово» does, and which of the two to press was a riddle (Вера, round 8).
  const wholeFrame = isUntouchedCrop(crop, 0);
  const boxLeft = fit.left + padding;
  const boxTop = fit.top + padding;

  // The gesture's callbacks run on the JS thread (`runOnJS`) and read the geometry of the last render.
  const geometry = useRef({ boxLeft, boxTop, frame, bounds, enabled: false });
  useEffect(() => {
    geometry.current = { boxLeft, boxTop, frame, bounds, enabled: ready && !applying };
  });
  const drag = useRef<Drag | null>(null);

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (event) => {
      const g = geometry.current;
      if (!g.enabled || drag.current) return;
      const handle = cropHandleAt({ x: event.x - g.boxLeft, y: event.y - g.boxTop }, g.frame);
      drag.current = handle ? { handle, start: g.frame, bounds: g.bounds } : null;
    },
    onUpdate: (event) => {
      const current = drag.current;
      if (!current) return;
      const next = dragCropRect(current.start, current.handle, event.translationX, event.translationY, current.bounds);
      setCrop(cropToFractions(next, current.bounds));
    },
    onFinalize: () => {
      drag.current = null;
    },
  });

  const onStageLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setStage((previous) => (previous.width === width && previous.height === height ? previous : { width, height }));
  };

  const rotate = () => {
    setRotation((value) => nextQuarterTurn(value));
    setCrop((value) => rotateCropClockwise(value));
  };
  const reset = () => {
    setRotation(0);
    setCrop(FULL_CROP);
  };
  const apply = (part: CropRect) => {
    if (!natural || isUntouchedCrop(part, rotation)) {
      finish(photo);
      return;
    }
    setApplying(true);
    // The device could not crop (memory, a format it cannot write): the photo is not lost, it goes whole.
    cropPhoto(photo, natural, part, rotation).then(finish, () => finish(photo));
  };

  // The three controls that decide the photo; a press that belongs to the photo before it is dropped.
  const decide = (action: 'cancel' | 'skip' | 'done') => {
    if (!takesPresses()) return;
    if (action === 'cancel') finish(null);
    // «Без обрезки» drops the frame alone: a sheet he has just turned upright does not go lying on its side.
    else apply(action === 'skip' ? FULL_CROP : crop);
  };

  const wide = theme.tablet;
  const counter = total > 1 ? format(t.counter, { n: position, total }) : null;
  const heading = subject ?? counter ?? t.title;
  // Of «Фото: ДЗ 1 · Производная…» one line kept the word everybody knows and lost the topic (Кирилл): two, and the bar is as high as they
  // are from the start, so the photo does not move when the name of the homework comes.
  const { scale } = useTextScale();
  const { fontSize, lineHeight = fontSize * 1.4 } = theme.typography.bodyBold;
  const [titleRoom, setTitleRoom] = useState(0);
  const lines = titleRoom > 0 ? titleLines(heading, titleRoom, fontSize * scale) : heading;

  return (
    <View
      style={[s.root, { paddingTop: insets.top + theme.space.xs, paddingBottom: Math.max(insets.bottom, theme.space.lg) }]}
      accessibilityViewIsModal
      accessibilityLabel={[t.title, subject, counter].filter(Boolean).join('. ')}
    >
      <View style={[s.topBar, { paddingLeft: insets.left + theme.space.lg, paddingRight: insets.right + theme.space.lg }]}>
        <IconButton icon="close" variant="glass" accessibilityLabel={t.cancelAria} disabled={applying} onPress={() => decide('cancel')} testID="photo-crop-cancel" />
        {/* Beside its round button, as the title over a call: between a circle and a wide capsule «in the middle» is off the middle. */}
        <View style={[s.title, { minHeight: Math.ceil(2 * lineHeight * scale) }]} onLayout={(event) => setTitleRoom(event.nativeEvent.layout.width)}>
          <Text variant="bodyBold" numberOfLines={2} accessibilityRole="header" accessibilityLabel={[heading, subject ? counter : null].filter(Boolean).join('. ')} tabular testID="photo-crop-title">
            {lines}
          </Text>
          {subject && counter ? (
            <Text variant="caption" tabular accessibilityElementsHidden importantForAccessibility="no" testID="photo-crop-counter">
              {format(m.studentWork.photos.counter, { count: position, max: total })}
            </Text>
          ) : null}
        </View>
        <GlassCapsule>
          <CropTool icon="image" label={t.skip} accessibilityLabel={t.skipAria} showLabel disabled={applying || wholeFrame} onPress={() => decide('skip')} testID="photo-crop-skip" />
        </GlassCapsule>
      </View>

      <GestureDetector gesture={pan}>
        <View style={s.stage} onLayout={onStageLayout} testID="photo-crop-stage">
          {!ready ? (
            <View style={s.loading} accessibilityRole="progressbar" accessibilityLabel={t.loading}>
              <Spinner size={theme.sizes.icon.md} />
              <Text variant="small" color="textMuted">
                {t.loading}
              </Text>
            </View>
          ) : null}
          <View
            pointerEvents="none"
            style={[s.box, { left: boxLeft, top: boxTop, width: fit.width, height: fit.height, opacity: ready ? 1 : 0 }]}
          >
            <Image
              source={{ uri: photo.uri }}
              resizeMode="stretch"
              accessibilityIgnoresInvertColors
              style={{
                position: 'absolute',
                width: sideways ? fit.height : fit.width,
                height: sideways ? fit.width : fit.height,
                left: (fit.width - (sideways ? fit.height : fit.width)) / 2,
                top: (fit.height - (sideways ? fit.width : fit.height)) / 2,
                transform: [{ rotate: `${rotation}deg` }],
              }}
            />
            {ready ? <CropFrame frame={frame} bounds={bounds} label={t.frameAria} /> : null}
          </View>
        </View>
      </GestureDetector>

      <Hint>
        <Text variant="small" color="textMuted" align="center" style={s.hint}>
          {t.hint}
        </Text>
      </Hint>

      <View style={[s.bottomBar, { paddingLeft: insets.left + theme.space.lg, paddingRight: insets.right + theme.space.lg }]}>
        <View style={s.tools}>
          <GlassCapsule>
            <CropTool icon="rotateCw" label={t.rotate} accessibilityLabel={t.rotateAria} showLabel={wide} disabled={!ready || applying} onPress={rotate} testID="photo-crop-rotate" />
          </GlassCapsule>
          {/* A word on a phone too: the arrow back, a mirror of the one beside it, was taken for a turn the other way. And a capsule
              of its own: in one with the arrow the two read as one button, like «✓ Готово» beside them. */}
          <GlassCapsule>
            <CropTool
              label={t.reset}
              accessibilityLabel={t.resetAria}
              showLabel
              disabled={!ready || applying || untouched}
              onPress={reset}
              testID="photo-crop-reset"
            />
          </GlassCapsule>
        </View>
        <Button
          label={applying ? t.applying : t.done}
          leftIcon={applying ? undefined : 'check'}
          loading={applying}
          disabled={!ready || applying}
          onPress={() => decide('done')}
          testID="photo-crop-done"
        />
      </View>
    </View>
  );
}

/** The frame: the outside dimmed by four bands, a hairline border, the thirds grid and four corner marks. */
function CropFrame({ frame, bounds, label }: { frame: CropRect; bounds: CropSize; label: string }) {
  const s = useStyles();
  const right = frame.x + frame.width;
  const bottom = frame.y + frame.height;
  // WHY every size is clamped: a frame at the photo's edge can come out of the rotation maths a hair
  // below zero, and a negative size is invalid — the web keeps the band's previous size instead.
  return (
    <>
      <View style={[s.dim, { left: 0, top: 0, width: bounds.width, height: Math.max(0, frame.y) }]} />
      <View style={[s.dim, { left: 0, top: bottom, width: bounds.width, height: Math.max(0, bounds.height - bottom) }]} />
      <View style={[s.dim, { left: 0, top: frame.y, width: Math.max(0, frame.x), height: frame.height }]} />
      <View style={[s.dim, { left: right, top: frame.y, width: Math.max(0, bounds.width - right), height: frame.height }]} />
      <View
        accessible
        accessibilityLabel={label}
        style={[s.frame, { left: frame.x, top: frame.y, width: frame.width, height: frame.height }]}
        testID="photo-crop-frame"
      >
        {/* The thirds grid, as photo editors draw it: it helps to square the sheet of paper. */}
        <View style={[s.gridLine, { left: '33.333%', top: 0, bottom: 0, width: StyleSheet.hairlineWidth }]} />
        <View style={[s.gridLine, { left: '66.666%', top: 0, bottom: 0, width: StyleSheet.hairlineWidth }]} />
        <View style={[s.gridLine, { top: '33.333%', left: 0, right: 0, height: StyleSheet.hairlineWidth }]} />
        <View style={[s.gridLine, { top: '66.666%', left: 0, right: 0, height: StyleSheet.hairlineWidth }]} />
        <View style={[s.corner, s.cornerTop, s.cornerLeft]} />
        <View style={[s.corner, s.cornerTop, s.cornerRight]} />
        <View style={[s.corner, s.cornerBottom, s.cornerLeft]} />
        <View style={[s.corner, s.cornerBottom, s.cornerRight]} />
      </View>
    </>
  );
}

/** The floating glass capsule of one crop tool (liquid glass is for controls: design §2), as high as the round button beside it (44). */
function GlassCapsule({ children }: { children: ReactNode }) {
  const s = useStyles();
  return (
    <Glass style={s.capsule} contentStyle={s.capsuleContent}>
      {children}
    </Glass>
  );
}

type CropToolProps = {
  /** Left out: the word alone. */
  icon?: 'image' | 'rotateCw';
  label: string;
  accessibilityLabel: string;
  /** On a phone the turn is a glyph; its word stays in the label (the site hides it under `sm`). */
  showLabel: boolean;
  disabled: boolean;
  onPress: () => void;
  testID?: string;
};

function CropTool({ icon, label, accessibilityLabel, showLabel, disabled, onPress, testID }: CropToolProps) {
  const theme = useTheme();
  const s = useStyles();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[s.tool, showLabel ? s.toolWide : null, disabled ? s.toolDisabled : null]}
      pressedStyle={s.toolPressed}
      testID={testID}
    >
      {icon ? <Icon name={icon} size={theme.sizes.icon.md} tint={theme.colors.textStrong} /> : null}
      {showLabel ? (
        <Text variant="smallBold" numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.pageBg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, paddingBottom: t.space.xs },
  title: { flex: 1, minWidth: 0, justifyContent: 'center' },
  stage: { flex: 1, overflow: 'hidden' },
  loading: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: t.space.xs },
  box: { position: 'absolute', overflow: 'visible' },
  dim: { position: 'absolute', backgroundColor: t.colors.overlay },
  frame: { position: 'absolute', borderWidth: t.borders.interactive, borderColor: t.colors.textStrong },
  gridLine: { position: 'absolute', backgroundColor: t.colors.textStrong, opacity: 0.35 },
  corner: { position: 'absolute', width: t.sizes.icon.md, height: t.sizes.icon.md, borderColor: t.colors.textStrong },
  cornerTop: { top: -t.borders.strong * 2, borderTopWidth: t.borders.strong * 2 },
  cornerBottom: { bottom: -t.borders.strong * 2, borderBottomWidth: t.borders.strong * 2 },
  cornerLeft: { left: -t.borders.strong * 2, borderLeftWidth: t.borders.strong * 2 },
  cornerRight: { right: -t.borders.strong * 2, borderRightWidth: t.borders.strong * 2 },
  hint: { paddingHorizontal: t.space.lg, paddingTop: t.space.md },
  bottomBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md, paddingTop: t.space.md },
  capsule: { borderRadius: t.radii.full },
  capsuleContent: { flexDirection: 'row', alignItems: 'center' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  tool: {
    minWidth: t.sizes.control.md,
    height: t.sizes.control.md,
    borderRadius: t.radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xs,
  },
  toolWide: { paddingHorizontal: t.space.md },
  toolPressed: { backgroundColor: t.colors.glassPressed },
  toolDisabled: { opacity: 0.4 },
}));
