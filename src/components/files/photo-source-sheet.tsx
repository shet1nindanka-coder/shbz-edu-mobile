// "Add a photo" action sheet: camera or gallery (docs/spec/03-student-homework-lesson.md — "the add tile
// opens an action sheet Camera / Photo library"). The caller runs the picker of its choice. On a tablet it stands at the bottom edge: the
// button that opens it is there, and the middle of the window is a third of the screen away. Where the button is higher the page says so.
import { SheetActionRow } from '@/components/action-sheet';
import { useI18n } from '@/i18n';
import { BottomSheet, Text, markNoEnter } from '@/ui';

export type PhotoSource = 'camera' | 'library';

export type PhotoSourceSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** The sheet closes itself first; start the picker from here. */
  onSelect: (source: PhotoSource) => void;
  /** Sheet title. Default `m.common.photos.add`. */
  title?: string;
  /**
   * A line over the rows, before he takes a picture: what must not be on it («Не подписывай лист», `dict.student.solutionFiles.noName`, when the AI
   * will see it). A consequence, never a hint.
   */
  note?: string;
  /** Where the card of a tablet stands: near the button that opens it. Default `bottom`. */
  place?: 'bottom' | 'center';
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
  note,
  place = 'bottom',
  cameraAccessibilityLabel,
  libraryAccessibilityLabel,
}: PhotoSourceSheetProps) {
  const { m } = useI18n();
  const choose = (source: PhotoSource) => {
    onClose();
    onSelect(source);
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={m.common.actions.close} title={title ?? m.common.photos.add} place={place}>
      {note ? (
        <Text variant="small" color="textMuted" testID="photo-source-note">
          {note}
        </Text>
      ) : null}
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
