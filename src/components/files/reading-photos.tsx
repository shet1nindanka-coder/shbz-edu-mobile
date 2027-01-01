// The photos of a hand-in where they are READ, not counted: a teacher marks a number by the handwriting on them (`PhotoGrid
// size="reading"`). Whole pictures from the file itself — a cropped thumbnail the size of a stamp sent the teacher to the full
// screen and back at every number.
import { Image } from 'expo-image';
import { useState, type Ref } from 'react';
import { View, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { useFileService } from '@/services/files/file-service-context';
import { makeStyles, useTheme } from '@/theme';
import { PressableScale, useOnSheet } from '@/ui';

import type { PhotoGridItem } from './photo-grid';
import { photoGridPositions, photoPlaceLabel } from './photo-label';

export type ReadingPhotosProps = {
  photos: PhotoGridItem[];
  /**
   * That many pages in a row, whole and of one width, as large as the place allows (the photos' own column of a wide sheet). One photo
   * alone keeps its frame unless a page as wide as the place is asked for (`1`). Default: two on a tablet, up to three on a phone.
   */
  columns?: number;
  /** On a tablet the frame of a phone: 240 high, up to three in a row — where the photos stand beside the marks and not above them. */
  compact?: boolean;
  /** Opens photo `index` full screen. */
  onOpen?: (index: number) => void;
  /** The photo that was open last (`PhotoGridItem.key`): an ink ring, and `markedRef` for an owner who brings it into sight. */
  markedKey?: string | null;
  markedRef?: Ref<ViewInstance>;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Height of a frame: a page of a notebook is read at 420, on a phone the statement above it stays in sight. */
const FRAME_HEIGHT = { phone: 240, tablet: 420 } as const;
const PAGE = 3 / 4;
const GAP = 8;

/** In a row: two pages on a tablet; on a phone two as high as one alone, or three. */
function columnsOf(count: number, large: boolean): number {
  return large ? 2 : Math.min(count, 3);
}

export function ReadingPhotos({ photos, columns, compact = false, onOpen, markedKey = null, markedRef, testID, style }: ReadingPhotosProps) {
  const theme = useTheme();
  const styles = useStyles();
  const large = theme.tablet && !compact;
  const height = FRAME_HEIGHT[large ? 'tablet' : 'phone'];
  const positions = photoGridPositions(photos);
  const single = photos.length === 1 && columns !== 1;
  const share = `${100 / Math.max(1, columns ?? columnsOf(photos.length, large))}%` as const;
  // Never higher than one photo alone: in a wide panel two pages stand at its left edge and do not fill two screens.
  const cell: ViewStyle = columns === undefined ? { width: share, maxWidth: Math.round(height * PAGE) + GAP } : { width: share };
  const frames = photos.map((photo, index) => (
    <ReadingPhoto
      key={photo.key}
      photo={photo}
      position={positions[index]}
      height={single ? height : undefined}
      // One photo alone needs no mark.
      marked={!single && photo.key === markedKey}
      onPress={onOpen ? () => onOpen(index) : undefined}
    />
  ));
  if (single) {
    return (
      <View testID={testID} style={[styles.single, style]}>
        {frames}
      </View>
    );
  }
  return (
    <View testID={testID} style={[styles.row, style]}>
      {frames.map((frame) => (
        <View key={frame.key} ref={frame.key === markedKey ? markedRef : undefined} collapsable={false} style={[styles.cell, cell]}>
          {frame}
        </View>
      ))}
    </View>
  );
}

type ReadingPhotoProps = {
  photo: PhotoGridItem;
  position?: { index: number; total: number };
  /** One photo alone has a height, and its width follows the picture; of several each is a page as wide as its cell. */
  height?: number;
  marked?: boolean;
  onPress?: () => void;
};

function ReadingPhoto({ photo, position, height, marked = false, onPress }: ReadingPhotoProps) {
  const styles = useStyles();
  const files = useFileService();
  const onSheet = useOnSheet();
  const { m } = useI18n();
  // A shot taken on its side gets a wide frame once the picture is there: the height stays, so nothing under it moves.
  const [lying, setLying] = useState(false);
  const words = m.common.photos;
  const label = (template: string) => (position ? photoPlaceLabel(template, position.index, position.total, photo.name) : photo.name);
  const box = [
    styles.frame,
    onSheet ? styles.frameOnSheet : null,
    height === undefined ? styles.page : { height, aspectRatio: lying ? 1 / PAGE : PAGE, maxWidth: '100%' as const },
  ];
  const picture = (
    <Image
      source={photo.localUri ? { uri: photo.localUri } : files.source(photo.fileId)}
      contentFit="contain"
      transition={150}
      recyclingKey={photo.localUri ?? photo.fileId}
      onLoad={(event) => setLying(event.source.width > event.source.height)}
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={styles.picture}
    />
  );
  if (!onPress) {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={label(words.photoOf)} style={box}>
        {picture}
      </View>
    );
  }
  return (
    <PressableScale accessibilityRole="imagebutton" accessibilityLabel={label(words.openPhotoOf)} accessibilityState={{ selected: marked }} onPress={onPress} style={box}>
      {picture}
      {marked ? <View pointerEvents="none" style={styles.ring} /> : null}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  single: { alignSelf: 'stretch', alignItems: 'flex-start' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch', rowGap: GAP, marginHorizontal: -GAP / 2 },
  cell: { paddingHorizontal: GAP / 2 },
  frame: { borderRadius: t.radii.md, overflow: 'hidden', backgroundColor: t.colors.soft2 },
  // The soft fill is the glass's own there and the frame had no edge.
  frameOnSheet: { backgroundColor: t.colors.cardBg },
  page: { aspectRatio: PAGE },
  picture: { flex: 1 },
  ring: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: t.radii.md, borderWidth: t.borders.strong, borderColor: t.colors.textStrong },
}));
