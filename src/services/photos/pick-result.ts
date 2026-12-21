import type { Locale } from '@/lib/i18n/locale';

/** Outcome of a picker call. Only `picked` carries files; every other state is a reason there are none. */
export type PickResult<T> =
  | {
      status: 'picked';
      files: T[];
      /** Photos chosen beyond `limit` and left out, where the picker did not enforce the limit (web, some Android pickers). */
      dropped?: number;
    }
  /** The user closed the picker. Not an error: show nothing. */
  | { status: 'cancelled' }
  /**
   * The OS permission is not granted. `canAskAgain: false` — the system will not prompt again; send the
   * user to the device settings (`m.common.photos.permissionDenied`, `m.common.actions.openSettings`).
   */
  | { status: 'denied'; permission: 'camera' | 'library'; canAskAgain: boolean }
  /** The device has no camera (or no picker) to offer. */
  | { status: 'unavailable' }
  /** A picked file breaks the upload rules; `message` is the site's localized text for it. */
  | { status: 'invalid'; message: string }
  /** Reading or re-encoding failed. */
  | { status: 'failed' };

export type PickOptions = {
  /** Language of validation messages. Default Russian, like the domain validators. */
  locale?: Locale;
  /**
   * Longest side of the re-encoded photo, px. Default `PHOTO_MAX_SIDE` (2560, solution photos); the lesson
   * board passes 1600 (the site's `WHITEBOARD_IMAGE_MAX_SIDE`; 94 R20).
   */
  maxSide?: number;
  /** JPEG quality, 0 – 1. Default `PHOTO_JPEG_QUALITY` (0.88); the board passes 0.85. */
  jpegQuality?: number;
  /**
   * Draw the photo over white before the JPEG is written (the board's canvas does): a PNG with transparency
   * would otherwise turn black. Default false.
   */
  flattenOnWhite?: boolean;
};
