// "Add a photo" action sheet: camera or gallery (docs/spec/03-student-homework-lesson.md — "the add tile
// opens an action sheet Camera / Photo library"). The caller runs the picker of its choice.
import { SheetActionRow } from '@/components/action-sheet';
import { useI18n } from '@/i18n';
import { BottomSheet, markNoEnter } from '@/ui';

export type PhotoSource = 'camera' | 'library';

export type PhotoSourceSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** The sheet closes itself first; start the picker from here. */
  onSelect: (source: PhotoSource) => void;
  /** Sheet title. Default `m.common.photos.add`. */
  title?: string;
  /** What a screen reader says for the camera row (the site's `photos.takePhotoAria`). Default: the row's title. */
  cameraAccessibilityLabel?: string;
  /** What a screen reader says for the gallery row. Default: the row's title. */
  libraryAccessibilityLabel?: string;
};

export function PhotoSourceSheet({
  visible,
  onClose,
  onSelect,
  title,
  cameraAccessibilityLabel,
  libraryAccessibilityLabel,
}: PhotoSourceSheetProps) {
  const { m } = useI18n();
  const choose = (source: PhotoSource) => {
    onClose();
    onSelect(source);
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={m.common.actions.close} title={title ?? m.common.photos.add}>
      <SheetActionRow
        label={m.common.photos.takePhoto}
        icon="camera"
        onPress={() => choose('camera')}
        accessibilityLabel={cameraAccessibilityLabel}
        testID="photo-source-camera"
      />
      <SheetActionRow
        label={m.common.photos.chooseFromGallery}
        icon="image"
        onPress={() => choose('library')}
        accessibilityLabel={libraryAccessibilityLabel}
        testID="photo-source-library"
      />
    </BottomSheet>
  );
}

// A sheet lives in its own window: the page entrance leaves it alone.
markNoEnter(PhotoSourceSheet);
