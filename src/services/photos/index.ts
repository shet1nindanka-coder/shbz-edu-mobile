// Pickers: solution photos (camera / library, normalised to JPEG), topic documents for upload, and a
// text file read on the device (the JSON of a topic import).
export { pickFromCamera, pickFromLibrary, type PickFromLibraryOptions } from './photo-picker';
// The picker's step on its own, for a picture that was not picked (the whiteboard's condition picture, 94 R20).
export { encodeOnWhite } from './encode-on-white';
export { DOCUMENT_PICKER_MIME_TYPES, pickDocument } from './document-picker';
export { JSON_PICKER_MIME_TYPES, pickJsonFile, type PickedText } from './text-file-picker';
export type { PickOptions, PickResult } from './pick-result';
export { isSystemPickerOpen, useSystemPicker } from './system-picker';
export {
  clampSelectionLimit,
  normalisedPhotoName,
  PHOTO_EXTENSION,
  PHOTO_JPEG_QUALITY,
  PHOTO_MAX_SIDE,
  PHOTO_MIME_TYPE,
  planPhotoResize,
  type PhotoResize,
} from './photo-rules';
