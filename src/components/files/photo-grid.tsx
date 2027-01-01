// Row of solution photos with an optional "add" tile (docs/design/glass-over-paper.md, `.pt` / `.pt.add`):
// small square thumbnails — the photos are proof that something is attached, a tap opens one full screen —
// and a dashed tile with a plus that opens camera / gallery. The row wraps; it never takes over the screen.
import { useState, type Ref } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Spinner, Text } from '@/ui';

import { photoGridPositions } from './photo-label';
import { PhotoThumb } from './photo-thumb';
import { ReadingPhotos } from './reading-photos';

export type PhotoGridItem = {
  /** Unique key of the tile: the photo row id, or a temporary id for a photo being uploaded. */
  key: string;
  /** `StoredFile` id. */
  fileId: string;
  name: string;
  /** Local picture shown while (or instead of) the stored one. */
  localUri?: string;
  uploading?: boolean;
  /** On the phone alone, until a press sends it: dimmed, with the sign of a lost connection (`PhotoThumb.waiting`). */
  waiting?: boolean;
  /** The server has refused it: a red edge (`PhotoThumb.failed`). */
  failed?: boolean;
  /** The photo is there to look at only (it is already checked): the tile opens but has no ✕, though its neighbours do. */
  locked?: boolean;
};

export type PhotoGridProps = {
  photos: PhotoGridItem[];
  /**
   * `reading` — whole and large, where a teacher reads the solution to mark it (`ReadingPhotos`): only `photos`, `columns`, `compact`,
   * `onOpen`, `markedKey`, `markedRef`, `testID` and `style` apply there. Default `tile`: small cropped squares that prove that something is attached.
   */
  size?: 'tile' | 'reading';
  /** Tiles per row: the tiles then share the width. Default: fixed 52-point tiles that wrap. `reading` — whole pages per row. */
  columns?: number;
  /** `reading` on a tablet: the frame of a phone, 240 high and up to three in a row, where the marks stand right under the photos. */
  compact?: boolean;
  /** Opens photo `index` full screen. */
  onOpen?: (index: number) => void;
  /** `reading`: the photo that was open last, in a ring, and where it stands (`ReadingPhotosProps`). */
  markedKey?: string | null;
  markedRef?: Ref<ViewInstance>;
  /** Shows a remove button on every tile that is not `locked`. */
  onRemove?: (photo: PhotoGridItem, index: number) => void;
  /** Key of the photo whose removal is in flight. */
  removingKey?: string | null;
  /** Shows the "add" tile after the photos. */
  onAdd?: () => void;
  /** State of the add tile («Загружаем…», «Фото добавлено»): spoken as its name and shown after the tiles. */
  addLabel?: string;
  /** The add tile is visible but inert (limit reached, upload running). */
  addDisabled?: boolean;
  /** The add tile shows a spinner instead of the plus (photos are being prepared or uploaded). */
  addBusy?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

const GAP = 8;

export function PhotoGrid({ size = 'tile', ...props }: PhotoGridProps) {
  if (size === 'reading') {
    const { photos, columns, compact, onOpen, markedKey, markedRef, testID, style } = props;
    return <ReadingPhotos photos={photos} columns={columns} compact={compact} onOpen={onOpen} markedKey={markedKey} markedRef={markedRef} testID={testID} style={style} />;
  }
  return <PhotoTiles {...props} />;
}

function PhotoTiles({
  photos,
  columns,
  onOpen,
  onRemove,
  removingKey = null,
  onAdd,
  addLabel,
  addDisabled = false,
  addBusy = false,
  testID,
  style,
}: Omit<PhotoGridProps, 'size' | 'compact' | 'markedKey' | 'markedRef'>) {
  const theme = useTheme();
  const styles = useStyles();
  const { m } = useI18n();
  const [width, setWidth] = useState(0);
  // Whole pixels: a fractional tile makes the last one of a row wrap on some densities.
  const tile = columns === undefined ? theme.sizes.avatarLg : width > 0 ? Math.floor((width - GAP * (columns - 1)) / columns) : 0;

  const positions = photoGridPositions(photos);

  const onLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  };

  return (
    <View onLayout={onLayout} testID={testID} style={[styles.grid, style]}>
      {tile > 0
        ? photos.map((photo, index) => (
            <PhotoThumb
              key={photo.key}
              fileId={photo.fileId}
              name={photo.name}
              // Each tile names its place in the set: three photos are not three identical «Удалить фото».
              // A photo still uploading is not counted (`photoGridPositions`).
              position={positions[index]}
              size={tile}
              localUri={photo.localUri}
              uploading={photo.uploading}
              waiting={photo.waiting}
              failed={photo.failed}
              removing={removingKey === photo.key}
              onPress={onOpen ? () => onOpen(index) : undefined}
              onRemove={onRemove && !photo.locked ? () => onRemove(photo, index) : undefined}
            />
          ))
        : null}
      {tile > 0 && onAdd ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={addLabel ?? m.common.photos.add}
          accessibilityState={{ disabled: addDisabled, busy: addBusy }}
          disabled={addDisabled || addBusy}
          onPress={onAdd}
          pressedStyle={{ borderColor: theme.colors.textStrong }}
          testID={testID ? `${testID}-add` : undefined}
          style={[styles.add, { width: tile, height: tile }, addDisabled ? styles.addDisabled : null]}
        >
          {addBusy ? <Spinner size={theme.sizes.spinner} /> : <Icon name="plus" size={theme.sizes.icon.md} color="textMuted" />}
        </PressableScale>
      ) : null}
      {tile > 0 && onAdd && addLabel ? (
        <Text variant="small" color="textMuted" numberOfLines={2} style={styles.addState}>
          {addLabel}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The top padding leaves room for the remove buttons that overhang the first row.
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: GAP, paddingTop: t.space.sm, alignSelf: 'stretch' },
  add: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radii.md,
    borderWidth: t.borders.interactive,
    borderStyle: 'dashed',
    borderColor: t.colors.line2,
  },
  addDisabled: { opacity: 0.5 },
  // No indent of its own: with a full row it falls under the thumbnails and stands on their edge.
  addState: { flexShrink: 1, minWidth: 0 },
}));
